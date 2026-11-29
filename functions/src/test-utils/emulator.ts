/**
 * Shared guard for the emulator test lane. Excluded from the build.
 */

/**
 * Returns the emulator origin named by `name`. Throws before any Admin SDK
 * call if the variable is unset or points anywhere but loopback, so a test
 * can never reach a live project.
 */
export function requireLoopback(name: string, protocol = 'http://'): string {
  const value = process.env[name]
  const url = value
    ? new URL(value.includes('://') ? value : `${protocol}${value}`)
    : null
  if (!url || !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
    throw new Error(`${name} must point to a local emulator`)
  }
  return url.origin
}
