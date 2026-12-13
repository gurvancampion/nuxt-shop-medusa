<script setup lang="ts">
// The header's main menu. Plain links until the menus and their panels are ported to Medusa
const props = defineProps<{
  items: MenuItem[]
}>()

// The `value` of the open item, empty when the menu is closed
const active = defineModel<string>('active', { default: '' })

const navigation = computed(() => props.items.map((item, index) => ({ label: item.label, to: item.to, value: `menu-${index}` })))
</script>

<template>
  <UNavigationMenu
    v-model="active"
    :items="navigation"
    :ui="{
      root: 'static',
      list: 'gap-0.5',
      item: 'py-0',
      link: 'h-9 px-3.5 py-0 text-sm font-medium text-highlighted before:inset-0 before:rounded-md hover:text-highlighted hover:before:bg-inverted/6'
    }"
  />
</template>
