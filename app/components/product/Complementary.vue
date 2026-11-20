<script setup lang="ts">
// The products the store pairs with this one in Search & Discovery, like sunglasses with a T-shirt
const props = withDefaults(defineProps<{
  products: ProductFieldsFragment[]
  limit?: number
}>(), {
  limit: 3
})

const localePath = useLocalePath()
const id = useId()

const items = computed(() => props.products.slice(0, props.limit).map(product => ({
  product,
  image: flattenConnection(product.images)[0],
  price: displayPrice(product, product.selectedOrFirstAvailableVariant ?? undefined),
  compareAtPrice: displayCompareAtPrice(product, product.selectedOrFirstAvailableVariant ?? undefined),
  range: hasPriceRange(product)
})))
</script>

<template>
  <section
    v-if="items.length"
    :aria-labelledby="id"
  >
    <h2
      :id="id"
      class="mb-3.5 text-center text-xl font-medium"
    >
      {{ $t('product.complementary') }}
    </h2>

    <ul class="flex flex-col gap-2.5">
      <li
        v-for="{ product, image, price, compareAtPrice, range } in items"
        :key="product.id"
      >
        <NuxtLink
          :to="localePath(`/products/${product.handle}`)"
          class="flex items-center gap-3.5 rounded-md p-2 pe-5 ring ring-accented ring-inset transition-shadow duration-200 outline-primary/25 hover:ring-inverted/45 focus-visible:outline-3"
        >
          <span class="size-14 shrink-0 overflow-hidden rounded bg-elevated">
            <NuxtImg
              v-if="image"
              provider="shopify"
              :src="image.url"
              :alt="image.altText ?? product.title"
              width="112"
              height="112"
              loading="lazy"
              class="size-full object-cover"
            />
          </span>

          <span class="min-w-0 flex-1 truncate text-[15px] text-highlighted">{{ product.title }}</span>

          <ProductPrice
            :price="price"
            :compare-at-price="compareAtPrice"
            :from="range"
            class="shrink-0 text-sm text-muted"
          />
        </NuxtLink>
      </li>
    </ul>
  </section>
</template>
