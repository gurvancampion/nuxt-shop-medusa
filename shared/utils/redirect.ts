// Any origin would do, it only tells a path of this site from a URL of another one
const BASE = 'http://storefront.invalid'

const resolve = (value: string) => {
  try {
    return new URL(value, BASE)
  } catch {
    return undefined
  }
}

/**
 * A path of this site to go back to after signing in, from the `redirect` query parameter, normalized, or nothing when
 * it isn't one. The caller falls back to its default page.
 *
 * The rule applies to the path as a browser would resolve it, after dot segments like `/./` or `/a/../` and their
 * encoded forms are removed, since `/.//host` resolves to `//host`, another site. Refused:
 * - anything that isn't a path starting with `/`, like `https://host` or `javascript:`
 * - a backslash, which browsers read as a slash, and a control character or whitespace that URL parsing strips, like
 *   `/\host` or `/\t/host`
 * - a resolved path that starts with `//`, or holds an encoded slash, backslash or control character (`%2F`, `%5C`,
 *   `%09`) that a later decoding could turn into one
 * - anything that doesn't resolve to itself on this site, so passing the result to `navigateTo` or `sendRedirect`
 *   always stays here
 */
export const safeRedirectPath = (value: unknown): string | undefined => {
  if (typeof value !== 'string' || !value.startsWith('/')) return

  // eslint-disable-next-line no-control-regex
  if (/[\\\s\u0000-\u001F\u007F]/.test(value)) return

  const url = resolve(value)

  if (!url || url.origin !== BASE) return

  const { pathname } = url

  if (!pathname.startsWith('/') || pathname.startsWith('//') || /%(2f|5c|[01][0-9a-f]|7f)/i.test(pathname)) return

  const path = `${pathname}${url.search}${url.hash}`
  const again = resolve(path)

  if (!again || again.origin !== BASE || `${again.pathname}${again.search}${again.hash}` !== path) return

  return path
}
