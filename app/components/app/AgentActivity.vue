<script setup lang="ts">
const { current, stop } = useAgentActivity()
const { t, te } = useI18n()

// Each tool says what it does for the visitor, the descriptions are written for the agent. Shopify's tools don't go
// through Nuxt, so they don't show here
const message = computed(() => current.value && (te(`agent.tools.${current.value.tool}`) ? t(`agent.tools.${current.value.tool}`) : t('agent.working')))
</script>

<template>
  <!-- Under the header, the cookie banner covers the bottom of the screen on a first visit -->
  <Transition
    enter-active-class="transition duration-200 ease-out motion-reduce:transition-none"
    enter-from-class="-translate-y-2 opacity-0"
    leave-active-class="transition duration-150 ease-in motion-reduce:transition-none"
    leave-to-class="-translate-y-2 opacity-0"
  >
    <div
      v-if="current"
      class="pointer-events-none fixed inset-x-0 top-[calc(var(--ui-header-height)+12px)] z-100 flex justify-center px-4"
    >
      <div
        role="status"
        class="pointer-events-auto flex h-11 max-w-full items-center gap-2.5 rounded-full bg-default ps-4 pe-1.5 text-sm font-medium text-highlighted shadow-lg ring ring-default"
      >
        <UIcon
          name="i-lucide-loader-circle"
          class="size-4 shrink-0 animate-spin text-muted motion-reduce:animate-none"
        />

        <span class="truncate">{{ message }}</span>

        <UButton
          :label="$t('agent.stop')"
          color="neutral"
          variant="solid"
          size="sm"
          class="shrink-0 rounded-full px-3.5"
          @click="stop"
        />
      </div>
    </div>
  </Transition>
</template>
