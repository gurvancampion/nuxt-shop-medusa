<script setup lang="ts">
const props = defineProps<{
  /** The current collection handle, `all` for every product */
  handle: string
  /** The current type within a department, like `tops` on `/collections/men/tops` */
  type?: string
}>()

const localePath = useLocalePath()
const { t } = useI18n()

const { data: menu } = await useMenu('main-menu')
const { data: collections } = await useStoreCollections()

const types = useCollectionTypes(collections, menu)

// The main menu item of a department, like Men, whose sub-items become the tabs
const department = computed(() => menu.value?.find(item => item.kind === 'collection' && item.handle === props.handle))

// Only departments without nested menu items need their products' tags
const { data: tags } = await useDepartmentTags(() => department.value && !department.value.children.length ? props.handle : undefined)

// Unlike the other links, the tabs prefetch once visible: they're few, and the payload of a collection that a market
// rarely visits is rendered again on the first request, which made a click on a tab wait for it
const prefetchOn = { visibility: true }

const items = computed(() => {
  if (department.value) {
    const base = department.value.to

    return [
      { label: t('collection.tabs.all'), to: base, active: !props.type, prefetchOn },
      ...departmentLinks(department.value, types.value, tags.value, localePath).map(link => ({
        label: link.label,
        to: link.to,
        active: 'handle' in link ? link.handle === props.type : false,
        prefetchOn
      }))
    ]
  }

  return [
    { label: t('collection.allProducts.title'), to: localePath('/collections/all'), active: props.handle === 'all', prefetchOn },
    ...types.value.map(item => ({ label: item.title, to: localePath(`/collections/${item.handle}`), active: item.handle === props.handle, prefetchOn }))
  ]
})

// The row scrolls on phones, so its edges fade where more tabs are hidden
const wrapper = useTemplateRef('wrapper')
const root = computed(() => wrapper.value?.querySelector('nav'))

// Centers the current tab, like Shoes on `/collections/shoes` that starts past the edge
function revealActive() {
  const link = root.value?.querySelector<HTMLElement>('[aria-current="page"]')
  if (!root.value || !link) return

  const rootRect = root.value.getBoundingClientRect()
  const linkRect = link.getBoundingClientRect()

  root.value.scrollBy({ left: linkRect.left + linkRect.width / 2 - (rootRect.left + rootRect.width / 2) })
}

// Registered before `useScrollShadow` so its first measure already sees the centered tab
onMounted(revealActive)
watch(() => items.value.findIndex(item => item.active), revealActive, { flush: 'post' })

const { style } = useScrollShadow(root, { orientation: 'horizontal' })
</script>

<template>
  <!-- The bottom border sits on a wrapper so the fade doesn't reach it -->
  <div
    v-if="items.length > 1"
    ref="wrapper"
    class="shadow-[inset_0_-1px_0_var(--ui-border)]"
  >
    <UNavigationMenu
      :items="items"
      variant="link"
      color="neutral"
      highlight
      highlight-color="primary"
      :aria-label="$t('collection.tabs.label')"
      :style="style"
      class="shadow-none"
    />
  </div>
</template>
