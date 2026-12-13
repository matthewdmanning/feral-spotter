/**
 * shared/lib/callable.ts
 * The transport of a Firebase callable function, spoken directly: a POST
 * with the caller's token and `{ data }`, and the answer's JSON body. The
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
 * Rejects only when no answer came (network failure or abort). Any answer,
 * an error status included, resolves with its body.
 */
export async function postCallable<Result>(
  url: string,
  token: string,
  data: unknown,
  signal?: AbortSignal,
): Promise<CallableAnswer<Result>> {
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ data }),
    signal,
  })
  const body = (await response.json().catch(() => null)) as CallableBody<Result>
  return { response, body }
}
