<script setup lang="ts">
const props = defineProps<{
  item: MenuItem
  /** Every item of the main menu, to tell departments from types */
  menu: MenuItem[]
}>()

const { t } = useI18n()
const localePath = useLocalePath()
const { params: localization } = useLocalization()

const all = computed(() => props.item.kind === 'products')

const { data } = useStorefrontData(localizedKey('mega-menu', 'products', () => props.item.handle ?? 'all'), `#graphql
  query MegaMenuProducts($handle: String!, $all: Boolean!, $language: LanguageCode, $country: CountryCode)
  @inContext(language: $language, country: $country) {
    collection(handle: $handle) @skip(if: $all) {
      title
      products(first: 6) {
        nodes {
          ...MegaMenuProductFields
        }
      }
    }
    products(first: 6, sortKey: BEST_SELLING) @include(if: $all) {
      nodes {
        ...MegaMenuProductFields
      }
    }
    collections(first: 12) {
      nodes {
        handle
        title
      }
    }
  }

  fragment MegaMenuProductFields on Product {
    id
    handle
    title
    images(first: 2) {
      edges {
        node {
          id
          ...ImageFields
        }
      }
    }
    options(first: 250) {
      optionValues {
        variant: firstSelectableVariant {
          image {
            id
          }
        }
      }
    }
    priceRange {
      minVariantPrice {
        ...PriceFields
      }
      maxVariantPrice {
        ...PriceFields
      }
    }
  }
`, {
  variables: computed(() => ({
    handle: props.item.handle ?? 'all',
    all: all.value,
    ...localization.value
  })),
  // The payload keeps each product's two images, not the variants that tell its hover image apart
  transform: data => ({
    title: data?.collection?.title,
    products: (data?.collection?.products.nodes ?? data?.products?.nodes ?? []).map(({ images, options, ...product }) => ({
      ...product,
      image: images.edges[0]?.node,
      hoverImage: productHoverImage({ images, options })
    })),
    collections: data?.collections.nodes ?? []
  }),
  lazy: true,
  getCachedData: keepCachedData,
  cache: 'long'
})

const wide = computed(() => !!data.value?.products.length && data.value.products.length % 3 !== 0 && data.value.products.length % 2 === 0)

const types = useCollectionTypes(() => data.value?.collections, () => props.menu)

const department = computed(() => props.item.kind === 'collection' && !props.item.children.length && departmentHandles(props.menu).has(props.item.handle ?? ''))

const { data: tags } = useDepartmentTags(() => department.value ? props.item.handle : undefined, { lazy: true })

const links = computed(() => {
  const title = data.value?.title ?? props.item.label
  const shopAll = { label: all.value ? t('megaMenu.allProducts') : t('megaMenu.shopAll', { title }), to: props.item.to }

  if (props.item.children.length) return [shopAll, ...props.item.children]

  // A department links to its sub-items, like Men's Tops, other items to every type
  const others = department.value
    ? departmentLinks(props.item, types.value, tags.value, localePath)
    : types.value
        .filter(type => type.handle !== props.item.handle)
        .map(type => ({ label: type.title, to: localePath(`/collections/${type.handle}`) }))

  return [shopAll, ...others.slice(0, 6).map(({ label, to }) => ({ label, to }))]
})
</script>

<template>
  <AppMegaMenuLayout
    :label="props.item.label"
    :links="links"
  >
    <!-- The skeleton stays as an invisible sizer under the tiles, so the panel keeps its height whatever the count -->
    <div class="grid *:[grid-area:1/1]">
      <AppMegaMenuSkeleton :class="{ 'invisible *:*:animate-none': data }" />

      <!-- 2 or 4 products fill two columns with wide tiles as tall as the skeleton's -->
      <ul
        v-if="data?.products.length"
        class="@container grid content-start gap-x-8 gap-y-10"
        :class="wide ? 'grid-cols-2' : 'grid-cols-3'"
      >
        <AppMegaMenuTile
          v-for="product in data.products"
          :key="product.id"
          :to="localePath(`/products/${product.handle}`)"
          :title="product.title"
          :image="product.image"
          :hover-image="product.hoverImage"
          :wide="wide"
          contain
        >
          <template #meta>
            <ProductPrice
              :price="product.priceRange.minVariantPrice"
              :from="Number(product.priceRange.minVariantPrice.amount) !== Number(product.priceRange.maxVariantPrice.amount)"
            />
          </template>
        </AppMegaMenuTile>
      </ul>
    </div>
  </AppMegaMenuLayout>
</template>
