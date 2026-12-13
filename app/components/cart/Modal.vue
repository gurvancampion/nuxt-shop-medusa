<script setup lang="ts">
// The header's cart button and drawer. Links to the cart page until the cart is ported to Medusa
const localePath = useLocalePath()
</script>

<template>
  <UButton
    :to="localePath('/cart')"
    icon="i-lucide-shopping-bag"
    color="neutral"
    variant="ghost"
    :aria-label="$t('cart.open')"
    class="h-10 gap-0 px-2.5 tabular-nums"
  />
</template>
