import {
  sharingFieldLabels,
  sharingFieldShareLabels,
} from '@/src/shared/config/sharingFieldCopy'

/** One runtime ceiling for all app-owned text; OS-owned UI keeps its own policy. */
export const MAX_FONT_SIZE_MULTIPLIER = 2

/** Replace named slots once; inserted account/catalog data is never reinterpreted. */
export function formatCopy(
  template: string,
  values: Readonly<Record<string, string | number>>,
): string {
  return template.replace(/\{(\w+)\}/g, (slot, name: string) =>
    Object.prototype.hasOwnProperty.call(values, name)
      ? String(values[name])
      : slot,
  )
}

/** One-or-many copy: `other` takes a `{count}` slot. */
export interface CountCopy {
  one: string
  other: string
}

/** Pick the count form and fill its slots; `count` is always available. */
export function formatCount(
  forms: CountCopy,
  count: number,
  values: Readonly<Record<string, string | number>> = {},
): string {
  return formatCopy(count === 1 ? forms.one : forms.other, {
    ...values,
    count,
  })
}

/** Shared route titles and gate labels; route/schema keys stay in the routers. */
export const navigationCopy = {
  home: 'Home',
  settings: 'Settings',
  organizations: 'Organizations',
  organizationSharing: 'Organization Sharing',
  settingsAccount: 'Account',
  settingsPrivacy: 'Privacy and Data',
  settingsPreferences: 'Preferences',
  sighting: 'Sighting',
  sightings: 'Sightings',
  createAccount: 'Create account',
  consent: 'Before You Start',
  agreement: 'Data Usage Agreement',
  sightingDetails: 'Sighting Details',
  catObservations: 'Cat Observations',
  submitSighting: 'Submit Sighting',
  locateCat: 'Locate Cat',
  pickLocation: 'Pick Location',
  openSystemSettings: 'Open Settings',
  preparingSighting: 'Preparing Your Sighting',
  goHome: 'Go Home',
  restoreFailed: 'Could Not Restore Your Sighting',
  restartToRetry: 'Restart the app to try again.',
  continueSighting: 'Continue Sighting',
  newSighting: 'New Sighting',
  takePhotos: 'Take Photos',
  uploadPhotos: 'Upload Photos',
} as const

/** Bundled UI copy: changes ship with the next app bundle. User data stays separate. */
// Sightings tab copy owner.
export const historyCopy = {
  readFailed: 'Your sightings could not be loaded.',
  retry: 'Retry',
  loading: 'Loading sightings',
  title: 'Sightings',
  total: '{count} total',
  emptyTitle: 'No sightings yet',
  emptyBody: 'Draft and submitted sightings appear here as you create them',
  notFoundTitle: 'Sighting not found',
  notFoundBody: 'It is no longer saved on this device.',
  catsRecorded: 'Cats Recorded',
  noCats: 'No cats recorded.',
  catProfile: 'Profile Pic of cat {number}',
  spotSightings: 'Sightings at this spot',
  photoCount: { one: '1 photo', other: '{count} photos' },
  /** A submitted Sighting still in the upload queue (#581). */
  upload: {
    progress: '{uploaded} of {total} photos uploaded',
    retry: 'Upload will retry',
  },
  card: 'Sighting, {status}, {when}',
  resumeHint: 'Continues this sighting',
  openHint: 'Opens the Sighting’s details',
  map: {
    one: 'Map of 1 sighting spot',
    other: 'Map of {count} sighting spots',
  },
  /** Display words for each stored status (CacheStatus). */
  statuses: {
    'In Progress': 'In Progress',
    Submitted: 'Submitted',
    Sending: 'Sending',
    Failed: 'Failed',
  },
  /** Sighting detail rows: answers, never the controls that set them. */
  detail: {
    timeFrom: 'Time from',
    location: 'Location',
    locationFrom: 'Location from',
    gpsAccuracy: 'GPS accuracy',
    accuracyValue: '±{meters} m',
    injuredCat: 'Injured cat',
    yes: 'Yes',
    photos: 'Photos',
    cats: 'Cats',
    notRecorded: 'Not recorded',
    coordinates: '{latitude}, {longitude}',
    locationSources: {
      device: 'Phone GPS',
      pin: 'Picked on map',
      address: 'Address entered',
    },
    timeSources: {
      device: 'Time of submission',
      manual: 'Entered by you',
      metadata: 'Photo timestamp',
    },
  },
} as const

