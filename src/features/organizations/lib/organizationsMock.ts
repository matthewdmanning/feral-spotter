import { ORGANIZATIONS_MOCK_SCENARIOS } from '@/src/features/organizations/config/organizationsMockScenarios'
import {
  mutateLedger,
  SHARING_DISCLOSURE_VERSION,
  type LedgerMutation,
} from '@/functions/src/organizations/ledger'
import { RequestError } from '@/functions/src/organizations/errors'
import {
  INVITE_CODE_LENGTH,
  type Catalog,
  type GrantRequest,
  type Permission,
  type PermissionLedger,
  type SharedSighting,
} from '@/src/shared/types/Organizations'
import type { MembershipSummary } from '@/functions/src/organizations/membership/domain'
import {
  REACTIONS,
  type PinComment,
  type PinReactionCount,
} from '@/functions/src/organizations/interactions/domain'

/**
 * The data a development build's mocked Organizations API answers with. The
 * developer edits a scenario in `config/organizations-mock/`; a reload starts
 * again from that file. Writes change only the in-memory copy.
 */
export interface OrganizationsMockData {
  /** Delay before each reply, so loading states stay visible. */
  latencyMs?: number
  /** Action name to HTTP status: that action fails with this status. */
  failures?: Record<string, number>
  catalog: Catalog & { cacheRadiusKm: number }
  ledger: PermissionLedger
  memberships: MembershipSummary[]
  /** Organization id to roster display names. */
  members: Record<string, string[]>
  /** Organization id to the Sightings its members can see. */
  sharedSightings: Record<string, SharedSighting[]>
  /** Data URI returned for every shared photo. */
  photo: string
  /** Pin id to its comments, newest first. */
  comments: Record<string, PinComment[]>
  /** Pin id to reaction counts; keys left out count zero. */
  reactions: Record<string, Partial<Record<string, number>>>
  /**
   * Invite code to the membership a join adds, as pending. A code is
   * INVITE_CODE_LENGTH letters, digits, `_` or `-`, as on the server.
   */
  invites?: Record<string, Omit<MembershipSummary, 'status' | 'leaving'>>
}

const INVITE_CODE_PATTERN = new RegExp(`^[a-zA-Z0-9_-]{${INVITE_CODE_LENGTH}}$`)

type Body = Record<string, unknown> & { action?: unknown }
interface Reply {
  status: number
  body?: unknown
}

const ok = (body: unknown): Reply => ({ status: 200, body })
const fail = (status: number): Reply => ({ status })
const str = (value: unknown) => (typeof value === 'string' ? value : '')

/** Builds the stored Permission the real API derives from a grant. */
function permissionFor(
  grant: GrantRequest,
  organizationName: string,
): Permission {
  return {
    submissionId: grant.submissionId,
    organizationId: grant.organizationId,
    organizationName,
    catalogVersion: grant.catalogVersion,
    epoch: grant.epoch,
    confirmedAt: new Date().toISOString(),
    anonymous: grant.anonymous,
    fields: grant.settings.fields,
    injured: false,
    disclosureVersion: SHARING_DISCLOSURE_VERSION,
    data: {
      catCount: 1,
      generalLocation: { south: 0, west: 0, north: 0, east: 0 },
    },
  }
}

/**
 * A stand-in for the organizations Cloud Function at the `fetch` boundary.
 * The app's request wrapper still runs: auth token, timeout, account checks
 * and status mapping. Like the real function it answers 401 without a Bearer
 * token. It checks no other authorization and validates little input.
 */
