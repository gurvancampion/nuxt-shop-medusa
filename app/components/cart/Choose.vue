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

watch(open, () => {
  if (open.value && !data.value) execute()
})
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
    />

    <!-- The gallery and the configurator load with the first open, the cards of a grid only need the button -->
    <template #body>
      <ProductProvider
        v-if="data"
        :product="data"
        :on-select="select"
      >
        <div class="lg:grid lg:grid-cols-[minmax(0,1fr)_400px]">
          <LazyProductGallery
            :product="data"
            sizes="xs:100vw sm:100vw md:100vw lg:50vw xl:50vw 2xl:50vw"
            class="h-48 sm:h-105 lg:h-auto lg:min-h-140"
          />

          <LazyProductConfigurator
            :product="data"
            :loading="status === 'pending'"
            heading="h2"
            compact
            @submit="open = false"
          />
        </div>
      </ProductProvider>

      <div
        v-else
        class="flex h-80 items-center justify-center"
      >
        <UIcon
          name="i-lucide-loader-circle"
          class="size-6 animate-spin text-muted"
        />
      </div>
    </template>
  </UModal>
</template>
