import { redirectSystemPath } from '@/src/app/+native-intent'

/**
 * The OS opens the app at any `feralspotter://` or https link. Only the email
 * sign-in link on the configured link domain may reach `/email-link`; every
 * other path must still land on Home, where the consent and sign-in gate
 * runs. A wrong allowlist either breaks email sign-in or opens routes that
 * assume the gate has passed.
 */

jest.mock('@/src/shared/config/constants', () => ({
  ...jest.requireActual('@/src/shared/config/constants'),
  EMAIL_LINK_DOMAIN: 'link.example.test',
}))

const LINK = 'https://link.example.test/__/auth/links?mode=signIn&oobCode=abc'
const go = (path: string) => redirectSystemPath({ path, initial: true })

it('routes the email sign-in link to /email-link with the whole link', async () => {
  const target = await go(LINK)
  expect(target).toBe(`/email-link?link=${encodeURIComponent(LINK)}`)
})

it.each([
  ['the app scheme, even with an email-link path', 'feralspotter://email-link'],
  ['the app scheme at a gated route', 'feralspotter://submission/create'],
  ['another path on the link domain', 'https://link.example.test/privacy'],
  [
    'the link path on another host',
    LINK.replace('link.example', 'evil.example'),
  ],
  ['the link path over http', LINK.replace('https', 'http')],
  ['a bare path', '/email-link?link=https://evil.example'],
  ['an unreadable path', 'http://'],
])('sends %s to Home', async (_name, path) => {
  expect(await go(path)).toBe('/')
})
