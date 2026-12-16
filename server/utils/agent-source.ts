import type { H3Event, H3EventContext } from 'h3'
import type { Catalog, CatalogEntry } from '#shared/utils/catalog'
import type { ListingFilters } from '#shared/utils/filters'
import type { ListingScope, ListingSort } from '#shared/utils/listing'
import type { ProductCard, ProductPrice } from '#shared/utils/product'
import type { ProductVariant } from '#shared/utils/product-data'
import type { Market } from '#shared/types/market'

import { queryCollection } from '@nuxt/content/server'
import { defineAgentContentSource } from '#agent-discovery'
import { defaultMarket, markets } from '#markets'
import { toMenuLinks } from '#shared/menu-kind'
import { matchSearch } from '#shared/search'

// The markdown version of each page for agents, `/<page>.md` or the page with `Accept: text/markdown`, which
// `nuxt-agent-discovery` serves under `/raw`, and the pages `llms.txt` and `llms-full.txt` list. Each one shows the
// facts of its page in the page's market: titles and store text in its language, prices in its currency with the cards'
// and the product page's rules, stock, and the same products in the same order for the same query string. The sentences
// around them are in English, like the original template's. Everything is read without the visitor's session: the
// catalog client sends no customer token, and nothing reads the cart or a cookie

/** How long a page's backend requests may take, in seconds, like the pages' `CATALOG_TIMEOUT` */
const TIMEOUT = 10

/** How long `llms-full.txt` may take to read the store, in seconds. Past it, it's an error that nothing keeps */
const FULL_TIMEOUT = 60

/** How long the server keeps `llms-full.txt`'s pages, in seconds, refreshed in the background after that */
const FULL_MAX_AGE = 60 * 60

/** The longest product handle read, Medusa's handles are much shorter. A longer one is a 404 without a request */
const MAX_HANDLE_LENGTH = 200

/** A page of the store in a market, read from the route of its twin, like `/fr-fr/products/classic-tee` */
interface AgentRoute {
  market: Market
  /** The market's URL prefix, like `/fr-fr`, empty in the default market */
  prefix: string
  /** The segments of the page's path without the prefix, like `['products', 'classic-tee']`, none for the home page */
  segments: string[]
  /** The query of the twin's own URL, like `?sort_by=price-ascending`, see `twinQuery` */
  query: URLSearchParams
}

/**
 * The market and page of a route: a non-default market's prefix, like `/fr-fr/products/classic-tee`, or the default
 * market, like `/products/classic-tee`. The default market has no prefix, so `/en-us/...` is no page, like in the app
 */
const resolveRoute = (event: H3Event, route: string): AgentRoute => {
  const [first, ...rest] = route.split('/').filter(Boolean)
  const prefixed = !!first && first !== defaultMarket.code && markets.some(market => market.code === first)
  const { locales } = useAppConfig().store

  return {
    market: resolveMarket(prefixed ? first : defaultMarket.code, locales),
    prefix: prefixed ? `/${first}` : '',
    segments: prefixed ? rest : [first, ...rest].filter((segment): segment is string => !!segment),
    query: twinQuery(event, route)
  }
}

/**
 * The query string of the twin being served: only when the request is the twin of this very route, like
 * `/raw/collections/men.md?sort_by=title-ascending` for `/collections/men`. A twin read from another request, like
 * `llms-full.txt` or the assistant, gets the page without a query
 */
const twinQuery = (event: H3Event, route: string) => {
  const { pathname, search } = getRequestURL(event)
  let path = pathname

  try {
    path = decodeURIComponent(pathname)
  } catch {
    // A malformed escape is no twin's path
  }

  return path === `/raw${route === '/' ? '/index' : route}.md` ? new URLSearchParams(search) : new URLSearchParams()
}

/** A document's lines, `false`, `null` and `undefined` left out, with at most one blank line between blocks */
const document = (lines: Array<string | false | null | undefined>) =>
  lines.filter(line => typeof line === 'string').join('\n').replace(/\n{3,}/g, '\n\n').trim()

/** A path segment of a link, so a handle with any character keeps the link whole */
const segment = (value: string) => encodeURIComponent(value)

/** A price in the market's currency and number format, with the currency code that tells `$` apart between markets */
const formatPrice = (amount: number, currencyCode: string, market: Market) =>
  `${formatMoney(amount, currencyCode, market.code)} ${currencyCode.toUpperCase()}`

