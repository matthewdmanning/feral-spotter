---
name: new Expo route fails typecheck, and reading titles in router tests
description: regenerate .expo/types/router.d.ts after adding a route; native headers render no text in Jest
---

A new file under `src/app/` fails `typecheck` on `router.push` until `.expo/types/router.d.ts` is regenerated (git-ignored; `expo customize tsconfig.json` does not do it). Run from the repo root:

`EXPO_ROUTER_APP_ROOT=$PWD/src/app EXPO_PROJECT_ROOT=$PWD EXPO_ROUTER_IMPORT_MODE=sync node -e "require('@expo/router-server/build/typed-routes').regenerateDeclarations('.expo/types');setTimeout(()=>process.exit(0),8000)"`

In `renderRouter`, a native header title is not findable text. Give the test layout a JS `header` option. Do not add `<Stack.Screen>` inside a screen: several screen tests mock `expo-router` without `Stack`.
