# Concurrency guard audit: functions/src

Date: 2026-12-26. Branch: `issue-619-upload-grants-firestore`.

Rule: [docs/agents/git.md](docs/agents/git.md) rule 11. Each concurrency guard or race fix needs a cited official doc or a cited observation record.

Scope: non-test files in `functions/src`. Skipped: `__tests__/`, `emulator-tests/`, `test-utils/` and `*.test.ts` files.

Method: grep for guard markers (preconditions, 412 handling, transactions, attempt loops, `arrayUnion`, retry and idempotency comments). Then grep for citations (URLs, `docs/test-drives/`, `docs/implementations/`, `docs/scratchpad/`, logs).

## Result

- Guards found: 51 sites in 16 files.
- Guards with a citation: 0.
- The only URLs in `functions/src` are in `email/emailOctopus.ts` and `places/placeSearch.ts`. None sits beside a guard.

## Guards by the race they handle

### A. Event redelivery (storage triggers)

Official doc found: Firebase states at-least-once execution for event-driven functions (https://firebase.google.com/docs/functions/retries). It is not cited in the code.

| Site                                  | Mechanism                                                   |
| ------------------------------------- | ----------------------------------------------------------- |
| `index.ts:101`                        | Comment: recount is idempotent under at-least-once delivery |
| `index.ts:140`, `:164`, `:169`        | `retry: true` on the three triggers                         |
| `backups/submissionBackup.ts:103-106` | Create-only precondition, 412 ignored                       |
| `backups/submissionBackup.ts:113-128` | Transaction ordering by source generation                   |
| `backups/submissionBackup.ts:131`     | Comment: a newer retry won the transaction                  |
| `backups/submissionBackup.ts:168-173` | `arrayUnion` so a retry adds to the fence                   |

### B. Concurrent writers to Storage JSON files (upload ledger and pointers)

No official doc or observation record found.

| Site                                  | Mechanism                                                        |
| ------------------------------------- | ---------------------------------------------------------------- |
| `uploads/adapters.ts:32`              | `LEDGER_WRITE_ATTEMPTS = 6`                                      |
| `uploads/adapters.ts:165-175`         | Ledger write with generation precondition, 412 → false           |
| `uploads/adapters.ts:207-211`         | Person index bind, create-only, 412 → read winner                |
| `uploads/adapters.ts:287-300`         | Retirement loop, throws "Concurrent ledger update"               |
| `uploads/adapters.ts:317-347`         | Erasure pointer loop, throws "Concurrent erasure pointer update" |
| `uploads/adapters.ts:360`, `:373-417` | Fence loop, throws "Concurrent pointer update"                   |
| `uploads/admission.ts:87`             | `LEDGER_WRITE_ATTEMPTS = 6`                                      |
| `uploads/admission.ts:390-411`        | Admission loop, returns 503 `concurrent_admission`               |
| `uploads/admission.ts:453-463`        | Grant release loop, throws for trigger retry                     |

### C. Firestore transactions

No official doc or observation record cited.

| Site                                                                                | Comment beside it                                         |
| ----------------------------------------------------------------------------------- | --------------------------------------------------------- |
| `consent/firestoreConsentDb.ts:33-37`                                               | A retry after a lost response must not add an audit event |
| `consent/firestoreConsentDb.ts:96`, `:113`, `:142`                                  | none                                                      |
| `consent/firestoreConsentDb.ts:156`                                                 | Stable IDs make concurrent retries safe                   |
| `organizations/store.ts:73`, `:113`, `:160`, `:230`, `:418`, `:465`, `:562`, `:603` | `:214` names Firestore's retrying callback                |
| `organizations/membership/store.ts:14`, `:36`, `:65`, `:105`, `:155`                | none                                                      |
| `organizations/interactions/store.ts:68`, `:109`, `:180`, `:236`                    | `:59` idempotent by `mutationId`                          |

### D. Client retry after a lost response

No official doc or observation record cited.

| Site                                          | Mechanism                                       |
| --------------------------------------------- | ----------------------------------------------- |
| `auth/unlinkSignInProvider.ts:76`             | Already unlinked counts as done                 |
| `erasure/deleteUserData.ts:27`, `:62-85`      | Ordered, retry-safe deletion steps              |
| `erasure/eraseAccount.ts:2-8`, `:40`          | "Already gone" counts as done                   |
| `export/exportLinkStore.ts:129`               | Retry leaves no stray copy                      |
| `export/adapters.ts:109`                      | Exit is a server retry checkpoint               |
| `organizations/ledger.ts:29`                  | Monotonic revocations; a retry cannot overwrite |
| `organizations/membership/service.ts:108-109` | Fresh attempt ID per leave                      |
| `organizations/membership/service.ts:223-234` | Stuck leave block released on removal           |
| `organizations/api.ts:209`, `:242`, `:259`    | `retryable` flag, `Retry-After` on 429/503      |

### E. Known race left unhandled

| Site               | Comment                                                                                                                  |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| `index.ts:200-201` | Tester-claim write races `syncSubmissionCapClaim` by milliseconds; "serialize claim writes if a lost claim is ever seen" |

## Not counted

- `concurrency: 1` at `organizations/features.ts:28` and `index.ts:169`. These set how many requests one instance serves. The code gives no reason, so this audit cannot tell whether they guard a race.
- Grep hits on unrelated words: "block", "blocked", "clock".

## Hook interaction

The `PreToolUse` agent hook checks added lines only. The guards above pass it while unchanged. An edit that adds or changes a guard line is blocked until that guard has a citation.
