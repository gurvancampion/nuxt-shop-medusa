<script setup lang="ts">
import type { DrawerProps } from '@nuxt/ui'
import type { Locale } from '#i18n'

const { countries, languages, select } = await useLocaleSelect()
const { locale: current } = useI18n()

const open = ref(false)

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

// `DrawerContent` passes extra attributes to the element, so the height can live on the drawer itself
const content = computed(() => (footerHeight.value ? { style: { '--footer-height': `${footerHeight.value}px` } } : {}) as DrawerProps['content'])

const country = computed(() => countries.value.find(item => item.active)?.locale)
const language = computed(() => languages.value.find(item => item.active)?.locale)

const change = async (locale?: Locale) => {
  if (!locale || locale === current.value) return

  open.value = false

  await select(locale)
}
</script>

<template>
  <UDrawer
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
      <div class="grid gap-6 sm:grid-cols-2 lg:max-w-200">
        <UFormField :label="$t('localization.country')">
          <USelectMenu
            :model-value="country"
            :items="countries"
            value-key="locale"
            :search-input="countries.length > 8 ? { placeholder: $t('localization.country') } : false"
            @update:model-value="change"
          >
            <template #leading>
              <span aria-hidden="true">{{ countries.find(item => item.active)?.flag }}</span>
            </template>

            <template #item-leading="{ item }">
              <span aria-hidden="true">{{ item.flag }}</span>
            </template>

            <!-- The currency follows the name, so the check mark keeps the end of the row to itself -->
            <template #item-label="{ item }">
              {{ item.label }}
              <span class="ms-1.5 text-[13px] text-muted">{{ item.currency }}</span>
            </template>
          </USelectMenu>
        </UFormField>

        <UFormField :label="$t('localization.language')">
          <USelectMenu
            :model-value="language"
            :items="languages"
            value-key="locale"
            :search-input="false"
            @update:model-value="change"
          />
        </UFormField>
      </div>
    </template>
  </UDrawer>
</template>