export function createOrganizationsMock(seed: OrganizationsMockData) {
  const data: OrganizationsMockData = structuredClone(seed)
  const mine = new Map<string, Set<string>>()
  const commentsByMutation = new Map<string, PinComment>()
  let nextCommentId = 0
  const publicLedger = () => ({
    epochs: data.ledger.epochs,
    permissions: data.ledger.permissions,
  })
  const reactionsFor = (pinId: string): PinReactionCount[] =>
    REACTIONS.map(({ key }) => ({
      key,
      count: data.reactions[pinId]?.[key] ?? 0,
      mine: mine.get(pinId)?.has(key) ?? false,
    }))
  const mutate = (mutation: LedgerMutation): Reply => {
    data.ledger = mutateLedger(data.ledger, mutation, new Date().toISOString())
    return ok(publicLedger())
  }
  const setStatus = (
    organizationId: string,
    status: MembershipSummary['status'],
  ) => {
    data.memberships = data.memberships.map((m) =>
      m.organizationId === organizationId ? { ...m, status } : m,
    )
  }

  /** Mirrors the server: adds a pending request unless already a member. */
  const joinOrganization = (code: string) => {
    if (!INVITE_CODE_PATTERN.test(code))
      throw new RequestError(400, 'Invalid invite code')
    const invite = data.invites?.[code]
    if (!invite) throw new RequestError(404, 'Invalid invite code')
    const previous = data.memberships.find(
      (m) => m.organizationId === invite.organizationId,
    )
    if (previous?.leaving)
      throw RequestError.confirmAgain('Finish leaving before joining again')
    if (previous?.status === 'active' || previous?.status === 'pending') return
    data.memberships = [
      ...data.memberships.filter((m) => m !== previous),
      { ...invite, status: 'pending', leaving: false },
    ]
  }

  function answer(body: Body): Reply {
    const action = str(body.action)
    const failure = data.failures?.[action]
    if (failure) return fail(failure)
    const organizationId = str(body.organizationId)
    const pinId = str(body.id)
    switch (action) {
      case 'catalog':
        return ok(data.catalog)
      case 'list':
        return ok(publicLedger())
      case 'grant': {
        const grant = body.grant as GrantRequest
        const name =
          data.catalog.organizations.find((o) => o.id === organizationId)
            ?.name ?? organizationId
        return mutate({
          type: 'grant',
          organizationId,
          permission: permissionFor(grant, name),
        })
      }
      case 'decline':
        return mutate({
          type: 'decline',
          organizationId,
          submissionId: str(body.submissionId),
          catalogVersion: str(body.catalogVersion),
        })
      case 'revoke':
        return mutate({
          type: 'revoke',
          organizationId,
          submissionId: str(body.submissionId),
        })
      case 'revokeOrganization':
        return mutate({ type: 'revokeOrganization', organizationId })
      case 'memberships':
        return ok({
          memberships: data.memberships,
          ...(body.includePermissions === true ? { ledger: data.ledger } : {}),
        })
      case 'joinOrganization':
        joinOrganization(str(body.code).trim())
        return ok({ memberships: data.memberships })
      case 'organizationMembers':
        return ok({
          members: (data.members[organizationId] ?? []).map((displayName) => ({
            displayName,
          })),
          cursor: null,
        })
      case 'reviewLeaving':
        return ok({
          catalogVersion: data.catalog.version,
          epoch: data.ledger.epochs[organizationId] ?? 0,
          shareCount: data.ledger.permissions.filter(
            (p) => p.organizationId === organizationId && !p.revokedAt,
          ).length,
        })
      case 'leaveOrganization': {
        const choice = body.choice as { mode?: string } | undefined
        if (choice?.mode === 'revoke')
          mutate({ type: 'revokeOrganization', organizationId })
        setStatus(organizationId, 'left')
        return ok({ memberships: data.memberships, ledger: data.ledger })
      }
      case 'resumeLeaving':
        return ok({ memberships: data.memberships, ledger: data.ledger })
      case 'sharedSightings':
        return ok({
          sightings: data.sharedSightings[organizationId] ?? [],
          cursor: null,
        })
      case 'sharedPhoto':
        return ok({ image: data.photo })
      case 'pinComments':
        return ok({ comments: data.comments[pinId] ?? [], cursor: null })
      case 'pinReactions':
        return ok({ reactions: reactionsFor(pinId) })
      case 'addPinComment': {
        const mutationId = str(body.mutationId)
        const previous = commentsByMutation.get(mutationId)
        if (previous) return ok({ comment: previous })
        const comment: PinComment = {
          id: (++nextCommentId).toString(16).padStart(64, '0'),
          body: str(body.body).trim(),
          createdAt: new Date().toISOString(),
          author: 'You',
          mine: true,
        }
        data.comments[pinId] = [comment, ...(data.comments[pinId] ?? [])]
        commentsByMutation.set(mutationId, comment)
        return ok({ comment })
      }
      case 'deletePinComment':
        data.comments[pinId] = (data.comments[pinId] ?? []).filter(
          (c) => c.id !== body.commentId,
        )
        for (const [mutationId, comment] of commentsByMutation)
          if (comment.id === body.commentId)
            commentsByMutation.delete(mutationId)
        return ok({ deleted: true })
      case 'setPinReaction': {
        const key = str(body.reaction)
        const counts = (data.reactions[pinId] ??= {})
        const selected = mine.get(pinId) ?? new Set<string>()
        const active = body.active === true
        if (selected.has(key) !== active) {
          counts[key] = Math.max(0, (counts[key] ?? 0) + (active ? 1 : -1))
          if (active) selected.add(key)
          else selected.delete(key)
          mine.set(pinId, selected)
        }
        return ok({ reactions: reactionsFor(pinId) })
      }
      default:
        return fail(400)
    }
  }

  return async function organizationsMockFetch(
    _url: string,
    init: RequestInit = {},
  ): Promise<Response> {
    const { signal } = init
    await new Promise<void>((resolve, reject) => {
      const aborted = () =>
        reject(Object.assign(new Error('Aborted'), { name: 'AbortError' }))
      if (signal?.aborted) return aborted()
      const timer = setTimeout(resolve, data.latencyMs ?? 0)
      signal?.addEventListener('abort', () => {
        clearTimeout(timer)
        aborted()
      })
    })
    const headers = new Headers(init.headers)
    if (!/^Bearer \S+$/.test(headers.get('Authorization') ?? ''))
      return new Response(null, { status: 401 })
    let reply: Reply
    try {
      reply = answer(JSON.parse(String(init.body)) as Body)
    } catch (error) {
      reply = fail(error instanceof RequestError ? error.status : 400)
    }
    return reply.body === undefined
      ? new Response(null, { status: reply.status })
      : new Response(JSON.stringify(reply.body), {
          status: reply.status,
          headers: { 'Content-Type': 'application/json' },
        })
  }
}

