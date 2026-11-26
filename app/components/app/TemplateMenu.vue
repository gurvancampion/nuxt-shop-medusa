<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'

const items: DropdownMenuItem[] = [{
  label: 'Starter',
  to: 'https://starter-template.nuxt.dev/'
}, {
  label: 'Landing',
  to: 'https://landing-template.nuxt.dev/'
}, {
  label: 'Docs',
  to: 'https://docs-template.nuxt.dev/'
}, {
  label: 'SaaS',
  to: 'https://saas-template.nuxt.dev/'
}, {
  label: 'Dashboard',
  to: 'https://dashboard-template.nuxt.dev/'
}, {
  label: 'Chat',
  to: 'https://chat-template.nuxt.dev/'
}, {
  label: 'Portfolio',
  to: 'https://portfolio-template.nuxt.dev/'
}, {
  label: 'Changelog',
  to: 'https://changelog-template.nuxt.dev/'
}, {
  label: 'Editor',
  to: 'https://editor-template.nuxt.dev/'
}, {
  label: 'Calendar',
  to: 'https://calendar-template.nuxt.dev/'
}, {
  label: 'Shop',
  to: 'https://shop-template.nuxt.dev/',
  color: 'secondary',
  checked: true,
  type: 'checkbox'
}]
</script>

<!-- eslint-disable better-tailwindcss/no-unknown-classes -->
<template>
  <UDropdownMenu
    v-slot="{ open }"
    :modal="false"
    :items="items"
    :content="{ align: 'start' }"
    :ui="{
      content: 'dark',
      label: 'text-xs font-medium text-muted',
      itemLeadingIcon: 'size-4',
      itemTrailingIcon: 'size-3.5'
    }"
    size="sm"
  >
    <UButton
      label="Shop"
      color="secondary"
      variant="soft"
      trailing-icon="i-lucide-chevron-down"
      size="xs"
      class="-mb-1.5 gap-1 rounded-full ps-2.5 pe-2 font-semibold"
      :class="[open && 'bg-secondary/20']"
      :ui="{
        trailingIcon: ['size-3.5 transition-transform duration-200', open ? 'rotate-180' : undefined].filter(Boolean).join(' ')
      }"
    />
  </UDropdownMenu>
</template>
