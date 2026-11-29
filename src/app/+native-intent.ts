/**
 * app/+native-intent.ts
 * Every path the OS opens the app at lands on Home, with one exception: the
 * https App Link (iOS universal link) of an email sign-in link (#400) opens
 * `/email-link`, carrying the whole link. The consent and sign-in gate runs
 * only at Home, and every other route assumes it has already passed (and, for
 * submission routes, that a draft exists). `/email-link` keeps that promise
 * itself: it completes the link only once the device has accepted consent,
 * and a new sign-in continues through the consent chain like Sign-in does.
 * The `feralspotter://` scheme is not allowlisted: any app can open it, so a
 * link there could sign the user into an account they did not choose.
 * https://docs.expo.dev/router/advanced/native-intent/
 */

import { EMAIL_LINK_DOMAIN } from '@/src/shared/config/constants'

/** Firebase Hosting serves every email sign-in link under this path. */
const EMAIL_LINK_PATH = '/__/auth/links'

function isEmailSignInLink(url: URL): boolean {
  return (
    EMAIL_LINK_DOMAIN !== undefined &&
    url.protocol === 'https:' &&
    url.hostname.toLowerCase() === EMAIL_LINK_DOMAIN.toLowerCase() &&
    url.pathname.startsWith(EMAIL_LINK_PATH)
  )
}

export async function redirectSystemPath({
  path,
}: {
  path: string
  initial: boolean
}): Promise<string> {
  try {
    // `path` is not guaranteed to be a path or a valid URL.
    const url = new URL(path, 'feralspotter://app')
    if (isEmailSignInLink(url)) {
      return `/email-link?link=${encodeURIComponent(path)}`
    }
  } catch {
    // Never throw here: an unreadable path goes Home like any other.
  }
  return '/'
}
