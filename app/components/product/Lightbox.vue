<script setup lang="ts">
import { useLocale } from '@nuxt/ui/composables/useLocale'

const props = defineProps<{
  images: ProductImage[]
  title: string
  /** The slide to open on */
  index: number
  /** The image the gallery already shows for that slide, displayed until the larger one has loaded */
  placeholder?: string
}>()

const emit = defineEmits<{
  select: [index: number]
}>()

const open = defineModel<boolean>('open', { required: true })

const { t, dir } = useLocale()

const carousel = useTemplateRef('carousel')
const current = ref(props.index)

// Full width images are heavy, so only the opened slide and the ones next to it load, then more as the visitor moves
const loaded = ref(new Set<number>())

const load = (index: number) => {
  const length = props.images.length
  const indexes = [index, (index - 1 + length) % length, (index + 1) % length]

  if (indexes.some(index => !loaded.value.has(index))) loaded.value = new Set([...loaded.value, ...indexes])
}

const select = (index: number) => {
  current.value = index
  load(index)
  emit('select', index)
}

// What had focus before opening, the gallery when an image was clicked
let returnFocus: HTMLElement | undefined

// The modal unmounts its content once closed, so the carousel starts over from `index` with every opening
watch([open, () => props.index], ([open, index]) => {
  if (!open) return

  current.value = index
  load(index)
  returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : undefined
}, { immediate: true })

// The carousel, the first element to take focus, handles the arrow keys. They also work from the close button and the
// arrows
const onKeydown = (event: KeyboardEvent) => {
  if (event.defaultPrevented) return

  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    event.preventDefault()
    carousel.value?.emblaApi?.[(event.key === 'ArrowLeft') === (dir.value === 'ltr') ? 'scrollPrev' : 'scrollNext']()
  }
}

// The modal gives focus back without `preventScroll`, which scrolled a visitor who had scrolled past the top of the
// gallery back up to it
const restoreFocus = (event: Event) => {
  event.preventDefault()
  returnFocus?.focus({ preventScroll: true })
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="$t('product.lightbox.title', { title: props.title })"
    fullscreen
    :content="{ onCloseAutoFocus: restoreFocus }"
    :ui="{ content: 'bg-elevated' }"
  >
    <template #content>
      <div
        class="relative size-full"
        @keydown="onKeydown"
      >
        <UCarousel
          v-if="props.images.length > 1"
          ref="carousel"
          v-slot="{ item, index: slide }"
          :items="props.images"
          :start-index="props.index"
          :prev="carouselArrow"
          :next="carouselArrow"
          prev-icon="i-lucide-chevron-left"
          next-icon="i-lucide-chevron-right"
          :ui="{
            root: 'size-full after:pointer-events-none after:absolute after:inset-0 after:z-1 after:-outline-offset-3 focus-visible:after:outline-3',
            viewport: 'size-full',
            container: 'h-full',
            item: 'h-full',
            dots: 'bottom-7'
          }"
          arrows
          dots
          loop
          @select="select"
        >
          <ProductImage
            v-if="loaded.has(slide)"
            :src="item.url"
            :alt="`${props.title}${slide !== 0 ? ` (${slide})` : ''}`"
            sizes="xs:100vw sm:100vw md:100vw lg:100vw xl:100vw 2xl:100vw"
            loading="eager"
            :fetchpriority="slide === current ? 'high' : 'low'"
            :placeholder="slide === props.index ? props.placeholder : undefined"
          />
        </UCarousel>

        <ProductImage
          v-else-if="props.images[0]"
          :src="props.images[0].url"
          :alt="props.title"
          sizes="xs:100vw sm:100vw md:100vw lg:100vw xl:100vw 2xl:100vw"
          loading="eager"
          :placeholder="props.placeholder"
        />

        <UButton
          icon="i-lucide-x"
          color="neutral"
          variant="glass"
          :aria-label="t('modal.close')"
          class="absolute end-6 top-6 size-11 justify-center rounded-full"
          @click="open = false"
        />
      </div>
    </template>
  </UModal>
</template>
