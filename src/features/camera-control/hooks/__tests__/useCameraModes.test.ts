import { act, renderHook } from '@testing-library/react-native'
import { Platform } from 'react-native'
import { useCameraModes } from '@/src/features/camera-control/hooks/useCameraModes'
import { useSettingsStore } from '@/src/features/settings/hooks/useSettingsStore'
import { captureEvent, EVENTS } from '@/src/shared/analytics/analytics'

jest.mock('@/src/shared/analytics/analytics', () => ({
  ...jest.requireActual('@/src/shared/analytics/analytics'),
  captureEvent: jest.fn(),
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

    // Unknown: everything is offered.
    expect(result.current.modes).toContain('night')

    await act(() =>
      result.current.handleReady({
        nativeEvent: {
          availableFieldConditions: [...NO_NIGHT],
          fieldCondition: 'low_light',
          requestedFieldCondition: 'night',
        } as never,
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
})
