// Any origin would do, it only tells a path of this site from a URL of another one
const BASE = 'http://storefront.invalid'

/**
 * A path of this site to go back to after signing in, from the `redirect` query parameter, or nothing when it isn't one.
 * Anything that could leave the site is refused: an absolute URL, a protocol-relative `//host`, a backslash that
 * browsers read as a slash, like `/\host`, or a control character they strip, like `/\t/host`
 */
export const safeRedirectPath = (value: unknown): string | undefined => {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//')) return

  // eslint-disable-next-line no-control-regex
  if (/[\\\u0000-\u001F\u007F]/.test(value)) return

  try {
    const url = new URL(value, BASE)

    if (url.origin !== BASE) return

    return `${url.pathname}${url.search}${url.hash}`
  } catch {
    return undefined
  }
}
