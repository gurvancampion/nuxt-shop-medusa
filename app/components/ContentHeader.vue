<script setup lang="ts">
import type { BreadcrumbItem, PageHeaderProps } from '@nuxt/ui'

const props = defineProps<{
  title?: string
  description?: string
  breadcrumb?: BreadcrumbItem[]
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
      />
    </template>

    <slot />
  </UPageHeader>
</template>