/** A price as the cards and the product page show it, with the price before a sale crossed out */
const formatProductPrice = (price: ProductPrice, market: Market) => isDiscounted(price)
  ? `${formatPrice(price.amount, price.currencyCode, market)} (was ${formatPrice(price.originalAmount, price.currencyCode, market)})`
  : formatPrice(price.amount, price.currencyCode, market)

/** A product of a list, like a card: its cheapest price, "from" when its variants differ, and when it can't be bought */
const formatProductCard = (card: ProductCard, route: AgentRoute) => {
  const link = `[${escapeLinkText(card.title)}](${route.prefix}/products/${segment(card.handle)})`

  if (!card.price || card.availability === 'unavailable') return `- ${link}: unavailable in this market`

  return `- ${link}: ${card.priceRange ? 'from ' : ''}${formatProductPrice(card.price, route.market)}${card.availability === 'sold-out' ? ', sold out' : ''}`
}

const englishNames = {
  country: new Intl.DisplayNames(['en'], { type: 'region' }),
  language: new Intl.DisplayNames(['en'], { type: 'language' })
}

/** Where a market's prices are for, like `EUR for France` */
const marketPrices = (market: Market) =>
  `${market.currencyCode.toUpperCase()} for ${englishNames.country.of(market.countryCode.toUpperCase()) ?? market.countryCode.toUpperCase()}`

/** The first sentence of a text on one line, for a list of pages */
const summary = (text?: string | null) => (text && oneLine(text).split(/(?<=[.!?])\s/)[0]?.trim()) || undefined

/**
 * The first sentence of a product description, which is markdown: without its syntax, enough for one line of
 * `llms.txt`
 */
