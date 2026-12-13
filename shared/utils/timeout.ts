/** A request that gave no answer in time, see `withTimeout` */
export class TimeoutError extends Error {
  override name = 'TimeoutError'
}

/**
 * Runs `run` with an abort signal for its requests, and rejects with a `TimeoutError` after `seconds`. The signal aborts
 * then, so the request is cancelled rather than left running. A backend that accepts the connection and never answers
 * would otherwise hold the caller, the server render or the build, for as long as the connection stays open.
 * `signal`, like an outer timeout's, aborts it earlier
 */
export const withTimeout = async <T>(run: (signal: AbortSignal) => Promise<T>, seconds: number, signal?: AbortSignal): Promise<T> => {
  const controller = new AbortController()
  const abort = () => controller.abort(signal?.reason)
  let timer: ReturnType<typeof setTimeout> | undefined

  if (signal?.aborted) abort()
  else signal?.addEventListener('abort', abort, { once: true })

  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      const error = new TimeoutError(`no answer after ${seconds} seconds`)

      controller.abort(error)
      reject(error)
    }, seconds * 1000)
  })

  try {
    return await Promise.race([run(controller.signal), timeout])
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', abort)
  }
}
