import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { authProvider } from '@/src/features/auth/lib'
import { useAuthStore } from '@/src/features/auth/lib/authStore'
import {
  organizationRequest,
  OrganizationSyncError,
} from '@/src/features/organizations/lib/api'
import scenario from '@/src/features/organizations/config/organizations-mock/default.json'
import { fakeOrganizationsService } from '@/src/test-utils/organizationsService'
import { resolveOrganizationsMockScenario } from '@/src/features/organizations/lib/organizationsMock'
import { ORGANIZATIONS_MOCK_SCENARIOS } from '@/src/features/organizations/config/organizationsMockScenarios'
import type {
  Catalog,
  PermissionLedger,
} from '@/src/shared/types/Organizations'

// The shipped scenario, with one failure set as a developer would set it.
jest.mock(
  '@/src/features/organizations/config/organizations-mock/default.json',
  () => ({
    ...jest.requireActual(
      '@/src/features/organizations/config/organizations-mock/default.json',
    ),
    latencyMs: 0,
    failures: { memberships: 403 },
  }),
)

const globals = globalThis as unknown as { __DEV__: boolean }

beforeEach(async () => {
  // The dev auth provider issues a Bearer token once signed in.
  await authProvider.signInWithEmail('owner@example.test', 'password')
  useAuthStore.setState({ user: { uid: 'owner', email: null }, isReady: true })
  process.env.EXPO_PUBLIC_ORGANIZATIONS_MOCK = 'true'
  delete process.env.EXPO_PUBLIC_ORGANIZATIONS_API_URL
})
afterEach(() => {
  delete process.env.EXPO_PUBLIC_ORGANIZATIONS_MOCK
  globals.__DEV__ = true
})

test('a release build ignores the mock flag and uses the configured API', async () => {
  globals.__DEV__ = false
  // No API URL: the real path refuses, as in any unconfigured build.
  await expect(
    organizationRequest({ action: 'catalog' }, 'owner'),
  ).rejects.toMatchObject({ status: 503 })
  // With an API URL, the request reaches the network, not the mock.
  const service = await fakeOrganizationsService(() => ({
    version: 'live',
    organizations: [],
  }))
  await expect(
    organizationRequest<Catalog>({ action: 'catalog' }, 'owner'),
  ).resolves.toMatchObject({ version: 'live' })
  expect(service.actions()).toEqual(['catalog'])
})

test('a development build answers from the scenario and keeps writes in memory', async () => {
  const catalog = await organizationRequest<Catalog>(
    { action: 'catalog' },
    'owner',
  )
  expect(catalog.version).toBe(scenario.catalog.version)
  const [organization] = catalog.organizations
  const ledger = await organizationRequest<PermissionLedger>(
    {
      action: 'grant',
      mutationId: 'm1',
      organizationId: organization.id,
      grant: {
        submissionId: 's1',
        organizationId: organization.id,
        catalogVersion: catalog.version,
        epoch: 0,
        anonymous: true,
        settings: {
          fields: {
            name: false,
            email: false,
            phone: false,
            catDetails: true,
            preciseLocation: false,
            photos: false,
          },
          name: '',
          phone: '',
        },
        disclosureVersion: 1,
      },
    },
    'owner',
  )
  expect(ledger.permissions).toMatchObject([
    { submissionId: 's1', organizationName: organization.name },
  ])
  await organizationRequest(
    {
      action: 'revoke',
      mutationId: 'm2',
      organizationId: organization.id,
      submissionId: 's1',
    },
    'owner',
  )
  const listed = await organizationRequest<PermissionLedger>(
    { action: 'list' },
    'owner',
  )
  expect(listed.permissions[0].revokedAt).toEqual(expect.any(String))
})

test('a failure set in the scenario reaches the app as that status', async () => {
  const error = await organizationRequest(
    { action: 'memberships' },
    'owner',
  ).catch((caught: unknown) => caught)
  expect(error).toBeInstanceOf(OrganizationSyncError)
  expect(error).toMatchObject({ status: 403, message: expect.any(String) })
})

test('pin writes remain idempotent when the app retries a request', async () => {
  const organizationId = 'riverside-rescue'
  const id = scenario.sharedSightings[organizationId][0].id
  const request = (body: Record<string, unknown>) =>
    organizationRequest<Record<string, unknown>>(
      { ...body, organizationId, id },
      'owner',
    )

  await request({ action: 'setPinReaction', reaction: 'heart', active: true })
  await request({ action: 'setPinReaction', reaction: 'heart', active: true })
  const afterAdd = await request({ action: 'pinReactions' })
  expect(afterAdd.reactions).toContainEqual({
    key: 'heart',
    count: 3,
    mine: true,
  })

  const input = {
    action: 'addPinComment',
    mutationId: 'same-write',
    body: 'Hello',
  }
  const first = await request(input)
  const retry = await request(input)
  expect(retry.comment).toEqual(first.comment)
  const comments = await request({ action: 'pinComments' })
  expect(
    (comments.comments as unknown[]).filter(
      (comment) => (comment as { body: string }).body === 'Hello',
    ),
  ).toHaveLength(1)

  await request({ action: 'setPinReaction', reaction: 'heart', active: false })
  await request({ action: 'setPinReaction', reaction: 'heart', active: false })
  const afterRemove = await request({ action: 'pinReactions' })
  expect(afterRemove.reactions).toContainEqual({
    key: 'heart',
    count: 2,
    mine: false,
  })
})

test('a scenario invite code adds a pending membership once', async () => {
  process.env.EXPO_PUBLIC_ORGANIZATIONS_MOCK = 'new-member'
  const join = (code: string) =>
    organizationRequest<{ memberships: { status: string }[] }>(
      { action: 'joinOrganization', code },
      'owner',
    )
  const code = Object.keys(scenario.invites)[0]
  const pending = {
    ...scenario.invites[code as keyof typeof scenario.invites],
    status: 'pending',
    leaving: false,
  }
  await expect(join(` ${code} `)).resolves.toEqual({ memberships: [pending] })
  // A retried or repeated join leaves the request as it is.
  await expect(join(code)).resolves.toEqual({ memberships: [pending] })

  await expect(join('x'.repeat(32))).rejects.toMatchObject({ status: 404 })
  await expect(join('too-short')).rejects.toMatchObject({ status: 400 })
})

test('EXPO_PUBLIC_ORGANIZATIONS_MOCK selects a scenario by name', async () => {
  process.env.EXPO_PUBLIC_ORGANIZATIONS_MOCK = 'service-down'
  await expect(
    organizationRequest({ action: 'catalog' }, 'owner'),
  ).rejects.toMatchObject({ status: 503 })
  process.env.EXPO_PUBLIC_ORGANIZATIONS_MOCK = 'no-such-scenario'
  await expect(
    organizationRequest({ action: 'catalog' }, 'owner'),
  ).rejects.toThrow('no scenario "no-such-scenario"')
})

test('every scenario file is registered and resolves', () => {
  const folder = join(__dirname, '../../config/organizations-mock')
  const files = readdirSync(folder)
    .filter((file) => file.endsWith('.json'))
    .map((file) => file.replace(/\.json$/, ''))
  expect(Object.keys(ORGANIZATIONS_MOCK_SCENARIOS).sort()).toEqual(files.sort())
  for (const name of files) {
    const data = resolveOrganizationsMockScenario(name)
    expect(Array.isArray(data.catalog.organizations)).toBe(true)
    expect(Array.isArray(data.memberships)).toBe(true)
  }
})