const descriptionSummary = (markdown?: string | null) => summary(markdown
  ?.replace(/!?\[([^\]]*)\]\((?:[^()]|\([^()]*\))*\)/g, '$1')
  .replace(/<[^>]*>/g, '')
  .replace(/^\s{0,3}(?:#{1,6}|>|[-*+]|\d+\.)\s+/gm, '')
  .replace(/[*_`~]+/g, ''))

type AgentPages = NonNullable<H3EventContext['agentPages']>

/** What the pages a request renders share, see `H3EventContext.agentPages` */
const agentPages = (event: H3Event): AgentPages => event.context.agentPages ??= { memo: new Map(), degraded: false, rendering: false }

/**
 * A value read once per request, like a market's catalog: the pages a request renders share it, like the listings of
 * `llms-full.txt` or a listing and its tabs
 */
const perRequest = <T>(event: H3Event, key: string, read: () => Promise<T>) => {
  const { memo } = agentPages(event)

  if (!memo.has(key)) memo.set(key, read())

  return memo.get(key) as Promise<T>
}

/** A backend read of a page, given up after `TIMEOUT`, or when the whole response is given up, see `FULL_TIMEOUT` */
const timed = <T>(event: H3Event, read: (signal: AbortSignal) => Promise<T>, seconds = TIMEOUT) =>
  withTimeout(read, seconds, agentPages(event).signal)

/** Both menus of `content/menus.yml` in a language, told apart like the header does */
const readMenus = (event: H3Event, language: string) => perRequest(event, `menus:${language}`, async () => {
  const file = await queryCollection(event, 'menus').first()

  return {
    main: toMenuLinks(file?.['main-menu'], language, defaultMarket.language)
  }
})

/**
 * A page that was rendered with less than its page shows, like without the catalog's category counts. It's served, but
 * neither the CDN nor the browser keeps it, like the pages, see `skipPageCache`. Pages rendered for the server's cache
 * only say so, and that render isn't kept, see `readFullDocuments`
 */
const skipCache = (event: H3Event) => {
  const pages = agentPages(event)

  pages.degraded = true

  if (!pages.rendering) noStore(event)
}

/** The response is kept neither by the CDN nor by the browser, unless it's already on its way */
const noStore = (event: H3Event) => {
  if (event.node.res.headersSent) return

  setResponseHeader(event, 'cache-control', 'no-store')
  removeResponseHeader(event, 'cdn-cache-control')
}

/** The catalog of a market, read once per request */
const readCatalog = (event: H3Event, market: Market) => perRequest(event, `catalog:${market.code}`, () =>
  timed(event, signal => loadCatalog(useServerCatalogClient(event, market), { signal })))

/** The catalog of a market with its departments and types, see `catalogSections` */
const loadSections = async (event: H3Event, route: AgentRoute) => {
  const client = useServerCatalogClient(event, route.market)
  const [catalog, menus] = await Promise.all([
    readCatalog(event, route.market),
    readMenus(event, route.market.language)
  ])

  // Without the category counts, empty categories show too: served, not cached, like the listing pages
  if (!catalog.counted) skipCache(event)

  return { client, catalog, menu: menus.main, ...catalogSections(catalog, menus.main, useAppConfig().store.collection.hidden) }
}

/** The collections and categories the home page and `llms.txt` offer: departments, collections, then types */
const offeredEntries = (catalog: Catalog, menu: Parameters<typeof menuCollectionHandles>[0]) => {
  const linked = menuCollectionHandles(menu).flatMap(handle => findCatalogEntry(catalog, handle) ?? [])

  return [...new Set([...linked, ...sortByMenu(catalog.collections, menu), ...catalog.categories.filter(isOfferedCategory)])]
}

const getHome = async (event: H3Event, route: AgentRoute) => {
  const { store } = useAppConfig()
  const message = (key: string) => serverMessage(route.market.language, key)
  const backend = hasServerBackend(event)

  const home = backend
    ? await (async () => {
        const { client, catalog, menu } = await loadSections(event, route)
        const collection = catalog.collections.find(collection => collection.handle === store.collection.featured)
        const products = await timed(event, signal => loadProductCards(client, route.market, { ...collection && catalogEntryFilter(collection), limit: 4 }, { signal }))

        return { entries: offeredEntries(catalog, menu), featured: !!collection, products }
      })()
    : { entries: [], featured: false, products: [] }

  return {
    title: store.shopName,
    description: message('seo.description'),
    markdown: document([
      `# ${escapeMarkdownText(store.shopName)}`,
      '',
      `> ${escapeMarkdownText(message('seo.description'))}`,
      '',
      `Prices on this version of the store are in ${marketPrices(route.market)}.`,
      '',
      '## Collections',
      '',
      `- [${escapeLinkText(message('collection.allProducts.title'))}](${route.prefix}/collections/all)`,
      ...home.entries.map(entry => `- [${escapeLinkText(entry.title)}](${route.prefix}/collections/${segment(entry.handle)})`),
      '',
      home.products.length > 0 && `## ${escapeMarkdownText(message(home.featured ? 'home.products.featured.title' : 'home.products.newest.title'))}`,
      home.products.length > 0 && '',
      ...home.products.map(card => formatProductCard(card, route)),
      '',
      '## Markets',
      '',
      'Every page is available in each market under its prefix, with that market\'s language, prices and availability.',
      '',
      ...markets.map(market => `- [${market.code}](${market.code === defaultMarket.code ? '/' : `/${market.code}`}): ${englishNames.language.of(market.language) ?? market.language}, prices in ${marketPrices(market)}`)
    ])
  }
}

/** The availability of a variant as the product page tells it */
const variantAvailability = (variant: ProductVariant) => {
  if (!variant.price) return 'Unavailable in this market'
  if (!variant.inStock) return 'Sold out'

  return variant.lowStock && variant.quantity !== undefined ? `Only ${variant.quantity} left` : 'In stock'
}

