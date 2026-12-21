/**
 * shared/config/sharingFieldCopy.ts
 *
 * The wording for each sharing detail, in one place. `label` names the detail
 * in summaries ("Included: Name, Photos"); `shareLabel` is its checkbox in the
 * sharing settings. The details themselves, with their defaults and
 * constants, are in features/organizations/config/sharingFields.ts.
 * text.ts exposes both maps under organizationCopy.
 */

import type { SharingFields } from '@/src/shared/types/Organizations'

type SharingFieldKey = keyof SharingFields

export const sharingFieldCopy: Record<
  SharingFieldKey,
  { label: string; shareLabel: string }
> = {
  name: { label: 'Name', shareLabel: 'Share name' },
  email: { label: 'Email', shareLabel: 'Share email' },
  phone: { label: 'Phone', shareLabel: 'Share phone' },
  catDetails: { label: 'Cat details', shareLabel: 'Share cat details' },
  preciseLocation: {
    label: 'Precise location',
    shareLabel: 'Share precise location',
  },
  photos: { label: 'Photos', shareLabel: 'Share photos' },
}

const pick = (part: 'label' | 'shareLabel') =>
  Object.fromEntries(
    Object.entries(sharingFieldCopy).map(([key, copy]) => [key, copy[part]]),
  ) as Record<SharingFieldKey, string>

/** Detail name by key, for summaries. */
export const sharingFieldLabels = pick('label')
/** Checkbox label by key, for the sharing settings. */
export const sharingFieldShareLabels = pick('shareLabel')
