<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'

const templates: DropdownMenuItem[] = [{
  label: 'Starter',
  icon: 'i-lucide-rocket',
  to: 'https://starter-template.nuxt.dev/'
}, {
  label: 'Landing',
  icon: 'i-lucide-panels-top-left',
  to: 'https://landing-template.nuxt.dev/'
}, {
  label: 'Docs',
  icon: 'i-lucide-book-open',
  to: 'https://docs-template.nuxt.dev/'
}, {
  label: 'SaaS',
  icon: 'i-lucide-cloud',
  to: 'https://saas-template.nuxt.dev/'
}, {
  label: 'Dashboard',
  icon: 'i-lucide-layout-dashboard',
  to: 'https://dashboard-template.nuxt.dev/'
}, {
  label: 'Chat',
  icon: 'i-lucide-message-circle',
  to: 'https://chat-template.nuxt.dev/'
}, {
  label: 'Portfolio',
  icon: 'i-lucide-briefcase',
  to: 'https://portfolio-template.nuxt.dev/'
}, {
  label: 'Changelog',
  icon: 'i-lucide-scroll-text',
  to: 'https://changelog-template.nuxt.dev/'
}, {
  label: 'Editor',
  icon: 'i-lucide-pen-line',
  to: 'https://editor-template.nuxt.dev/'
}, {
  label: 'Calendar',
  icon: 'i-lucide-calendar',
  to: 'https://calendar-template.nuxt.dev/'
}, {
  label: 'Shop',
  icon: 'i-lucide-shopping-bag',
  to: 'https://shop-template.nuxt.dev/',
  color: 'secondary',
  checked: true,
  type: 'checkbox'
}]

const items: DropdownMenuItem[][] = [
  templates,
  [{ label: 'All templates', icon: 'i-lucide-layout-grid', trailingIcon: 'i-lucide-arrow-up-right', to: 'https://ui.nuxt.com/templates', target: '_blank' }]
]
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
