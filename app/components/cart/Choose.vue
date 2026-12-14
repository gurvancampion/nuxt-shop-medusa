<script setup lang="ts">
// The quick add of a product card with options to choose, see `ProductCard.variantId`: a modal with the product's
// gallery and options, which adds the chosen variant, then closes on the cart drawer
const props = defineProps<{
  product: ProductCard
}>()

const open = ref(false)

const nuxtApp = useNuxtApp()
const catalog = useCatalogClient()
const market = useMarket()

// The product is read when the modal opens, never with the page: the cards are on cached pages, and a grid of them
// would otherwise send a request each. `null` when it no longer exists, like a product deleted since the page was cached
const detail = shallowRef<ProductDetail | null>()
const status = ref<'idle' | 'pending' | 'success' | 'error'>('idle')

const load = async () => {
  if (status.value === 'pending' || status.value === 'success') return

  status.value = 'pending'

  try {
    detail.value = hasBackend(nuxtApp)
      ? await withTimeout(signal => loadProduct(catalog, market.value, props.product.handle, { signal }), CATALOG_TIMEOUT) ?? null
      : null
    status.value = 'success'
  } catch {
    status.value = 'error'
  }
}

// The choice lives in the modal, which the gallery and the configurator share. Without `onSelect`, the options are
// buttons and the URL stays as it is
const form = createProductForm(detail)

provideProductForm(form)

watch(detail, () => form.reset())

// The gallery and the configurator are chunks of their own, so a page of cards doesn't load them. The modal waits for
// both with the product and renders them as soon as they're there: a `Lazy` component would still render nothing for a
// frame
type Components = {
  gallery: typeof import('~/components/product/Gallery.vue').default
  configurator: typeof import('~/components/product/Configurator.vue').default
}

const components = shallowRef<Components>()
const componentsFailed = ref(false)
let loadingComponents: Promise<void> | undefined

// From the moment the pointer reaches the button or the keyboard focuses it, so the code is often there by the click
const loadComponents = () => {
  if (loadingComponents) return loadingComponents

  componentsFailed.value = false

  return loadingComponents = Promise.all([
    import('~/components/product/Gallery.vue'),
    import('~/components/product/Configurator.vue')
  ]).then(([gallery, configurator]) => {
    components.value = { gallery: gallery.default, configurator: configurator.default }
  }, () => {
    loadingComponents = undefined
    componentsFailed.value = true
  })
}

const loadAll = () => {
  load()
  loadComponents()
}

watch(open, value => value && loadAll())

const ready = computed(() => !!detail.value && !!components.value)
const failed = computed(() => !ready.value && (status.value === 'error' || componentsFailed.value))
const missing = computed(() => !failed.value && status.value === 'success' && !detail.value)

// The image the card shows, already decoded. The click that opens the modal sets it, and the gallery starts from it too
const opened = useOpenedProduct()
const placeholder = computed(() => opened.value?.handle === props.product.handle ? opened.value.src : undefined)

const trigger = useTemplateRef('trigger')
const drawer = useCartDrawer()

let added = false

// The modal closes on the drawer, which gives focus back to the card's button when it closes. So focus goes to the
// button first, once the modal's focus trap has let go, then the drawer opens. `quiet` is an agent's add while the
// assistant's panel shows what it does
const onAdd = async (_variantId: string, _quantity: number, quiet: boolean) => {
  added = true
  open.value = false

  await nextTick()

  ;(trigger.value?.$el as HTMLElement | undefined)?.focus({ preventScroll: true })

  if (!quiet) drawer.value = true
}

// Closed by an add, the modal leaves focus where `onAdd` put it, in the drawer by then
const onCloseAutoFocus = (event: Event) => {
  if (!added) return

  added = false
  event.preventDefault()
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="$t('product.options.title')"
    :description="$t('product.options.description')"
    :close="{ variant: 'glass' }"
    :content="{ onCloseAutoFocus }"
    :ui="{
      content: 'max-w-5xl divide-y-0',
      header: 'p-0 sm:p-0 min-h-0',
      wrapper: 'sr-only',
      close: 'z-10',
      body: 'p-0 sm:p-0 flex-none overflow-hidden'
    }"
  >
    <UButton
      ref="trigger"
      color="neutral"
      variant="glass"
      block
      :label="$t('product.choose')"
      :aria-label="`${$t('product.choose')}: ${props.product.title}`"
      @pointerenter="loadComponents"
      @focus="loadComponents"
    />

    <!-- One frame for the product, its skeleton and a failure, so the modal never changes size: the options scroll
      inside it, under the title, and the buy bar stays at the bottom -->
    <template #body>
      <div
        class="flex h-[calc(100dvh-2rem)] flex-col sm:h-[min(46rem,calc(100dvh-4rem))] lg:grid lg:h-[min(40rem,calc(100dvh-4rem))] lg:grid-cols-[minmax(0,1fr)_400px]"
        :aria-busy="!ready && !failed && !missing"
      >
        <template v-if="detail && components">
          <component
            :is="components.gallery"
            :product="detail"
            sizes="xs:192px sm:320px md:320px lg:624px"
            class="h-48 shrink-0 sm:h-80 lg:h-full"
          />

          <div class="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            <component
              :is="components.configurator"
              :product="detail"
              heading="h2"
              compact
              class="min-h-full"
              @add="onAdd"
            />
          </div>
        </template>

        <template v-else>
          <div
            class="h-48 shrink-0 bg-elevated sm:h-80 lg:h-full"
            :style="placeholder ? { background: `var(--ui-bg-elevated) url(${JSON.stringify(placeholder)}) center / contain no-repeat` } : undefined"
          />

          <!-- The product couldn't be read, or no longer exists -->
          <div
            v-if="failed || missing"
            class="flex min-h-0 flex-1 flex-col items-center justify-center gap-5 px-10 py-8 text-center"
          >
            <p class="text-3xl font-medium text-highlighted">
              {{ props.product.title }}
            </p>

            <p
              class="text-[15px] text-muted"
              role="alert"
            >
              {{ failed ? $t('product.options.error') : $t('product.options.missing') }}
            </p>

            <UButton
              v-if="failed"
              color="neutral"
              variant="outline"
              size="lg"
              :label="$t('product.options.retry')"
              @click="loadAll"
            />
          </div>

          <!-- The configurator's layout, so the product takes the place of its skeleton. Hidden from screen readers,
            which would read each skeleton, the frame says it's loading -->
          <div
            v-else
            class="flex min-h-0 flex-1 flex-col"
            aria-hidden="true"
          >
            <div class="flex-1 px-10 pt-8 pb-6">
              <div class="text-center">
                <p class="text-3xl font-medium text-highlighted">
                  {{ props.product.title }}
                </p>

                <div class="mt-2 text-[15px]">
                  <USkeleton class="mx-auto h-lh w-28" />
                </div>
              </div>

              <div class="mt-8">
                <USkeleton class="mx-auto mb-3.5 h-7 w-20" />

                <div class="grid grid-cols-4 gap-2.5">
                  <USkeleton
                    v-for="index in 4"
                    :key="index"
                    class="h-12 rounded-md"
                  />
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
        </template>
      </div>
    </template>
  </UModal>
</template>
