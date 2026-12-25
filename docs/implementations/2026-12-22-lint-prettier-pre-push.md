# Lint and Prettier alignment, stronger pre-push

**Scope:** tooling
**Date:** 2026-12-22
**Branch:** `dev/awesome-planck-v73tle`

## Intent

A lint error reached CI because no local hook ran ESLint.

## What shipped

- `eslint-config-prettier` goes last in `eslint.config.js`.
- CI runs `npm run lint`, so it now lints `__tests__/` and `functions/` too.
- `pre-push` adds lint, typecheck, changed tests and `functions/` checks.

## Verification status

The hook passes on this branch and fails on an added lint error.
`eslint-config-prettier` reports no conflicting rules.
