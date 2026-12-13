<script setup lang="ts">
const props = defineProps<{
  /** The calculated price, crossed out next to its original price when a sale price list lowered it */
  price: ProductPrice
  from?: boolean
  discount?: boolean
}>()

const { locale } = useI18n()

const price = computed(() => formatMoney(props.price.amount, props.price.currencyCode, locale.value))
const compareAtPrice = computed(() => formatMoney(props.price.originalAmount, props.price.currencyCode, locale.value))

const discounted = computed(() => isDiscounted(props.price))
const percentage = computed(() => discountPercentage(props.price))
</script>

<template>
  <span class="inline-flex flex-wrap items-baseline gap-x-2">
    <span :class="{ 'text-error': discounted }">
      <template v-if="from">
        {{ $t('product.priceFrom', { price }) }}
      </template>

      <template v-else>
        {{ price }}
      </template>
    </span>

    <s
      v-if="discounted"
      class="text-muted"
    >
      {{ compareAtPrice }}
    </s>

    <UBadge
      v-if="discounted && discount"
      color="error"
      variant="subtle"
      size="sm"
      :label="$t('product.discount', { percentage })"
    />
  </span>
</template>
