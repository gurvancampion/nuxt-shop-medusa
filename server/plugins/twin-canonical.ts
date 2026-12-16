import { withQuery } from 'ufo'

// The markdown version of a collection listing's later page, like `/collections/all.md?page=2`, gives that page as its
// canonical URL, like the page's own canonical, see `useCanonicalPage`. `nuxt-agent-discovery` writes the front matter's
// `canonical_url` and the `Link` header from the path alone, once the source has rendered the page: both get the page
// here, before the response is sent, when `server/utils/agent-source.ts` rendered such a page. Any other query, like a
// sort, a filter or the first page, keeps the module's URL without one. The page asked for with `Accept: text/markdown`
// is redirected to its twin, or reads it, so it gets the same
export default defineNitroPlugin((nitroApp) => {
  nitroApp.hooks.hook('beforeResponse', (event, response) => {
    const page = event.context.twinCanonicalPage

    if (!page || typeof response.body !== 'string') return

    // The front matter's line, the document's first, which the module writes with `JSON.stringify`
    const line = /^canonical_url: (".*")$/m.exec(response.body)

    if (!line) return

    const canonical = JSON.parse(line[1]!) as string
    const paged = withQuery(canonical, { page })
    const link = getResponseHeader(event, 'link')

    response.body = response.body.replace(line[0], () => `canonical_url: ${JSON.stringify(paged)}`)

    // `<url>; rel="canonical", <url>; rel="alternate"; type="text/html"`: the HTML page is the same later page
    if (typeof link === 'string') setResponseHeader(event, 'link', link.replaceAll(`<${canonical}>`, `<${paged}>`))
  })
})