const getProduct = async (event: H3Event, route: AgentRoute, handle: string) => {
  if (!hasServerBackend(event) || handle.length > MAX_HANDLE_LENGTH || !isProductHandle(handle)) return null

  const client = useServerCatalogClient(event, route.market)
  const [product, menus] = await Promise.all([
    timed(event, signal => loadProduct(client, route.market, handle, { signal })),
    readMenus(event, route.market.language)
  ])

  if (!product) return null

  const { department, types } = productSections(product, menus.main, useAppConfig().store.collection.hidden)
  const [variant] = product.variants
  const single = product.variants.length === 1 && !product.options.some(option => option.values.length > 1)
  const description = product.description ? await untrustedToMarkdown(product.description) : ''
  const thumbnail = markdownUrl(product.thumbnail)

  return {
    title: oneLine(product.title),
    description: descriptionSummary(product.description),
    markdown: document([
      `# ${escapeMarkdownText(product.title)}`,
      '',
      thumbnail && `![${escapeLinkText(product.title)}](${thumbnail})`,
      thumbnail && '',
      department && `- Department: [${escapeLinkText(department.title)}](${route.prefix}/collections/${segment(department.handle)})`,
      types.length > 0 && `- Type: ${types.map(type => `[${escapeLinkText(type.title)}](${route.prefix}/collections/${segment(type.handle)})`).join(', ')}`,
      product.collection && `- Collection: [${escapeLinkText(product.collection.title)}](${route.prefix}/collections/${segment(product.collection.handle)})`,
      product.material && `- Material: ${escapeMarkdownText(product.material)}`,
      single && variant && `- Price: ${variant.price ? formatProductPrice(variant.price, route.market) : 'none in this market'}`,
      single && variant && `- Availability: ${variantAvailability(variant)}`,
      ...product.options
        .filter(option => option.values.length > 1)
        .map(option => `- ${escapeMarkdownText(option.title)}: ${option.values.map(value => escapeMarkdownText(value.value)).join(', ')}`),
      !product.variants.length && '- Availability: Unavailable in this market',
      '',
      description,
      ...(!single && product.variants.length
        ? [
            '',
            '## Variants',
            '',
            '| Variant | Price | Availability |',
            '| --- | --- | --- |',
            ...product.variants.map(variant => `| ${escapeTableCell(variant.title)} | ${variant.price ? escapeTableCell(formatProductPrice(variant.price, route.market)) : '-'} | ${variantAvailability(variant)} |`)
          ]
        : [])
    ])
  }
}

/** Whether a URL segment can be a product handle: Medusa's own rule, lower case letters of any script, digits and hyphens */
const isProductHandle = (value: string) => /^[\p{Ll}\p{Lo}\p{Lm}\p{N}]+(?:-[\p{Ll}\p{Lo}\p{Lm}\p{N}]+)*$/u.test(value)

/** The name of a sort, like the sort menu's */
const SORT_NAMES: Record<ListingSort, string> = {
  'collection-default': 'featured, newest first',
  'relevance': 'relevance',
  'title-ascending': 'title, A to Z',
  'title-descending': 'title, Z to A',
  'price-ascending': 'price, low to high',
  'price-descending': 'price, high to low',
  'created-ascending': 'date, old to new',
  'created-descending': 'date, new to old'
}

/** The filters of a listing URL as a sentence, with the labels of its types and tags */
const describeFilters = (filters: ListingFilters, labels: { types: CatalogEntry[], tags: { id: string, value: string }[] }, market: Market) => [
  filters.types.length > 0 && `type ${filters.types.map(id => labels.types.find(type => type.id === id)?.title ?? id).join(' or ')}`,
  ...filters.options.map(option => `${option.title} ${option.values.join(' or ')}`),
  filters.tags.length > 0 && `tag ${filters.tags.map(id => labels.tags.find(tag => tag.id === id)?.value ?? id).join(' or ')}`,
  filters.price.min !== undefined && `price from ${formatPrice(filters.price.min, market.currencyCode, market)}`,
  filters.price.max !== undefined && `price up to ${formatPrice(filters.price.max, market.currencyCode, market)}`,
  filters.onSale && 'on sale'
].filter((filter): filter is string => !!filter).map(escapeMarkdownText).join(', ')

/**
 * The products of a listing page for its query string, like the page: its sort, filters and page, the same number of
 * products per page. A page it doesn't have is a 404, see `ListingPageNotFoundError`
 */
const readListing = async (event: H3Event, route: AgentRoute, scope: ListingScope | undefined, sorts: readonly ListingSort[], term?: string) => {
  const { store } = useAppConfig()
  const params = parseListingParams(route.query, sorts)
  const filters = parseListingFilters(route.query)

  if (!hasServerBackend(event) || (sorts === SEARCH_SORTS && !term)) {
    assertListingPage(params.page, 1)

    return { params, filters, listing: { products: [], count: 0, page: params.page, pageCount: 1 } }
  }

  const listing = await timed(event, signal => loadListing(useServerCatalogClient(event, route.market), route.market, {
    scope,
    filters,
    term,
    sort: params.sort,
    page: params.page,
    perPage: store.collection.perPage
  }, { signal }))

  return { params, filters, listing }
}

