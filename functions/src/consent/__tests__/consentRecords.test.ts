import {
  CONSENT_TOMBSTONE_RETENTION_DAYS,
  handleConsentRecords,
  CONSENT_KINDS,
  nextCurrentChoice,
  retireConsentRecords,
  tombstoneKey,
  type ConsentEvent,
  type ConsentRecordDb,
  type ConsentSnapshot,
  type ConsentTombstone,
  type TutorialStatus,
} from '../consentRecords'

/**
 * ADR-0009's rules over the ConsentRecordDb port (its Firestore adapter has
 * its own emulator test). Catches: a caller recording for another uid, a
 * malformed choice stored as proof, an erased account recreating records,
 * a tombstone that keeps identifying data or expires at the wrong time, and
 * an erasure retry that loses or duplicates history.
 */

function memoryDb(): ConsentRecordDb & {
  records: Map<string, ConsentEvent[]>
  tombstones: Map<string, ConsentTombstone>
} {
  const records = new Map<string, ConsentEvent[]>()
  const tombstones = new Map<string, ConsentTombstone>()
  const epochs = new Map<string, number>()
  const tutorials = new Map<string, TutorialStatus>()
  return {
    records,
    tombstones,
    setTutorialStatus: async (uid, status) => {
      if (tombstones.has(tombstoneKey(uid))) return false
      tutorials.set(uid, status)
      return true
    },
    analyticsEpoch: async (uid) => epochs.get(uid) ?? 0,
    advanceAnalyticsEpoch: async (uid, from) => {
      if (tombstones.has(tombstoneKey(uid))) return from + 1
      const next = Math.max(epochs.get(uid) ?? 0, from + 1)
      epochs.set(uid, next)
      return next
    },
    append: async (uid, event) => {
      if (tombstones.has(tombstoneKey(uid))) return null
      records.set(uid, [...(records.get(uid) ?? []), event])
      return records.get(uid)!.length
    },
    snapshot: async (uid) => {
      const snapshot: ConsentSnapshot = {
        revision: 0,
        analyticsEpoch: epochs.get(uid) ?? 0,
        ...(tutorials.has(uid) && { tutorialStatus: tutorials.get(uid) }),
      }
      for (const [i, e] of (records.get(uid) ?? []).entries()) {
        const revision = i + 1
        snapshot.revision = revision
        const kind = CONSENT_KINDS.find((kind) => kind === e.kind)
        if (kind && nextCurrentChoice(snapshot[kind], e)) {
          snapshot[kind] = {
            granted: e.granted,
            version: e.version,
            chosenAt: e.chosenAt,
            revision,
          }
        }
      }
      return snapshot
    },
    events: async (uid) => records.get(uid) ?? [],
    tombstone: async (key) => tombstones.get(key) ?? null,
    beginRetirement: async (key, tombstone) => {
      if (!tombstones.has(key)) tombstones.set(key, tombstone)
      return tombstones.get(key)!.expireAt
    },
    retire: async (uid, key, tombstone) => {
      const existing = tombstones.get(key)!
      const events = new Map(
        [...existing.events, ...tombstone.events].map((event) => [
          JSON.stringify(event),
          event,
        ]),
      )
      tombstones.set(key, { ...existing, events: [...events.values()] })
      records.delete(uid)
    },
  }
}

const verify = async (token: string) => {
  if (token === 'bad') throw new Error('invalid token')
  return { uid: token }
}

const choice = {
  kind: 'analytics',
  granted: true,
  version: 2,
  chosenAt: '2026-11-25T10:00:00.000Z',
  platform: 'android',
  appVersion: '1.0.0',
  basedOnRevision: 0,
}

const NOW = new Date('2026-11-25T12:00:00.000Z')

function post(db: ConsentRecordDb, body: unknown, token = 'u1') {
  return handleConsentRecords(
    { method: 'POST', authorization: `Bearer ${token}`, body },
    db,
    verify,
    () => NOW,
  )
}

