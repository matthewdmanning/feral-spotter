/**
 * features/organizations/config/sharingFields.ts
 *
 * The sharing detail options, one entry per detail. This dictionary is the
 * only place that says which details a user may choose.
 *
 * - `default`: the starting choice for a user who has not chosen yet.
 * - `constant`: fixes the detail, and overrides `default` and any saved
 *   choice. 'yes' is always shared and shown locked. 'no' is never shared
 *   and never shown. `null` leaves the choice to the user.
 *
 * Compile time: edit `constant` below and ship a build. Runtime: call
 * `setRuntimeSharingConstants`; a runtime constant overrides the compile-time
 * one, and `null` there clears it back to the compile-time value.
 */

import type {
  SharingFields,
  SharingSettings,
} from '@/src/shared/types/Organizations'

export type SharingConstant = 'yes' | 'no' | null

export interface SharingFieldOption {
  default: boolean
  constant: SharingConstant
}

export type SharingFieldKey = keyof SharingFields

export const SHARING_FIELD_OPTIONS: Record<
  SharingFieldKey,
  SharingFieldOption
> = {
  name: { default: false, constant: null },
  email: { default: false, constant: null },
  phone: { default: false, constant: null },
  catDetails: { default: false, constant: null },
  preciseLocation: { default: false, constant: null },
  photos: { default: false, constant: null },
}

let runtimeConstants: Partial<Record<SharingFieldKey, SharingConstant>> = {}

/** Sets or, with null, clears runtime constants. Unlisted details keep theirs. */
export function setRuntimeSharingConstants(
  constants: Partial<Record<SharingFieldKey, SharingConstant>>,
): void {
  runtimeConstants = { ...runtimeConstants, ...constants }
}

export function sharingConstant(key: SharingFieldKey): SharingConstant {
  return runtimeConstants[key] ?? SHARING_FIELD_OPTIONS[key].constant
}

/** A constant "no" hides the detail; "yes" and user-chosen details show. */
export const isSharingFieldVisible = (key: SharingFieldKey) =>
  sharingConstant(key) !== 'no'

/** A constant "yes" shows the detail checked and unchangeable. */
export const isSharingFieldLocked = (key: SharingFieldKey) =>
  sharingConstant(key) === 'yes'

/** The value a detail takes: its constant, else the user's choice. */
export function sharingFieldValue(
  key: SharingFieldKey,
  chosen: boolean,
): boolean {
  const constant = sharingConstant(key)
  return constant === null ? chosen : constant === 'yes'
}

/** Starting choices for a user who has not chosen: constants win over defaults. */
export function defaultSharingFields(): SharingFields {
  const keys = Object.keys(SHARING_FIELD_OPTIONS) as SharingFieldKey[]
  return Object.fromEntries(
    keys.map((key) => [
      key,
      sharingFieldValue(key, SHARING_FIELD_OPTIONS[key].default),
    ]),
  ) as unknown as SharingFields
}

/** Settings with every constant applied; the contact values are untouched. */
export function applySharingConstants(
  settings: SharingSettings,
): SharingSettings {
  const fields = { ...settings.fields }
  for (const key of Object.keys(fields) as SharingFieldKey[])
    fields[key] = sharingFieldValue(key, fields[key])
  return { ...settings, fields }
}