/** The lines about a listing's products: how many, in what order, with which filters, then the products and pages */
const listingLines = async (event: H3Event, route: AgentRoute, path: string, read: Awaited<ReturnType<typeof readListing>>, types: CatalogEntry[]) => {
  const { params, filters, listing } = read
  const filtered = hasListingFilters(filters)
  const tags = filters.tags.length && hasServerBackend(event)
    ? await perRequest(event, `tags:${route.market.code}`, () => timed(event, signal => loadProductTags(useServerCatalogClient(event, route.market), { signal })))
    : []

  // The page's own URL for another page, every other parameter kept, as a twin
  const pageLink = (page: number) => {
    const search = listingPageSearch(route.query.toString(), page)

    return `${route.prefix}${path}.md${search ? `?${search}` : ''}`
  }

  return [
    `${listing.count} ${listing.count === 1 ? 'product' : 'products'}, priced in ${marketPrices(route.market)}, sorted by ${SORT_NAMES[params.sort]}.${listing.pageCount > 1 ? ` Page ${listing.page} of ${listing.pageCount}.` : ''}`,
    filtered && `Filtered on ${describeFilters(filters, { types, tags }, route.market)}.`,
    '',
    '## Products',
    '',
    ...listing.products.length ? listing.products.map(card => formatProductCard(card, route)) : ['No products match.'],
    '',
    listing.page > 1 && `- [Previous page](${pageLink(listing.page - 1)})`,
    listing.page < listing.pageCount && `- [Next page](${pageLink(listing.page + 1)})`
  ]
}

const getListing = async (event: H3Event, route: AgentRoute, handle: string, typeHandle?: string) => {
  const message = (key: string) => serverMessage(route.market.language, key)
  const backend = hasServerBackend(event)
  const sections = backend ? await loadSections(event, route) : undefined

  // Every product, like `/collections/all`, which isn't a collection of the store
  const all = handle === 'all' && !typeHandle
  const resolved = all ? undefined : sections && resolveListing(sections.catalog, sections.types, handle, typeHandle)

  if (!all && !resolved) return null

  const entry = resolved?.entry
  const type = resolved?.type
  const path = `/collections/${segment(handle)}${type ? `/${segment(type.handle)}` : ''}`

  // The tabs of the page: a department's types or the sub-items of its menu item, else every type
  const department = sections && !all ? sections.departments.find(department => department.id === entry?.id) : undefined
  const item = department && sections?.menu.find(item => item.kind === 'collection' && item.handle === department.handle)
  const tabs = !sections
    ? []
    : department
      ? item?.children.length
        ? item.children.map(child => ({ title: child.label, path: child.to }))
        : await perRequest(event, `types:${route.market.code}:${department.id}`, () =>
            timed(event, signal => loadDepartmentTypes(sections.client, department, sections.types, sections.catalog, { signal })))
            .then(types => types.map(type => ({ title: type.title, path: `/collections/${segment(department.handle)}/${segment(type.handle)}` })))
            .catch(() => {
              skipCache(event)

              return []
            })
      : sections.types.map(type => ({ title: type.title, path: `/collections/${segment(type.handle)}` }))

  // A tab's link: a page of the store in the market, or an address of the menu file, by the rule of `markdownUrl`
  const tabLine = (tab: { title: string, path: string }) => {
    const target = tab.path.startsWith('/') ? `${route.prefix}${tab.path}` : markdownUrl(tab.path)

    return target ? `- [${escapeLinkText(tab.title)}](${target})` : `- ${escapeMarkdownText(tab.title)}`
  }

  try {
    const read = await readListing(event, route, resolved?.scope, COLLECTION_SORTS)
    const { params, filters, listing } = read

    // A later page in the default order without filters keeps its number in its canonical URL, like the page, see
    // `useListing`. Only the twin of this request's own URL has a page other than the first, see `twinQuery`
    if (listing.page >= 2 && listing.page <= listing.pageCount && params.sort === COLLECTION_SORTS[0] && !hasListingFilters(filters)) {
      event.context.twinCanonicalPage = listing.page
    }

    const title = all ? message('collection.allProducts.title') : [type?.title, entry?.title].filter(Boolean).join(' | ')
    const description = all ? message('collection.allProducts.description') : entry?.description

    return {
      title: oneLine(title),
      description: summary(description),
      markdown: document([
        `# ${escapeMarkdownText(title)}`,
        '',
        description && escapeMarkdownText(description),
        description && '',
        ...await listingLines(event, route, path, read, sections?.types ?? []),
        ...tabs.length
          ? [
              '',
              department ? `## ${escapeMarkdownText(entry!.title)} by type` : '## Types',
              '',
              ...department ? [`- [${escapeLinkText(serverMessage(route.market.language, 'collection.tabs.all'))}](${route.prefix}/collections/${segment(department.handle)})`] : [],
              ...tabs.map(tabLine)
            ]
          : []
      ])
    }
  } catch (error) {
    if (error instanceof ListingPageNotFoundError) return null

    throw error
  }
}

