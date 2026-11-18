<script setup lang="ts">
definePageMeta({
  cart: true
})

const { shopify: { shopName } } = useAppConfig()

const lines = useCart(state => state.data.lines.nodes)

useSeoMeta({
  title: `${$t('cart.title')} | ${shopName}`,
  description: $t('cart.description'),
  robots: 'noindex, nofollow'
})
</script>

<template>
  <UContainer class="pb-24">
    <UPageHeader
      :title="$t('cart.title')"
      :description="$t('cart.description')"
      :ui="{ root: 'pb-10' }"
    />

    <div
      class="grid gap-10 items-start max-w-290 mx-auto"
      :class="{ 'lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-16': lines.length }"
    >
      <CartLines size="lg" />

      <UCard
        v-if="lines.length"
        as="aside"
        :ui="{ body: 'flex flex-col gap-7 p-7 sm:p-7' }"
        class="lg:sticky lg:top-[calc(var(--ui-header-height)+--spacing(6))]"
      >
        <CartDiscounts size="lg" />

        <CartNote />

        <CartSummary
          size="lg"
          class="pt-6 border-t border-default"
        />
      </UCard>
    </div>
  </UContainer>
</template>
