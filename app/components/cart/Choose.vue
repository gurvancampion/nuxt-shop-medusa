<script setup lang="ts">
import type { SelectedOption, ValidProductSelectionResult } from '@shopify/hydrogen'

import { ProductProvider } from '~/utils/product-form'

const props = defineProps<{
  product: ProductFieldsFragment
}>()

const open = ref(false)
const selectedOptions = ref<SelectedOption[]>([])

const { params: localization } = useLocalization()

const { data, status, execute } = await useStorefrontData(localizedKey('product-form', () => props.product.handle, useId()), `#graphql
  query FetchProductForm($handle: String, $selectedOptions: [SelectedOptionInput!], $language: LanguageCode, $country: CountryCode)
  @inContext(language: $language, country: $country) {
    product(handle: $handle) {
      ...ProductFormFields
    }
  }
`, {
  variables: computed(() => ({
    handle: props.product.handle,
    selectedOptions: selectedOptions.value,
    ...localization.value
  })),
  transform: data => data?.product,
  watch: [selectedOptions],
  cache: 'long',
  immediate: false
})

const select = (result: ValidProductSelectionResult) => selectedOptions.value = result.selectedOptions

// The gallery and the configurator are chunks of their own. The modal waits for both with the product and renders them
// as soon as they're there: a `Lazy` component would still render nothing for a frame and the modal would shrink
type Components = {
  gallery: typeof import('~/components/product/Gallery.vue').default
  configurator: typeof import('~/components/product/Configurator.vue').default
}

const components = shallowRef<Components>()
let loadingComponents: Promise<void> | undefined

const loadComponents = () => loadingComponents ??= Promise.all([
  import('~/components/product/Gallery.vue'),
  import('~/components/product/Configurator.vue')
]).then(([gallery, configurator]) => {
  components.value = { gallery: gallery.default, configurator: configurator.default }
}, () => {
  loadingComponents = undefined
})

// From the moment the pointer reaches the button or the keyboard focuses it, so the product is often there by the click
const prefetch = () => {
  if (status.value === 'idle' || status.value === 'error') execute()

  loadComponents()
}

watch(open, value => value && prefetch())

// The image the card shows, already decoded. The click that opens the modal sets it, and the gallery starts from it too
const transition = useProductTransition()
const placeholder = computed(() => transition.value?.handle === props.product.handle ? transition.value.src : undefined)

// From lg the gallery is as tall as its first image at the column's width
const image = computed(() => flattenConnection(props.product.images)[0])
const aspectRatio = computed(() => image.value?.width && image.value.height ? `${image.value.width} / ${image.value.height}` : '1')

// The skeleton lays out the options the card knows about the way the configurator will. Swatches aren't part of the
// card's fragment: an option whose every value shows a different variant image is most likely a color
const skeletonOptions = computed(() => props.product.options.map((option) => {
  const images = option.optionValues.map(value => value.variant?.image?.id)
  const swatch = option.optionValues.length > 1 && images.every(Boolean) && new Set(images).size === images.length
  const short = option.optionValues.every(value => value.name.length <= 8)

  return { name: option.name, count: option.optionValues.length, kind: swatch ? 'swatch' : short ? 'tile' : 'card' }
}))
</script>

<template>
  <UModal
    v-model:open="open"
    :title="$t('product.options.title')"
    :description="$t('product.options.description')"
    :close="{ variant: 'glass' }"
    :ui="{
      content: 'max-w-5xl divide-y-0',
      header: 'p-0 sm:p-0 min-h-0',
      wrapper: 'sr-only',
      close: 'z-10',
      body: 'p-0 sm:p-0'
    }"
  >
    <UButton
      color="neutral"
      variant="glass"
      block
      :label="$t('product.choose')"
      :aria-label="`${$t('product.choose')}: ${props.product.title}`"
      @pointerenter="prefetch"
      @focus="prefetch"
    />

    <!-- The gallery and the configurator load once the visitor reaches for the button, the cards of a grid only need the button -->
    <template #body>
      <ProductProvider
        v-if="data && components"
        :product="data"
        :on-select="select"
      >
        <div class="lg:grid lg:grid-cols-[minmax(0,1fr)_400px]">
          <!-- Below lg the gallery's height bounds a square or portrait photo, from lg it's the width of the column -->
          <component
            :is="components.gallery"
            :product="data"
            sizes="xs:192px sm:420px md:420px lg:624px"
            class="h-48 sm:h-105 lg:h-auto lg:min-h-140"
          />

          <component
            :is="components.configurator"
            :product="data"
            :loading="status === 'pending'"
            heading="h2"
            compact
            @submit="open = false"
          />
        </div>
      </ProductProvider>

      <!-- The same layout as above, so the modal keeps its size when the product arrives -->
      <div
        v-else
        class="lg:grid lg:grid-cols-[minmax(0,1fr)_400px]"
        aria-busy="true"
      >
        <div
          class="h-48 bg-elevated sm:h-105 lg:h-auto lg:min-h-140"
          :style="placeholder ? { background: `var(--ui-bg-elevated) url(${JSON.stringify(placeholder)}) center / contain no-repeat` } : undefined"
        >
          <div
            class="hidden lg:block"
            :style="{ aspectRatio }"
          />
        </div>

        <div class="flex flex-col">
          <div class="flex-1 px-10 pt-8 pb-6">
            <div class="text-center">
              <p class="text-3xl font-medium text-highlighted">
                {{ props.product.title }}
              </p>

              <div class="mt-2 text-[15px]">
                <USkeleton class="mx-auto h-lh w-28" />
              </div>
            </div>

            <div class="mt-8 flex flex-col gap-7">
              <div
                v-for="option in skeletonOptions"
                :key="option.name"
              >
                <p class="mb-3.5 text-center text-xl font-medium">
                  {{ option.name }}
                </p>

                <template v-if="option.kind === 'swatch'">
                  <div class="flex flex-wrap justify-center gap-3">
                    <USkeleton
                      v-for="index in option.count"
                      :key="index"
                      class="size-10 rounded-full"
                    />
                  </div>

                  <div class="mt-3.5 text-sm">
                    <USkeleton class="mx-auto h-lh w-12" />
                  </div>
                </template>

                <div
                  v-else
                  :class="option.kind === 'tile' ? 'grid grid-cols-4 gap-2.5' : 'flex flex-col gap-2.5'"
                >
                  <USkeleton
                    v-for="index in option.count"
                    :key="index"
                    class="h-12 rounded-md"
                  />
                </div>
              </div>
            </div>

            <div class="mt-4 text-[13px]">
              <USkeleton class="mx-auto h-lh w-16" />
            </div>
          </div>

          <div class="border-t border-default px-10 pt-4 pb-6">
            <div class="mb-3 flex items-baseline justify-between gap-4">
              <USkeleton class="h-5 w-40" />

              <div class="text-xl">
                <USkeleton class="h-lh w-20" />
              </div>
            </div>

            <div class="flex items-center gap-2">
              <USkeleton class="h-9 w-26 shrink-0 rounded-md" />
              <USkeleton class="h-11 flex-1 rounded-md" />
            </div>

            <p class="mt-2.5 text-center text-xs text-muted">
              {{ $t('cart.taxes') }}
            </p>
          </div>
        </div>
      </div>
    </template>
  </UModal>
</template>
