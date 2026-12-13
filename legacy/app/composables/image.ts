// Loads an image ahead of time with the same URL and candidate as `NuxtImg` will pick, so it's already decoded when a
// page or a slide shows it
export const useWarmImage = () => {
  const $img = useImage()

  return (image: ImageFieldsFragment | null | undefined, sizes: string) => {
    if (!image?.url) return

    const { src, srcset, sizes: imageSizes } = $img.getSizes(image.url, {
      provider: 'shopify',
      sizes,
      modifiers: { width: image.width ?? undefined, height: image.height ?? undefined }
    })

    const element = new Image()

    if (imageSizes) element.sizes = imageSizes
    if (srcset) element.srcset = srcset
    if (src) element.src = src
  }
}

// A product card's hover image, only downloaded once a mouse points at the card or the keyboard focuses it, so touch
// screens never load it. `listeners` go on the card's `group` element
export const useHoverImage = (image: MaybeRefOrGetter<ImageFieldsFragment | null | undefined>) => {
  const active = ref(false)
  const loaded = ref(false)

  const listeners = {
    pointerenter: (event: PointerEvent) => {
      if (toValue(image) && event.pointerType !== 'touch') active.value = true
    },
    focusin: (event: FocusEvent) => {
      if (toValue(image) && (event.target as HTMLElement).matches(':focus-visible')) active.value = true
    }
  }

  return { active, loaded, listeners }
}
