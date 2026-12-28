import { act, renderHook } from '@testing-library/react-native'
import { Platform } from 'react-native'
import { useCameraModes } from '@/src/features/camera-control/hooks/useCameraModes'
import { useSettingsStore } from '@/src/features/settings/hooks/useSettingsStore'
import { useCameraCapabilityStore } from '@/src/shared/hooks/useCameraCapabilityStore'
import { captureEvent, EVENTS } from '@/src/shared/analytics/analytics'

jest.mock('@/src/shared/analytics/analytics', () => ({
  ...jest.requireActual('@/src/shared/analytics/analytics'),
  captureEvent: jest.fn(),
}))

jest.mock('@/src/shared/config/constants', () => ({
  ...jest.requireActual('@/src/shared/config/constants'),
  CAMERA_FIELD_CONDITION: null,
}))

const NO_NIGHT = ['low_light', 'distant_motion', 'fine_detail'] as const
const ALL = [...NO_NIGHT, 'night'] as const

beforeEach(() => {
  jest.replaceProperty(Platform, 'OS', 'android')
  ;(captureEvent as jest.Mock).mockClear()
})

describe('useCameraModes', () => {
  it('keeps a stored Night choice through a ready event that omits it, then offers Night when the late event arrives', async () => {
    useSettingsStore.getState().updateSetting('camera_field_condition', 'night')
    const { result } = await renderHook(() => useCameraModes())

    // Unknown: Night is offered only because it is the chosen mode.
    expect(result.current.modes).toContain('night')

    await act(() =>
      result.current.handleReady({
        nativeEvent: {
          availableFieldConditions: [...NO_NIGHT],
          fieldCondition: 'low_light',
          requestedFieldCondition: 'night',
        },
      }),
    )
    expect(result.current.modes).not.toContain('night')
    expect(result.current.selected).toBe('low_light')
    expect(useSettingsStore.getState().settings.camera_field_condition).toBe(
      'night',
    )

    await act(() =>
      result.current.handleFieldConditions({
        nativeEvent: { availableFieldConditions: [...ALL] },
      }),
    )
    expect(result.current.modes).toContain('night')
    expect(result.current.selected).toBe('night')
  })

  it('persists a pick, reports it, and hands the view the condition', async () => {
    const onModeChange = jest.fn()
    const { result } = await renderHook(() => useCameraModes({ onModeChange }))

    await act(() => result.current.select('distant_motion'))

    expect(useSettingsStore.getState().settings.camera_field_condition).toBe(
      'distant_motion',
    )
    expect(result.current.fieldCondition).toBe('distant_motion')
    expect(onModeChange).toHaveBeenCalledTimes(1)
    expect(captureEvent).toHaveBeenCalledWith(EVENTS.CAMERA_MODE_SELECTED, {
      field_condition_selected: 'distant_motion',
      field_condition_previous: 'none',
    })

    // Picking what is already stored changes nothing, so no rebind.
    await act(() => result.current.select('distant_motion'))
    expect(onModeChange).toHaveBeenCalledTimes(1)
  })

  it('steps along the offered modes only, and Standard clears the condition', async () => {
    const { result } = await renderHook(() => useCameraModes())
    await act(() =>
      result.current.handleFieldConditions({
        nativeEvent: { availableFieldConditions: ['fine_detail'] },
      }),
    )

    await act(() => result.current.step(1))
    expect(result.current.selected).toBe('fine_detail')
    await act(() => result.current.step(1))
    expect(result.current.selected).toBe('fine_detail')
    await act(() => result.current.step(-1))
    expect(result.current.selected).toBeNull()
    expect(result.current.fieldCondition).toBeNull()
  })

  it('does not run field conditions on iOS', async () => {
    jest.replaceProperty(Platform, 'OS', 'ios')
    useSettingsStore.getState().updateSetting('camera_field_condition', 'night')
    const { result } = await renderHook(() => useCameraModes())

    expect(result.current.supported).toBe(false)
    expect(result.current.fieldCondition).toBeNull()
  })

  it('does nothing when the highlighted fallback chip is tapped, so a stored Night choice survives', async () => {
    useSettingsStore.getState().updateSetting('camera_field_condition', 'night')
    const onModeChange = jest.fn()
    const { result } = await renderHook(() => useCameraModes({ onModeChange }))
    await act(() =>
      result.current.handleReady({
        nativeEvent: {
          availableFieldConditions: [...NO_NIGHT],
          fieldCondition: 'low_light',
        },
      }),
    )
    expect(result.current.selected).toBe('low_light')

    await act(() => result.current.select('low_light'))

    expect(useSettingsStore.getState().settings.camera_field_condition).toBe(
      'night',
    )
    expect(onModeChange).not.toHaveBeenCalled()
    expect(captureEvent).not.toHaveBeenCalled()
  })

  it('ignores picks and swipes while disabled', async () => {
    const onModeChange = jest.fn()
    const { result } = await renderHook(() =>
      useCameraModes({ onModeChange, disabled: true }),
    )

    await act(() => result.current.select('low_light'))
    await act(() => result.current.step(1))

    expect(
      useSettingsStore.getState().settings.camera_field_condition,
    ).toBeUndefined()
    expect(onModeChange).not.toHaveBeenCalled()
  })

  it('goes back to the previous mode when the bind a pick caused fails, once', async () => {
    const onModeChange = jest.fn()
    useSettingsStore
      .getState()
      .updateSetting('camera_field_condition', 'low_light')
    const { result } = await renderHook(() => useCameraModes({ onModeChange }))

    await act(() => result.current.select('fine_detail'))
    expect(result.current.fieldCondition).toBe('fine_detail')

    await act(() => result.current.handleError())
    expect(result.current.fieldCondition).toBe('low_light')
    expect(onModeChange).toHaveBeenCalledTimes(2)

    // The revert fails too: nothing is pending, so it must not loop.
    await act(() => result.current.handleError())
    expect(onModeChange).toHaveBeenCalledTimes(2)
    expect(result.current.fieldCondition).toBe('low_light')
  })

  it('keeps a pick whose bind succeeded when a later error arrives', async () => {
    const { result } = await renderHook(() => useCameraModes())
    await act(() => result.current.select('fine_detail'))
    await act(() => result.current.handleReady({ nativeEvent: {} }))

    await act(() => result.current.handleError())

    expect(result.current.fieldCondition).toBe('fine_detail')
  })

  it('falls back to the build default until the user picks, and Standard is a pick', async () => {
    const constants = jest.requireMock('@/src/shared/config/constants')
    jest.replaceProperty(constants, 'CAMERA_FIELD_CONDITION', 'fine_detail')
    const { result } = await renderHook(() => useCameraModes())
    expect(result.current.fieldCondition).toBe('fine_detail')
    // The default is not saved as if the user chose it.
    expect(
      useSettingsStore.getState().settings.camera_field_condition,
    ).toBeUndefined()

    await act(() => result.current.select(null))

    expect(result.current.fieldCondition).toBeNull()
    expect(captureEvent).toHaveBeenCalledWith(EVENTS.CAMERA_MODE_SELECTED, {
      field_condition_selected: 'none',
      field_condition_previous: 'fine_detail',
    })
  })

  it('keeps the same modes array when a ready event lists the same conditions', async () => {
    const { result } = await renderHook(() => useCameraModes())
    const ready = {
      nativeEvent: { availableFieldConditions: [...NO_NIGHT] },
    }
    await act(() => result.current.handleReady(ready))
    const first = result.current.modes

    await act(() =>
      result.current.handleReady({
        nativeEvent: { availableFieldConditions: [...NO_NIGHT] },
      }),
    )

    expect(result.current.modes).toBe(first)
  })
})

