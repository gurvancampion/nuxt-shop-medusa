import type { Component } from 'vue'
import type { Market } from '#shared/types/market'

/** What a mega menu panel gets besides its own item, to load its data before it opens */
export interface MegaMenuPanelContext {
  /** Every item of the main menu, to tell departments from types */
  menu: MenuItem[]
  /** The page's market, for its region, country and language */
  market: Market
}

/**
 * Loads a panel's data before the panel opens, usually with `prefetchPanelData`. It runs once the page is idle, in the
 * app's context, so it can call `useMedusa()` or `useNuxtApp()` but not composables that need a component, like
 * `useI18n()` or `useMarket()`: the market comes in `context`. A panel that fails here loads its data again when it opens
 */
export type MegaMenuPrefetch = (item: MenuItem, context: MegaMenuPanelContext) => Promise<unknown>

/**
 * A panel's file, in `app/components/app/mega-menu/`. Its component takes the props `item: MenuItem` and
 * `menu: MenuItem[]`. A panel with data exports its own `prefetch` from a plain `<script>` block next to its
 * `<script setup>`, so filling a panel only changes its own file
 */
export interface MegaMenuPanelModule {
  default: Component
  prefetch?: MegaMenuPrefetch
}

/**
 * The panel of each kind of item, see `MenuItemKind`. An item's path decides its kind, see `useMenu()`. A link without
 * sub-items has no panel
 */
const panels: Record<MenuItemKind, () => Promise<MegaMenuPanelModule>> = {
  collection: () => import('~/components/app/mega-menu/Products.vue'),
  products: () => import('~/components/app/mega-menu/Products.vue'),
  collections: () => import('~/components/app/mega-menu/Collections.vue'),
  blog: () => import('~/components/app/mega-menu/Articles.vue'),
  link: () => import('~/components/app/mega-menu/Links.vue')
}

/** The component of each kind of panel, loaded when it first opens or once the page is idle */
export const megaMenuPanels = Object.fromEntries(Object.entries(panels)
  .map(([kind, load]) => [kind, defineAsyncComponent(load)])) as Record<MenuItemKind, Component>

/** Whether an item opens a panel: collections, all products and blogs do, other links only with sub-items */
export const hasMegaMenuPanel = (item: MenuItem) => item.kind !== 'link' || item.children.length > 0

/**
 * Loads the code of every panel of the menu and runs their `prefetch`, so a panel opens with its content instead of
 * waiting for the backend
 */
export const prefetchMegaMenu = (items: MenuItem[], market: Market) => {
  const nuxtApp = useNuxtApp()

  const tasks = items.filter(hasMegaMenuPanel).map(async (item) => {
    const { prefetch } = await panels[item.kind]()

    await nuxtApp.runWithContext(() => prefetch?.(item, { menu: items, market }))
  })

  // A panel that fails here loads its data again when it opens
  return Promise.allSettled(tasks)
}

/**
 * Runs a panel's loader ahead and keeps its result in the payload, where the panel's `useAsyncData` with the same key
 * and `getCachedData: keepCachedData` finds it when it opens. For a panel's `prefetch`
 */
export const prefetchPanelData = async (key: string, load: () => Promise<unknown>) => {
  const nuxtApp = useNuxtApp()

  if (keepCachedData(key, nuxtApp) !== undefined) return

  nuxtApp.payload.data[key] = await load()
}
