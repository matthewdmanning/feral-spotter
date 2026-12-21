/**
 * shared/lib/callable.ts
 * The app's authenticated JSON POST (`postJson`), and on it the transport of
 * a Firebase callable function, spoken directly: a POST with the caller's
 * token and `{ data }`, and the answer's JSON body. The
 * token is passed in, so shared code never reaches into auth. What an
 * answer means stays with each caller: their refusal rules differ.
 */

/** A callable's answer body; null when it was not JSON. */
export type CallableBody<Result> = {
  result?: Result
  error?: { message?: string }
} | null

export interface CallableAnswer<Result> {
  response: Response
  body: CallableBody<Result>
}

/**
 * A JSON POST with the caller's token: the transport every authenticated
 * endpoint of the app shares, callable or plain HTTP. Rejects only when no
 * answer came (network failure or abort); any answer resolves. `send` lets a
 * development build answer from an in-app mock.
 */
export function postJson(
  url: string,
  token: string,
  body: unknown,
  signal?: AbortSignal,
  send: (url: string, init?: RequestInit) => Promise<Response> = fetch,
): Promise<Response> {
  return send(url, {
    method: 'POST',
    headers: bearerJsonHeaders(token),
    body: JSON.stringify(body),
    signal,
  })
}

/** The headers of an authenticated JSON request. */
export const bearerJsonHeaders = (token: string) => ({
  Authorization: `Bearer ${token}`,
  'Content-Type': 'application/json',
})

/**
 * Rejects only when no answer came (network failure or abort). Any answer,
 * an error status included, resolves with its body.
 */
export async function postCallable<Result>(
  url: string,
  token: string,
  data: unknown,
  signal?: AbortSignal,
): Promise<CallableAnswer<Result>> {
  const response = await postJson(url, token, { data }, signal)
  const body = (await response.json().catch(() => null)) as CallableBody<Result>
  return { response, body }
}
