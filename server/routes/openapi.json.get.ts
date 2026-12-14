import { agentDiscoveryOpenApi, getAgentSiteUrl } from '#agent-discovery'
import { defaultMarket, markets } from '#markets'

// What agents can read on this domain: the markdown version of each page, see `server/utils/agent-source.ts`, and the
// discovery documents, which `nuxt-agent-discovery` describes from its config. Carts and checkout have no endpoint
// here: they happen on the site, see the `llms` sections of `nuxt.config.ts`

type Parameter = Record<string, unknown>

const query = (name: string, description: string, schema: Record<string, unknown>, extra: Record<string, unknown> = {}): Parameter =>
  ({ name, in: 'query', required: false, description, schema, ...extra })

const sorts = (values: readonly string[]) => query('sort_by', 'The order of the products, the page\'s default first.', { type: 'string', enum: [...values], default: values[0] })

const page = query('page', 'The page of the list, from 1. A page past the last one is a 404.', { type: 'integer', minimum: 1, default: 1 })

// The filters of the listings and the search, see `FILTER_PARAMS` in `shared/utils/filters.ts`
const filters: Parameter[] = [
  query('filter.p.product_type', 'A type category\'s id, like the type tabs\' categories. Repeat it for any of several types.', { type: 'array', items: { type: 'string' } }, { style: 'form', explode: true }),
  query('filter.p.tag', 'A product tag\'s id. Repeat it for any of several tags.', { type: 'array', items: { type: 'string' } }, { style: 'form', explode: true }),
  query('filter.v.option.{option}', 'An option value in the market\'s language, the option\'s title in the parameter\'s name, like `filter.v.option.Size=M`. Repeat it for any of several values. This is a pattern, not a parameter name.', { type: 'string' }),
  query('filter.v.price.gte', 'The lowest price of the products, in the market\'s currency and major units, like `19.99`.', { type: 'number', minimum: 0 }),
  query('filter.v.price.lte', 'The highest lowest price of the products, in the market\'s currency and major units.', { type: 'number', minimum: 0 }),
  query('filter.p.on_sale', 'Only products on sale in the market\'s currency.', { type: 'string', enum: ['1'] })
]

interface PageKind {
  /** The page's path, with `{name}` for each segment */
  path: string
  summary: string
  description: string
  parameters?: Parameter[]
  /** Whether it has a `Cache-Control: no-store` answer, like the search */
  fresh?: boolean
}

const segment = (name: string, description: string): Parameter => ({ name, in: 'path', required: true, description, schema: { type: 'string' } })

const PAGES: PageKind[] = [
  {
    path: '/',
    summary: 'Home page',
    description: 'The store\'s collections and categories, its featured products and every market with its language and currency. Its markdown version is `/index.md`.'
  },
  {
    path: '/search',
    summary: 'Search results',
    description: 'The products matching `q`, most relevant first, like the search page, then the articles, pages and policies matching it. Never cached.',
    parameters: [query('q', 'The search terms. Every word must match, the last one as the start of a word. Cut to 200 characters.', { type: 'string', maxLength: 200 }), sorts(SEARCH_SORTS), page, ...filters],
    fresh: true
  },
  {
    path: '/products/{handle}',
    summary: 'A product',
    description: 'Its price, availability and stock for each variant in the market of the URL, its options, type, material, collection and description.',
    parameters: [segment('handle', 'The product\'s handle, like `classic-tee`.')]
  },
  {
    path: '/collections/{handle}',
    summary: 'A listing',
    description: 'A page of products: every product with `all`, a collection, a department like `men` or a type like `tops`, with the page\'s sort, filters and page in the query string, and its type tabs.',
    parameters: [segment('handle', 'A collection\'s or category\'s handle, or `all`.'), sorts(COLLECTION_SORTS), page, ...filters]
  },
  {
    path: '/collections/{handle}/{type}',
    summary: 'A department\'s or a collection\'s products of one type',
    description: 'The products in both, like `/collections/men/tops`, with the same query string as a listing.',
    parameters: [segment('handle', 'A department\'s or a collection\'s handle, like `men`.'), segment('type', 'A type\'s handle, like `tops`.'), sorts(COLLECTION_SORTS), page, ...filters]
  },
  {
    path: '/pages/{handle}',
    summary: 'A page',
    description: 'The page\'s own markdown file, like `/pages/about`.',
    parameters: [segment('handle', 'The page\'s handle, like `about`.')]
  },
  {
    path: '/policies/{handle}',
    summary: 'A policy',
    description: 'The policy\'s own markdown file: `privacy-policy`, `refund-policy`, `shipping-policy` or `terms-of-service`.',
    parameters: [segment('handle', 'The policy\'s handle, like `refund-policy`.')]
  },
  {
    path: '/blogs',
    summary: 'Blogs',
    description: 'Every blog with its number of articles.'
  },
  {
    path: '/blogs/{blog}',
    summary: 'A blog',
    description: 'Its articles, newest first, with their dates and excerpts.',
    parameters: [segment('blog', 'The blog\'s handle, like `journal`.')]
  },
  {
    path: '/blogs/{blog}/{article}',
    summary: 'A blog article',
    description: 'The article\'s own markdown file, with its date, author and tags.',
    parameters: [segment('blog', 'The blog\'s handle.'), segment('article', 'The article\'s handle.')]
  }
]

