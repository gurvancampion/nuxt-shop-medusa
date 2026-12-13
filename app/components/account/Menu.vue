<script setup lang="ts">
// The header's account button and panel. On a cached page the session is read in the browser once the page has
// hydrated, so the button shows the signed-out icon until then, like the server rendered it
const { signedIn } = useCustomerSession()
const route = useRoute()

const open = ref(false)

watch(() => route.path, () => open.value = false)

// The panel and its sign in form load once the page is idle, or when the button is pointed at or focused first. The
// header only needs the button
const prefetchPanel = () => prefetchComponents('AccountMenuPanel')

onNuxtReady(prefetchPanel)
</script>

<template>
  <UPopover
    v-model:open="open"
    :content="{ align: 'end', sideOffset: 8 }"
    :ui="{
      content: 'w-80 max-w-[calc(100vw-2rem)] rounded-lg'
    }"
  >
    <UButton
      color="neutral"
      variant="ghost"
      :icon="signedIn ? 'i-lucide-user-round-check' : 'i-lucide-user-round'"
      square
      :aria-label="$t('account.label')"
      @pointerenter="prefetchPanel"
      @focus="prefetchPanel"
    />

    <template #content>
      <!-- By name, so it renders the global component prefetched on idle. <LazyAccountMenuPanel> would get its own async wrapper -->
      <component
        :is="'AccountMenuPanel'"
        @close="open = false"
      />
    </template>
  </UPopover>
</template>
