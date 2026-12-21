/** Bundled UI copy; changes take effect with the next application bundle. */
export const settingsCopy = {
  appearance: 'Look and Feel',
  theme: 'Theme',
  themeSystem: 'System',
  themeLight: 'Light',
  themeDark: 'Dark',
  hapticFeedback: 'Haptic Feedback',
  themeSummary: {
    system: 'System theme',
    light: 'Light theme',
    dark: 'Dark theme',
  },
  analyticsOnSummary: 'Usage Analytics on',
  analyticsOffSummary: 'Usage Analytics off',

  communications: 'Communications',
  emailUpdates: 'Email Updates',
  subscribe: 'Subscribe',
  verificationSentTemplate: 'Verification sent to {email}',
  useDifferentEmail: 'Use a Different Email',
  photos: 'Photos',
  keepPhotosOnDevice: 'Keep on Device',
  improvedIphoneCapture: 'Improved iPhone Capture',
  subjectMetering: 'Subject Metering',
  cameraPerformanceChecks: 'Performance Checks',
  capturePriority: 'Capture Priority',
  capturePrioritySpeed: 'Speed',
  capturePriorityBalanced: 'Balanced',
  capturePriorityQuality: 'Quality',
  experimentalCamera: 'Experimental Camera',
  versionFooterTemplate: '{app} version {version}',
  dataPolicy: 'Data Policy',
  privacyPolicy: 'Privacy Policy',
  policyOpenFailedTitle: 'Could not open the policy',
  policyOpenFailedMessage: 'Check your connection and try again.',
  usageAnalytics: 'Usage Analytics',

  deleteAccount: 'Delete My Account',

  signIn: 'Sign-In',
  signedInWithEmail: 'Signed in with email',
  signedInWithTemplate: 'Signed in with {provider}',
  resetPassword: 'Reset Password',
  switchToEmail: 'Switch to Email Sign-In',
  finishSwitch: 'Finish Switch',

  yourData: 'Your Data',
  downloadMyData: 'Download My Data',
  deleteMyData: 'Delete My Data',
} as const

/** Download My Data: a short-lived link to a JSON copy (ADR-0011). */
export const userDataExportCopy = {
  failedTitle: 'Could not download data',
  failedMessage: 'Nothing was downloaded. Try again when you are online.',
} as const

/** The Delete My Data guard (#537). */
export const userDataDeletionCopy = {
  warningTitle: 'Delete your data?',
  warningBody:
    'All your Sightings and their photos will be deleted: those sent, those being sent, and your current draft. The analytics data collected about you will be deleted too. Your account, email updates choice and organization memberships stay, and so do photos saved on this device. If analytics is on, new analytics data is collected after the deletion.',
  pastUseBody:
    'Deletion stops further use of the data it erases. It does not recall data already exported, analyzed or used to train models.',
  confirm: 'Delete My Data',
  passwordTitle: 'Confirm your password',
  deletingTitle: 'Deleting your data',
  deletedTitle: 'Data deleted',
  deletedMessage: 'Your Sightings and analytics data have been deleted.',
  cleanupPendingMessage:
    'Your data was deleted from our servers. Some of it is still on this device. Try Delete My Data again after any sending has finished.',
  failedTitle: 'Could not delete data',
  wrongPasswordMessage: 'That password is not correct.',
  recentSignInMessage: 'Sign in again, then delete your data.',
  sendRunningMessage:
    'A Sighting is being sent. Try again after it has finished.',
  unconfirmedMessage:
    'We could not confirm the deletion. Try Delete My Data again.',
} as const

/** The account deletion guard (#433). */
export const accountDeletionCopy = {
  warningTitle: 'Delete your account?',
  warningBody:
    'Your account, email updates and analytics data will be deleted. Your Sightings stay in the research database unless you delete them too.',
  pastUseBody:
    'Deletion stops further use of the data it erases. It does not recall data already exported, analyzed or used to train models.',
  alsoDeleteSightings: 'Also delete my Sightings',
  confirm: 'Delete My Account',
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
