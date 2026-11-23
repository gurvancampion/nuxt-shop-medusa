// vaul-vue cancels Reka's open auto focus on every drawer, so focus stays behind the overlay and the focus trap never
// engages. Spread on a `UDrawer`'s `content`, these handlers do what Reka does on a dialog instead.
export const useDrawerFocus = (open: Ref<boolean>) => {
  // Add to cart disables its button while it submits, which blurs it before the drawer mounts, so Reka would return
  // focus to the body on close. Remember what had focus when the drawer was asked to open and return there instead.
  let trigger: HTMLElement | null = null

  watch(open, (value) => {
    if (value) trigger = document.activeElement as HTMLElement | null
  }, { flush: 'sync' })

  const onOpenAutoFocus = (event: Event) => {
    const container = event.target as HTMLElement
    const first = [...container.querySelectorAll<HTMLElement>('a[href], button, input, select, textarea, [tabindex]')]
      .find(element => element.tabIndex >= 0 && !element.matches(':disabled') && element.checkVisibility())

    ;(first ?? container).focus({ preventScroll: true })
  }

  const onCloseAutoFocus = (event: Event) => {
    if (!trigger?.isConnected) return

    event.preventDefault()
    trigger.focus({ preventScroll: true })
    trigger = null
  }

  return { onOpenAutoFocus, onCloseAutoFocus }
}

// `UDrawer` and vaul-vue, loaded once the page is idle or the drawer opens instead of with the page, which takes them
// out of the code the header needs to hydrate. Rendered with `<component :is>` once loaded, it replaces a trigger it
// holds in the same render, without the empty frame of an async component
export const useLazyDrawer = (open: Ref<boolean>) => {
  const drawer = shallowRef<typeof import('@nuxt/ui/components/Drawer.vue').default>()

  const load = () => import('@nuxt/ui/components/Drawer.vue').then((module) => {
    drawer.value = module.default
  }).catch(() => {})

  onNuxtReady(load)

  watch(open, (value) => {
    if (value && !drawer.value) load()
  })

  return drawer
}
