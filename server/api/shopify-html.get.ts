import type { CountryCode, LanguageCode } from '#shopify/storefront'

import { defineComarkPlugin, parseMarkdown } from '@comark/vue/parse'
import html from '@comark/vue/plugins/html'
import security from '@comark/vue/plugins/security'

const BLOCK = '(?:address|blockquote|div|dl|figure|h[1-6]|hr|iframe|li|link|meta|ol|p|script|section|style|table|tbody|td|th|thead|tr|ul)'
const BLOCK_OPEN = new RegExp(`\\s*(<${BLOCK}[\\s>/])`, 'gi')
const BLOCK_CLOSE = new RegExp(`(</${BLOCK}>)\\s*`, 'gi')

// Comark parses the HTML as markdown, so the editor's output is reshaped first, outside of `<pre>` blocks:
// indented lines would become code blocks, and blocks or text that aren't separated by a blank line
// would end up nested in a single paragraph, which the browser splits and hydration then fails
const shopify = defineComarkPlugin(() => ({
  name: 'shopify',
  pre(state) {
    state.markdown = state.markdown
      .split(/(<pre[\s\S]*?<\/pre>)/i)
      .map((part, index) => index % 2
        ? part
        : part
            .replace(/^[ \t]+/gm, '')
            .replace(BLOCK_OPEN, '\n\n$1')
            .replace(BLOCK_CLOSE, '$1\n\n'))
      .join('')
  }
}))

const TYPES = ['page', 'policy', 'article'] as const

// The HTML of the Shopify editor (pages, policies and articles) parsed into the tree `ShopifyHtml` renders, so the
// browser gets the renderer without the parser. Only the HTML plugin is registered, so merchant text is never read as
// components, attributes or bare links
export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  const [type, handle, blog, language, country] = [query.type, query.handle, query.blog, query.language, query.country].map(value => typeof value === 'string' ? value : undefined)

  if (!TYPES.includes(type as typeof TYPES[number]) || !handle || (type === 'article' && !blog) || !/^[A-Z]{2,3}$/.test(language ?? '') || !/^[A-Z]{2}$/.test(country ?? '')) {
    throw createError({ status: 400, statusText: 'Bad Request' })
  }

  const storefront = useStorefront(event)
  const context = { language: language as LanguageCode, country: country as CountryCode }

  let source: string | null | undefined

  if (type === 'page') {
    const { data } = await storefront.request(`#graphql
      query ShopifyHtmlPage($handle: String!, $language: LanguageCode, $country: CountryCode)
      @inContext(language: $language, country: $country) {
        page(handle: $handle) {
          body
        }
      }
    `, { variables: { handle, ...context } })

    source = data?.page?.body
  } else if (type === 'article') {
    const { data } = await storefront.request(`#graphql
      query ShopifyHtmlArticle($blog: String!, $handle: String!, $language: LanguageCode, $country: CountryCode)
      @inContext(language: $language, country: $country) {
        blog(handle: $blog) {
          articleByHandle(handle: $handle) {
            contentHtml
          }
        }
      }
    `, { variables: { blog: blog!, handle, ...context } })

    source = data?.blog?.articleByHandle?.contentHtml
  } else {
    const { data } = await storefront.request(`#graphql
      query ShopifyHtmlPolicies($language: LanguageCode, $country: CountryCode)
      @inContext(language: $language, country: $country) {
        shop {
          ...ShopPoliciesFields
        }
      }
    `, { variables: context })

    source = flattenPolicies(data?.shop).find(policy => policy.handle === handle)?.body
  }

  if (source == null) throw createError({ status: 404, statusText: 'Not Found' })

  // Like the catalog pages, the same for every visitor
  setResponseHeader(event, 'cache-control', 'public, max-age=0, s-maxage=60, stale-while-revalidate=3600')

  return parseMarkdown(source, {
    registerDefaultPlugins: false,
    autoClose: false,
    plugins: [
      shopify(),
      html(),
      // Shopify pages can embed the scripts and stylesheets of apps, like the data sharing opt-out form
      security({ blockedTags: ['script', 'style', 'link', 'meta'] })
    ]
  })
})
