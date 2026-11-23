// The product card the visitor opened. `src` is the image the card already shows, which the product page's gallery and
// the choose options modal show until their own larger one has loaded
export const useOpenedProduct = () => useState<{ handle: string, url?: string, src?: string } | undefined>('opened-product')
