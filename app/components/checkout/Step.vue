<script setup lang="ts">
import type { CheckoutStepId } from '~/utils/checkout'

/**
 * One step of checkout: its number and title, what the shopper chose once it's done, with a way back to change it,
 * and its form while it's open. The page decides which step is open, see `app/pages/checkout/index.vue`. Its heading,
 * `#checkout-<id>`, takes the focus when the step opens
 */
const props = defineProps<{
  id: CheckoutStepId
  number: number
  title: string
  /** `open`: the step's form shows. `done`: its summary shows. `locked`: a step after the open one */
  state: 'open' | 'done' | 'locked'
}>()

const emit = defineEmits<{
  /** The shopper wants to change a step that's done */
  edit: []
}>()

defineSlots<{
  default?: () => unknown
  summary?: () => unknown
}>()
</script>

<template>
  <section
    :aria-labelledby="`checkout-${props.id}`"
    class="border-b border-default py-7 first:pt-0"
  >
    <div class="flex items-center justify-between gap-4">
      <h2
        :id="`checkout-${props.id}`"
        tabindex="-1"
        class="flex items-center gap-3 rounded-md text-xl font-medium outline-none focus-visible:outline-3 focus-visible:outline-primary/25"
        :class="state === 'locked' ? 'text-dimmed' : 'text-highlighted'"
      >
        <span
          class="flex size-7 shrink-0 items-center justify-center rounded-full text-sm tabular-nums"
          :class="state === 'done' ? 'bg-inverted text-inverted' : state === 'open' ? 'bg-primary text-inverted' : 'bg-elevated text-muted'"
          aria-hidden="true"
        >
          <UIcon
            v-if="state === 'done'"
            name="i-lucide-check"
            class="size-4"
          />
          <template v-else>{{ number }}</template>
        </span>

        <span>
          <span class="sr-only">{{ $t('checkout.stepNumber', { number }) }}</span>
          {{ title }}
          <span
            v-if="state === 'done'"
            class="sr-only"
          >{{ $t('checkout.stepDone') }}</span>
        </span>
      </h2>

      <UButton
        v-if="state === 'done'"
        color="neutral"
        variant="link"
        :label="$t('checkout.change')"
        :aria-label="$t('checkout.changeLabel', { step: title })"
        class="px-0"
        @click="emit('edit')"
      />
    </div>

    <div
      v-if="state === 'done' && $slots.summary"
      class="mt-3 ps-10 text-sm/[1.6] text-muted"
    >
      <slot name="summary" />
    </div>

    <div
      v-if="state === 'open'"
      class="mt-6 sm:ps-10"
    >
      <slot />
    </div>
  </section>
</template>