/**
 * Catches: the camera naming the wrong file. Before a session reports, the
 * chosen mode's rule and the startup RAW check decide; once one reports, its
 * own output format wins and corrects the RAW check; a Night pick that ran as
 * Low light still shows what Low light saved.
 */
describe('useCameraModes file type', () => {
  it('follows the rule, then the session, and learns RAW support from it', async () => {
    useSettingsStore
      .getState()
      .updateSetting('camera_field_condition', 'low_light')
    useCameraCapabilityStore.getState().setRawJpegSupported(true)
    const { result } = await renderHook(() => useCameraModes())
    expect(result.current.fileType).toBe('raw_jpeg')

    // The live camera could not run RAW after all.
    await act(() =>
      result.current.handleReady({
        nativeEvent: { fieldCondition: 'low_light', outputFormat: 'jpeg' },
      }),
    )
    expect(result.current.fileType).toBe('jpeg')
    expect(useCameraCapabilityStore.getState().rawJpegSupported).toBe(false)

    // A pick waits for its rebind: the rule answers meanwhile.
    await act(() => result.current.select('distant_motion'))
    expect(result.current.fileType).toBe('jpeg')
  })

  it('shows what Low light saved when it ran for a Night pick', async () => {
    useSettingsStore.getState().updateSetting('camera_field_condition', 'night')
    const { result } = await renderHook(() => useCameraModes())

    await act(() =>
      result.current.handleReady({
        nativeEvent: {
          fieldCondition: 'low_light',
          requestedFieldCondition: 'night',
          outputFormat: 'raw_jpeg',
        },
      }),
    )
    expect(result.current.fileType).toBe('raw_jpeg')
  })

  it('follows the camera on iOS, which has no modes', async () => {
    jest.replaceProperty(Platform, 'OS', 'ios')
    const { result } = await renderHook(() => useCameraModes())
    expect(result.current.fileType).toBe('jpeg')

    await act(() =>
      result.current.handleReady({ nativeEvent: { outputFormat: 'raw_jpeg' } }),
    )
    expect(result.current.fileType).toBe('raw_jpeg')
    // Preferences reads this after the camera closes.
    expect(useCameraCapabilityStore.getState().rawJpegSupported).toBe(true)
  })
})
