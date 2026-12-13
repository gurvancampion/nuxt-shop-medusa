<script setup lang="ts">
// Other products of the product's collection, which Medusa has in place of the products a store pairs with it, see
// `loadRelatedProducts`
const props = withDefaults(defineProps<{
  products: ProductCard[]
  /** The collection's title, translated */
  collection?: string
  limit?: number
}>(), {
  limit: 3
})

const localePath = useLocalePath()
const id = useId()

const items = computed(() => props.products.slice(0, props.limit))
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
      {{ $t('product.complementary', { collection: props.collection }) }}
    </h2>

    <ul class="flex flex-col gap-2.5">
      <li
        v-for="product in items"
        :key="product.id"
      >
        <NuxtLink
          :to="localePath(`/products/${product.handle}`)"
          class="flex items-center gap-3.5 rounded-md p-2 pe-5 ring ring-accented ring-inset transition-shadow duration-200 outline-primary/25 hover:ring-inverted/45 focus-visible:outline-3"
        >
          <UAvatar
            :src="product.image"
            :alt="product.title"
            icon="i-lucide-image"
            width="112"
            height="112"
            loading="lazy"
            class="size-14 rounded"
          />

          <span class="min-w-0 flex-1 truncate text-[15px] text-highlighted">{{ product.title }}</span>

          <ProductPrice
            v-if="product.price"
            :price="product.price"
            :from="product.priceRange"
            class="shrink-0 text-sm text-muted"
          />
        </NuxtLink>
      </li>
    </ul>
  </section>
</template>
