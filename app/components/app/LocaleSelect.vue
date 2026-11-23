<script setup lang="ts">
import type { DrawerProps } from '@nuxt/ui'
import type { Locale } from '#i18n'

const { countries, languages, select } = await useLocaleSelect()
const { locale: current } = useI18n()

const open = ref(false)
const focus = useDrawerFocus(open)
const drawer = useLazyDrawer(open)

// The drawer rises to the footer's height, so it reads as the footer turning into the settings
const footerHeight = ref<number>()

const measure = () => {
  footerHeight.value = document.querySelector('footer')?.offsetHeight
}

watch(open, (value) => {
  if (!value) return

  measure()
  window.addEventListener('resize', measure)
})

watch(open, (value) => {
  if (!value) window.removeEventListener('resize', measure)
})

onBeforeUnmount(() => window.removeEventListener('resize', measure))

// Besides the focus handlers, `DrawerContent` passes extra attributes to the element, so the height can live on the
// drawer itself
const content = computed(() => ({
  ...focus,
  ...(footerHeight.value ? { style: { '--footer-height': `${footerHeight.value}px` } } : {})
}) as DrawerProps['content'])

const country = computed(() => countries.value.find(item => item.active)?.locale)
const language = computed(() => languages.value.find(item => item.active)?.locale)

const change = async (locale?: Locale) => {
  if (!locale || locale === current.value) return

  open.value = false

  await select(locale)
}
</script>

<template>
  <component
    :is="drawer"
    v-if="drawer"
    v-model:open="open"
    :content="content"
    :title="$t('localization.title')"
    :description="$t('localization.description')"
    :ui="{
      content: footerHeight ? 'h-(--footer-height)' : undefined,
      container: 'w-full max-w-(--ui-container) mx-auto px-6 pt-10 pb-12',
      title: 'text-xl font-medium',
      description: 'text-[15px]'
    }"
  >
    <slot />

    <template #body>
      <!-- Loaded when the drawer opens, the menus and their search weigh more than the rest of the header -->
      <LazyAppLocaleSelectFields
        :country="country"
        :language="language"
        :countries="countries"
        :languages="languages"
        @change="change"
      />
    </template>
  </component>

  <!-- The button alone until the drawer renders, a click renders it open -->
  <span
    v-else
    class="contents"
    @click="open = true"
  >
    <slot />
  </span>
</template>