describe('handleConsentRecords', () => {
  it('records under the token uid and returns it as current', async () => {
    const db = memoryDb()

    expect(await post(db, { ...choice, uid: 'someone-else' })).toEqual({
      status: 200,
      body: { revision: 1 },
    })
    const read = await handleConsentRecords(
      { method: 'GET', authorization: 'Bearer u1', body: undefined },
      db,
      verify,
    )

    expect(db.records.get('u1')).toEqual([
      { ...choice, recordedAt: NOW.toISOString() },
    ])
    expect(db.records.has('someone-else')).toBe(false)
    expect(read).toEqual({
      status: 200,
      body: {
        revision: 1,
        analyticsEpoch: 0,
        analytics: {
          granted: true,
          version: 2,
          chosenAt: choice.chosenAt,
          revision: 1,
        },
      },
    })
  })

  it.each([
    ['unknown kind', { ...choice, kind: 'marketing' }],
    ['granted not boolean', { ...choice, granted: 'yes' }],
    ['fractional version', { ...choice, version: 1.5 }],
    ['unparseable chosenAt', { ...choice, chosenAt: 'yesterday' }],
    ['missing platform', { ...choice, platform: undefined }],
    ['missing basedOnRevision', { ...choice, basedOnRevision: undefined }],
    ['oversized appVersion', { ...choice, appVersion: 'x'.repeat(65) }],
    ['no body', null],
  ])('refuses %s and stores nothing', async (_, body) => {
    const db = memoryDb()
    expect(await post(db, body)).toEqual({ status: 400 })
    expect(db.records.size).toBe(0)
  })

  it.each([
    ['no header', undefined],
    ['not Bearer', 'Basic u1'],
    ['invalid token', 'Bearer bad'],
  ])('refuses %s', async (_, authorization) => {
    const db = memoryDb()
    const result = await handleConsentRecords(
      { method: 'POST', authorization, body: choice },
      db,
      verify,
    )
    expect(result).toEqual({ status: 401 })
  })

  it('refuses an erased account so it cannot recreate records', async () => {
    const db = memoryDb()
    await post(db, choice)
    await retireConsentRecords('u1', db, NOW)

    expect(await post(db, choice)).toEqual({ status: 410 })
    expect(db.records.has('u1')).toBe(false)
  })

  it('saves the Tutorial status as a setting, not as a consent choice', async () => {
    const db = memoryDb()

    expect(await post(db, { tutorialStatus: 'skipped' })).toEqual({
      status: 204,
    })
    expect(await post(db, { tutorialStatus: 'unseen' })).toEqual({
      status: 400,
    })
    expect(await post(db, { ...choice, tutorialStatus: 'completed' })).toEqual({
      status: 400,
    })

    expect(await db.snapshot('u1')).toMatchObject({
      revision: 0,
      tutorialStatus: 'skipped',
    })
    expect(db.records.has('u1')).toBe(false)
  })
})

describe('nextCurrentChoice', () => {
  const revoked = { granted: false, version: 2, chosenAt: 'x', revision: 5 }
  const granted = { ...revoked, granted: true }
  it.each([
    ['first choice', undefined, { granted: true, basedOnRevision: 0 }, true],
    [
      'revocation over a grant',
      granted,
      { granted: false, basedOnRevision: 0 },
      true,
    ],
    [
      'grant that saw the revocation',
      revoked,
      { granted: true, basedOnRevision: 5 },
      true,
    ],
    // A device whose clock runs ahead cannot revive a grant it chose before
    // learning of the revocation.
    [
      'stale grant over a revocation',
      revoked,
      { granted: true, basedOnRevision: 4 },
      false,
    ],
  ])('%s → current %s', (_, previous, event, current) => {
    expect(nextCurrentChoice(previous, event)).toBe(current)
  })
})

describe('retireConsentRecords', () => {
  it('keeps only a pseudonymous minimal history for three years', async () => {
    const db = memoryDb()
    await post(db, choice)
    await post(db, { ...choice, kind: 'email_updates', granted: false })

    await retireConsentRecords('u1', db, NOW)

    const tombstone = db.tombstones.get(tombstoneKey('u1'))
    expect(tombstoneKey('u1')).not.toContain('u1')
    expect(db.records.has('u1')).toBe(false)
    expect(JSON.stringify(tombstone)).not.toMatch(/u1|android|1\.0\.0/)
    expect(tombstone?.events.map((e) => [e.kind, e.granted])).toEqual([
      ['analytics', true],
      ['email_updates', false],
    ])
    const days =
      (tombstone!.expireAt.getTime() - NOW.getTime()) / (24 * 3600 * 1000)
    expect(days).toBe(CONSENT_TOMBSTONE_RETENTION_DAYS)
  })

  it('a retry after a partial delete neither loses nor duplicates history', async () => {
    const db = memoryDb()
    await post(db, choice)
    await post(db, { ...choice, kind: 'email_updates' })
    const events = [...db.records.get('u1')!]
    await retireConsentRecords('u1', db, NOW)
    // The delete was cut short: one event is still there.
    db.records.set('u1', [events[1]])

    await retireConsentRecords('u1', db, new Date('2026-12-01T00:00:00Z'))

    const tombstone = db.tombstones.get(tombstoneKey('u1'))!
    expect(tombstone.events).toHaveLength(2)
    expect(tombstone.erasedAt).toBe(NOW.toISOString())
  })

  it('blocks a first consent write once erasure starts', async () => {
    const db = memoryDb()
    const append = db.append
    db.append = async (uid, event) => {
      await retireConsentRecords(uid, db, NOW)
      return append(uid, event)
    }

    expect(await post(db, choice)).toEqual({ status: 410 })
    expect(db.tombstones.get(tombstoneKey('u1'))?.events).toEqual([])
    expect(db.records.size).toBe(0)
  })
})
