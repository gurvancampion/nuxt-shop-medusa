<script setup lang="ts">
// Checkout's layout: the store's mark, a way back to the cart, and the policies a shopper reads before paying. It has
// none of the default layout's header, footer, assistant or discounts tool, so a checkout page offers no agent tool
// at all, and an agent can never pay or place an order. Nuxt's own `navigate` tool isn't offered either, see
// `app/components/app/NavigateTool.ts`. The market is the URL's: there is no market switch, the shopper changes it
// from the cart, which the cart follows
const localePath = useLocalePath()

const policies = ['shipping-policy', 'refund-policy', 'privacy-policy', 'terms-of-service'] as const
</script>

<template>
  <div class="flex min-h-dvh flex-col">
    <header class="border-b border-default">
      <UContainer class="flex h-(--ui-header-height) items-center justify-between gap-4">
        <NuxtLink
          :to="localePath('/')"
          :aria-label="$t('header.home')"
          class="flex items-end gap-0.5 rounded-md outline-primary/25 focus-visible:outline-3"
        >
          <AppMark class="h-8 w-auto shrink-0 text-highlighted" />
          <span class="font-heading text-xl font-bold text-highlighted">Shop</span>
        </NuxtLink>

        <UButton
          :to="localePath('/cart')"
          color="neutral"
          variant="ghost"
          icon="i-lucide-shopping-bag"
          :label="$t('checkout.backToCart')"
          class="h-10 px-3"
        />
      </UContainer>
    </header>

    <main
      id="main"
      class="grow"
    >
      <slot />
    </main>

    <footer class="border-t border-default py-6">
      <UContainer>
        <nav :aria-label="$t('checkout.policies')">
          <ul class="flex flex-wrap gap-x-5 gap-y-2 text-sm">
            <li
              v-for="policy in policies"
              :key="policy"
            >
              <ULink
                :to="localePath(`/policies/${policy}`)"
                class="text-muted hover:text-highlighted"
              >
                {{ $t(`checkout.policy.${policy}`) }}
              </ULink>
            </li>
          </ul>
        </nav>
      </UContainer>
    </footer>

    <AppConsentBanner />
  </div>
</template>
