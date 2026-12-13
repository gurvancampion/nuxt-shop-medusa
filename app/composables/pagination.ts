/** The pages of a list on screen: from `first` to `last`, out of `pageCount` */
export interface PageRange {
  first: number
  last: number
  pageCount: number
}

interface LoadedPages<T> extends PageRange {
  scope: string
  /** The URL query of the page loaded last, see `useRouteSearch` */
  search: string
  nodes: T[]
}

// The lists built by loading more, by scope and URL, so going back to one shows every page it had.
// Only the client writes it, a server render starts from the page in the URL
const visited = new Map<string, LoadedPages<{ id: string }>>()
const VISITED_MAX = 20

const pageOf = (search: string) => parseListingParams(search).page

const concat = <T extends { id: string }>(first: T[], second: T[]) => {
  const ids = new Set(first.map(node => node.id))

  return [...first, ...second.filter(node => !ids.has(node.id))]
}

const mergePages = <T extends { id: string }>(previous: LoadedPages<T> | undefined, next: LoadedPages<T>): LoadedPages<T> => {
  if (previous?.scope !== next.scope) return next
  if (previous.search === next.search) return previous
  if (listingListSearch(previous.search) !== listingListSearch(next.search)) return next

  // The page after the last one shown, so it goes below it. The first page shown still decides what comes before
  if (next.first === previous.last + 1) {
    return { ...next, first: previous.first, nodes: concat(previous.nodes, next.nodes) }
  }

  if (next.last === previous.first - 1) {
    return { ...next, last: previous.last, nodes: concat(next.nodes, previous.nodes) }
  }

  return next
}

/**
 * Keeps the pages of a list on screen as more load. The next and previous links stay plain `?page=` URLs, so crawlers
 * and visitors without JavaScript get one page each. With JavaScript, the page fetches the new URL as usual and this
 * adds its nodes below or above the ones already shown, instead of replacing them. A change of filters, sort or market
 * starts a new list. Coming back to a URL, like from a product, shows every page that was loaded there again
 */
export const useLoadMore = <T extends { id: string }>(options: {
  /** What the list is, like the market and the collection, beyond the URL query */
  scope: MaybeRefOrGetter<string>
  /** The URL query the data was loaded with, undefined while there is none */
  search: MaybeRefOrGetter<string | undefined>
  nodes: MaybeRefOrGetter<T[]>
  /** How many pages the list has */
  pageCount: MaybeRefOrGetter<number | undefined>
}) => {
  const routeSearch = useRouteSearch()

  const pages = shallowRef<LoadedPages<T>>()

  // The page just loaded on its own. On the server, where a watcher only runs once at setup, before the data has
  // loaded, it's what the list shows
  const current = computed<LoadedPages<T> | undefined>(() => {
    const search = toValue(options.search)

    if (search === undefined) return

    const page = pageOf(search)

    return { scope: toValue(options.scope), search, nodes: toValue(options.nodes), first: page, last: page, pageCount: toValue(options.pageCount) ?? page }
  })

  watch(current, (next) => {
    if (!next) {
      pages.value = undefined
      return
    }

    const key = `${next.scope}?${next.search}`
    const remembered = visited.get(key) as LoadedPages<T> | undefined

    // Back on a list that had more pages loaded, as long as it still holds the page just fetched
    if (!pages.value && remembered) {
      const ids = new Set(remembered.nodes.map(node => node.id))

      if (next.nodes.every(node => ids.has(node.id))) {
        pages.value = { ...remembered, pageCount: next.pageCount }
        return
      }
    }

    pages.value = mergePages(pages.value, next)

    if (import.meta.client) {
      visited.delete(key)
      visited.set(key, pages.value)

      if (visited.size > VISITED_MAX) visited.delete(visited.keys().next().value!)
    }
  }, { immediate: true })

  const shown = computed(() => pages.value ?? current.value)

  // The URL already points at the next or previous page, while its nodes are on their way
  const loading = computed<'next' | 'previous' | undefined>(() => {
    const value = shown.value

    if (!value || routeSearch.value === value.search) return
    if (listingListSearch(value.search) !== listingListSearch(routeSearch.value)) return

    const page = pageOf(routeSearch.value)

    if (page === value.last + 1) return 'next'
    if (page === value.first - 1) return 'previous'
  })

  return {
    nodes: computed(() => shown.value?.nodes ?? []),
    range: computed<PageRange | undefined>(() => shown.value && { first: shown.value.first, last: shown.value.last, pageCount: shown.value.pageCount }),
    loading
  }
}

/**
 * Keeps what the visitor looks at in place when items are added above it, like a previous page. Browsers with scroll
 * anchoring may already do part of it, the offset measured here is then what is left.
 */
export const useScrollAnchor = (list: Readonly<Ref<HTMLElement | null | undefined>>, ids: () => string[], pending?: () => boolean) => {
  // The items already shown end the list, so its bottom edge moves with them. In page coordinates, so scrolling
  // while the items load doesn't count
  const measure = () => list.value ? list.value.getBoundingClientRect().bottom + window.scrollY : undefined

  // Measured when the items start loading. By the time they change, whatever renders before the list in the same
  // update, like a result count that wraps to a new line, has already moved it
  let start: number | undefined

  watch(() => pending?.(), (value) => {
    if (value) start = measure()
  })

  watch(ids, async (next, previous) => {
    const element = list.value
    const bottom = start ?? measure()

    start = undefined

    // Only a previous page leaves the items shown at the end, a new filter or sort can move them anywhere
    const offset = next.length - (previous?.length ?? 0)

    if (!element || bottom === undefined || !previous?.length || offset <= 0 || previous.some((id, index) => next[offset + index] !== id)) return

    // Lazy components like the product cards render a few ticks after the list, all of them before the next frame
    await new Promise(resolve => requestAnimationFrame(resolve))

    if (element.isConnected) window.scrollBy({ top: measure()! - bottom, behavior: 'instant' })
  })
}