export const commonCopy = {
  /** A Sighting's or spot's cat count (shared/utils/catCountLabel). */
  noCatsCount: 'No cats',
  catsCount: { one: '1 cat', other: '{count} cats' },
  cancel: 'Cancel',
  ok: 'OK',
  notNow: 'Not now',
  error: 'Error',
  brand: 'FeralSpotter',
  notAvailable: 'not available',
  notConfigured: 'not configured',
  confirm: 'Confirm',
  save: 'Save',
  remove: 'Remove',
  reset: 'Reset',
  finish: 'Finish',
  edit: 'Edit',
  delete: 'Delete',
  clear: 'Clear',
  /** A dropdown with nothing picked. */
  select: 'Select',
  skip: 'Skip',
  back: 'Back',
  exit: 'Exit',
  goBack: 'Go Back',
  previous: 'Previous',
  labelledValue: '{label}: {value}',
  labelledChoice: '{label} — {value}',
  somethingWentWrong: 'Something went wrong',
  unknownTime: 'Unknown time',
  catProfilePicture: 'Profile picture of the cat',
} as const

// App-wide error screen (ErrorBoundary) copy owner.
export const errorCopy = {
  title: 'Something went wrong',
  subtitle: 'An unexpected error occurred. Please try again.',
  details: 'Error Details:',
  tryAgain: 'Try Again',
} as const

// Annotate tutorial copy owner; annotate/config/tutorial.ts orders the steps.
export const tutorialCopy = {
  welcome: {
    title: 'Quick annotation walkthrough',
    body: 'Annotations teach the system what a cat looks like. This takes about a minute.',
    primaryLabel: 'Start',
  },
  frame: {
    title: 'Frame the cat',
    body: 'Drag and pinch the photo until the cat sits in the box.',
    primaryLabel: 'Next',
  },
  adjust: {
    title: 'Tighten it up',
    body: 'Drag an edge handle to fit the box to the cat.',
    primaryLabel: 'Next',
  },
  confirm: {
    title: 'Confirm the box',
    body: 'Press and hold the center dot. Then tap Done With This Cat to add details.',
    primaryLabel: 'Next',
  },
  done: {
    title: "That's it",
    body: 'Annotations save automatically with your sighting.',
    primaryLabel: 'Finish',
  },
} as const

export const emailOptInCopy = {
  footnote: 'Updates go to {email}.',
} as const

// Annotate copy owner.
export const annotateCopy = {
  counter: '{current} / {total}',
  removePhoto: 'Remove photo',
  removeTitle: 'Remove photo from Sighting?',
  removeMessage: 'This cannot be undone.',
  removeDontAsk: 'Remove, don’t ask again',
  firstPhoto: 'You are on the first photo of {count}.',
  previous: '← Previous',
  notInPhoto: 'Not in Photo',
  notInPhotoAccessibility: 'Not in this photo',
  doneWithCat: 'Done With This Cat',
  photo: 'Cat observation photo',
  crop: 'Cropped photo of the cat being described',
  expandCrop: 'Expand cat photo preview',
  collapseCrop: 'Collapse cat photo preview',
  growBox: 'Grow box',
  shrinkBox: 'Shrink box',
  resizeLeft: 'Resize box width, left edge',
  resizeRight: 'Resize box width, right edge',
  resizeTop: 'Resize box height, top edge',
  resizeBottom: 'Resize box height, bottom edge',
} as const

