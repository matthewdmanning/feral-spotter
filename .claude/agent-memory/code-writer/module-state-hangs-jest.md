---
name: module-level queue state survives between tests
description: a never-resolving upload mock hangs the submitted queue and the upload slot queue for later tests
---

The zustand mock resets stores, not module variables. The upload queue, photo slot queue and submitted queue keep a never-resolving promise, so later tests in the file wait forever. In `afterEach`, clear the queue entries, reject the pending upload mocks, then await `processSubmittedQueue()`.
