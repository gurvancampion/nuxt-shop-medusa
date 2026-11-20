<script setup lang="ts">
import { ProductProvider } from '~/utils/product-form'

const props = withDefaults(defineProps<{
  product: ProductFieldsFragment
  loading?: 'eager' | 'lazy'
  fetchpriority?: 'high' | 'low'
  /** Shows the add to cart or choose options button over the image */
  quickAdd?: boolean
  /** Title and price on one row instead of stacked and centered */
  inline?: boolean
}>(), {
  loading: 'lazy',
  quickAdd: true
})

const localePath = useLocalePath()

// Only the card the visitor opened shares its image with the product page, two elements can't share a transition name
const transition = useProductTransition()

const url = computed(() => localePath(`/products/${props.product.handle}`))
const image = computed(() => flattenConnection(props.product.images)[0])
const hoverImage = computed(() => productHoverImage(props.product))
const { active: hoverActive, loaded: hoverLoaded, listeners: hoverListeners } = useHoverImage(hoverImage)

const variant = computed(() => props.product.selectedOrFirstAvailableVariant)
const choosable = computed(() => props.product.options.some(option => option.optionValues.length > 1))

const range = computed(() => hasPriceRange(props.product))
const price = computed(() => displayPrice(props.product, variant.value ?? undefined))
const compareAtPrice = computed(() => displayCompareAtPrice(props.product, variant.value ?? undefined))

const soldOut = computed(() => isSoldOut(props.product))
const discount = computed(() => discountPercentage(price.value, compareAtPrice.value))

const open = (event: MouseEvent) => {
  const element = (event.currentTarget as HTMLElement).querySelector('img')

  transition.value = {
    handle: props.product.handle,
    url: image.value?.url,
    src: element?.complete && element.naturalWidth ? element.currentSrc : undefined
  }
}

const formProduct = computed(() => ({
  ...props.product,
  selectedOrFirstAvailableVariant: props.product.selectedOrFirstAvailableVariant ?? null,
  adjacentVariants: []
}))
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
          v-if="image"
          provider="shopify"
          :src="image.url"
          :alt="image.altText ?? props.product.title"
          :width="image.width ?? undefined"
          :height="image.height ?? undefined"
          :sizes="PRODUCT_CARD_IMAGE_SIZES"
          :loading="props.loading"
          :fetchpriority="props.fetchpriority"
          :style="{ viewTransitionName: transition?.handle === props.product.handle ? productTransitionName(props.product.handle) : undefined }"
          class="size-full object-cover transition-transform duration-600 ease-soft group-hover:scale-105"
        />

        <NuxtImg
          v-if="hoverImage && hoverActive"
          provider="shopify"
          :src="hoverImage.url"
          alt=""
          :width="hoverImage.width ?? undefined"
          :height="hoverImage.height ?? undefined"
          :sizes="PRODUCT_CARD_IMAGE_SIZES"
          class="absolute inset-0 size-full object-cover opacity-0 transition duration-600 ease-soft group-hover:scale-105"
          :class="{ 'group-hover:opacity-100 group-has-focus-visible:opacity-100': hoverLoaded }"
          @load="hoverLoaded = true"
        />
      </NuxtLink>

      <UBadge
        v-if="soldOut || discount || props.product.isGiftCard"
        :color="!soldOut && discount ? 'error' : 'neutral'"
        variant="solid"
        :label="soldOut ? $t('product.soldOut') : discount ? $t('product.discount', { percentage: discount }) : $t('product.giftCard')"
        class="absolute top-3 left-3"
      />

      <div
        v-if="props.quickAdd && !soldOut"
        class="absolute inset-x-3 bottom-3 transition duration-250 lg:translate-y-2 lg:opacity-0 lg:group-focus-within:translate-y-0 lg:group-focus-within:opacity-100 lg:group-hover:translate-y-0 lg:group-hover:opacity-100"
      >
        <CartChoose
          v-if="choosable"
          :product="props.product"
        />

        <ProductProvider
          v-else
          :product="formProduct"
        >
          <CartAdd :product="formProduct" />
        </ProductProvider>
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
        v-if="price"
        :price="price"
        :compare-at-price="compareAtPrice"
        :from="range"
        :class="props.inline ? 'shrink-0 text-[15px] text-muted' : 'mt-1 justify-center text-sm text-muted'"
      />
    </NuxtLink>
  </article>
</template>
