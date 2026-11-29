/** Bundled UI copy; changes take effect with the next application bundle. */
export const settingsCopy = {
  appearance: 'Appearance',
  theme: 'Theme',
  themeSystem: 'System',
  themeLight: 'Light',
  themeDark: 'Dark',
  hapticFeedback: 'Haptic Feedback',

  communications: 'Communications',
  emailUpdates: 'Email Updates',
  yourEmailTemplate: 'Your email: {email}',
  photos: 'Photos',
  capturePriority: 'Capture Priority',
  capturePrioritySpeed: 'Speed',
  capturePriorityBalanced: 'Balanced',
  capturePriorityQuality: 'Quality',
  developer: 'Developer Mode',
  versionTemplate: 'Version {version}',
  dataPolicy: 'Data Policy',

  account: 'Account',
  deleteAccount: 'Delete Account',

  yourData: 'Your Data',
  deleteSightings: 'Delete My Sightings',
} as const

/** The Sighting deletion guard (#537). */
export const sightingDeletionCopy = {
  warningTitle: 'Delete your Sightings?',
  warningBody:
    'All your Sightings and their photos will be deleted from the research database. Your account stays. Photos saved on this device stay, and so does a draft that is not sent.',
  pastUseBody:
    'Deletion stops further use of the data it erases. It does not recall data already exported, analyzed or used to train models.',
  confirm: 'Delete My Sightings',
  passwordTitle: 'Confirm your password',
  deletingTitle: 'Deleting your Sightings',
  deletedTitle: 'Sightings deleted',
  deletedMessage: 'Your Sightings have been deleted.',
  failedTitle: 'Could not delete Sightings',
  wrongPasswordMessage: 'That password is not correct.',
  recentSignInMessage: 'Sign in again, then delete your Sightings.',
  sendRunningMessage:
    'A Sighting is being sent. Try again after it has finished.',
  unconfirmedMessage:
    'We could not confirm the deletion. Your Sightings list will refresh from the server.',
} as const

/** The account deletion guard (#433). */
export const accountDeletionCopy = {
  warningTitle: 'Delete your account?',
  warningBody:
    'Your account, email updates and analytics data will be deleted. Your Sightings stay in the research database unless you delete them too.',
  pastUseBody:
    'Deletion stops further use of the data it erases. It does not recall data already exported, analyzed or used to train models.',
  alsoDeleteSightings: 'Also delete my Sightings',
  confirm: 'Delete Account',
  sightingsTitle: 'Delete your Sightings too?',
  sightingsBody:
    'Your Sightings and their photos will be deleted from the research database. Photos saved on this device stay.',
  sightingsConfirm: 'Delete Sightings and Account',
  passwordTitle: 'Confirm your password',
  deletingTitle: 'Deleting your account',
  deletedTitle: 'Account deleted',
  deletedMessage: 'Your account has been deleted.',
  failedTitle: 'Could not delete account',
  wrongPasswordMessage: 'That password is not correct.',
  recentSignInMessage: 'Sign in again, then delete your account.',
  unconfirmedMessage:
    'We could not confirm the deletion. FeralSpotter will check again the next time it opens.',
  cleanupPendingMessage:
    'Your account was deleted. Some of its data is still on this device, and FeralSpotter will keep removing it.',
} as const
