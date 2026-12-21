import { signExportUrl } from '../exportLinkStore'

/**
 * Production signing, which the emulator lane cannot run: the link must be
 * a V4 read URL that ends when asked and downloads as a named JSON file.
 * A dropped option still signs, so only these arguments catch it.
 */
it('asks for a V4 read link that expires when asked and saves as the named file', async () => {
  const getSignedUrl = jest.fn(async () => ['https://signed.test/copy'])
  const file = { getSignedUrl } as unknown as Parameters<
    typeof signExportUrl
  >[0]
  const expires = new Date('2026-12-01T20:00:00.000Z')

  const url = await signExportUrl(
    file,
    expires,
    'feralspotter-data-2026-12-01.json',
  )

  expect(url).toBe('https://signed.test/copy')
  expect(getSignedUrl).toHaveBeenCalledWith({
    version: 'v4',
    action: 'read',
    expires,
    responseDisposition:
      'attachment; filename="feralspotter-data-2026-12-01.json"',
    responseType: 'application/json',
  })
})