const getSearch = async (event: H3Event, route: AgentRoute) => {
  // Results stay fresh and depend on the term, like the search page
  setResponseHeader(event, 'cache-control', 'no-store')
  removeResponseHeader(event, 'cdn-cache-control')

  const message = (key: string, params?: Record<string, string>) => serverMessage(route.market.language, key, params)
  const { term } = parseListingParams(route.query, SEARCH_SORTS)

  if (!term) {
    return {
      title: message('search.label'),
      markdown: document([
        `# ${escapeMarkdownText(message('search.label'))}`,
        '',
        `Add the terms to search for in \`q\`, like \`${route.prefix}/search.md?q=hoodie\`. Products are matched on their titles and descriptions in every language of the store, and listed most relevant first, priced in ${marketPrices(route.market)}.`
      ])
    }
  }

  try {
    const [read, content] = await Promise.all([
      readListing(event, route, undefined, SEARCH_SORTS, term),
      listSearchContent(event, route.market.language)
    ])
    const title = message('search.results', { term })
    // The articles, pages and policies the search palette suggests for the term, on the first page
    const matches = read.listing.page === 1 ? matchSearch(content, term, entry => [entry.title, entry.description, entry.tags]) : []

    return {
      title: oneLine(title),
      markdown: document([
        `# ${escapeMarkdownText(title)}`,
        '',
        ...await listingLines(event, route, '/search', read, []),
        ...matches.length
          ? [
              '',
              '## Articles and pages',
              '',
              ...matches.map(entry => `- [${escapeLinkText(entry.title)}](${route.prefix}${entry.path})${entry.description ? `: ${escapeMarkdownText(summary(entry.description) ?? '')}` : ''}`)
            ]
          : [],
        read.listing.count === 0 && '',
        read.listing.count === 0 && `Browse [${escapeLinkText(message('collection.allProducts.title'))}](${route.prefix}/collections/all) instead.`
      ])
    }
  } catch (error) {
    if (error instanceof ListingPageNotFoundError) return null

    throw error
  }
}

/** A page or a policy: the file's own markdown under its title */
const getContentPage = async (event: H3Event, route: AgentRoute, collection: 'pages' | 'policies', handle: string) => {
  if (!isContentHandle(handle)) return null

  const file = await findContentFile(event, route.market.language, collection, `${collection}/${handle}`)

  if (!file) return null

  return {
    title: oneLine(file.title),
    description: file.description && oneLine(file.description),
    markdown: document([`# ${escapeMarkdownText(file.title)}`, '', contentFileMarkdown(file.rawbody, route.prefix)])
  }
}

const getArticle = async (event: H3Event, route: AgentRoute, blogHandle: string, articleHandle: string) => {
  if (!isContentHandle(blogHandle) || !isContentHandle(articleHandle)) return null

  const { language } = route.market
  const [blog, article, file] = await Promise.all([
    findBlog(event, language, blogHandle),
    findArticle(event, language, blogHandle, articleHandle),
    findContentFile(event, language, 'articles', `blogs/${blogHandle}/${articleHandle}`)
  ])

  if (!blog || !article || !file) return null

  return {
    title: oneLine(article.title),
    description: article.description && oneLine(article.description),
    updatedAt: article.date,
    markdown: document([
      `# ${escapeMarkdownText(article.title)}`,
      '',
      `Published on ${escapeMarkdownText(article.date)} by ${escapeMarkdownText(article.author)} in [${escapeLinkText(blog.title)}](${route.prefix}/blogs/${segment(blog.handle)}).${article.tags.length ? ` Tags: ${article.tags.map(escapeMarkdownText).join(', ')}.` : ''}`,
      '',
      contentFileMarkdown(file.rawbody, route.prefix)
    ])
  }
}

