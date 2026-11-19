<script setup lang="ts">
import type { NavigationMenuItem } from '@nuxt/ui'

const { data: items } = await useMenu('main-menu')

const localePath = useLocalePath()

// The value of the open mega menu item, empty when it is closed
const active = ref('')

// The collection list has no page, so with sub-items its label only opens them
const toNavigation = (item: MenuItem): NavigationMenuItem => ({
  label: item.label,
  to: item.kind === 'collections' && item.children.length ? undefined : item.to,
  children: item.children.length ? item.children.map(toNavigation) : undefined
})

const mobileItems = computed(() => (items.value ?? []).map(toNavigation))
</script>

<template>
  <!-- A view transition of its own, so it stays put while the page under it changes -->
  <UHeader
    :ui="{
      root: 'border-none bg-default backdrop-blur-none [view-transition-name:header]',
      container: 'max-w-none',
      left: 'flex-1',
      right: 'flex-1 gap-0.5',
      header: 'px-6',
      body: 'px-4 sm:px-4'
    }"
  >
    <template #left>
      <NuxtLink
        :to="localePath('/')"
        :aria-label="$t('header.home')"
        class="flex items-end gap-0.5 focus-visible:outline-3 outline-primary/25 rounded-md"
      >
        <!-- The Nuxt mark with the template's name, like the other templates -->
        <AppMark class="w-auto h-8 shrink-0 text-highlighted" />
        <span class="font-heading text-xl font-bold text-highlighted">Shop</span>
      </NuxtLink>
    </template>

    <AppMegaMenu
      v-model:active="active"
      :items="items ?? []"
    />

    <template #right>
      <SearchModal />

      <!-- On phones the footer holds the country and language settings, which keeps the header light -->
      <AppLocaleSelect>
        <UButton
          color="neutral"
          variant="ghost"
          icon="i-lucide-globe"
          square
          :aria-label="$t('localization.title')"
          class="max-sm:hidden"
        />
      </AppLocaleSelect>

      <AccountMenu />

      <CartModal />
    </template>

    <template #body>
      <UNavigationMenu
        :items="mobileItems"
        orientation="vertical"
        :ui="{
          link: 'py-2.5 text-base font-medium text-highlighted',
          childLink: 'text-[15px] text-muted'
        }"
      />
    </template>
  </UHeader>

  <Transition
    enter-active-class="transition-opacity duration-300"
    enter-from-class="opacity-0"
    leave-active-class="transition-opacity duration-300"
    leave-to-class="opacity-0"
  >
    <div
      v-if="active"
      aria-hidden="true"
      class="fixed inset-0 z-40 bg-inverted/8 backdrop-blur-[14px]"
      @click="active = ''"
    />
  </Transition>
</template>
