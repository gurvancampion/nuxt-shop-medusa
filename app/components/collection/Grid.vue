<script setup lang="ts">
const props = defineProps<{
  first?: number
}>()

const localePath = useLocalePath()

const first = computed(() => props.first ?? 10)

const { params: localization } = useLocalization()

const { data: collections } = await useStorefrontData(localizedKey('collections', () => String(first.value)), `#graphql
  query FetchCollections($first: Int, $language: LanguageCode, $country: CountryCode)
  @inContext(language: $language, country: $country) {
    collections(
      first: $first
    ) {
      ...CollectionConnectionFields
    }
  }
`, {
  variables: computed(() => connectionParamsSchema.extend(localizationParamsSchema.shape).parse({
    first: first.value,
    ...localization.value
  })),
  transform: data => flattenConnection(data?.collections),
  cache: 'long'
})
</script>

<template>
  <div class="grid grid-cols-2 gap-x-6 gap-y-12 lg:grid-cols-4">
    <NuxtLink
      v-for="(collection, index) in collections"
      :key="collection.id"
      :to="localePath(`/collections/${collection.handle}`)"
      class="group block"
    >
      <div class="aspect-4/5 overflow-hidden rounded-lg bg-accented">
        <NuxtImg
          v-if="collection.image"
          provider="shopify"
          :src="collection.image.url"
          :alt="collection.image.altText ?? ''"
          sizes="xs:50vw sm:50vw md:50vw lg:25vw xl:25vw 2xl:25vw"
          :loading="index < 4 ? 'eager' : 'lazy'"
          class="size-full object-cover transition-transform duration-600 ease-soft group-hover:scale-105"
        />
      </div>

      <h2 class="mt-3.5 text-[15px] font-medium">
        {{ collection.title }}
      </h2>

      <p
        v-if="collection.description"
        class="mt-1 text-sm/[1.5] text-muted max-sm:line-clamp-3"
      >
        {{ collection.description }}
      </p>
    </NuxtLink>
  </div>
</template>