const getBlog = async (event: H3Event, route: AgentRoute, handle: string) => {
  if (!isContentHandle(handle)) return null

  const blog = await findBlog(event, route.market.language, handle)

  if (!blog) return null

  const articles = await listArticles(event, route.market.language, { blog: blog.handle })

  return {
    title: oneLine(blog.title),
    description: blog.description && oneLine(blog.description),
    markdown: document([
      `# ${escapeMarkdownText(blog.title)}`,
      '',
      blog.description && escapeMarkdownText(blog.description),
      blog.description && '',
      ...articles.length
        ? articles.map(article => `- [${escapeLinkText(article.title)}](${route.prefix}/blogs/${segment(blog.handle)}/${segment(article.handle)}), ${escapeMarkdownText(article.date)}: ${escapeMarkdownText(article.description)}`)
        : ['No articles yet.']
    ])
  }
}

const getBlogs = async (event: H3Event, route: AgentRoute) => {
  const message = (key: string) => serverMessage(route.market.language, key)
  const [blogs, articles] = await Promise.all([listBlogs(event, route.market.language), listArticles(event, route.market.language)])

  const articleCount = (handle: string) => {
    const count = articles.filter(article => article.blog === handle).length

    return `${count || 'No'} article${count === 1 ? '' : 's'}`
  }

  return {
    title: message('blogs.title'),
    description: message('blogs.description'),
    markdown: document([
      `# ${escapeMarkdownText(message('blogs.title'))}`,
      '',
      escapeMarkdownText(message('blogs.description')),
      '',
      ...blogs.map(blog => `- [${escapeLinkText(blog.title)}](${route.prefix}/blogs/${segment(blog.handle)}): ${articleCount(blog.handle)}`)
    ])
  }
}

/** A route's document, `null` for a page that doesn't exist or has no markdown version */
const getDocument = async (event: H3Event, route: string) => {
  const page = resolveRoute(event, route)
  const [type, handle, child, ...rest] = page.segments

  if (rest.length) return null
  if (!type) return getHome(event, page)
  if (type === 'search') return handle ? null : getSearch(event, page)
  if (type === 'blogs' && !handle) return getBlogs(event, page)
  if (!handle) return null

  switch (type) {
    case 'products':
      return child ? null : getProduct(event, page, handle)
    case 'collections':
      return getListing(event, page, handle, child)
    case 'pages':
    case 'policies':
      return child ? null : getContentPage(event, page, type, handle)
    case 'blogs':
      return child ? getArticle(event, page, handle, child) : getBlog(event, page, handle)
    default:
      return null
  }
}

/** A page `llms.txt`, `llms-full.txt` and `/sitemap.md` list */
interface AgentEntry {
  route: string
  title: string
  description?: string
  section: string
}

/**
 * Every page of the default market `llms.txt`, `llms-full.txt` and `/sitemap.md` list: the home page, the collections
 * and categories the home page offers, every product, the pages, the blogs and their articles, and the policies. The
 * other markets have the same pages under their prefix, which `llms.txt` says. The module writes each title and
 * description into a line of its own, by the rule of `escapeListedText`. Routes are written as they read, the module
 * encodes them
 */
const listAgentEntries = async (event: H3Event): Promise<AgentEntry[]> => {
  const market = resolveMarket(defaultMarket.code, useAppConfig().store.locales)
  const { language } = market
  const message = (key: string) => serverMessage(language, key)

  const [store, pages, blogs, articles, policies] = await Promise.all([
    hasServerBackend(event)
      ? (async () => {
          const [catalog, menus, products] = await Promise.all([
            readCatalog(event, market),
            readMenus(event, language),
            timed(event, signal => loadStoreProducts(useServerCatalogClient(event, market), 'handle,title,description', signal), STORE_INDEX_TIMEOUT)
          ])

          return { entries: offeredEntries(catalog, menus.main), products }
        })()
      : { entries: [], products: [] },
    listPages(event, language, 'pages'),
    listBlogs(event, language),
    listArticles(event, language),
    listPages(event, language, 'policies')
  ])

  const entry = (route: string, section: string, title: string, description?: string): AgentEntry => ({
    route,
    section,
    title: escapeListedText(title),
    description: description ? escapeListedText(description) : undefined
  })

  return [
    entry('/', 'Shop', useAppConfig().store.shopName),
    entry('/collections/all', 'Collections', message('collection.allProducts.title'), 'Every product of the store, newest first.'),
    ...store.entries.map(item => entry(`/collections/${item.handle}`, 'Collections', item.title, summary(item.description))),
    ...store.products.map(product => entry(`/products/${product.handle}`, 'Products', product.title, descriptionSummary(product.description))),
    ...pages.map(page => entry(`/pages/${page.handle}`, 'Pages', page.title, summary(page.description))),
    ...blogs.length ? [entry('/blogs', 'Blog', message('blogs.title'), message('blogs.description'))] : [],
    ...blogs.flatMap(blog => [
      entry(`/blogs/${blog.handle}`, 'Blog', blog.title, summary(blog.description)),
      ...articles
        .filter(article => article.blog === blog.handle)
        .map(article => entry(`/blogs/${blog.handle}/${article.handle}`, 'Blog', article.title, summary(article.description)))
    ]),
    ...policies.map(policy => entry(`/policies/${policy.handle}`, 'Policies', policy.title, summary(policy.description)))
  ]
}

