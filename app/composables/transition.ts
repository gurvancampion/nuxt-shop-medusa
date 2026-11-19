// The product card the visitor opened. Its image morphs into the product page's gallery and back
export const useProductTransition = () => useState<string | undefined>('product-transition')

export const productTransitionName = (handle: string) => `product-${handle}`
