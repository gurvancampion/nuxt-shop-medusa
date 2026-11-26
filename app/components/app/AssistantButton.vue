<script setup lang="ts">
const { open, supported, offset, toggle } = useAssistant()
</script>

<template>
  <!-- Hidden while the panel is open, which has its own close button. Sticky rather than fixed, so it stops above the footer -->
  <div
    v-if="supported && !open"
    class="sticky z-40 h-0 transition-[bottom] duration-200"
    :style="{ bottom: `${offset}px` }"
  >
    <UTooltip
      :text="$t('assistant.open')"
      :kbds="['meta', 'i']"
      :content="{ side: 'left' }"
    >
      <UButton
        v-bind="carouselArrow"
        icon="i-lucide-message-circle"
        :aria-label="$t('assistant.open')"
        aria-haspopup="dialog"
        variant="solid"
        class="absolute end-6 bottom-6 size-11 justify-center rounded-full"
        @click="toggle"
      />
    </UTooltip>
  </div>
</template>
