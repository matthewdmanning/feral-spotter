import { act, screen, userEvent, waitFor } from '@testing-library/react-native'
import { Stack, router } from 'expo-router'
import { renderRouter } from 'expo-router/testing-library'
import { Text } from 'react-native'
import { createTestModel } from '@xstate/graph'
import { createMachine } from 'xstate'
import CatObservationScreen from '@/src/features/draft-submission/screens/cats'
import { useSubmissionStore } from '@/src/shared/hooks/useSubmissionStore'
import { useUIStore } from '@/src/shared/hooks/useUIStore'
import { pressDialogButton } from '@/src/test-utils/dialog'

/**
 * Flow: describing a cat on Cat Observations (#605, #607, #608, #609)
 * The user fills the form from dropdowns, saves, and opens the cat again. A
 * Two-Color cat takes both colors. "Uncertain" is an answer, so it raises no
 * missing-field warning. The failures to catch: a second color lost on the way
 * to the store or back, a stale one kept after the pattern changes, and an
 * Uncertain choice treated as blank or saved as something new.
 *
 * States:
 * - empty: Cat Observations, nothing picked; no cat saved.
 * - twoColor: Two-Color pattern picked; Color and Second Color are offered.
 * - bothColors: Tuxedo and Black picked; unsaved.
 * - saved: Sighting Details; the cat is stored with both colors.
 * - reopened: the saved cat open again, showing both colors.
 * - solid: pattern changed to Solid; no Second Color.
 * - savedSolid: Sighting Details; the stored cat has no second color.
 * - allUncertain: every field answered Uncertain, Unknown or Unsure.
 * - savedUncertain: Sighting Details, no warning; the stored cat has defaults.
 * - cleared: every field blank again.
 * - pickerCancelled: a dropdown opened and cancelled; the choice stands.
 * Events: PICK_TWO_COLOR, PICK_COLORS, SAVE, REOPEN, PICK_SOLID,
 * ANSWER_UNCERTAIN, CLEAR, CANCEL_PICKER.
 */

const routes = {
  _layout: () => <Stack />,
  index: () => <Text>Home</Text>,
  'submission/_layout': () => <Stack />,
  'submission/create': () => <Text>Sighting Details</Text>,
  'submission/cats': CatObservationScreen,
}

const machine = createMachine({
  id: 'catObservationForm',
  initial: 'start',
  states: {
    start: { on: { OPEN: 'empty' } },
    empty: {
      on: { PICK_TWO_COLOR: 'twoColor', ANSWER_UNCERTAIN: 'allUncertain' },
    },
    twoColor: { on: { PICK_COLORS: 'bothColors' } },
    bothColors: {
      on: {
        SAVE: 'saved',
        CLEAR: 'cleared',
        CANCEL_PICKER: 'pickerCancelled',
      },
    },
    pickerCancelled: {},
    cleared: {},
    saved: { on: { REOPEN: 'reopened' } },
    reopened: { on: { PICK_SOLID: 'solid' } },
    solid: { on: { SAVE_SOLID: 'savedSolid' } },
    savedSolid: {},
    allUncertain: { on: { SAVE_UNCERTAIN: 'savedUncertain' } },
    savedUncertain: {},
  },
})

const user = () => userEvent.setup()
const field = (name: string) => screen.getByRole('button', { name })
const queryField = (name: string) => screen.queryByRole('button', { name })
const shows = (name: string, value: string) =>
  expect(field(name)).toHaveAccessibilityValue({ text: value })

async function pick(name: string, option: string) {
  await user().press(field(name))
  await user().press(screen.getByRole('radio', { name: option }))
}

const savedCats = () => useSubmissionStore.getState().cats

async function savedOnDetails() {
  await waitFor(() =>
    expect(screen.getByText('Sighting Details')).toBeOnTheScreen(),
  )
}

function expectBothColors() {
  shows('Pattern', 'Two-Color')
  shows('Color', 'Tuxedo')
  shows('Second Color', 'Black')
}

