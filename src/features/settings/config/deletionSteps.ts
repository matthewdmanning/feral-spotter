/**
 * features/settings/config/deletionSteps.ts
 * The steps of the two deletion guards. Defined here, below the workflows,
 * so the Settings dialogs and the workflow hooks share one definition.
 */

/** Account deletion (#433): a second warning only when Sightings go too. */
export type AccountDeletionStep =
  'closed' | 'warning' | 'sightingsWarning' | 'password' | 'deleting'

/** Delete My Data (#537). */
export type UserDataDeletionStep =
  'closed' | 'warning' | 'password' | 'deleting'
