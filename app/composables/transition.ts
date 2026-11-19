// The product card the visitor opened. Its image morphs into the product page's gallery and back.
// `src` is the image the card already shows, which the gallery shows until its own larger one has loaded
export const useProductTransition = () => useState<{ handle: string, url?: string, src?: string } | undefined>('product-transition')

export const productTransitionName = (handle: string) => `product-${handle}`
