<script setup lang="ts">
// Spike #23, not for merge: the return route of a redirect payment method.
// It completes the cart named in the URL, so a product-page purchase never
// touches the main cart.
definePageMeta({ layout: false })
const config = useRuntimeConfig().public
const route = useRoute()
const result = ref('completing...')
onMounted(async () => {
  const res = await fetch(`${config.medusa.backendUrl}/store/carts/${route.query.cart_id}/complete`, {
    method: 'POST',
    headers: { 'x-publishable-api-key': config.medusa.publishableKey }
  })
  const json = await res.json()
  result.value = `${res.status} ${json.type ?? ''} ${json.order?.id ?? json.error?.message ?? json.message ?? ''}`
})
</script>

<template>
  <main style="font-family: monospace; padding: 1rem">
    <p>Query: {{ $route.query }}</p>
    <p data-testid="result">
      {{ result }}
    </p>
  </main>
</template>
