---
name: never run eslint --fix on all of functions/src
description: eslint --fix over a whole folder rewrites unrelated files (import order); list changed files only
---

`npx eslint --fix src` in `functions/` rewrote six untouched files (import order in tests, imports in organizations/). I had to `git checkout` them. Pass only the files you changed. `functions/` tests are excluded from `functions/tsconfig.json` and from the root `npm run typecheck`; ts-jest type-checks them when Jest runs, so a typing error in a test shows up only there.