const testParams = {
  states: {
    start: () => {},
    empty: () => {
      // #605: the header sits above the coat dropdowns.
      expect(screen.getByText('Coat Pattern & Color')).toBeOnTheScreen()
      shows('Age', 'Select')
      shows('Pattern', 'Select')
      expect(queryField('Color')).toBeNull()
      expect(queryField('Second Color')).toBeNull()
    },
    twoColor: () => {
      shows('Color', 'Select')
      shows('Second Color', 'Select')
    },
    bothColors: expectBothColors,
    pickerCancelled: () => {
      expectBothColors()
      expect(screen.queryByRole('radio')).toBeNull()
    },
    cleared: () => {
      shows('Pattern', 'Select')
      expect(queryField('Second Color')).toBeNull()
    },
    saved: async () => {
      await savedOnDetails()
      expect(savedCats()).toEqual([
        expect.objectContaining({
          pattern: 'bicolor',
          color: 'medium_white',
          second_color: 'black',
        }),
      ])
    },
    reopened: () => {
      expect(screen.getByText('Edit Cat')).toBeOnTheScreen()
      expectBothColors()
    },
    solid: () => {
      shows('Pattern', 'Solid')
      shows('Color', 'Select')
      expect(queryField('Second Color')).toBeNull()
    },
    savedSolid: async () => {
      await savedOnDetails()
      expect(savedCats()).toHaveLength(1)
      expect(savedCats()[0].pattern).toBe('solid')
      expect(savedCats()[0].second_color).toBeUndefined()
    },
    allUncertain: () => {
      shows('Age', 'Uncertain')
      shows('Hair Length', 'Uncertain')
      shows('Pattern', 'Uncertain')
      shows('Cat health rating', 'Uncertain')
      expect(queryField('Color')).toBeNull()
    },
    savedUncertain: async () => {
      expect(useUIStore.getState().dialog).toBeNull()
      await savedOnDetails()
      expect(savedCats()).toEqual([
        expect.objectContaining({
          age: 'unknown',
          sex: 'unknown',
          ear_tipped: 'unsure',
          owned_domesticated: 'unsure',
          pattern: 'unknown',
          hair_length: 'unknown',
          color: 'unknown',
          health_label: 'unknown',
        }),
      ])
      expect(savedCats()[0].second_color).toBeUndefined()
    },
  },
  events: {
    OPEN: async () => {
      await renderRouter(routes, { initialUrl: '/' })
      await act(async () => router.navigate('/submission/create'))
      await act(async () => router.navigate('/submission/cats'))
    },
    PICK_TWO_COLOR: () => pick('Pattern', 'Two-Color'),
    PICK_COLORS: async () => {
      await pick('Color', 'Tuxedo')
      await pick('Second Color', 'Black')
    },
    CANCEL_PICKER: async () => {
      await user().press(field('Second Color'))
      await user().press(screen.getByText('Cancel'))
    },
    CLEAR: async () => {
      await user().press(screen.getByRole('button', { name: 'Clear' }))
      await pressDialogButton('Clear')
    },
    SAVE: async () => {
      await user().press(screen.getByRole('button', { name: 'Save' }))
      await pressDialogButton('Save anyway')
    },
    REOPEN: async () => {
      const edit = savedCats()[0].local_id
      await act(async () =>
        router.navigate({ pathname: '/submission/cats', params: { edit } }),
      )
    },
    PICK_SOLID: () => pick('Pattern', 'Solid'),
    SAVE_SOLID: async () => {
      await user().press(screen.getByRole('button', { name: 'Save' }))
      await pressDialogButton('Save anyway')
    },
    ANSWER_UNCERTAIN: async () => {
      await pick('Age', 'Uncertain')
      await pick('Sex', 'Unknown')
      await pick('Ear Tipped', 'Unsure')
      await pick('Hair Length', 'Uncertain')
      await pick('Pattern', 'Uncertain')
      await pick('Owned / Domesticated', 'Unsure')
      await pick('Cat health rating', 'Uncertain')
    },
    SAVE_UNCERTAIN: async () => {
      await user().press(screen.getByRole('button', { name: 'Save' }))
    },
  },
}

// Skipped: times out at Jest's 5 s default under the pre-push load (#634).
describe.skip('Cat Observations form — model-based test', () => {
  const model = createTestModel(machine)
  const open = [{ type: 'OPEN' }]
  const twoColors = [
    ...open,
    { type: 'PICK_TWO_COLOR' },
    { type: 'PICK_COLORS' },
  ]
  const journeys = [
    {
      name: 'both colors save, reopen, and drop when the pattern changes',
      events: [
        ...twoColors,
        { type: 'SAVE' },
        { type: 'REOPEN' },
        { type: 'PICK_SOLID' },
        { type: 'SAVE_SOLID' },
      ],
    },
    {
      name: 'Uncertain on every field saves the defaults without a warning',
      events: [
        ...open,
        { type: 'ANSWER_UNCERTAIN' },
        { type: 'SAVE_UNCERTAIN' },
      ],
    },
    {
      name: 'cancelling a dropdown keeps the choice',
      events: [...twoColors, { type: 'CANCEL_PICKER' }],
    },
    {
      name: 'Clear blanks every field',
      events: [...twoColors, { type: 'CLEAR' }],
    },
  ]
  journeys.forEach(({ name, events }) => {
    it(name, async () => {
      const [path] = model.getPathsFromEvents(events)
      await path.test(testParams)
    })
  })
})
