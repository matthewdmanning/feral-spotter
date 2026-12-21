import { DEFAULT_SHARING } from '@/src/shared/types/Organizations'
import {
  SHARING_FIELD_OPTIONS,
  applySharingConstants,
  defaultSharingFields,
  isSharingFieldLocked,
  isSharingFieldVisible,
  setRuntimeSharingConstants,
} from '@/src/features/organizations/config/sharingFields'

/**
 * A constant beats the default and a saved choice: "no" is never shared and
 * hidden, "yes" is always shared and shown locked. A runtime constant beats
 * the compile-time one. Catches a hidden detail still leaving in a grant.
 */
describe('sharing field constants', () => {
  const original = { ...SHARING_FIELD_OPTIONS.photos }
  afterEach(() => {
    SHARING_FIELD_OPTIONS.photos.constant = original.constant
    SHARING_FIELD_OPTIONS.photos.default = original.default
    setRuntimeSharingConstants({ photos: null, phone: null })
  })

  it('compile-time no overrides a saved yes and hides the detail', () => {
    SHARING_FIELD_OPTIONS.photos.constant = 'no'
    const saved = {
      ...DEFAULT_SHARING,
      fields: { ...DEFAULT_SHARING.fields, photos: true },
    }
    expect(applySharingConstants(saved).fields.photos).toBe(false)
    expect(isSharingFieldVisible('photos')).toBe(false)
  })

  it('constant yes overrides default no and stays visible but locked', () => {
    SHARING_FIELD_OPTIONS.photos.constant = 'yes'
    expect(defaultSharingFields().photos).toBe(true)
    expect(isSharingFieldVisible('photos')).toBe(true)
    expect(isSharingFieldLocked('photos')).toBe(true)
  })

  it('runtime constant overrides compile time; null clears it', () => {
    SHARING_FIELD_OPTIONS.photos.constant = 'yes'
    setRuntimeSharingConstants({ photos: 'no' })
    expect(applySharingConstants(DEFAULT_SHARING).fields.photos).toBe(false)
    setRuntimeSharingConstants({ photos: null })
    expect(applySharingConstants(DEFAULT_SHARING).fields.photos).toBe(true)
  })

  it('without a constant the default seeds and the choice stands', () => {
    SHARING_FIELD_OPTIONS.photos.default = true
    expect(defaultSharingFields().photos).toBe(true)
    const chosen = {
      ...DEFAULT_SHARING,
      fields: { ...DEFAULT_SHARING.fields, photos: false },
    }
    expect(applySharingConstants(chosen).fields.photos).toBe(false)
  })
})
