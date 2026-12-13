<script setup lang="ts">
import type { OrderDetailsFieldsFragment, OrderFieldsFragment } from '#shopify/customer-account'

import { formatMoney } from '@shopify/hydrogen'

const props = defineProps<{
  order: OrderFieldsFragment & Partial<Pick<OrderDetailsFieldsFragment, 'fulfillmentStatus'>>
}>()

const localePath = useLocalePath()
const { locale } = useI18n()

const to = computed(() => localePath(`/account/orders/${parseGid(props.order.id)}`))

const items = computed(() => flattenConnection(props.order.lineItems))

const date = computed(() => new Intl.DateTimeFormat(locale.value, {
  dateStyle: 'medium',
  timeZone: 'UTC'
}).format(new Date(props.order.processedAt)))

const total = computed(() => formatMoney(props.order.totalPrice, { locale: locale.value }).toString())
</script>

<template>
  <UCard
    as="article"
    :ui="{ body: 'grid grid-cols-1 items-center gap-6 py-5 sm:py-5 md:grid-cols-[auto_minmax(0,1fr)_auto]' }"
    class="relative transition-shadow hover:ring-accented has-focus-visible:ring-2 has-focus-visible:ring-inverted"
  >
    <div class="flex w-34 gap-2">
      <UAvatar
        v-for="item in items.slice(0, 2)"
        :key="item.id"
        provider="shopify"
        :src="item.image?.url"
        :alt="item.image?.altText ?? item.title ?? ''"
        icon="i-lucide-image"
        width="128"
        height="128"
        class="size-16 rounded-md"
      />
    </div>

    <div class="min-w-0">
      <h3 class="text-[15px] font-medium text-highlighted">
        <!-- Stretched over the card, so the whole card opens the order -->
        <NuxtLink
          :to="to"
          class="outline-none after:absolute after:inset-0"
        >
          {{ order.name }}
        </NuxtLink>
      </h3>

      <p class="mt-1 text-sm text-muted">
        <time :datetime="order.processedAt">{{ date }}</time> &middot; {{ $t('account.orders.items', { count: items.length }) }}
      </p>

      <AccountOrderStatuses
        :order="order"
        class="mt-2.5"
      />
    </div>

    <div class="flex items-center justify-between gap-6 md:justify-end">
      <span class="text-[15px] font-medium text-highlighted">
        {{ total }}
      </span>

      <UButton
        :to="to"
        color="neutral"
        variant="soft"
        size="lg"
        :label="$t('account.orders.view')"
        :aria-label="$t('account.orders.viewLabel', { name: order.name })"
        trailing-icon="i-lucide-arrow-right"
        class="relative h-10 px-4"
      />
    </div>
  </UCard>
</template>
