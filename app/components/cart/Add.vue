<script setup lang="ts">
// The quick add of a product card whose only variant can be bought, see `ProductCard.variantId`: one click puts it in
// the cart and opens the drawer on its line
const props = defineProps<{
  product: ProductCard
}>()

const cart = useCart()
const open = useCartDrawer()

const adding = ref(false)

const add = async () => {
  const variantId = props.product.variantId

  if (!variantId || adding.value) return

  // Opened first, while the button still has focus: the drawer gives it back on close, and the loading button is
  // disabled, which blurs it
  open.value = true
  adding.value = true

  try {
    // A failure, like a variant sold out since the page was cached, shows in the drawer, on the line or in its alert
    await cart.add(variantId, 1, {
      handle: props.product.handle,
      title: props.product.title,
      thumbnail: props.product.image,
      unitPrice: props.product.price
    })
  } finally {
    adding.value = false
  }
}
</script>

<template>
  <UButton
    color="neutral"
    variant="glass"
    block
    :loading="adding"
    :label="$t('product.add')"
    :aria-label="`${$t('product.add')}: ${props.product.title}`"
    @click="add"
  />
</template>
