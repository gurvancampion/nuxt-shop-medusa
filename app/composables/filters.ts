/**
 * What the filter panel of a listing needs besides the URL: the counts, the types it offers and the labels of the ids in
 * the URL. See `useListing`
 */
export interface ListingFilterData {
  /** The counts of the listing's filter values and its price bounds, missing when there are none, like without a backend */
  facets?: ListingFacets
  /**
   * The types the type filter offers, in the order of the tabs. None on a page that already lists one type: its tabs
   * switch to another
   */
  types: { id: string, title: string }[]
  /** Category names and tag texts by id, translated in the market's language */
  labels: { categories: Record<string, string>, tags: Record<string, string> }
  /** The market's currency, the price filter's */
  currencyCode: string
}

/** A value of a filter group, as the panel shows it */
export interface FilterValue {
  /** The query parameter that applies it, see `FILTER_PARAMS` */
  name: string
  value: string
  label: string
  /** How many products the listing would have with it picked too. Missing when it isn't known */
  count?: number
  applied: boolean
  /** Its colour, when every value of its option has one in the `store.swatches` app config */
  swatch?: string
}

/** A filter group of the panel: a list of values, or the price range */
export interface FilterGroup {
  key: FilterGroupKey
  kind: 'values' | 'price'
  label: string
  values: FilterValue[]
  /** How many of its values are applied */
  applied: number
}

/** An applied filter, as a chip that links to the listing without it */
export interface FilterChip {
  key: string
  label: string
  to: string
}

/** How long the tag labels may take, in seconds. Without them, tags show no filter and the page isn't cached */
const TAGS_TIMEOUT = 3

/**
 * The store's product tags in the page's market, translated, read once and kept for the visit. While `enabled` is
 * false, nothing is loaded, see `useCatalog`
 */
export const useProductTags = (options: { enabled?: MaybeRefOrGetter<boolean> } = {}) => {
  const market = useMarket()
  const enabled = () => toValue(options.enabled) ?? true

  return useAsyncData(() => `product-tags-${market.value.code}${enabled() ? '' : '-disabled'}`, async (nuxtApp) => {
    if (!hasBackend(nuxtApp) || !enabled()) return []

    return await withTimeout(signal => loadProductTags(nuxtApp.$catalog, { signal }), TAGS_TIMEOUT)
  }, {
    getCachedData: keepCachedData
  })
}

const byId = <T extends { id: string }>(entries: T[], label: (entry: T) => string) =>
  Object.fromEntries(entries.map(entry => [entry.id, label(entry)]))

/** The labels of the ids a listing URL can filter on: every category of the catalog, every tag */
export const filterLabels = (catalog: Catalog | null | undefined, tags: CatalogTag[] | null | undefined): ListingFilterData['labels'] => ({
  categories: byId(catalog?.categories ?? [], category => category.title),
  tags: byId(tags ?? [], tag => tag.value)
})

/** The price filter's amounts, like `$20` or `20 €`, whole when they are */
export const useFilterMoney = (currencyCode: () => string | undefined) => {
  const { locale } = useI18n()

  return (amount: number) => {
    const currency = currencyCode()

    if (!currency) return String(amount)

    return Number.isInteger(amount)
      ? new Intl.NumberFormat(locale.value, { style: 'currency', currency: currency.toUpperCase(), maximumFractionDigits: 0 }).format(amount)
      : formatMoney(amount, currency, locale.value)
  }
}

/**
 * The applied filters of the current URL as chips, each linking to the same URL without it and from its first page, and
 * the page without any filter
 */
export const useFilterChips = (options: { filters?: ListingFilterData, term?: string }) => {
  const route = useRoute()
  const search = useRouteSearch()
  const { t } = useI18n()
  const money = useFilterMoney(() => options.filters?.currencyCode)

  const without = (remove: (name: string, value: string) => boolean) => {
    const params = new URLSearchParams([...new URLSearchParams(search.value)]
      .filter(([name, value]) => name !== LISTING_PARAMS.page && !remove(name, value)))

    return params.size ? `${route.path}?${params}` : route.path
  }

  const chips = computed<FilterChip[]>(() => {
    const applied = parseListingFilters(search.value)
    const labels = options.filters?.labels
    const price = applied.price
    // Read like `parseListingFilters` does, which trims values and option titles
    const chip = (name: string, value: string, label: string) => ({
      key: `${name}=${value}`,
      label,
      to: without((n, v) => v.trim() === value && (n === name || (n.startsWith(FILTER_PARAMS.option) && `${FILTER_PARAMS.option}${n.slice(FILTER_PARAMS.option.length).trim()}` === name)))
    })

    return [
      ...applied.types.map(id => chip(FILTER_PARAMS.type, id, labels?.categories[id] ?? t('filters.active'))),
      ...applied.options.flatMap(option => option.values.map(value => chip(`${FILTER_PARAMS.option}${option.title}`, value, value))),
      ...applied.tags.map(id => chip(FILTER_PARAMS.tag, id, labels?.tags[id] ?? t('filters.active'))),
      ...price.min !== undefined || price.max !== undefined
        ? [{
            key: 'price',
            label: price.min !== undefined && price.max !== undefined
              ? t('filters.price.range', { min: money(price.min), max: money(price.max) })
              : price.min !== undefined ? t('filters.price.from', { min: money(price.min) }) : t('filters.price.upTo', { max: money(price.max!) }),
            to: without(name => name === FILTER_PARAMS.priceMin || name === FILTER_PARAMS.priceMax)
          }]
        : [],
      ...applied.onSale ? [{ key: 'onSale', label: t('filters.onSale'), to: without(name => name === FILTER_PARAMS.onSale) }] : []
    ]
  })

  // The term alone on the search page, nothing on a listing. The sort goes too, like in the template
  const clearPath = computed(() => options.term ? `${route.path}?${new URLSearchParams({ [LISTING_PARAMS.term]: options.term })}` : route.path)

  return { chips, clearPath }
}

