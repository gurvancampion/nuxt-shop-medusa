<script setup lang="ts">
// The panel of a blog. It only links to the blog, the item's sub-items and every blog until the blog is read from
// content files, see `legacy/`. Its articles will load in a `prefetch` exported from this file, see
// `app/utils/mega-menu.ts`
const props = defineProps<{
  item: MenuItem
  /** Every item of the main menu, which every panel gets */
  menu: MenuItem[]
}>()

const { t } = useI18n()
const localePath = useLocalePath()
const itemLink = useMenuItemLink()

// A tap only opens this panel, so the blog itself is linked from here
const links = computed(() => {
  const link = itemLink(props.item)

  return [
    ...(link ? [link] : []),
    ...props.item.children.map(({ label, to }) => ({ label, to })),
    { label: t('megaMenu.allBlogs'), to: localePath('/blogs') }
  ]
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
