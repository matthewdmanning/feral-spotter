/**
 * features/auth/lib/reauthErrors.ts
 * How a re-authentication failure reads, shared by the deletion guards
 * (#433, #537).
 */

const WRONG_PASSWORD_CODES = ['auth/wrong-password', 'auth/invalid-credential']

/** The user closed the provider's sign-in sheet. */
export const isSignInCancelled = (error: unknown) =>
  error instanceof Error && error.message === 'SIGN_IN_CANCELLED'

/** Firebase refused the typed password. */
export const isWrongPasswordError = (error: unknown) =>
  WRONG_PASSWORD_CODES.includes((error as { code?: string }).code ?? '')
