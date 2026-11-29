---
name: emulator lane runs on this Linux box
description: how to run functions emulator tests here, and a hook that blocks python edits
---

`npm run test:organizations:emulator` (repo root) starts the Auth, Storage and Firestore emulators (Java and the jars are present) and runs the whole `functions/` emulator lane in about 60 s. It has no per-file filter, so run it once at the end.

A PreToolUse hook blocks Python text-mode file writes (CRLF). The auto-mode classifier also denied a shell heredoc append to a file outside the task's owned list. Use the Edit tool.
