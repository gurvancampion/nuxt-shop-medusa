<script setup lang="ts">
// The panel of the collection list. It only links to every product and the item's sub-items until the catalog is
// ported to Medusa, see `legacy/`. Its data will load in a `prefetch` exported from this file, see
// `app/utils/mega-menu.ts`
const props = defineProps<{
  item: MenuItem
  /** Every item of the main menu, to tell departments from types */
  menu: MenuItem[]
}>()

const { t } = useI18n()
const localePath = useLocalePath()

const links = computed(() => [
  { label: t('megaMenu.allProducts'), to: localePath('/collections/all') },
  ...props.item.children.map(({ label, to }) => ({ label, to }))
])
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
