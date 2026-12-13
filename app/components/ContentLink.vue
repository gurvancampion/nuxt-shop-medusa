<script setup lang="ts">
// A link in the markdown of a blog, article, page or policy. A path of the store, like `/pages/contact`, gets the
// market's prefix, like the menus' links, so a shopper stays in their market
const props = defineProps<{
  href?: string
  target?: '_blank' | '_parent' | '_self' | '_top'
}>()

const localePath = useLocalePath()
const router = useRouter()

const to = computed(() => {
  const href = props.href

  if (!href?.startsWith('/') || href.startsWith('//') || !router.resolve(href).matched.length) return href

  return localePath(href)
})
</script>

<template>
  <ProseA
    :href="to"
    :target="props.target"
  >
    <slot />
  </ProseA>
</template>
