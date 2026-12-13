<script setup lang="ts">
const props = withDefaults(defineProps<{
  /** `md` for the drawer, `lg` for the cart page */
  size?: 'md' | 'lg'
}>(), {
  size: 'md'
})

const localePath = useLocalePath()

const cartState = useCart(state => state)
const lines = useCart(state => state.data.lines.nodes)
const loading = useCart(state => state.loading)
const errors = useCart(state => state.errors)

const orphanedLineErrors = computed(() => [...errors.value.lines]
  .filter(([id]) => !lines.value.some(line => line.id === id))
  .flatMap(([, group]) => group.userErrors))

const messages = computed(() => [
  ...errors.value.network,
  ...errors.value.cart.userErrors,
  ...orphanedLineErrors.value
].map(error => error.message))

const dismissedAt = ref(0)

const showErrors = computed(() => messages.value.length > 0 && errors.value.lastUpdatedAt > dismissedAt.value)

const lg = computed(() => props.size === 'lg')
</script>

<template>
  <div class="flex flex-col">
    <UAlert
      v-if="showErrors"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      :title="$t('cart.error')"
      :description="messages.join(' ')"
      close
      :class="lg ? 'mb-6' : 'mx-6 mt-5 w-auto'"
      @update:open="dismissedAt = errors.lastUpdatedAt"
    />

    <ul
      v-if="loading || lines.length"
      :aria-label="$t('cart.title')"
      :aria-busy="loading || undefined"
      :class="lg ? 'border-t border-default' : 'px-6'"
    >
      <template v-if="loading">
        <li
          v-for="index in 2"
          :key="index"
          class="grid border-b border-default"
          :class="lg ? 'grid-cols-[96px_minmax(0,1fr)] gap-6 py-6 md:grid-cols-[128px_minmax(0,1fr)]' : 'grid-cols-[96px_minmax(0,1fr)] gap-4 py-5'"
        >
          <USkeleton
            class="aspect-square rounded-lg"
          />

          <div class="flex flex-col gap-2 pt-1">
            <USkeleton class="h-4 w-1/2" />
            <USkeleton class="h-3.5 w-1/4" />
          </div>
        </li>
      </template>

      <CartLineItem
        v-for="line in lines"
        :key="line.id"
        :line="line"
        :size="size"
      />
    </ul>

    <UEmpty
      v-else
      :description="$t('cart.empty')"
      :actions="[{
        label: $t('cart.continue'),
        to: localePath('/collections/all'),
        color: 'neutral',
        variant: 'soft',
        size: 'xl',
        trailingIcon: 'i-lucide-arrow-right',
        class: 'px-5'
      }]"
      :ui="{
        root: ['gap-5 rounded-none', lg ? 'py-18 sm:py-18 lg:py-18 border-t border-default' : 'my-auto'],
        description: 'text-toned'
      }"
    />

    <ShopifyCartView :cart="cartState" />
  </div>
</template>
