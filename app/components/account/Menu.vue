<script setup lang="ts">
const { isEnabled, isLoggedIn } = useCustomerAccountSession()
const route = useRoute()
const toast = useToast()
const { t } = useI18n()

const open = ref(false)

watch(() => route.path, () => open.value = false)

// The panel and its sign in form load once the page is idle, or when the button is pointed at or focused first. The
// header only needs the button
const prefetchPanel = () => prefetchComponents('AccountMenuPanel')

onNuxtReady(() => isEnabled.value && prefetchPanel())

onMounted(() => {
  if (route.query.login !== 'failed') return

  toast.add({
    title: t('account.toast.error.login'),
    description: t('account.toast.error.tryAgain'),
    color: 'error'
  })
})
</script>

<template>
  <UPopover
    v-if="isEnabled"
    v-model:open="open"
    :content="{ align: 'end', sideOffset: 8 }"
    :ui="{
      content: 'w-80 max-w-[calc(100vw-2rem)] rounded-lg'
    }"
  >
    <UButton
      color="neutral"
      variant="ghost"
      :icon="isLoggedIn ? 'i-lucide-user-round-check' : 'i-lucide-user-round'"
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
