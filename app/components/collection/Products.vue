<script setup lang="ts">
import type { PageInfo } from '#shopify/storefront'

import { useCollection } from '@shopify/hydrogen/vue'

const props = defineProps<{
  products: ProductFieldsFragment[]
  pageInfo?: Pick<PageInfo, 'hasNextPage' | 'hasPreviousPage' | 'startCursor' | 'endCursor'>
  pending?: boolean
}>()

const route = useRoute()
const search = useRouteSearch()

const filtering = useCollection(state => state.status === 'loading')

const loading = computed(() => filtering.value || props.pending)

const pageCursor = computed(() => {
  const params = new URLSearchParams(search.value)

  return params.get('after') ?? params.get('before')
})

const pagePath = (cursor: 'after' | 'before', value?: string | null) => {
  const params = new URLSearchParams(search.value)

  params.delete('after')
  params.delete('before')

  if (value) params.set(cursor, value)

  return params.size ? `${route.path}?${params}` : route.path
}

const grid = useTemplateRef('grid')

watch(pageCursor, () => grid.value?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
</script>

<template>
  <div
    ref="grid"
    class="scroll-mt-[calc(var(--ui-header-height)+2rem)]"
  >
    <div
      v-if="pageInfo?.hasPreviousPage"
      class="mb-12 flex justify-center"
    >
      <UButton
        :to="pagePath('before', pageInfo.startCursor)"
        color="neutral"
        variant="soft"
        size="xl"
        :label="$t('pagination.previous')"
        class="min-w-60"
      />
    </div>

    <!-- Keeps the heading levels in order between the page title and the product titles -->
    <h2
      v-if="products.length"
      class="sr-only"
    >
      {{ $t('breadcrumb.products') }}
    </h2>

    <div
      v-if="products.length"
      class="grid grid-cols-2 gap-x-5 gap-y-12 transition-opacity lg:grid-cols-4"
      :class="{ 'opacity-50': loading }"
      :aria-busy="loading"
    >
      <!-- Each card hydrates as it scrolls into view, so a long grid doesn't hydrate in one task -->
      <LazyProductCard
        v-for="(product, index) in products"
        :key="product.id"
        hydrate-on-visible
        :product="product"
        :loading="index < 4 ? 'eager' : 'lazy'"
      />
    </div>

    <UEmpty
      v-else-if="!loading"
      :description="$t('collection.products.notFound')"
      :ui="{ root: 'py-24 sm:py-24 lg:py-24' }"
    />

    <div
      v-if="pageInfo?.hasNextPage"
      class="mt-16 flex justify-center"
    >
      <UButton
        :to="pagePath('after', pageInfo.endCursor)"
        color="neutral"
        variant="soft"
        size="xl"
        :label="$t('pagination.next')"
        class="min-w-60"
      />
    </div>
  </div>
</template>
