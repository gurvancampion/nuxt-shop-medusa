/**
 * Resolves with `true` once `ready` returns `true`, or with `false` after `timeout` milliseconds. Agent tools wait with
 * it for what the page does after a click or a submit, like the cart's answer
 */
export const until = (ready: () => boolean, timeout = 5000) => new Promise<boolean>((resolve) => {
  if (ready()) return resolve(true)

  const done = () => {
    clearTimeout(timer)
    stop()
    resolve(ready())
  }

  const timer = setTimeout(done, timeout)
  const stop = watch(ready, value => value && done())
})