type AgentDocument = NonNullable<Awaited<ReturnType<typeof getDocument>>>

/** Every page `llms-full.txt` shows, and whether one was rendered with less than its page shows */
interface FullDocuments {
  entries: AgentEntry[]
  documents: Record<string, AgentDocument | null>
  degraded: boolean
}

/** Whether the request is `llms-full.txt`, which shows every page of `listAgentEntries` */
const isFullDocument = (event: H3Event) => getRequestURL(event).pathname === '/llms-full.txt'

/**
 * Every page of `llms-full.txt`, rendered at once and kept by the server for `FULL_MAX_AGE`, then refreshed in the
 * background, like the sitemap's catalog. A request reads the catalog, the menus, the category counts and each
 * department's types once for all its pages, see `perRequest`, and sends a few catalog requests at a time, see
 * `CATALOG_CONCURRENCY`. Past `FULL_TIMEOUT` every read is aborted and the render fails: nothing keeps it, and an earlier
 * render is served while it lasts. A render with less than its pages show is served without being kept
 */
const readFullDocuments = defineCachedFunction(async (event: H3Event): Promise<FullDocuments> => {
  // Its own reads, which a refresh in the background keeps apart from the response it runs next to
  const pages: AgentPages = event.context.agentPages = { memo: new Map(), degraded: false, rendering: true }

  return withTimeout(async (signal) => {
    pages.signal = signal

    const entries = await listAgentEntries(event)
    const documents: Record<string, AgentDocument | null> = {}

    await Promise.all(entries.map(async ({ route }) => {
      documents[route] = await getDocument(event, route)
    }))

    return { entries, documents, degraded: pages.degraded }
  }, FULL_TIMEOUT)
}, {
  name: 'agent-full-documents',
  maxAge: FULL_MAX_AGE,
  swr: true,
  getKey: () => defaultMarket.code,
  validate: entry => !!entry.value && !entry.value.degraded
})

const fullRequests = new WeakMap<H3Event, Promise<FullDocuments>>()

/**
 * `llms-full.txt`'s pages, read once for the request's list and each of its pages, the response not kept when they were
 * rendered with less than they show
 */
const fullDocuments = (event: H3Event) => {
  let full = fullRequests.get(event)

  if (!full) {
    full = readFullDocuments(event).then((documents) => {
      if (documents.degraded) noStore(event)

      return documents
    })
    fullRequests.set(event, full)
  }

  return full
}

export default defineAgentContentSource({
  // Only the whole list: `llms.txt` hands each of its sections here, and none of them selects pages. For
  // `llms-full.txt`, an error here fails the whole response, where the module would leave out a page that fails
  async list(selector, agentEvent) {
    if (selector) return null

    const event = agentEvent as H3Event

    return isFullDocument(event) ? (await fullDocuments(event)).entries : listAgentEntries(event)
  },

  // The module types events for both Nitro 2 and `nuxt/server`, this template runs on Nitro 2
  async get(route, agentEvent) {
    const event = agentEvent as H3Event

    try {
      if (isFullDocument(event)) {
        const { documents } = await fullDocuments(event)

        if (Object.hasOwn(documents, route)) return documents[route] ?? null
      }

      return await getDocument(event, route)
    } catch (error) {
      // `llms-full.txt` leaves out a page that fails and is sent without it: it must not be kept either
      skipCache(event)

      throw error
    }
  }
})
