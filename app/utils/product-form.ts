import type { ComputedRef, InjectionKey, MaybeRefOrGetter, Ref } from 'vue'
import type { LocationQuery } from 'vue-router'

// The options a shopper chooses on a product, and the variant they lead to. The product page keeps the choice in its
// URL, the choose options modal keeps it in memory: both give the gallery, the options and the buy panel one form,
// through `provideProductForm` and `useProductForm`

/** An option and its chosen value by their names, like `{ name: 'Size', value: 'M' }`, as the URL has them */
export interface SelectedOption {
  name: string
  value: string
}

/** A value of an option, as the options show it */
export interface ProductFormValue {
  id: string
  /** Translated, like `Noir` */
  name: string
  selected: boolean
  /**
   * Whether a variant has this value with the values selected for the other options. One that doesn't can't be chosen
   * from there
   */
  exists: boolean
  /**
   * The variant choosing this value leads to: the one with the values selected for the other options, else the closest
   * one with this value
   */
  variant?: ProductVariant
  /**
   * Why that variant can't be bought: `sold-out` when it has a price in the market but no stock, `unavailable` when it
   * has no price there, see `isVariantPurchasable`. Missing when it can be bought
   */
  unavailable?: 'sold-out' | 'unavailable'
  /** The choice it leads to, for its link */
  selectedOptions: SelectedOption[]
  /** The first image of that variant, its own when it has one */
  image?: string
}

export interface ProductFormOption {
  id: string
  /** Translated, like `Taille` */
  name: string
  values: ProductFormValue[]
}

export type ProductSelectResult = { status: 'valid', variant: ProductVariant } | { status: 'invalid', reason: string }

export interface ProductForm {
  product: ComputedRef<ProductFormProduct | undefined>
  options: ComputedRef<ProductFormOption[]>
  /** The options that have more than one value, the only ones the shopper chooses and the URL names */
  choosable: ComputedRef<ProductFormOption[]>
  /** The chosen variant, missing only when the product has none */
  selectedVariant: ComputedRef<ProductVariant | undefined>
  /** The values of the choosable options, in option order */
  selectedOptions: ComputedRef<SelectedOption[]>
  /**
   * Whether the shopper, an agent or the URL chose the variant. Until then it is the first one that can be bought, and
   * the gallery shows all of the product's images rather than the variant's
   */
  chosen: Readonly<Ref<boolean>>
  /**
   * Chooses values by option id. The other options keep their value when a variant has them all, otherwise they take
   * those of the closest variant that has the chosen ones
   */
  select: (values: Record<string, string>) => ProductSelectResult
  /** The same by option and value names, whatever their case, like an agent gives them */
  selectByName: (values: Record<string, string>) => ProductSelectResult
  /** Starts over from a URL's query, or from no choice, without calling `onSelect` */
  reset: (query?: LocationQuery) => void
}

/** What the form reads of a product, see `ProductDetail` */
export type ProductFormProduct = Pick<ProductDetail, 'images' | 'options' | 'variants'>

const formKey: InjectionKey<ProductForm> = Symbol('product-form')

const same = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: 'accent' }) === 0

const hasValues = (variant: ProductVariant, values: Record<string, string>) =>
  Object.entries(values).every(([option, value]) => variant.options[option] === value)

/**
 * The variant with `values` closest to `current`: the most other options in common with it, then one that can be bought,
 * then the first in the product's order
 */
const closestVariant = (product: ProductFormProduct, values: Record<string, string>, current: Record<string, string> = {}) => {
  const shared = (variant: ProductVariant) => Object.entries(current).filter(([option, value]) => !(option in values) && variant.options[option] === value).length

  return product.variants
    .filter(variant => hasValues(variant, values))
    .map((variant, index) => ({ variant, index, shared: shared(variant) }))
    .sort((a, b) => b.shared - a.shared || Number(b.variant.purchasable) - Number(a.variant.purchasable) || a.index - b.index)[0]?.variant
}

/** The ids of the values a URL's query names, by option id, ignoring the parameters that aren't one of its options */
const fromQuery = (product: ProductFormProduct, query: LocationQuery) => Object.fromEntries(Object.entries(query).flatMap(([name, raw]) => {
  const value = [raw].flat()[0]
  const option = product.options.find(option => option.values.length > 1 && same(option.title, name))
  const match = typeof value === 'string' ? option?.values.find(candidate => same(candidate.value, value)) : undefined

  return option && match ? [[option.id, match.id]] : []
}))

/**
 * The form of a product's options. `onSelect` runs after each choice the shopper or an agent makes, like the product page
 * putting it in its URL
 */