const operationName = (path: string) => path === '/'
  ? 'Home'
  : path.split('/').filter(Boolean).map(part => part.replace(/^\{(.+)\}$/, 'By-$1')).join('-').replace(/(?:^|-)(\w)/g, (_, letter: string) => letter.toUpperCase())

const notFound = { $ref: '#/components/responses/NotFoundMarkdown' }

const serverError = {
  description: 'The store\'s backend failed or didn\'t answer in time. Never cached: ask again later.',
  content: { 'text/markdown': { schema: { type: 'string' } } }
}

const cacheControl = (kind: PageKind) => ({
  'Cache-Control': {
    description: kind.fresh ? '`no-store`.' : 'Cached for two minutes by browsers, an hour by CDNs. `no-store` when part of the page couldn\'t be read.',
    schema: { type: 'string' }
  }
})

const pagePaths = (kind: PageKind) => {
  const name = operationName(kind.path)
  const markdownPath = kind.path === '/' ? '/index.md' : `${kind.path}.md`

  return {
    [kind.path]: {
      get: {
        tags: ['Pages'],
        operationId: `get${name}`,
        summary: kind.summary,
        description: `${kind.description} HTML by default, markdown with \`Accept: text/markdown\` or for a known agent's user agent, which a cached page answers with a 307 to its markdown version.`,
        ...kind.parameters && { parameters: kind.parameters },
        responses: {
          200: {
            description: 'The page, as HTML or markdown.',
            headers: { Vary: { $ref: '#/components/headers/Vary' } },
            content: { 'text/html': { schema: { type: 'string' } }, 'text/markdown': { schema: { type: 'string' } } }
          },
          307: { description: 'The page asked for as markdown, at its markdown version, the query string kept.' },
          404: notFound,
          500: serverError
        }
      }
    },
    [markdownPath]: {
      get: {
        tags: ['Pages'],
        operationId: `get${name}Markdown`,
        summary: `${kind.summary}, as markdown`,
        description: `${kind.description} Markdown with YAML front matter (\`title\`, \`description\`, \`canonical_url\`), its links absolute.`,
        ...kind.parameters && { parameters: kind.parameters },
        responses: {
          200: {
            description: 'The page as markdown.',
            headers: { Vary: { $ref: '#/components/headers/Vary' }, Link: { description: 'The page\'s canonical URL and its HTML version.', schema: { type: 'string' } }, ...cacheControl(kind) },
            content: { 'text/markdown': { schema: { type: 'string' } } }
          },
          404: notFound,
          500: serverError
        }
      }
    }
  }
}

export default defineEventHandler((event) => {
  const siteUrl = getAgentSiteUrl(event)
  const paths = Object.assign({}, ...PAGES.map(pagePaths))
  const discovery = agentDiscoveryOpenApi(event, { paths })

  // The discovery documents, like `llms.txt` and the sitemaps. The module's own page entries are replaced by the ones
  // above, which name their parameters and query strings
  const documents = Object.fromEntries(Object.entries(discovery.paths).filter(([, item]) =>
    Object.values(item as Record<string, { tags?: string[] }>).some(operation => operation.tags?.includes('Discovery'))))

  // With one sitemap per market, `/sitemap.xml` redirects to their index
  const sitemap = (documents['/sitemap.xml'] as { get?: { responses: Record<string, unknown> } } | undefined)?.get
  if (sitemap) {
    sitemap.responses['307'] = {
      description: 'Redirects to `/sitemap_index.xml`, the index of the sitemap of each market.',
      headers: { Location: { schema: { type: 'string' } } }
    }
  }

  const prefixed = markets.find(market => market.code !== defaultMarket.code)?.code

  // The type the `Link` header and the API catalog announce
  setResponseHeader(event, 'content-type', 'application/vnd.oai.openapi+json')

  return {
    openapi: '3.1.0',
    info: {
      title: 'Nuxt Shop Template',
      version: '1.0.0',
      description: [
        'A storefront built with Nuxt UI and Medusa. Read its home page, products, listings, search results, pages, policies and blog articles as markdown.',
        `Prices, availability and text follow the market in the URL: the paths here are the default market's (${defaultMarket.code}, prices in ${defaultMarket.currencyCode.toUpperCase()}), and every other market has the same paths under its prefix${prefixed ? `, like \`/${prefixed}/collections/all.md\`` : ''}. The home page lists the markets.`,
        'Carts and checkout have no endpoint: they happen on the site, through the WebMCP tools of its pages or in a browser, and the shopper pays on the checkout page.'
      ].join(' ')
    },
    servers: [{ url: siteUrl }],
    // Every page is public
    security: [],
    tags: [{ name: 'Pages', description: 'The store\'s pages, as HTML or markdown.' }, ...discovery.tags.filter(tag => tag.name !== 'Documentation')],
    paths: { ...paths, ...documents },
    components: discovery.components
  }
})
