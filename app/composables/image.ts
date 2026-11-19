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
