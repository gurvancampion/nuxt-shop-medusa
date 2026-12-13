<script setup lang="ts">
// The panel of a plain link with sub-items, which has no data to load, see `app/utils/mega-menu.ts`
const props = defineProps<{
  item: MenuItem
  /** Every item of the main menu, which every panel gets */
  menu: MenuItem[]
}>()

const itemLink = useMenuItemLink()

// A tap only opens this panel, so its own page is linked from here
const links = computed(() => {
  const link = itemLink(props.item)

  return link ? [link] : []
})
</script>

<template>
  <AppMegaMenuLayout
    :label="props.item.label"
    :links="links"
  >
    <ul class="grid grid-cols-4 gap-x-8 gap-y-10">
      <li
        v-for="(child, index) in props.item.children"
        :key="index"
      >
        <ULink
          :to="child.to"
          class="text-[17px] font-medium text-highlighted link-hover"
          raw
        >
          {{ child.label }}
        </ULink>

        <ul
          v-if="child.children.length"
          class="mt-3"
        >
          <li
            v-for="(grandchild, subIndex) in child.children"
            :key="subIndex"
          >
            <ULink
              :to="grandchild.to"
              class="block py-1.5 text-[15px] text-muted link-hover hover:text-highlighted"
              raw
            >
              {{ grandchild.label }}
            </ULink>
          </li>
        </ul>
      </li>
    </ul>
  </AppMegaMenuLayout>
</template>
