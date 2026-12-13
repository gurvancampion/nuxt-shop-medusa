<script setup lang="ts">
// The content components are named `Content*` at the root of `app/components`: Nuxt Content registers the components of
// `app/components/content/` without a prefix, as the ones markdown files can use
import ContentLink from './ContentLink.vue'

const props = defineProps<{
  /** The parsed markdown of a blog article, a page or a policy, its `body` in the collection */
  value: Record<string, unknown>
}>()

// The page title is the only `h1`, so a `#` heading of the file renders as an `h2`
const components = { h1: 'prose-h2', a: ContentLink }
</script>

<template>
  <!-- The reading style of each element lives in `ui.prose` of the app config, the body text style lives here -->
  <ContentRenderer
    :value="props.value"
    :components="components"
    class="text-[17px]/[1.7] text-toned text-pretty *:first:mt-0 *:last:mb-0"
  />
</template>
