---
name: probe Auth emulator behavior before designing around it
description: unlinking the password provider clears the user's email; how to probe the emulator in seconds
---

Unlinking the `password` provider (`updateUser(uid, { providersToUnlink: ['password'] })`) on the Auth emulator clears the user's `email` and resets `emailVerified` to false. Do not assume a stripped account keeps its email.

Fast probe, no full lane (about 10 s): write a CommonJS script in the scratchpad that uses `createRequire('/home/user/feral-spotter/functions/package.json')` for `firebase-admin`, then run `npx firebase emulators:exec --only auth --project demo-feral-spotter "node <script>"` from the repo root. The full `npm run test:organizations:emulator` lane takes about 75 s.

`createUser({ uid, email })` with no password gives a user with an email and no providers. `providerToLink` and `listUsers` both work on the emulator.
