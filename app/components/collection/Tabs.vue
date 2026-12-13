<script setup lang="ts">
const props = defineProps<{
  /** The current collection handle, `all` for every product */
  handle: string
  /** The current type within a department, like `tops` on `/collections/men/tops` */
  type?: string
}>()

const localePath = useLocalePath()
const market = useMarket()
const route = useRoute()
const { t } = useI18n()

const { data: menu } = await useMenu('main-menu')
const { data: catalog, error: catalogError } = await useCatalog()

// Without the catalog or its category counts, the tabs miss types or offer empty ones: shown, not cached
if (catalogError.value || (catalog.value && !catalog.value.counted)) skipPageCache()

const sections = useCatalogSections(catalog, menu)

// The main menu item of a department, like Men, whose sub-items or types become the tabs
const item = computed(() => menu.value?.find(item => item.kind === 'collection' && item.handle === props.handle))
const department = computed(() => item.value ? sections.value.departments.find(entry => entry.handle === props.handle) : undefined)

// How long the types of a department may take, in seconds. Without them the department shows no type tabs, and the page
// isn't cached
const TYPES_TIMEOUT = 3

// Only departments without nested menu items need the types they have products in, from the search index
const { data: departmentTypes, error } = await useAsyncData(() => `department-types-${market.value.code}-${props.handle}`, async (nuxtApp) => {
  if (!department.value || item.value?.children.length || !catalog.value) return null

  const types = await withTimeout(signal => loadDepartmentTypes(nuxtApp.$catalog, department.value!, sections.value.types, catalog.value!, { signal }), TYPES_TIMEOUT)

  return types.map(({ handle, title }) => ({ handle, title }))
}, {
  getCachedData: keepCachedData
})

if (error.value) skipPageCache()

// Unlike the other links, the tabs prefetch once visible: they're few, and the payload of a collection that a market
// rarely visits is rendered again on the first request, which made a click on a tab wait for it
const prefetchOn = { visibility: true }

const items = computed(() => {
  if (item.value && department.value) {
    const base = item.value.to

    // The sub-items the store owner nested under the department in the menu, else the types it has products in
    const links = item.value.children.length
      ? item.value.children.map(child => ({ label: child.label, to: child.to, active: child.to === route.path }))
      : (departmentTypes.value ?? []).map(type => ({ label: type.title, to: `${base}/${type.handle}`, active: type.handle === props.type }))

    return [
      { label: t('collection.tabs.all'), to: base, active: !props.type, prefetchOn },
      ...links.map(link => ({ ...link, prefetchOn }))
    ]
  }

  return [
    { label: t('collection.allProducts.title'), to: localePath('/collections/all'), active: props.handle === 'all', prefetchOn },
    ...sections.value.types.map(type => ({ label: type.title, to: localePath(`/collections/${type.handle}`), active: type.handle === props.handle, prefetchOn }))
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
