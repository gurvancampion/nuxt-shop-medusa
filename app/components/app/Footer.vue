<script setup lang="ts">
import type { FooterColumn } from '@nuxt/ui'

const { data: menu } = await useMenu('footer')

const { countries } = await useLocaleSelect()

const consent = useConsent()

const { store: { shopName } } = useAppConfig()
const { t } = useI18n()
const localePath = useLocalePath()

// The footer hydrates once it scrolls into view, see `layouts/default.vue`, which can be after a navigation the server
// render didn't see. Its links show no active state until it's mounted, so the hydration finds the server's classes,
// then the current page's
const mounted = ref(false)

onMounted(() => {
  mounted.value = true
})

const active = computed(() => mounted.value ? undefined : false)

const country = computed(() => {
  const active = countries.value.find(country => country.active)

  return active ? `${active.label} · ${active.currency.split(' ')[0]}` : undefined
})

const columns = computed<FooterColumn[]>(() => [{
  label: t('footer.shop'),
  children: [
    { label: t('footer.links.allProducts'), to: localePath('/collections/all'), active: active.value },
    { label: t('footer.links.blogs'), to: localePath('/blogs'), active: active.value },
    { label: t('footer.links.search'), to: localePath('/search'), active: active.value }
  ]
}, {
  label: t('footer.resources'),
  children: [
    { label: t('footer.links.github'), to: 'https://github.com/gurvancampion/nuxt-shop-medusa', target: '_blank' },
    { label: 'Nuxt UI', to: 'https://ui.nuxt.com', target: '_blank' },
    { label: 'Medusa', to: 'https://medusajs.com', target: '_blank' },
    // The template this one is based on, and the earlier work it started in
    { label: t('footer.links.original'), to: 'https://github.com/nuxt-ui-templates/shop', target: '_blank' },
    { label: t('footer.links.earlier'), to: 'https://github.com/nuxt-modules/shopify', target: '_blank' }
  ]
}, {
  label: t('footer.policies'),
  children: [
    ...(menu.value ?? []).map(item => ({ label: item.label, to: item.to, active: active.value })),
    { label: t('footer.cookies'), onClick: consent.open }
  ]
}])
</script>

<template>
  <!-- White focus rings on the dark footer, like Nuxt UI's dark mode -->
  <UFooter
    class="bg-inverted text-dimmed [--ui-border-inverted:white] [--ui-primary:white]"
    :ui="{
      top: 'pt-20 pb-0 lg:pt-20 lg:pb-0',
      container: 'relative mt-16 flex flex-wrap items-center justify-between gap-4 py-6 text-[13px] before:absolute before:inset-x-6 before:top-0 before:h-px before:bg-default/12 lg:gap-4 lg:py-6',
      left: 'order-1 mt-0 justify-start lg:order-1',
      center: 'hidden',
      right: 'order-2 mt-0 justify-end lg:order-2'
    }"
  >
    <template #top>
      <UContainer>
        <!-- Remaps the text colors of inactive links rather than overriding `link`, so active links keep their primary color -->
        <UFooterColumns
          :columns="columns"
          :ui="{
            root: 'lg:grid lg:grid-cols-[minmax(0,6fr)_repeat(3,minmax(0,2fr))] xl:grid-cols-[minmax(0,6fr)_repeat(3,minmax(0,2fr))] lg:gap-12 xl:gap-12',
            left: 'mb-12 lg:mb-0',
            center: 'grid grid-flow-row auto-cols-auto grid-cols-2 gap-12 lg:contents [--ui-text-muted:var(--ui-text-dimmed)] [--ui-text:var(--ui-text-inverted)]',
            label: 'text-sm font-medium text-inverted',
            list: 'mt-4 space-y-2.5',
            linkLabelExternalIcon: 'hidden'
          }"
        >
          <template #left>
            <!-- Keeps the heading levels in order on pages without a section heading above the footer columns -->
            <h2 class="sr-only">
              {{ shopName }}
            </h2>

            <div class="flex items-center gap-2">
              <NuxtLink
                to="https://ui.nuxt.com"
                target="_blank"
                aria-label="Nuxt UI"
                class="inline-flex focus-visible:outline-3 outline-inverted/25 rounded-md p-1 -ms-1"
              >
                <!-- The mark is drawn in the primary color, which is black in this store -->
                <AppLogo class="w-auto h-6 shrink-0 text-inverted [--ui-primary:var(--ui-secondary)]" />
              </NuxtLink>
            </div>

            <p class="mt-4 max-w-85 text-sm/[1.6]">
              {{ $t('footer.description') }}
            </p>
          </template>
        </UFooterColumns>
      </UContainer>
    </template>

    <template #left>
      <p>
        {{ $t('footer.builtWith') }}
        <ULink
          to="https://ui.nuxt.com"
          target="_blank"
          class="rounded-md text-dimmed transition-colors hover:text-inverted"
          raw
        >Nuxt UI</ULink>.
        {{ $t('footer.message') }}
      </p>
    </template>

    <template #right>
      <AppLocaleSelect>
        <UButton
          color="neutral"
          variant="ghost"
          icon="i-lucide-globe"
          :label="country ?? $t('localization.title')"
          size="sm"
          class="-ms-3 sm:ms-0 font-normal text-inverted/80 hover:bg-default/10 hover:text-inverted active:bg-default/10 data-[state=open]:bg-default/10"
          :ui="{ leadingIcon: 'size-4' }"
        />
      </AppLocaleSelect>

      <UButton
        to="https://github.com/gurvancampion/nuxt-shop-medusa"
        target="_blank"
        icon="i-simple-icons-github"
        :aria-label="$t('footer.source')"
        color="neutral"
        variant="ghost"
        size="sm"
        class="text-inverted/80 hover:bg-default/10 hover:text-inverted active:bg-default/10"
        :ui="{ leadingIcon: 'size-4' }"
      />
    </template>
  </UFooter>
</template>
