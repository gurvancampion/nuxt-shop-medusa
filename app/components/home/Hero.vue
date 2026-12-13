<script lang="ts">
import type { CoverBox } from './CoverImage.vue'

export interface HomeSlide {
  title: string
  text?: string
  link?: { label: string, to: string }
  /** The URLs of its landscape and portrait images, see `CoverImage` */
  image?: string
  portraitImage?: string
  primary: { label: string, to: string }
  secondary?: { label: string, to: string }
}
</script>

<script setup lang="ts">
const props = defineProps<{
  slides: HomeSlide[]
}>()

const carousel = useTemplateRef('carousel')

// Each slide fills the viewport below the header
const boxes: CoverBox[] = [{ width: '100vw', height: '(100vh - 3.75rem)' }]

const selected = ref(0)
const multiple = computed(() => props.slides.length > 1)

// Only the first slide's image loads with the page, with priority. The slides are stacked in place, so the browser's
// lazy loading would fetch every hidden one at once. Instead the selected slide's image is added as soon as it's chosen,
// by a dot, an arrow, a swipe or autoplay, and once the page is idle its neighbours are added too, the next and the
// previous one, since the carousel loops: they have loaded by the time it fades to them. A slide reached before its
// image loads shows the hero's background, at the same size: nothing moves. An image once added stays
const idle = useWhenIdle()
const loaded = ref(new Set([0]))

watch([idle, selected], () => {
  const count = props.slides.length
  const add = [selected.value]

  if (idle.value) add.push((selected.value + 1) % count, (selected.value - 1 + count) % count)

  if (add.some(index => !loaded.value.has(index))) loaded.value = new Set([...loaded.value, ...add])
}, { immediate: true })

// Auto-advance only starts on the client, once we know the visitor doesn't prefer reduced motion
const reducedMotion = ref(true)

onMounted(() => {
  const query = window.matchMedia('(prefers-reduced-motion: reduce)')
  const update = () => {
    reducedMotion.value = query.matches
  }

  update()
  query.addEventListener('change', update)
  onBeforeUnmount(() => query.removeEventListener('change', update))
})

const autoplay = computed(() => multiple.value && !reducedMotion.value
  ? { delay: 6000, stopOnInteraction: false }
  : false)

// Pause while the pointer or the focus is anywhere in the hero, arrows and dots included
const autoplayPlugin = () => carousel.value?.emblaApi?.plugins()?.autoplay

const pause = () => autoplayPlugin()?.stop()
const resume = () => {
  if (autoplay.value) autoplayPlugin()?.play()
}

const onFocusOut = (event: FocusEvent) => {
  if (!(event.currentTarget as HTMLElement).contains(event.relatedTarget as Node | null)) resume()
}
</script>

<template>
  <UCarousel
    ref="carousel"
    v-slot="{ item: slide, index }"
    as="section"
    :items="props.slides"
    :aria-label="$t('home.hero.label')"
    :arrows="multiple"
    :dots="multiple"
    :autoplay="autoplay"
    :watch-drag="multiple"
    :duration="40"
    prev-icon="i-lucide-chevron-left"
    next-icon="i-lucide-chevron-right"
    :prev="carouselArrow"
    :next="carouselArrow"
    fade
    loop
    tabindex="-1"
    class="group h-[calc(100svh-var(--ui-header-height))] min-h-120 bg-accented"
    :ui="{
      viewport: 'h-full',
      container: 'h-full',
      item: 'h-full',
      prev: 'opacity-0 group-hover:opacity-100 focus-visible:opacity-100 max-md:hidden',
      next: 'opacity-0 group-hover:opacity-100 focus-visible:opacity-100 max-md:hidden',
      dots: 'bottom-16'
    }"
    @select="selected = $event"
    @pointerenter="pause"
    @pointerleave="resume"
    @focusin="pause"
    @focusout="onFocusOut"
  >
    <div
      :inert="index !== selected"
      class="relative isolate flex h-full flex-col items-center overflow-hidden px-6 pt-16 pb-26 text-center"
    >
      <HomeCoverImage
        v-if="slide.image && loaded.has(index)"
        :image="slide.image"
        :portrait-image="slide.portraitImage"
        :boxes="boxes"
        :preload="index === 0"
        :fetchpriority="index === 0 ? 'high' : 'low'"
        class="absolute inset-0 -z-10 size-full object-cover transition-transform duration-6000 ease-out motion-reduce:transition-none"
        :class="index === selected ? 'scale-100' : 'scale-104'"
      />

      <div
        aria-hidden="true"
        class="absolute inset-0 -z-10 image-scrim"
      />

      <div class="flex flex-1 flex-col justify-center pb-10">
        <h2 class="text-5xl/[1.05] sm:text-6xl/[1.05] font-semibold tracking-[-0.02em] text-inverted">
          {{ slide.title }}
        </h2>

        <p
          v-if="slide.text"
          class="mx-auto mt-4 max-w-xl text-lg font-medium text-inverted"
        >
          {{ slide.text }}
        </p>

        <ULink
          v-if="slide.link"
          :to="slide.link.to"
          target="_blank"
          raw
          class="mt-3 self-center rounded-md px-1 text-[15px] font-medium text-inverted underline decoration-current/50 underline-offset-4 transition-[text-decoration-color] outline-inverted/25 hover:decoration-current focus-visible:outline-3"
        >
          {{ slide.link.label }}
        </ULink>
      </div>

      <div class="flex w-full max-w-90 flex-col gap-5 md:w-auto md:max-w-none md:flex-row">
        <UButton
          size="xl"
          :label="slide.primary.label"
          :to="slide.primary.to"
          class="md:min-w-60"
        />

        <UButton
          v-if="slide.secondary"
          size="xl"
          variant="glass"
          :label="slide.secondary.label"
          :to="slide.secondary.to"
          class="md:min-w-60"
        />
      </div>
    </div>
  </UCarousel>
</template>