export const createProductForm = (source: MaybeRefOrGetter<ProductFormProduct | null | undefined>, { onSelect }: {
  onSelect?: (variant: ProductVariant, selectedOptions: SelectedOption[]) => void
} = {}): ProductForm => {
  const product = computed(() => toValue(source) ?? undefined)

  // The chosen value of each option, by option id
  const selection = ref<Record<string, string>>({})
  const chosen = ref(false)

  const choosableIds = computed(() => new Set(product.value?.options.filter(option => option.values.length > 1).map(option => option.id)))

  const namesOf = (variant: ProductVariant | undefined): SelectedOption[] => (product.value?.options ?? []).flatMap((option) => {
    const value = option.values.find(value => value.id === variant?.options[option.id])

    return choosableIds.value.has(option.id) && value ? [{ name: option.title, value: value.value }] : []
  })

  const selectedVariant = computed(() => product.value?.variants.find(variant => product.value!.options.every(option =>
    variant.options[option.id] === selection.value[option.id])))

  const options = computed<ProductFormOption[]>(() => {
    const current = product.value

    if (!current) return []

    return current.options.map(option => ({
      id: option.id,
      name: option.title,
      values: option.values.map((value) => {
        const exact = current.variants.find(variant => current.options.every(other =>
          variant.options[other.id] === (other.id === option.id ? value.id : selection.value[other.id])))
        const variant = exact ?? closestVariant(current, { [option.id]: value.id }, selection.value)
        const image = variant?.images[0]

        return {
          id: value.id,
          name: value.value,
          selected: selection.value[option.id] === value.id,
          exists: !!exact,
          variant,
          unavailable: variant && !variant.purchasable ? (variant.price ? 'sold-out' : 'unavailable') : undefined,
          selectedOptions: namesOf(variant),
          image: current.images.find(item => item.id === image)?.url
        }
      })
    }))
  })

  const select = (values: Record<string, string>): ProductSelectResult => {
    const current = product.value
    const variant = current && closestVariant(current, values, selection.value)

    if (!variant) {
      const names = Object.entries(values).map(([option, value]) => {
        const found = current?.options.find(candidate => candidate.id === option)

        return `${found?.title ?? option}: ${found?.values.find(candidate => candidate.id === value)?.value ?? value}`
      })

      return { status: 'invalid', reason: `No variant has ${names.join(', ')}.` }
    }

    selection.value = { ...variant.options }
    chosen.value = true
    onSelect?.(variant, namesOf(variant))

    return { status: 'valid', variant }
  }

  const selectByName = (values: Record<string, string>): ProductSelectResult => {
    const choices: Record<string, string> = {}

    for (const [name, value] of Object.entries(values)) {
      const option = product.value?.options.find(option => same(option.title, name))
      const match = option?.values.find(candidate => same(candidate.value, value))

      if (!option || !match) return { status: 'invalid', reason: `"${name}: ${value}" isn't an option of this product.` }

      choices[option.id] = match.id
    }

    return select(choices)
  }

  const reset = (query: LocationQuery = {}) => {
    const current = product.value
    const values = current ? fromQuery(current, query) : {}
    const variant = current && (closestVariant(current, values) ?? closestVariant(current, {}))

    selection.value = { ...variant?.options }
    chosen.value = !!variant && Object.keys(values).length > 0 && hasValues(variant, values)
  }

  reset()

  return {
    product,
    options,
    choosable: computed(() => options.value.filter(option => option.values.length > 1)),
    selectedVariant,
    selectedOptions: computed(() => namesOf(selectedVariant.value)),
    chosen: readonly(chosen),
    select,
    selectByName,
    reset
  }
}

/** Gives a product's form to the gallery, the options and the buy panel inside the component that calls it */
export const provideProductForm = (form: ProductForm) => provide(formKey, form)

/** The product form of `provideProductForm` */
export const useProductForm = () => {
  const form = inject(formKey)

  if (!form) throw new Error('useProductForm() needs a product form, see provideProductForm()')

  return form
}

/**
 * The colour of an option value from the app config's `store.swatches`, whatever its case, like `#1a1a1a` for `Black`
 * or `Noir`. Medusa's option values carry no colour, so the map names them in each language the store sells in
 */
export const useSwatch = () => {
  const { store } = useAppConfig()
  const swatches = computed(() => new Map(Object.entries(store.swatches).map(([name, color]) => [name.toLocaleLowerCase(), color])))

  return (name: string) => swatches.value.get(name.toLocaleLowerCase())
}

// Search links add their term and tracking parameters, like `q` and `_sid`, which are dropped once the shopper chooses
const isKept = (name: string) => name !== 'q' && !name.startsWith('_')

/**
 * The URL of a product with a choice of options, like `/products/hoodie?Size=M&Color=Black`, keeping the parameters of
 * `query` that aren't options, like a campaign's
 */
export const productSelectionPath = (path: string, selectedOptions: SelectedOption[], query: LocationQuery = {}) => {
  const params = new URLSearchParams(selectedOptions.map(({ name, value }) => [name, value]))

  for (const [name, value] of Object.entries(query)) {
    if (!isKept(name) || selectedOptions.some(option => same(option.name, name))) continue

    for (const item of [value].flat()) params.append(name, item ?? '')
  }

  return params.size ? `${path}?${params}` : path
}
