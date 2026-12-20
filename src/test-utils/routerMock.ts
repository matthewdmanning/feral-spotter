/**
 * test-utils/routerMock.ts
 * The `expo-router` mock most tests share: a `router` of jest.fn() calls and
 * the hooks screens read, answering "focused, no params, no segments".
 * Use it as
 * `jest.mock('expo-router', () => jest.requireActual('@/src/test-utils/routerMock').createRouterMock())`
 * and import `router` from 'expo-router' to assert on it. A test that needs
 * another answer passes `overrides`, or writes its own mock.
 */

export function createRouterMock(overrides: Record<string, unknown> = {}) {
  const router = {
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
    navigate: jest.fn(),
    dismissTo: jest.fn(),
    dismissAll: jest.fn(),
    canDismiss: () => false,
  }
  return {
    router,
    useRouter: () => router,
    useLocalSearchParams: () => ({}),
    useIsFocused: () => true,
    useSegments: () => [],
    usePathname: () => '/',
    Stack: { Screen: () => null },
    ...overrides,
  }
}