// Camera copy owner.
export const cameraCopy = {
  /** The file a capture saves (features/settings/config/savedFileType). */
  fileType: 'File Type',
  fileTypes: { jpeg: 'JPEG', raw_jpeg: 'RAW + JPEG' },
  savesFileType: 'Saves {type}',
  permissionTitle: 'Camera Access Required',
  permissionBody:
    'FeralSpotter needs camera access to capture cat observations.',
  // Apple HIG: a pre-prompt's one button says Continue, not Allow.
  continueToAccess: 'Continue',
  permissionBlockedBody:
    'Camera access is off. Turn it on in Settings to take photos.',
  noCamera: 'No Camera Found',
  cameraError: 'Camera problem. Close the camera and open it again.',
  unavailableTitle: 'Camera Unavailable',
  unavailableBody:
    'This sighting uses library photos. Finish or reset it on Home to take photos.',
  close: 'Close camera',
  done: 'Done ({count})',
  flash: { off: 'Flash off', on: 'Flash on', auto: 'Flash auto' },
  flashAutoBadge: 'A',
  switchCamera: 'Switch camera',
  captureMode: 'Capture',
  captureModeAccessibility: 'Capture mode',
  modes: { single: 'Single', burst: 'Burst' },
  capturePhoto: 'Capture photo',
  // The mode strip above the shutter. Standard is no field condition.
  modeStrip: 'Camera mode',
  modeOption: '{mode} mode',
  fieldModes: {
    standard: 'Standard',
    low_light: 'Low light',
    distant_motion: 'Motion',
    fine_detail: 'Detail',
    night: 'Night',
  },
  startBurst: 'Start burst',
  stopBurst: 'Stop burst',
  discardPhoto: 'Discard photo',
  photoOf: 'Photo {number} of {count}',
} as const

// Photo Library copy owner.
export const libraryCopy = {
  accessTitle: 'Photo library access needed',
  accessMessage:
    'Choose from Library needs access to your photos. Enable it in Settings, then try again.',
  openFailedTitle: 'Could not open your photos',
  openFailedMessage: 'Try again.',
  skippedTitle: 'Some photos were skipped',
  skippedMessage: 'Only JPEG, PNG and HEIC photos can be added.',
} as const

// Device-permission gate copy owner; consent disclosures stay in
// permissions/copy/.
export const permissionCopy = {
  saveFailedMessage: 'Could not save your choice. Please try again.',
  emailSyncFailedTitle: 'Could not update Email Updates',
  emailSyncFailedMessage:
    'Your choice is saved. The app will send it again when it can.',
  locationDeniedTitle: 'Location permission is off',
  deviceLocationOffTitle: 'Device location is off',
  locationOffMessage: 'Turn it on to record where you saw the cat.',
} as const

// No-photos prompt copy owner (#503): shown instead of an empty Annotate.
export const noPhotosCopy = {
  title: 'No Photos to Annotate',
  message: 'Get more photos, or describe a cat without boxing it.',
  takePhotos: 'Take Photos',
  uploadPhotos: 'Upload Photos',
  justDescribe: 'Just Describe',
  backToCatList: 'Back to Cat List',
  cancelSighting: 'Cancel Sighting',
} as const

