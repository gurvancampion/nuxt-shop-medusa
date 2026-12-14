<script setup lang="ts">
const props = withDefaults(defineProps<{
  /** See `toProductCard` */
  product: ProductCard
  loading?: 'eager' | 'lazy'
  fetchpriority?: 'high' | 'low'
  /**
   * Shows the add to cart or choose options button over the image, only when the product can be bought: a sold out or
   * unavailable card has its badge instead
   */
  quickAdd?: boolean
  /** Title and price on one row instead of stacked and centered */
  inline?: boolean
  /** The width of the image in the grid the card is in */
  sizes?: string
}>(), {
  loading: 'lazy',
  quickAdd: true,
  sizes: PRODUCT_CARD_IMAGE_SIZES
})

const localePath = useLocalePath()

const opened = useOpenedProduct()

const url = computed(() => localePath(`/products/${props.product.handle}`))
const { active: hoverActive, loaded: hoverLoaded, listeners: hoverListeners } = useHoverImage(() => props.product.hoverImage)

const { t } = useI18n()

// A product that can't be bought says so, whatever its price: sold out, or without a price in the market
const badge = computed(() => {
  if (props.product.availability === 'sold-out') return { color: 'neutral' as const, label: t('product.soldOut') }
  if (props.product.availability === 'unavailable') return { color: 'neutral' as const, label: t('product.unavailable') }

  const discount = discountPercentage(props.product.price)

  return discount ? { color: 'error' as const, label: t('product.discount', { percentage: discount }) } : undefined
})

const open = (event: MouseEvent) => {
  const element = (event.currentTarget as HTMLElement).querySelector('img')

  opened.value = {
    handle: props.product.handle,
    url: props.product.image,
    src: element?.complete && element.naturalWidth ? element.currentSrc : undefined
  }
}
</script>

<template>
  <article
    class="group"
    :class="{ 'text-center': !props.inline }"
    @click="open"
    v-on="hoverListeners"
  >
    <!-- The image link's ring is drawn by the frame, which would clip it -->
    <div class="relative aspect-square overflow-hidden rounded-lg bg-elevated has-[>a:focus-visible]:outline-3">
      <NuxtLink
        :to="url"
        :aria-label="`${$t('product.view')}: ${props.product.title}`"
        class="block size-full focus-visible:outline-none"
      >
        <NuxtImg
          v-if="props.product.image"
          :src="props.product.image"
          :alt="props.product.title"
          :sizes="props.sizes"
          densities="x1 x2 x3"
          :loading="props.loading"
          :fetchpriority="props.fetchpriority"
          class="size-full object-cover transition-transform duration-600 ease-soft group-hover:scale-105"
        />

        <NuxtImg
          v-if="props.product.hoverImage && hoverActive"
          :src="props.product.hoverImage"
          alt=""
          :sizes="props.sizes"
          densities="x1 x2 x3"
          class="absolute inset-0 size-full object-cover opacity-0 transition duration-600 ease-soft group-hover:scale-105"
          :class="{ 'group-hover:opacity-100 group-has-focus-visible:opacity-100': hoverLoaded }"
          @load="hoverLoaded = true"
        />
      </NuxtLink>

      <UBadge
        v-if="badge"
        :color="badge.color"
        variant="solid"
        :label="badge.label"
        class="absolute top-3 left-3"
      />

      <!-- Over the bottom of the image. From lg it shows when the pointer is on the card or the keyboard is in it, on
        a touch screen it's always there, since there's no hover to reveal it -->
      <div
        v-if="props.quickAdd && props.product.availability === 'available'"
        class="absolute inset-x-3 bottom-3 transition duration-250 lg:pointer-fine:translate-y-2 lg:pointer-fine:opacity-0 lg:pointer-fine:group-focus-within:translate-y-0 lg:pointer-fine:group-focus-within:opacity-100 lg:pointer-fine:group-hover:translate-y-0 lg:pointer-fine:group-hover:opacity-100"
      >
        <!-- Its only variant goes straight to the cart, otherwise the options open in a modal -->
        <CartAdd
          v-if="props.product.variantId"
          :product="props.product"
        />

        <CartChoose
          v-else
          :product="props.product"
        />
      </div>
    </div>

    <NuxtLink
      :to="url"
      class="rounded-md"
      :class="props.inline ? 'mt-3.5 flex justify-between gap-3' : 'mt-4 block'"
    >
      <h3 class="text-[15px] font-medium text-highlighted">
        {{ props.product.title }}
      </h3>

      <ProductPrice
        v-if="props.product.price"
        :price="props.product.price"
        :from="props.product.priceRange"
        :class="props.inline ? 'shrink-0 text-[15px] text-muted' : 'mt-1 justify-center text-sm text-muted'"
      />
    </NuxtLink>
  </article>
</template>
