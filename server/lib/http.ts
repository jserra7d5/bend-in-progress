const USER_AGENT = 'Mozilla/5.0 (compatible; bend-in-progress-demo)'

/** GET with a hard timeout and one retry on network errors, 429 and 5xx. */
export async function get(url: string, timeoutMs = 25_000, accept?: string): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { 'user-agent': USER_AGENT, ...(accept && { accept }) },
        signal: AbortSignal.timeout(timeoutMs),
      })
      if (res.ok) return res
      await res.body?.cancel()
      const retryable = res.status === 429 || res.status >= 500
      if (!retryable || attempt >= 1) throw new HttpError(res.status, url)
    } catch (err) {
      if (attempt >= 1 || (err instanceof HttpError && err.status < 500 && err.status !== 429)) throw err
    }
    await new Promise((r) => setTimeout(r, 800))
  }
}

export class HttpError extends Error {
  readonly status: number
  constructor(status: number, url: string) {
    super(`HTTP ${status} from ${new URL(url).host}`)
    this.status = status
  }
}

/** Oregon.gov answers in XML unless JSON is asked for; TripCheck refuses anyone who accepts only JSON. */
const JSON_FIRST = 'application/json, */*;q=0.1'
export const getJson = async <T>(url: string): Promise<T> => (await get(url, undefined, JSON_FIRST)).json() as Promise<T>
export const getText = async (url: string): Promise<string> => (await get(url)).text()

/** Map with bounded concurrency, so we stay polite to public servers. */
export async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length)
  let next = 0
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++
      out[i] = await fn(items[i]!)
    }
  }))
  return out
}
