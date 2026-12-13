<script setup lang="ts">
const props = withDefaults(defineProps<{
  /** `md` for the drawer, `lg` for the cart page */
  size?: 'md' | 'lg'
}>(), {
  size: 'md'
})

const localePath = useLocalePath()
const cart = useCart()

const lines = computed(() => cart.lines.value)
// Not read yet: a cached page reads the cart once hydrated
const loading = computed(() => !cart.ready.value)

// A notice about the whole cart, like a cart that couldn't be loaded, and failures on lines the cart doesn't show, like
// a product that couldn't be added
const alert = computed(() => {
  const notice = cart.notice.value?.message
  const orphans = cart.orphanErrors.value

  if (orphans.length) return { title: $t('cart.error'), description: [notice, ...orphans].filter(Boolean).join(' ') }

  return notice ? { title: notice, description: undefined } : undefined
})

// Closed until a new message comes
const dismissedAt = ref(0)
const changedAt = ref(0)

watch(() => cart.orphanErrors.value.join('\n'), () => changedAt.value = Date.now())

const showErrors = computed(() => !!alert.value && Math.max(changedAt.value, cart.notice.value?.at ?? 0) > dismissedAt.value)

const dismiss = () => {
  dismissedAt.value = Date.now()
  cart.dismissNotice()
}

const lg = computed(() => props.size === 'lg')
</script>

<template>
  <div class="flex flex-col">
    <UAlert
      v-if="showErrors"
      role="alert"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      :title="alert?.title"
      :description="alert?.description"
      close
      :class="lg ? 'mb-6' : 'mx-6 mt-5 w-auto'"
      @update:open="dismiss"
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
        :key="line.id ?? `adding:${line.variantId}`"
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
  </div>
</template>
