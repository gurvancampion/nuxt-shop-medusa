<script setup lang="ts">
import type { VNode } from 'vue'

const props = withDefaults(defineProps<{
  /** `md` for the drawer, `lg` for the cart page */
  size?: 'md' | 'lg'
}>(), {
  size: 'md'
})

defineSlots<{
  /** Rendered before the checkout button, side by side with it */
  default?: () => VNode[]
}>()

const cost = useCart(state => state.data.cost)
const checkoutUrl = useCart(state => state.data.checkoutUrl)
const pending = useCart(state => state.pending.cost === true || state.revalidating)

const lg = computed(() => props.size === 'lg')
</script>

<template>
  <div class="w-full">
    <dl
      class="flex flex-col transition-opacity"
      :class="[lg ? 'gap-2.5' : 'gap-2', { 'opacity-50': pending }]"
      :aria-busy="pending"
    >
      <div
        class="flex justify-between gap-4"
        :class="lg ? 'text-[15px]' : 'text-sm'"
      >
        <dt class="text-muted">
          {{ $t('cart.subtotal') }}
        </dt>

        <dd class="tabular-nums">
          <ProductPrice :price="cost.subtotalAmount" />
        </dd>
      </div>

      <div
        class="flex justify-between items-baseline gap-4 font-medium"
        :class="lg ? 'text-xl' : 'text-[17px]'"
      >
        <dt>{{ $t('cart.total') }}</dt>

        <dd class="tabular-nums">
          <ProductPrice :price="cost.totalAmount" />
        </dd>
      </div>
    </dl>

    <p
      class="text-muted"
      :class="lg ? 'mt-2.5 mb-5 text-[13px]' : 'mt-2 mb-4.5 text-xs'"
    >
      {{ $t('cart.taxes') }}
    </p>

    <div :class="{ 'grid grid-cols-2 gap-2': !!$slots.default }">
      <slot />

      <UButton
        :to="checkoutUrl ?? undefined"
        :label="$t('cart.checkout')"
        size="xl"
        class="w-full"
        trailing-icon="i-lucide-arrow-right"
        :disabled="pending || !checkoutUrl"
      />
    </div>
  </div>
</template>
