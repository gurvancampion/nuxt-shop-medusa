import type { PageInfo } from '#shopify/storefront'

export type PageCursors = Pick<PageInfo, 'hasNextPage' | 'hasPreviousPage' | 'startCursor' | 'endCursor'>

interface LoadedPages<T> {
  scope: string
  search: string
  nodes: T[]
  pageInfo?: PageCursors
}

// The lists built by loading more, by scope and URL, so going back to one shows every page it had.
// Only the client writes it, a server render starts from the page in the URL
const visited = new Map<string, LoadedPages<{ id: string }>>()
const VISITED_MAX = 20

const splitCursor = (search: string) => {
  const params = new URLSearchParams(search)
  const after = params.get('after')
  const before = params.get('before')

  params.delete('after')
  params.delete('before')

  return { base: params.toString(), after, before }
}

const concat = <T extends { id: string }>(first: T[], second: T[]) => {
  const ids = new Set(first.map(node => node.id))

  return [...first, ...second.filter(node => !ids.has(node.id))]
}

const mergePages = <T extends { id: string }>(previous: LoadedPages<T> | undefined, next: LoadedPages<T>): LoadedPages<T> => {
  if (previous?.scope !== next.scope) return next
  if (previous.search === next.search) return previous

  const { base, after, before } = splitCursor(next.search)

  if (splitCursor(previous.search).base !== base) return next

  // The page after the last one shown, so it goes below it. The first page shown still decides what comes before
  if (after && after === previous.pageInfo?.endCursor) {
    return {
      ...next,
      nodes: concat(previous.nodes, next.nodes),
      pageInfo: next.pageInfo && previous.pageInfo && {
        ...next.pageInfo,
        hasPreviousPage: previous.pageInfo.hasPreviousPage,
        startCursor: previous.pageInfo.startCursor
      }
    }
  }

  if (before && before === previous.pageInfo?.startCursor) {
    return {
      ...next,
      nodes: concat(next.nodes, previous.nodes),
      pageInfo: next.pageInfo && previous.pageInfo && {
        ...next.pageInfo,
        hasNextPage: previous.pageInfo.hasNextPage,
        endCursor: previous.pageInfo.endCursor
      }
    }
  }

  return next
}

/**
 * Keeps the pages of a cursor paginated list on screen as more load. The next and previous links stay plain
 * `?after=` and `?before=` URLs, so crawlers and visitors without JavaScript get one page each. With JavaScript, the
 * page fetches the new URL as usual and this adds its nodes below or above the ones already shown, instead of
 * replacing them. A change of filters, sort or locale starts a new list.
 */
export const useLoadMore = <T extends { id: string }>(options: {
  /** What the list is, like the locale and collection, beyond the URL search */
  scope: MaybeRefOrGetter<string>
  /** The URL search the data was loaded with, undefined while there is none */
  search: MaybeRefOrGetter<string | undefined>
  nodes: MaybeRefOrGetter<T[]>
  pageInfo: MaybeRefOrGetter<PageCursors | undefined>
}) => {
  const routeSearch = useRouteSearch()

  const pages = shallowRef<LoadedPages<T>>()

  watch(() => [toValue(options.scope), toValue(options.search), toValue(options.nodes), toValue(options.pageInfo)] as const, ([scope, search, nodes, pageInfo]) => {
    if (search === undefined) {
      pages.value = undefined
      return
    }

    const next = { scope, search, nodes, pageInfo }
    const key = `${scope}?${search}`
    const remembered = visited.get(key) as LoadedPages<T> | undefined

    // Back on a list that had more pages loaded, as long as it still holds the page just fetched
    if (!pages.value && remembered) {
      const ids = new Set(remembered.nodes.map(node => node.id))

      if (nodes.every(node => ids.has(node.id))) {
        pages.value = remembered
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

  // The URL already points at the next or previous page, while its nodes are on their way
  const loading = computed<'next' | 'previous' | undefined>(() => {
    const value = pages.value

    if (!value || routeSearch.value === value.search) return

    const { base, after, before } = splitCursor(routeSearch.value)

    if (splitCursor(value.search).base !== base) return
    if (after && after === value.pageInfo?.endCursor) return 'next'
    if (before && before === value.pageInfo?.startCursor) return 'previous'
  })

  return {
    nodes: computed(() => pages.value?.nodes ?? []),
    pageInfo: computed(() => pages.value?.pageInfo),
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
