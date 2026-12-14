<script setup lang="ts">
import type { ProductFormData } from '~/utils/product-form'

import { canAddToCart } from '@shopify/hydrogen'

const props = defineProps<{
  product: ProductFieldsFragment & Pick<ProductFormData, 'selectedOrFirstAvailableVariant' | 'adjacentVariants'>
}>()

const open = useCartDrawer()
const form = useProductForm()

const soldOut = computed(() => isSoldOut(props.product))

const addable = computed(() => canAddToCart(props.product, form.options))

const label = computed(() => {
  if (addable.value) return $t('product.add')

  return soldOut.value ? $t('product.soldOut') : $t('product.unavailable')
})
</script>

<template>
  <form v-bind="form.formProps({ beforeSubmit: () => { open = true } })">
    <input
      type="hidden"
      v-bind="form.register('merchandiseId', {})"
    >

    <UButton
      v-bind="form.register('addToCart', {})"
      color="neutral"
      variant="glass"
      block
      :loading="form.pending.value"
      :disabled="!addable"
      :label="label"
      :aria-label="`${label}: ${props.product.title}`"
    />
  </form>
</template>
