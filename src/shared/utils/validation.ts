/**
 * Validation utilities for submission data
 */

import { authCopy, formatCopy, validationCopy } from '@/src/shared/config/text'

/** One `@`, a dot in the domain, no spaces. The server makes the real check. */
const EMAIL_FORMAT = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Why `value` cannot be sent as an email address, as inline copy; null when it can. */
export function emailAddressProblem(value: string): string | null {
  const address = value.trim()
  if (!address) return validationCopy.missingEmailMessage
  return EMAIL_FORMAT.test(address) ? null : authCopy.validEmailMessage
}

/**
 * The #265 hard blocks on sending a draft, as alert lines.
 * Empty when the draft has at least one cat and one photo.
 */
export function missingDraftContent(
  catCount: number,
  photoCount: number,
): string[] {
  return [
    ...(catCount === 0 ? [validationCopy.missingCatObservation] : []),
    ...(photoCount === 0 ? [validationCopy.missingPhoto] : []),
  ]
}

export const MIN_PASSWORD_LENGTH = 6

/** Why a registration form cannot be sent, as alert copy. */
export interface RegistrationProblem {
  title: string
  message: string
}

/**
 * Checks the registration form before it reaches the auth provider.
 * Returns the first problem, or null when the form can be sent.
 */
export function validateRegistration(
  name: string,
  email: string,
  password: string,
  confirm: string,
): RegistrationProblem | null {
  if (!name.trim()) {
    return {
      title: validationCopy.missingNameTitle,
      message: validationCopy.missingNameMessage,
    }
  }
  if (!email.trim()) {
    return {
      title: validationCopy.missingEmailTitle,
      message: validationCopy.missingEmailMessage,
    }
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    return {
      title: validationCopy.weakPasswordTitle,
      message: formatCopy(validationCopy.minimumPasswordLengthMessage, {
        minimumLength: MIN_PASSWORD_LENGTH,
      }),
    }
  }
  if (password !== confirm) {
    return {
      title: validationCopy.passwordsDoNotMatchTitle,
      message: validationCopy.passwordsDoNotMatchMessage,
    }
  }
  return null
}
