<script setup lang="ts">
const props = defineProps<{
  items: MenuItem[]
}>()

// The `value` of the open item, empty when the menu is closed
const active = defineModel<string>('active', { default: '' })

const route = useRoute()
const itemLink = useMenuItemLink()
const storefront = useStorefront()
const { params: localization } = useLocalization()

// Once the page is idle, the code and the data of every panel load, so a panel opens with its content instead of waiting
// for Shopify. The header only shows the mega menu from the `lg` breakpoint
const idle = useWhenIdle()

watch(idle, () => {
  if (window.matchMedia('(min-width: 64rem)').matches) prefetchMegaMenu(storefront, props.items, localization.value)
}, { once: true })

// Collections, all products and blogs get a panel with their content, other links only when they have sub-items
const hasPanel = (item: MenuItem) => item.kind !== 'link' || item.children.length > 0

const navigation = computed(() => props.items.map((item, index) => {
  const value = `menu-${index}`

  if (!hasPanel(item)) return { label: item.label, to: item.to, value, menu: item }

  // Hovering an item opens its panel and clicking it goes to its page, the collection list has none so it only opens its panel
  return {
    label: item.label,
    to: item.kind === 'collections' || !itemLink(item) ? undefined : item.to,
    value,
    menu: item,
    slot: 'panel' as const,
    // Lands on the trigger, so the listeners below know which item an event is for
    ...{ 'data-menu': value }
  }
}))

// The item whose link was clicked, kept closed while the pointer stays on it so its panel does not open again over its page.
let clicked: string | undefined

const release = () => {
  clicked = undefined
  document.removeEventListener('pointermove', onPointermove)
}

function onPointermove(event: PointerEvent) {
  const rect = document.querySelector(`a[data-menu="${clicked}"]`)?.getBoundingClientRect()

  if (!rect || event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) release()
}

onBeforeUnmount(release)

const model = computed({
  get: () => active.value,
  set: (value: string) => {
    if (value && value === clicked) return

    active.value = value
  }
})

// The type of the last pointer, as a tap on iOS fires a `click` without one
let pointerType = ''

const onPointerdown = (event: PointerEvent) => {
  pointerType = event.pointerType
}

const linkTrigger = (event: Event) => (event.target as Element).closest<HTMLAnchorElement>('a[data-menu]')

const modified = (event: MouseEvent) => event.metaKey || event.ctrlKey || event.shiftKey || event.altKey

const tapped = (event: MouseEvent) => !!event.detail && (pointerType === 'touch' || pointerType === 'pen')

// A tap has no hover to open the panel, so it opens it and the panel links to the page
const onClickCapture = (event: MouseEvent) => {
  const trigger = linkTrigger(event)

  if (!trigger || !tapped(event) || modified(event)) return

  event.preventDefault()
  release()

  const value = trigger.dataset.menu!

  model.value = active.value === value ? '' : value
}

// Clicking a link goes to its page and closes its panel, which Reka would open or close otherwise
const onClick = (event: MouseEvent) => {
  const trigger = linkTrigger(event)

  if (!trigger || tapped(event) || modified(event)) return

  model.value = ''

  if (event.detail) {
    clicked = trigger.dataset.menu
    document.addEventListener('pointermove', onPointermove)
  }
}

// Enter on a link goes to its page, so the arrow down key opens its panel and moves the focus into it.
// Reka would close an open panel on Enter and move to the next item on the arrow down key, so its listeners are skipped.
const onKeydownCapture = async (event: KeyboardEvent) => {
  const trigger = linkTrigger(event)

  if (!trigger) return

  if (event.key === 'Enter') return event.stopPropagation()

  if (event.key !== 'ArrowDown' || active.value === trigger.dataset.menu) return

  event.stopPropagation()
  event.preventDefault()
  release()

  const value = trigger.dataset.menu!

  model.value = value

  // The panel mounts on open, from a lazy chunk the first time, so its first link is looked for on each frame for a second
  for (let frame = 0; frame < 60; frame++) {
    await new Promise(requestAnimationFrame)

    if (active.value !== value) return

    const link = document.getElementById(trigger.getAttribute('aria-controls') ?? '')?.querySelector<HTMLElement>('a[href]:not([tabindex="-1"])')

    if (link) return link.focus()
  }
}

watch(() => route.fullPath, () => {
  active.value = ''
})
</script>

<template>
  <UNavigationMenu
    v-model="model"
    :items="navigation"
    :ui="{
      root: 'static',
      list: 'gap-0.5',
      item: 'py-0',
      link: 'h-9 px-3.5 py-0 text-sm font-medium text-highlighted before:inset-0 before:rounded-md hover:text-highlighted hover:before:bg-inverted/6 data-[state=open]:text-highlighted data-[state=open]:before:bg-inverted/6',
      linkTrailing: 'hidden',
      viewportWrapper: 'inset-x-0 justify-center',
      viewport: 'rounded-none shadow-none ring-0 transition-[height] duration-300 ease-soft data-[state=open]:animate-[slide-in-from-top-and-fade_250ms_var(--ease-soft)] data-[state=closed]:animate-[fade-out_200ms_var(--ease-out)]',
      content: 'max-h-[calc(100dvh-var(--ui-header-height))]'
    }"
    @pointerdown.capture="onPointerdown"
    @click.capture="onClickCapture"
    @click="onClick"
    @keydown.capture="onKeydownCapture"
  >
    <template #panel-content="{ item }">
      <LazyAppMegaMenuProducts
        v-if="item.menu.kind === 'collection' || item.menu.kind === 'products'"
        :item="item.menu"
        :menu="props.items"
      />

      <LazyAppMegaMenuCollections
        v-else-if="item.menu.kind === 'collections'"
        :item="item.menu"
        :menu="props.items"
      />

      <LazyAppMegaMenuArticles
        v-else-if="item.menu.kind === 'blog'"
        :item="item.menu"
      />

      <LazyAppMegaMenuLinks
        v-else
        :item="item.menu"
      />
    </template>
  </UNavigationMenu>
</template>