/**
 * The filter groups of the panel: the type, each option, the tags, the price and on sale. A value shows when it would
 * leave products or when it is applied, so an applied value can always be taken off. The values and counts come from
 * the listing's data, whether they are applied from the current URL, so a click shows at once
 */
export const useFilterGroups = (options: { filters?: ListingFilterData }) => {
  const search = useRouteSearch()
  const { t, locale } = useI18n()
  const { store } = useAppConfig()
  const swatchOf = useSwatch()

  const rank = computed(() => new Map(store.filters.valueOrder.map((value, index) => [value.toLocaleLowerCase(), index])))

  // The values of `valueOrder` first, in its order, then the others in natural order: `9` before `10`
  const compare = (a: string, b: string) => {
    const rankA = rank.value.get(a.toLocaleLowerCase()) ?? Infinity
    const rankB = rank.value.get(b.toLocaleLowerCase()) ?? Infinity

    return rankA !== rankB ? rankA - rankB : a.localeCompare(b, locale.value, { numeric: true })
  }

  // The count of a value, 0 when its facet holds every value but this one, unknown when the facet was cut at its limit
  const countOf = (facet: FacetCounts | undefined, value: string) =>
    facet?.counts[value] ?? (facet?.complete ? 0 : undefined)

  return computed<FilterGroup[]>(() => {
    const data = options.filters

    if (!data) return []

    const applied = parseListingFilters(search.value)
    const facets = data.facets

    // Values with a label that would leave products, and every applied one, with the label of its id when known
    const group = (key: FilterGroupKey, label: string, name: string, entries: { value: string, label?: string, count?: number }[], appliedValues: string[]): FilterGroup => {
      const values = [
        ...entries
          .filter(entry => entry.label !== undefined && ((entry.count ?? 0) > 0 || appliedValues.includes(entry.value)))
          .map(entry => ({ name, value: entry.value, label: entry.label!, count: entry.count, applied: appliedValues.includes(entry.value) })),
        ...appliedValues
          .filter(value => !entries.some(entry => entry.label !== undefined && entry.value === value))
          .map(value => ({ name, value, label: entries.find(entry => entry.value === value)?.label ?? t('filters.active'), count: entries.find(entry => entry.value === value)?.count, applied: true }))
      ]

      return { key, kind: 'values', label, values, applied: values.filter(value => value.applied).length }
    }

    // The types on offer, and an applied category that isn't one of them, with its name when it has one
    const typeGroup = group('type', t('filters.groups.type'), FILTER_PARAMS.type, [
      ...data.types.map(type => ({ value: type.id, label: type.title as string | undefined, count: countOf(facets?.categories, type.id) })),
      ...applied.types
        .filter(id => !data.types.some(type => type.id === id))
        .map(id => ({ value: id, label: data.labels.categories[id], count: countOf(facets?.categories, id) }))
    ], applied.types)

    const titles = [...new Set([...Object.keys(facets?.options ?? {}), ...applied.options.map(option => option.title)])]
      .sort((a, b) => a.localeCompare(b, locale.value))

    const optionGroups = titles.map((title) => {
      const facet = facets?.options[title]
      const appliedValues = applied.options.find(option => option.title === title)?.values ?? []
      const values = [...new Set([...Object.keys(facet?.counts ?? {}), ...appliedValues])].sort(compare)
      const result = group(optionGroupKey(title), title, `${FILTER_PARAMS.option}${title}`, values.map(value => ({ value, label: value, count: countOf(facet, value) })), appliedValues)

      // Swatches when every value has a colour, like the product page's options
      if (result.values.length && result.values.every(value => swatchOf(value.value))) {
        result.values = result.values.map(value => ({ ...value, swatch: swatchOf(value.value) }))
      }

      return result
    })

    const tagGroup = group('tag', t('filters.groups.tag'), FILTER_PARAMS.tag, [...new Set([...Object.keys(facets?.tags.counts ?? {}), ...applied.tags])]
      .map(id => ({ value: id, label: data.labels.tags[id], count: countOf(facets?.tags, id) }))
      .sort((a, b) => (a.label ?? '').localeCompare(b.label ?? '', locale.value)), applied.tags)

    const priceApplied = applied.price.min !== undefined || applied.price.max !== undefined
    const priceGroup: FilterGroup = { key: 'price', kind: 'price', label: t('filters.groups.price'), values: [], applied: priceApplied ? 1 : 0 }

    const saleGroup = group('onSale', t('filters.groups.sale'), FILTER_PARAMS.onSale, [{
      value: '1',
      label: t('filters.onSale'),
      count: facets ? facets.onSale : undefined
    }], applied.onSale ? ['1'] : [])

    return [
      typeGroup,
      ...optionGroups,
      tagGroup,
      ...facets?.price || priceApplied ? [priceGroup] : [],
      saleGroup
    ].filter(entry => entry.kind === 'price' || entry.values.length > 0)
  })
}
