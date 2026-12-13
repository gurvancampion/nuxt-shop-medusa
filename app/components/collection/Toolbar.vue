<script setup lang="ts">
const props = defineProps<{
  /** The URL query the products on screen were loaded with */
  dataSearch: string
  sortOptions: SortOption[]
  term?: string
  /** The id of the panel the button controls */
  controls: string
  count?: number
  expanded?: boolean
}>()

const emit = defineEmits<{
  open: []
}>()

const route = useRoute()

const { sortLabel } = useBrowseState(props)

// Without JavaScript a link to the panel replaces the button and opens it through `:target`.
// It keeps the query so the hash change doesn't reload the page without its sort.
const triggers = computed(() => [
  { key: 'button', class: 'noscript:hidden', onClick: () => emit('open') },
  { key: 'link', class: 'hidden noscript:inline-flex', to: { path: route.path, query: route.query, hash: `#${props.controls}` } }
])
</script>

<template>
  <div class="flex flex-wrap items-center justify-between gap-3 pt-5 pb-7">
    <div class="flex flex-wrap items-center gap-2">
      <p
        v-if="count !== undefined && !term"
        role="status"
        class="me-2 text-[13px] font-medium"
      >
        {{ $t('collection.results', { count }, count) }}
      </p>
    </div>

    <div class="flex items-center gap-4">
      <p class="text-[13px] text-muted">
        {{ $t('sort.sortedBy', { sort: sortLabel }) }}
      </p>

      <UButton
        v-for="trigger in triggers"
        :key="trigger.key"
        :to="trigger.to"
        color="neutral"
        variant="soft"
        icon="i-lucide-sliders-horizontal"
        aria-haspopup="dialog"
        :aria-controls="controls"
        :aria-expanded="expanded"
        size="sm"
        class="rounded-full px-4 gap-2"
        :class="trigger.class"
        :ui="{ leadingIcon: 'size-4' }"
        :label="$t('sort.label')"
        @click="trigger.onClick?.()"
      />
    </div>
  </div>
</template>
