<script setup lang="ts">
// The header's cart button, with the count of items, and the cart drawer it opens. On a cached page the count shows
// once the browser has read the cart, see `app/plugins/cart.ts`
const open = useCartDrawer()
const localePath = useLocalePath()
const route = useRoute()
const cart = useCart()

const totalQuantity = computed(() => cart.count.value)
// The totals are Medusa's: a first add shows its line at once and the summary once the cart exists
const hasLines = computed(() => cart.lines.value.length > 0 && !!cart.cart.value)

const openDrawer = (event: MouseEvent) => {
  if (route.meta.cart) return

  event.preventDefault()

  open.value = true
}

const focus = useDrawerFocus(open)
const drawer = useLazyDrawer(open)

// Every navigation closes the drawer, also a link to the current URL or one that only changes the query, which
// leave the path as it was and would otherwise keep the drawer open
onScopeDispose(useRouter().afterEach(() => {
  open.value = false
}))
</script>

<template>
  <UButton
    :to="localePath('/cart')"
    icon="i-lucide-shopping-bag"
    color="neutral"
    variant="ghost"
    :aria-label="totalQuantity ? $t('cart.openCount', totalQuantity) : $t('cart.open')"
    aria-haspopup="dialog"
    class="h-10 gap-0 px-2.5 tabular-nums"
    @click="openDrawer"
  >
    <!-- The count slides the button wider instead of jumping, then each new count blurs in over the old one -->
    <Transition
      enter-active-class="overflow-hidden transition-all duration-300 ease-out motion-reduce:transition-none"
      enter-from-class="max-w-0 ps-0 opacity-0 blur-xs"
      enter-to-class="max-w-8"
      leave-active-class="overflow-hidden transition-all duration-200 ease-in motion-reduce:transition-none"
      leave-from-class="max-w-8"
      leave-to-class="max-w-0 ps-0 opacity-0 blur-xs"
    >
      <span
        v-if="totalQuantity"
        class="relative inline-flex justify-end ps-1.5"
      >
        <Transition
          enter-active-class="transition duration-300 ease-out motion-reduce:transition-none"
          enter-from-class="opacity-0 scale-50 blur-xs"
          leave-active-class="absolute right-0 transition duration-200 ease-in motion-reduce:transition-none"
          leave-to-class="opacity-0 scale-75 blur-xs"
        >
          <span :key="totalQuantity">{{ totalQuantity }}</span>
        </Transition>
      </span>
    </Transition>
  </UButton>

  <component
    :is="drawer"
    v-if="drawer"
    v-model:open="open"
    direction="right"
    :handle="false"
    close
    :description="$t('cart.description')"
    :content="focus"
    :ui="{
      content: 'sm:max-w-115',
      // A transparent border like the site header, so the close button lines up with the menu toggle
      header: 'h-(--ui-header-height) min-h-0 shrink-0 border-b border-transparent ps-6 pe-4',
      title: 'flex items-center gap-2.5 text-xl',
      description: 'sr-only',
      body: 'flex flex-col overflow-y-auto',
      footer: 'block shrink-0 border-t border-default pt-5 px-6 pb-6'
    }"
  >
    <template #title>
      {{ $t('cart.title') }}

      <UBadge
        color="neutral"
        variant="soft"
        :label="String(totalQuantity)"
        class="justify-center min-w-6 px-1.75 tabular-nums"
      />
    </template>

    <template #body>
      <LazyCartLines class="grow" />
    </template>

    <template
      v-if="hasLines"
      #footer
    >
      <LazyCartDiscounts />

      <LazyCartSummary class="mt-5">
        <UButton
          :to="localePath('/cart')"
          color="neutral"
          variant="soft"
          size="xl"
          :label="$t('cart.view')"
        />
      </LazyCartSummary>
    </template>
  </component>
</template>
