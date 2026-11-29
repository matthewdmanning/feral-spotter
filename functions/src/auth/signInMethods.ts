/**
 * The sign-in method record (#400): the federated providers an account has
 * linked and its email, kept in Firestore `signInMethods/{uid}` so
 * `restoreSignInMethods` can give a sign-in method back to an account that
 * lost every one.
 *
 * Firebase has no hook that blocks a client's own `unlink()`, so the
 * `unlinkSignInProvider` callable cannot stop a modified client from
 * stripping the last provider. The record and the scheduled repair enforce
 * "every account keeps one sign-in method" after the fact.
 *
 * Personal data: erased with the account, kept by Delete My Data (it belongs
 * to the account, not to the user's data).
 */

/** A linked federated provider, in the shape Admin `providerToLink` takes. */
export interface LinkedProvider {
  providerId: string
  /** The user id the provider knows the person by, not the Firebase uid. */
  uid: string
  email?: string
  displayName?: string
}

/**
 * What is recorded for an account. The account's own email is kept because
 * unlinking the `password` provider clears it from the Auth user (Auth
 * emulator, verified), and the repair needs an address to give a password to.
 */
export interface SignInMethodRecord {
  email?: string
  providers: LinkedProvider[]
}

export interface SignInMethodStore {
  /** Replace the account's record with what it has now. */
  record(uid: string, record: SignInMethodRecord): Promise<void>
  /** The last record; empty when none was written. */
  read(uid: string): Promise<SignInMethodRecord>
  /** Delete the record. Resolves when there is none. */
  erase(uid: string): Promise<void>
}

/** Provider ids that are not a federated identity to re-link. */
const NOT_FEDERATED = new Set(['password', 'phone'])

/** What the Auth user record and the sign-in event both expose per provider. */
export interface ProviderInfo {
  providerId: string
  uid: string
  email?: string
  displayName?: string
}

/**
 * The federated providers in `providerData`. The password and phone
 * providers are left out: the password provider is restored by setting a
 * password, and the person's phone number is not kept.
 */
export function federatedProviders(
  providerData: readonly ProviderInfo[] | undefined,
): LinkedProvider[] {
  return (providerData ?? [])
    .filter(({ providerId }) => !NOT_FEDERATED.has(providerId))
    .map(({ providerId, uid, email, displayName }) => ({
      providerId,
      uid,
      // The SDK reports a missing value as an empty string.
      ...(email ? { email } : {}),
      ...(displayName ? { displayName } : {}),
    }))
}

/** The slice of an Auth user, or of the sign-in event, that is recorded. */
export interface SignInEventData {
  uid?: string
  email?: string
  providerData?: readonly ProviderInfo[]
}

/** What to record for `data`: its address and its federated providers. */
export function signInMethodRecord(
  data: Pick<SignInEventData, 'email' | 'providerData'>,
): SignInMethodRecord {
  return {
    ...(data.email ? { email: data.email } : {}),
    providers: federatedProviders(data.providerData),
  }
}

/**
 * Keep the record current at every sign-in. Best effort: the record is a
 * safety net, so a Firestore failure must not deny a sign-in. It logs the
 * uid and the error code, never an address.
 *
 * Bounded by `budgetMs`: the blocking function shares Firebase Auth's
 * seven-second deadline with the tester claim, so a slow write gives up
 * rather than fail the sign-in. The next sign-in or unlink records again.
 */
export const RECORD_BUDGET_MS = 1500

export async function recordSignInMethods(
  data: SignInEventData | undefined,
  store: SignInMethodStore,
  log: Pick<Console, 'error'> = console,
  budgetMs: number = RECORD_BUDGET_MS,
): Promise<void> {
  const uid = data?.uid
  if (!uid) return
  let timer: ReturnType<typeof setTimeout> | undefined
  const timedOut = new Promise<'timeout'>((resolve) => {
    timer = setTimeout(() => resolve('timeout'), budgetMs)
  })
  try {
    const write = store.record(uid, signInMethodRecord(data))
    // A write that loses the race still settles; never leave it unhandled.
    write.catch(() => undefined)
    if ((await Promise.race([write, timedOut])) === 'timeout')
      log.error(`[signin-methods] record timed out uid=${uid}`)
  } catch (error) {
    log.error(
      `[signin-methods] record failed uid=${uid} code=${(error as { code?: unknown }).code ?? 'unknown'}`,
    )
  } finally {
    clearTimeout(timer)
  }
}