/** Never fetched: the mock answers before any network call. */
export const ORGANIZATIONS_MOCK_URL = 'mock://organizations'

/**
 * The scenario named by EXPO_PUBLIC_ORGANIZATIONS_MOCK, or null when the mock
 * is off. `true` names `default`. Always null in a release build.
 */
export function organizationsMockScenario(): string | null {
  const value = process.env.EXPO_PUBLIC_ORGANIZATIONS_MOCK
  if (!__DEV__ || !value || value === 'false') return null
  return value === 'true' ? 'default' : value
}
export const organizationsMockEnabled = () =>
  organizationsMockScenario() !== null

const EMPTY: OrganizationsMockData = {
  latencyMs: 0,
  failures: {},
  catalog: { version: 'mock', cacheRadiusKm: 50, organizations: [] },
  ledger: { epochs: {}, permissions: [] },
  memberships: [],
  members: {},
  sharedSightings: {},
  photo: '',
  comments: {},
  reactions: {},
  invites: {},
}

/**
 * A scenario's data: its file over the scenario it `extends`, over empty
 * defaults. Each top-level key replaces the inherited value whole.
 */
export function resolveOrganizationsMockScenario(
  name: string,
  scenarios: Record<string, unknown> = ORGANIZATIONS_MOCK_SCENARIOS,
  seen: string[] = [],
): OrganizationsMockData {
  if (seen.includes(name))
    throw new Error(`Organizations mock: "${name}" extends itself`)
  const file = scenarios[name] as
    (Partial<OrganizationsMockData> & { extends?: string }) | undefined
  if (!file)
    throw new Error(
      `Organizations mock: no scenario "${name}". Add it to ORGANIZATIONS_MOCK_SCENARIOS.`,
    )
  const { extends: parent, ...own } = file
  const base = parent
    ? resolveOrganizationsMockScenario(parent, scenarios, [...seen, name])
    : EMPTY
  return { ...base, ...own }
}

let instance: {
  name: string
  fetch: ReturnType<typeof createOrganizationsMock>
} | null = null
/** The app's mock, seeded once per JS reload from the selected scenario. */
export function organizationsMockFetch() {
  const name = organizationsMockScenario() ?? 'default'
  if (instance?.name !== name)
    instance = {
      name,
      fetch: createOrganizationsMock(resolveOrganizationsMockScenario(name)),
    }
  return instance.fetch
}
