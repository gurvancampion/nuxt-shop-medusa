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

const items = computed(() => {
  if (department.value) {
    const base = department.value.to

    return [
      { label: t('collection.tabs.all'), to: base, active: !props.type },
      ...departmentLinks(department.value, types.value, tags.value, localePath).map(link => ({
        label: link.label,
        to: link.to,
        active: 'handle' in link ? link.handle === props.type : false
      }))
    ]
  }

  return [
    { label: t('collection.allProducts.title'), to: localePath('/collections/all'), active: props.handle === 'all' },
    ...types.value.map(item => ({ label: item.title, to: localePath(`/collections/${item.handle}`), active: item.handle === props.handle }))
  ]
})
</script>

<template>
  <UNavigationMenu
    v-if="items.length > 1"
    :items="items"
    variant="link"
    color="neutral"
    highlight
    highlight-color="primary"
    :aria-label="$t('collection.tabs.label')"
  />
</template>
