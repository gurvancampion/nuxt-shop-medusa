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
// a product that couldn't be added. The cart keeps it until it's closed, so the drawer and the page show the same one
const alert = computed(() => cart.alert.value)

// Only what happens while the lines are shown: a change from before the drawer opened is no news
const announcedBefore = cart.announcement.value?.id ?? 0
const announcement = computed(() => (cart.announcement.value?.id ?? 0) > announcedBefore ? cart.announcement.value : undefined)

const lg = computed(() => props.size === 'lg')
</script>

<template>
  <div class="flex flex-col">
    <UAlert
      v-if="alert"
      role="alert"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      :title="alert?.title"
      :description="alert?.description"
      close
      :class="lg ? 'mb-6' : 'mx-6 mt-5 w-auto'"
      @update:open="cart.dismissAlert()"
    />

    <!-- How each change ended, once it has: the quantity, a removal, or the failure shown on the line -->
    <div
      role="status"
      class="sr-only"
    >
      <span
        v-if="announcement"
        :key="announcement.id"
      >{{ announcement.message }}</span>
    </div>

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
