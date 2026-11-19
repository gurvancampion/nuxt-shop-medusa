<script setup lang="ts">
const props = defineProps<{
  items: MenuItem[]
}>()

// The `value` of the open item, empty when the menu is closed
const active = defineModel<string>('active', { default: '' })

const route = useRoute()

// Collections, all products and blogs get a panel with their content, other links only when they have sub-items
const hasPanel = (item: MenuItem) => item.kind !== 'link' || item.children.length > 0

const navigation = computed(() => props.items.map((item, index) => {
  const value = `menu-${index}`

  if (!hasPanel(item)) return { label: item.label, to: item.to, value, menu: item }

  // An item with a panel only opens it, the panel links to its page.
  // It still shows as current on that page, except the collection list, which has none.
  return {
    label: item.label,
    value,
    menu: item,
    slot: 'panel' as const,
    active: item.kind !== 'collections' && route.path === item.to
  }
}))

watch(() => route.fullPath, () => {
  active.value = ''
})
</script>

<template>
  <UNavigationMenu
    v-model="active"
    :items="navigation"
    :ui="{
      root: 'static',
      list: 'gap-0.5',
      item: 'py-0',
      link: 'h-9 px-3.5 py-0 text-sm font-medium text-highlighted before:inset-0 before:rounded-md hover:text-highlighted hover:before:bg-inverted/6 data-[state=open]:text-highlighted data-[state=open]:before:bg-inverted/6',
      linkTrailing: 'hidden',
      viewportWrapper: 'inset-x-0 justify-center',
      viewport: 'rounded-none shadow-none ring-0 transition-[height] duration-300 ease-soft data-[state=open]:animate-[slide-in-from-top-and-fade_250ms_var(--ease-soft)] data-[state=closed]:animate-[fade-out_200ms_var(--ease-out)]',
      content: 'max-h-[calc(100dvh-var(--ui-header-height))]'
    }"
  >
    <template #panel-content="{ item }">
      <LazyAppMegaMenuProducts
        v-if="item.menu.kind === 'collection' || item.menu.kind === 'products'"
        :item="item.menu"
        :menu="props.items"
      />

      <LazyAppMegaMenuCollections
        v-else-if="item.menu.kind === 'collections'"
        :item="item.menu"
        :menu="props.items"
      />

      <LazyAppMegaMenuArticles
        v-else-if="item.menu.kind === 'blog'"
        :item="item.menu"
      />

      <LazyAppMegaMenuLinks
        v-else
        :item="item.menu"
      />
    </template>
  </UNavigationMenu>
</template>
