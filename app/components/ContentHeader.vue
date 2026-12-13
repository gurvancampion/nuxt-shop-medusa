<script setup lang="ts">
import type { BreadcrumbItem, PageHeaderProps } from '@nuxt/ui'

const props = defineProps<{
  title?: string
  /** The language of the title when it's not the page's, see `useContentLang()` */
  titleLang?: string
  description?: string
  /** The language of the description when it's not the page's */
  descriptionLang?: string
  /** Its items can have a `lang` too */
  breadcrumb?: Array<BreadcrumbItem & { lang?: string }>
  as?: PageHeaderProps['as']
  ui?: Partial<Record<'root' | 'headline' | 'wrapper' | 'title' | 'description', string>>
}>()
</script>

<template>
  <!-- The content boards use a smaller title on mobile and leave more room above a title that has no breadcrumb -->
  <UPageHeader
    :as="props.as"
    :title="props.title"
    :description="props.description"
    :ui="{
      ...props.ui,
      root: ['pb-10', props.breadcrumb?.length ? undefined : 'pt-14', props.ui?.root],
      title: ['text-[32px]/[1.15] sm:text-[40px]/[1.15]', props.ui?.title],
      description: ['mt-3', props.ui?.description]
    }"
  >
    <template
      v-if="props.breadcrumb?.length"
      #headline
    >
      <UBreadcrumb
        :items="props.breadcrumb"
        color="neutral"
        separator-icon="i-lucide-slash"
        :ui="{ list: 'justify-center' }"
      >
        <template #item-label="{ item }">
          <span :lang="item.lang">{{ item.label }}</span>
        </template>
      </UBreadcrumb>
    </template>

    <template
      v-if="props.title && props.titleLang"
      #title
    >
      <span :lang="props.titleLang">{{ props.title }}</span>
    </template>

    <template
      v-if="props.description && props.descriptionLang"
      #description
    >
      <span :lang="props.descriptionLang">{{ props.description }}</span>
    </template>

    <slot />
  </UPageHeader>
</template>