// Auth copy owner.
export const authCopy = {
  signInSubtitle: 'Sign in to start submitting cat observations.',
  signIn: 'Sign in',
  createOne: 'Create one',
  noAccount: 'No account? ',
  divider: 'or',
  name: 'Name',
  email: 'Email',
  password: 'Password',
  confirmPassword: 'Confirm password',
  missingDetailsTitle: 'Missing details',
  missingDetailsMessage: 'Enter your email and password.',
  signInFailedTitle: 'Sign-in failed',
  emailSignInFailedMessage: 'Check your email and password, then try again.',
  providerSignInFailedMessage:
    'Something went wrong signing in. Please try again.',
  providerGoogle: 'Continue with Google',
  providerApple: 'Continue with Apple',
  providerFacebook: 'Continue with Facebook',
  providerNameGoogle: 'Google',
  providerNameApple: 'Apple',
  providerNameFacebook: 'Facebook',
  comingSoonTemplate: '{provider} (coming soon)',
  registrationTitle: 'Create your account',
  registrationSubtitle: 'Sign up with an email and password.',
  registrationFailedTitle: 'Registration failed',
  registrationFailedMessage:
    'Could not create the account. Try a different email.',
  addEmail: 'Add Email',
  sendVerificationLink: 'Send verification link',
  checkYourEmailTitle: 'Check your email',
  resetPasswordConfirmTitle: 'Reset your password?',
  resetPasswordConfirmBodyTemplate: 'We will send a reset link to {email}.',
  resetPasswordSend: 'Send Reset Email',
  resetPasswordSentMessage:
    'Follow the link in the email to choose a new password.',
  resetPasswordFailedTitle: 'Could not send the reset email',
  // A forgotten password would block a deletion's identity step.
  forgotPasswordReset: 'Forgot your password? Email me a reset link',
  verifyEmailTitle: 'Verify your email',
  verifyEmailBeforeSubmitting:
    'Verify your email address to submit a Sighting.',
  verificationSentMessage:
    'Follow the link in your email, then try submitting again.',
  verificationSendFailedTitle: 'Could not send verification email',
  emailChangeSentMessage:
    'We sent a link to {email}. Your email changes once you follow it.',
  validEmailMessage: 'Enter a valid email address.',
  changeEmailFailedTitle: 'Could not change email',
  recentSignInRequiredMessage: 'Updating your email requires a recent sign-in.',
  retryMessage: 'Something went wrong. Please try again.',

  // #400 provider switch
  switchNoEmailTitle: 'Email needed',
  switchNoEmailMessage:
    'This account has no email address, so it cannot sign in with email. Add your email in Communications first.',
  switchUnverifiedTitle: 'Verify your email first',
  switchUnverifiedMessage:
    'Your email address is not verified yet. We can send you a verification email; follow its link, then switch again. An Apple private relay address needs to be verified too.',
  switchSendVerification: 'Send Verification Email',
  switchVerifySentMessageTemplate:
    'We sent a verification link to {email}. Follow it, then switch again.',
  switchVerifyFailedTitle: 'Could not send the verification email',
  switchExplainTitle: 'Switch to email sign-in?',
  switchExplainBodyTemplate:
    '{provider} will be disconnected from this account. You will then sign in with your email.',
  switchSetPassword: 'Set a Password',
  switchPasswordTitle: 'Set a password',
  switchPasswordConfirm: 'Switch to Email',
  switchWorkingTitle: 'Switching to email sign-in',
  switchFinishTitle: 'Finish switch?',
  switchFinishBodyTemplate:
    'Your password is ready. {provider} will be disconnected from this account.',
  switchFinish: 'Finish Switch',
  switchDoneTitle: 'You now sign in with email',
  switchDoneMessageTemplate: '{provider} is disconnected from this account.',
  switchFailedTitle: 'Could not switch',
  switchNoFallbackMessage:
    'No password is set up yet, so {provider} stays connected.',
  switchRefusedMessage: 'The switch was refused. {provider} stays connected.',
  switchUnconfirmedMessage:
    'We could not confirm the switch. Your account will refresh to show how you sign in.',
  switchAddedKeptMessage:
    'Your password was added. Finish the switch from Settings.',

  // Account name step: any signed-in account without a profile name
  accountNameTitle: 'What is your name?',
  accountNameContinue: 'Continue',
  accountNameFailedTitle: 'Could not save your name',
} as const

// Validation copy owner.
export const validationCopy = {
  missingCatObservation: 'At least one cat observation is required.',
  missingPhoto: 'At least one photo is required.',
  missingNameTitle: 'Missing name',
  missingNameMessage: 'Enter the name organization members will see.',
  missingEmailTitle: 'Missing email',
  missingEmailMessage: 'Enter an email address.',
  weakPasswordTitle: 'Weak password',
  minimumPasswordLengthMessage: 'Use at least {minimumLength} characters.',
  passwordsDoNotMatchTitle: 'Passwords do not match',
  passwordsDoNotMatchMessage: 'Re-enter the same password in both fields.',
} as const

