import { asyncStorage } from '@/src/shared/lib/storage'
import { Organizations } from '@/src/features/organizations/lib/Organizations'

const CACHE_KEY = 'organizations-directory-v1'

const directory = new Organizations(async () => ({
  version: 'v1',
  organizations: [],
}))

afterEach(async () => {
  await asyncStorage.removeItem(CACHE_KEY)
})

it('ignores malformed persisted directory JSON', async () => {
  await asyncStorage.setItem(CACHE_KEY, '{bad json')

  await expect(directory.cached()).resolves.toBeNull()
})
