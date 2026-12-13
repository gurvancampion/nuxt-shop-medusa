<script setup lang="ts">
// The shopping assistant's mount point, beside the page column of the layout. It decides whether the page offers the
// assistant at all: the button (`AppAssistantButton`, in the page column so it stops above the footer), the `meta_i`
// shortcut and the panel all follow `supported`, which is only set here
const assistant = useAssistant()

// The assistant is off until the server has a model key, see `server/plugins/assistant.ts`. Until then nothing here
// runs: no button, no shortcut, no panel
const { enabled } = useRuntimeConfig().public.assistant

if (enabled) {
  // Only browsers with WebMCP offer the assistant, it acts through the page's tools
  onMounted(() => {
    assistant.supported.value = !!getModelContext()

    if (!assistant.supported.value && import.meta.dev) console.info('[assistant] WebMCP is off in this browser, so the page offers no tools and the assistant stays hidden. Enable chrome://flags/#enable-webmcp-testing in Chrome to try them.')
  })

  defineShortcuts({
    meta_i: () => assistant.supported.value && assistant.toggle()
  })
} else if (import.meta.dev) {
  onMounted(() => console.info('[assistant] The server has no model key, so the assistant is off.'))
}
</script>

<template>
  <!-- Its code loads on the first open -->
  <LazyAppAssistant v-if="enabled && assistant.mounted.value" />
</template>