// Organization copy owner.
export const organizationCopy = {
  loading: 'Loading organizations…',
  errors: {
    invalid: 'Check your invite code or sharing choices and try again.',
    sessionExpired: 'Your session has expired. Sign in again to continue.',
    accessLost:
      'You no longer have access. Refresh your memberships to check their status.',
    unavailable: 'The invite, organization, or shared sighting is unavailable.',
    changed:
      'Choices changed. Refresh and review again, or resume the pending leave operation.',
    timedOut:
      'The request timed out. A change may still complete; refresh before retrying.',
    limit:
      'The service limit was reached. Retry later, or leave without retaining shares.',
    serviceUnavailable:
      'The organization service is temporarily unavailable. Please retry.',
    connection: 'Unable to connect. Check your connection and retry.',
    unexpected: 'Unable to complete this request. Please retry.',
  },
  pinInteractions: {
    comments: 'Comments',
    loadingComments: 'Loading comments…',
    loadingReactions: 'Loading reactions…',
    updatingReaction: 'Updating reaction…',
    noComments: 'No comments yet.',
    you: 'You',
    formerMember: 'Former member',
    delete: 'Delete',
    deleting: 'Deleting…',
    deleteOwnComment: 'Delete your comment',
    loadMore: 'Load more comments',
    retryComments: 'Retry comments',
    retryReactions: 'Retry reactions',
    addComment: 'Add a comment',
    postComment: 'Post comment',
    posted: 'Posted',
    commentLimit:
      'You reached the comment limit. Delete old comments to post more.',
    reaction: '{label}, {count}',
    reactionFace: '{emoji} {count}',
  },
  membership: {
    title: 'Organizations',
    signIn: 'Sign in to join an organization.',
    offline: 'Connect to manage memberships.',
    loading: 'Loading memberships…',
    refresh: 'Refresh memberships',
    join: 'Join an organization',
    disclosure:
      'Members see your account name. Joining does not share sightings or contact details.',
    nameRequired: 'Your account needs a name to join an organization.',
    inviteCode: 'Invite code',
    request: 'Request membership',
    empty: 'No memberships or pending requests.',
    statuses: {
      pending: 'Pending approval',
      active: 'Active member',
      rejected: 'Request declined',
      removed: 'Membership removed',
      left: 'Membership ended',
    },
    leavingIncomplete: 'Leaving incomplete',
    resumeLeaving: 'Resume leaving',
    members: 'Members',
    cancelLeaving: 'Cancel leaving',
    cancelRequest: 'Cancel request',
    leave: 'Leave organization',
    memberCount: { one: '1 member', other: '{count} members' },
    locationNear: 'Near {latitude}, {longitude}',
    arrange: 'Arrange',
    saveOrder: 'Save',
    move: 'Move {name}',
  },
  leave: {
    disclosure:
      'Leaving unshares all your sightings unless you retain sharing. Copies already received cannot be recalled.',
    keep: 'Keep sharing my existing sightings',
    retainedDisclosure:
      'Retained shares include cat count and approximate area. Future sightings are not shared automatically.',
    anonymousDisclosure: 'Anonymous shares exclude your name, email and phone.',
    contactDisclosure:
      'Selected contact details are shared with the organization. Member views exclude contact information.',
    review: 'Review retained sharing',
    reviewSummary:
      '{count} existing sightings retain these sharing permissions.',
    reviewFailed:
      'Current shares are unavailable. Retry or leave and unshare all sightings.',
    incomplete:
      'Leaving is incomplete. Refresh memberships to check its status.',
    confirmKeep: 'Confirm sharing and leave',
    confirmRevoke: 'Leave and unshare all my sightings',
  },
  overview: {
    title: 'Organization',
    privacy: 'Privacy settings',
    closePrivacy: 'Close privacy settings',
    privacyDescription: 'Members see your account name.',
    open: 'View {name}',
    signIn: 'Sign in to view your organization.',
    offline: 'Connect to load your organization.',
    unavailable: 'This organization is not in your memberships.',
    loading: 'Loading organization…',
    refresh: 'Refresh organization',
    sharedSightings: 'Shared Sightings',
  },
  sharedSightings: {
    title: 'Shared Sightings',
    mapNotice:
      'Shaded areas show approximate locations. Pins show precise locations shared by the observer.',
    mapLabel: 'Shared Sightings map. Shaded areas are approximate locations.',
    signIn: 'Sign in to view shared sightings.',
    unavailable: 'Organization sharing is currently unavailable.',
    loading: 'Loading shared sightings…',
    offline: 'Connect to view shared sightings.',
    refresh: 'Refresh shared sightings',
    empty: 'No shared sightings.',
    emptyPage: 'No shared sightings on this page. Load more to continue.',
    loadMore: 'Load more sightings',
    item: 'Sighting {number}: {cats} · {location}',
    preciseLocation: 'Precise location',
    approximateArea: 'Approximate area',
    preciseValue: '{latitude}, {longitude}',
    areaValue:
      'Approximate area: {south} to {north} latitude, {west} to {east} longitude',
    cat: 'Cat {number}',
    photo: 'Shared cat photo {number}',
    loadingPhoto: 'Loading photo…',
    retryPhoto: 'Retry photo',
  },
  members: {
    title: 'Members',
    notice: 'Only display names are shared in this list.',
    signIn: 'Sign in to view members.',
    offline: 'Connect to view members.',
    loading: 'Loading members…',
    refresh: 'Refresh members',
    empty: 'No members to display.',
    emptyPage: 'No members on this page. Load more to continue.',
    loadMore: 'Load more members',
  },
  listSeparator: ', ',
  sharingSettings: {
    title: 'Shared Fields',
    description:
      'Choose what to offer every organization you select. Each sighting still needs your confirmation.',
    includedNotice:
      'Cat count and an approximate area are always included when you share.',
    shareFieldLabels: sharingFieldShareLabels,
    nameField: 'Name to share',
    emailValue: 'Email to share: {email}',
    emailUnavailable: 'No email available',
    phoneField: 'Phone to share',
    save: 'Save sharing preferences',
  },
  submission: {
    title: 'Share with organizations',
    locationNeeded:
      'Set this sighting’s location to find organizations that cover the area.',
    updatingCoverage: 'Updating organizations…',
    savedCoverage:
      'Using saved coverage from {date}. Choices will be checked when online.',
    coverageUnavailable:
      'Organization coverage is unavailable. Try again later; you can still submit without sharing.',
    connectForCoverage:
      'Connect to load organization coverage. You can still submit without sharing.',
    retryCoverage: 'Retry organization coverage',
    noCoverage: 'No organizations cover this sighting’s location.',
    noSavedCoverage:
      'No saved organizations cover this sighting’s location. Connect to check current coverage.',
    anonymous: 'Anonymous',
    included: 'Included: {fields}.',
    emailValue: 'Email: {email}',
    nameValue: 'Name: {name}',
    phoneValue: 'Phone: {phone}',
    revocationDisclosure:
      'Revoking access stops future access. Copies already received cannot be recalled.',
    confirmSharing: 'Share this sighting',
    declineSharing: 'Don’t share this sighting',
    configureFields: 'Configure Shared Fields',
  },
  permissions: {
    title: 'Organization permissions',
    deliveryNotice:
      'Permissions are saved here. Organization delivery is not available yet.',
    anonymousContact: 'Anonymous.',
    contactValue: 'Contact: {contact}.',
    noContactSelected: 'No contact information selected.',
    reviewCurrentCoverage:
      '{organization}: {fields}. {contact} Current coverage will be checked before permission is saved.',
    revokeTitle: 'Revoke organization access?',
    revokeSightingMessage:
      'Revoke {organization}’s access to this sighting? This stops future access. Copies already received cannot be recalled.',
    revokeSharedSightingMessage:
      'Revoke {organization}’s access to the sighting shared {date}? This stops future access. Copies already received cannot be recalled.',
    revokeOrganizationMessage:
      'Revoke {organization}’s access to all your sightings, including pending permissions? This stops future access. Copies already received cannot be recalled.',
    noPermissions:
      'No saved or pending sharing permissions for this organization.',
    sightingDetails: 'Sighting shared {date}: {fields}',
    revokeNamedSighting: 'Revoke access to the sighting shared {date}',
    revokeMessage:
      'This stops future access. Copies already received cannot be recalled.',
    revoke: 'Revoke',
    connectToReview: 'Connect to review the current organization coverage.',
    organizationUnavailable:
      'This organization is no longer available. No permission was granted.',
    confirmAgainTitle: 'Confirm sharing again',
    choicesChanged: 'Sharing choices changed. Review this permission again.',
    permissionPending: 'Permission remains pending. Try syncing again.',
    revoked: 'Revoked',
    revocationPending: 'Revocation pending',
    permissionSaved: 'Permission saved',
    permissionStatus: '{organization} · {status}',
    pendingStatus: '{organization}: {status}',
    revokeForSighting: 'Revoke access to this sighting',
    selectedOrganization: 'Selected organization',
    notSharedReview: 'Not shared — review required',
    permissionPendingConnection: 'Permission pending connection',
    reviewSharing: 'Review sharing',
    cancelPermission: 'Cancel sharing permission',
    revokeAllForOrganization: 'Revoke all access for {organization}',
    revocationPendingConnection:
      'Revocation pending connection. Access is revoked when the server acknowledges it.',
    retrySync: 'Retry permission sync',
  },
  fieldLabels: sharingFieldLabels,
  includedSummary: {
    catCount: 'cat count',
    approximateArea: 'approximate area',
  },
  confirmationError:
    'Review the organization choices and confirm “Share this sighting”, or choose not to share.',
} as const

