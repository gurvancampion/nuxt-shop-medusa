<script setup lang="ts">
import type { NodeTransform } from '@comark/vue'
import type { parseMarkdown } from '@comark/vue/parse'

// Imported from its own file: the package entry also brings the markdown parser, which the server runs instead
import { MarkdownDocument } from '@comark/vue/components/MarkdownDocument'

const props = defineProps<{
  type: 'page' | 'policy' | 'article'
  handle: string
  /** The blog of an article */
  blog?: string
}>()

type ComarkDocument = Awaited<ReturnType<typeof parseMarkdown>>

const { params: localization } = useLocalization()

// The HTML of the Shopify editor, parsed on the server by `/api/shopify-html`
const { data, error } = await useFetch<ComarkDocument>('/api/shopify-html', {
  key: localizedKey('shopify-html', () => props.type, () => props.blog, () => props.handle),
  query: computed(() => ({ type: props.type, handle: props.handle, blog: props.blog, ...localization.value }))
})

// The page would otherwise render without its body, and be cached that way
if (error.value) {
  throw createError({
    status: error.value.status,
    statusText: error.value.statusText,
    message: error.value.message,
    fatal: true
  })
}

// The page title is the only `h1`, so headings of the merchant start at `h2`
const transformNode: NodeTransform = ({ tag }) => tag === 'h1' ? { tag: 'h2' } : undefined
</script>

<template>
  <!-- The reading style of each element lives in `ui.prose` of the app config, the body text style lives here -->
  <MarkdownDocument
    v-if="data?.nodes.length"
    :value="data"
    :transform-node="transformNode"
    class="text-[17px]/[1.7] text-toned text-pretty *:first:mt-0 *:last:mb-0"
  />
</template>
