<script setup lang="ts">
// The panel of a collection, a category or every product. It only links to the item's page and sub-items until the
// catalog is ported to Medusa, see `legacy/`. Its data will load in a `prefetch` exported from this file, see
// `app/utils/mega-menu.ts`
const props = defineProps<{
  item: MenuItem
  /** Every item of the main menu, to tell departments from types */
  menu: MenuItem[]
}>()

const itemLink = useMenuItemLink()

const links = computed(() => {
  const link = itemLink(props.item)

  return [...(link ? [link] : []), ...props.item.children.map(({ label, to }) => ({ label, to }))]
})
</script>

<template>
  <AppMegaMenuLayout
    :label="props.item.label"
    :links="links"
  >
    <p class="text-[15px] text-muted">
      {{ $t('placeholder.title') }}
    </p>
  </AppMegaMenuLayout>
</template>