/** LOGIC-5: by refusal reason, the upload admission's or the photo file's own. */
const uploadRefusedCopy: Readonly<Record<string, string | undefined>> = {
  too_many_open_submissions:
    'Too many sightings are uploading at once. This sighting is saved on this device and uploads automatically later.',
  submission_cap_reached:
    'This sighting cannot upload. This account has reached its lifetime sighting limit, and deleting sightings does not make room. It is saved on this device.',
  quota_exceeded:
    'This sighting cannot upload. This account has used all of its photo storage. It is saved on this device.',
  email_verification_required:
    'Verify your email address to upload this sighting. It is saved on this device and uploads after that.',
  photo_file_missing:
    'This sighting cannot upload. One of its photos is no longer on this device.',
  photo_too_large:
    'This sighting cannot upload. One of its photos is too large to send. It is saved on this device.',
  account_erasing: 'This account is being deleted. Photos cannot upload.',
  submission_deleted:
    'This sighting was deleted. Its photos cannot upload. Start a new sighting.',
}

// Submission copy owner.
export const submissionCopy = {
  /** The submit button (cat-list-empty-state.md). */
  finishedLabel: 'Finished!',
  location: {
    accuracyUncertainAccessibility: 'Location accuracy is low or unavailable',
    manualAccessibility: 'Edit Location',
    acquiredAccessibility: 'Location acquired',
    label: 'Location Recorded',
    enter: 'Enter Location',
    edit: 'Edit Location',
  },
  time: {
    unknown: 'Time Unknown',
    recorded: 'Date & Time Recorded',
  },
  /** Create screen (the Sighting summary). */
  create: {
    catsRecorded: 'Cats Recorded',
    cat: 'Cat: {label}',
    noCats:
      'No cats recorded. Pick one out of your photos, or describe a cat you saw. Your photos are still here either way.',
    annotatePhotos: 'Annotate Photos',
    addCat: 'Add a Cat',
    describeCat: 'Describe a Cat',
    finishNeedsCat: 'Describe at least one cat before you finish.',
    takeMorePhotos: 'Take More Photos',
    selectMorePhotos: 'Select More Photos',
  },
  managePhotos: {
    title: 'Manage Photos',
    done: 'Done',
    empty: 'This Sighting has no photos.',
    photo: 'Photo {number}',
    removePhoto: 'Remove photo {number}',
  },
  /** Why a Home photo entrypoint is disabled; one full sentence per case. */
  photoNotice: {
    restored: {
      camera:
        'You have an unfinished sighting with camera photos. Finish or reset it to use Upload Photos.',
      library:
        'You have an unfinished sighting with library photos. Finish or reset it to use Take Photos.',
    },
    inSession: {
      camera:
        'This sighting uses camera photos. Reset it to use Upload Photos.',
      library:
        'This sighting uses library photos. Reset it to use Take Photos.',
    },
  },
  photoLimitTitle: 'Photo limit reached',
  photoLimitMessage:
    'A Sighting holds up to {max} photos. Remove one to add another.',
  dateTime: {
    selectDate: 'Select Date',
    selectTime: 'Select Time',
    selectDateTime: 'Select Date & Time',
    date: 'Date',
    time: 'Time',
  },
  locationPicker: {
    placePin: 'Drag the map to place the pin',
    noLocation: 'No location yet. Drag the map to where you saw the cat.',
    setLocation: 'Set location',
    searchPlaceholder: 'Search address or place',
    searching: 'Searching…',
    searchEmpty: 'No places found',
    searchFailed: 'Search is unavailable',
    adjustPin: 'Drag the map to the exact spot',
    /** Google's required attribution. Never reword or translate it. */
    googleAttribution: 'Google Maps',
  },
  /** Cat form screen and its dialogs. */
  cat: {
    editTitle: 'Edit Cat',
    removeThisCat: 'Remove this Cat',
    coatHeader: 'Coat Pattern & Color',
    uncertain: 'Uncertain',
    secondColor: 'Second Color',
    secondColorOrange: 'Orange',
    secondColorTabby: 'Tabby',
    healthAccessibility: 'Cat health rating',
    profilePic: 'Pictures',
    previewPhoto: 'View photo {number} of {count}',
    previewCounter: '{current} / {total}',
    setAsProfilePic: 'Set as Profile Pic',
    selectedProfilePic: 'Profile Pic',
    closePreview: 'Close',
    photo: 'Photo {number}',
    clearTitle: 'Clear form?',
    clearMessage: 'All fields will be cleared. This cannot be undone.',
    unsetFields: { one: '1 field not set', other: '{count} fields not set' },
    unsetField: '• {field}',
    saveAnyway: 'Save anyway',
    removeTitle: 'Remove this cat?',
    removeMessage:
      'This removes the cat and the boxes you drew for it. Your photos are not deleted, and your other cats are not affected.',
    abandonMessage:
      'You haven’t saved this cat. Leaving now removes the boxes you drew for it and anything you filled in here. Your photos and any other cats are not affected.',
    abandonAction: 'Remove progress on this cat',
    noBoxTitle: 'No box for this cat',
    noBoxMessage:
      'Draw a box around the cat in at least one photo to save it. Leaving now removes your Not in Photo marks for this cat.',
    discardEditsTitle: 'Discard your changes?',
    discardEditsMessage: 'Your changes to this cat are not saved.',
    discardEditsAction: 'Discard changes',
  },
  exit: {
    clearFailedTitle: 'Could Not Clear Draft',
    clearFailedMessage:
      'Your draft could not be cleared. Restart the app and try again.',
    cameraRollNote: ' Copies saved to your camera roll stay there.',
    resetTitle: 'Reset Sighting',
    resetMessage:
      'This will permanently clear all cats, photos and sighting data.{cameraRollNote}',
    resetAction: 'Reset',
    newSightingTitle: 'Start a New Sighting?',
    newSightingMessage:
      'This clears the cats, photos and details of your current sighting.{cameraRollNote}',
    newSightingAction: 'Start New',
    leaveTitle: 'Leave Submission?',
    leaveMessage: 'Your draft is not sent yet.',
    stay: 'Stay',
    discardDraft: 'Discard Draft',
  },
  alerts: {
    incompleteTitle: 'Sighting Incomplete',
    sharingUnconfirmedTitle: 'Confirm organization sharing',
    failedTitle: 'Sighting Failed',
    submitTitle: 'Submit Sighting',
    cancel: commonCopy.cancel,
    submit: 'Submit',
    uploadRefused: uploadRefusedCopy,
    failed: 'The sighting could not be saved for upload. Your draft is kept.',
    confirm: 'Submit {catCount} {catLabel} and {photoCount} {photoLabel}?',
    cat: 'cat',
    cats: 'cats',
    photo: 'photo',
    photos: 'photos',
  },
} as const
