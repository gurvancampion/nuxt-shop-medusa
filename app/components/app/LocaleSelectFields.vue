<script setup lang="ts">
import type { Locale } from '#i18n'

type LocaleItems = Awaited<ReturnType<typeof useLocaleSelect>>

const props = defineProps<{
  country?: Locale
  language?: Locale
  countries: LocaleItems['countries']['value']
  languages: LocaleItems['languages']['value']
}>()

const emit = defineEmits<{
  change: [locale?: Locale]
}>()
</script>

<template>
  <div class="grid gap-6 sm:grid-cols-2 lg:max-w-200">
    <UFormField :label="$t('localization.country')">
      <USelectMenu
        :model-value="props.country"
        :items="props.countries"
        value-key="locale"
        :search-input="props.countries.length > 8 ? { placeholder: $t('localization.country') } : false"
        @update:model-value="emit('change', $event)"
      >
        <template #leading>
          <span aria-hidden="true">{{ props.countries.find(item => item.active)?.flag }}</span>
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
        :model-value="props.language"
        :items="props.languages"
        value-key="locale"
        :search-input="false"
        @update:model-value="emit('change', $event)"
      />
    </UFormField>
  </div>
</template>
