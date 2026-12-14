<script setup lang="ts">
import type { CheckoutPaymentEmits, CheckoutPaymentExposed, CheckoutPaymentProps } from '~/utils/checkout-payment'

/**
 * Medusa's manual provider, `pp_system_default`, shown as a test payment: Medusa authorizes it without taking any money,
 * and the store records the payment from its admin. Nothing to fill in, so it's ready at once and authorizing has
 * nothing to do. See `CHECKOUT_PAYMENT_PROVIDERS` for what a provider's component receives, emits and exposes
 */
defineProps<CheckoutPaymentProps>()

const emit = defineEmits<CheckoutPaymentEmits>()

onMounted(() => emit('ready', true))

defineExpose<CheckoutPaymentExposed>({
  authorize: async () => ({ ok: true })
})
</script>

<template>
  <p class="text-sm/[1.6] text-muted">
    {{ $t('payment.manual.description') }}
  </p>
</template>
