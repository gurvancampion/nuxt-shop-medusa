<script setup lang="ts">
import type { DrawerProps } from '@nuxt/ui'
import type { Locale } from '#i18n'

const { countries, languages, select } = await useLocaleSelect()
const { locale: current, locales } = useI18n()

const open = ref(false)
const focus = useDrawerFocus(open)
const drawer = useLazyDrawer(open)

// The drawer rises to the footer's height, so it reads as the footer turning into the settings
const footerHeight = ref<number>()

const measure = () => {
  footerHeight.value = document.querySelector('footer')?.offsetHeight
}

watch(open, (value) => {
  if (!value) return

  measure()
  window.addEventListener('resize', measure)
})

watch(open, (value) => {
  if (!value) window.removeEventListener('resize', measure)
})

onBeforeUnmount(() => window.removeEventListener('resize', measure))

// Besides the focus handlers, `DrawerContent` passes extra attributes to the element, so the height can live on the
// drawer itself
const content = computed(() => ({
  ...focus,
  ...(footerHeight.value ? { style: { '--footer-height': `${footerHeight.value}px` } } : {})
}) as DrawerProps['content'])

const country = computed(() => countries.value.find(item => item.active)?.locale)
const language = computed(() => languages.value.find(item => item.active)?.locale)

const change = async (locale?: Locale) => {
  if (!locale || locale === current.value) return

  open.value = false

  await select(locale)
}

// Every market the store has, from its locales: the selector only lists the ones that share the current language or
// country
const markets = computed(() => locales.value.map((item) => {
  const [language = '', country = ''] = item.code.split('-')

  return { locale: item.code, language, country: country.toUpperCase(), languageName: item.name }
}))

// Agents name places in English as often as in the language on screen
const englishName = (code: string, type: 'region' | 'language') => new Intl.DisplayNames(['en'], { type }).of(code)

const countryNames = (code: string) => [code, countries.value.find(item => item.code === code)?.label, englishName(code, 'region')]
const languageNames = (code: string) => [code, markets.value.find(item => item.language === code)?.languageName, englishName(code, 'language')]

const find = (query: string, codes: string[], names: (code: string) => Array<string | undefined>) =>
  codes.find(code => names(code).some(name => name?.toLowerCase() === query.trim().toLowerCase()))

useAgentTool(defineAgentTool<{ country?: string, language?: string }>({
  name: 'set_market',
  description: 'Change the country and language of the store, which sets the currency of its prices. Use when the user is shopping from another country, or wants prices in another currency or the site in another language.',
  inputSchema: {
    type: 'object',
    properties: {
      country: { type: 'string', description: 'The country, as its name or ISO code, like "Germany" or "DE". The current one by default.' },
      language: { type: 'string', description: 'The language, as its name or code, like "Deutsch" or "de". The current one by default.' }
    }
  },
  execute({ country, language }) {
    const active = markets.value.find(item => item.locale === current.value)
    const countryCodes = [...new Set(markets.value.map(item => item.country))]
    const languageCodes = [...new Set(markets.value.map(item => item.language))]

    const target = {
      country: country ? find(country, countryCodes, countryNames) : active?.country,
      language: language ? find(language, languageCodes, languageNames) : active?.language
    }

    if (!target.country) throw new Error(`The store doesn't sell to "${country}". It sells to ${countryCodes.join(', ')}.`)
    if (!target.language) throw new Error(`The store isn't in "${language}". It's in ${languageCodes.map(code => languageNames(code)[1] ?? code).join(', ')}.`)

    const market = markets.value.find(item => item.country === target.country && item.language === target.language)
    const countryName = countryNames(target.country)[1] ?? englishName(target.country, 'region') ?? target.country
    const languageName = languageNames(target.language)[1] ?? target.language

    if (!market) throw new Error(`The store isn't in ${languageName} for ${countryName}.`)
    if (market.locale === current.value) return `The store already shows ${countryName} in ${languageName}.`

    const currency = countries.value.find(item => item.code === target.country)?.currency

    // The store reloads in the new market, so it waits for the agent to have this answer
    setTimeout(() => change(market.locale as Locale), 250)

    return `Switching the store to ${countryName} in ${languageName}${currency ? `, with prices in ${currency}` : ''}. The page reloads now, so wait for it before using any other tool.`
  }
}))
</script>

<template>
  <component
    :is="drawer"
    v-if="drawer"
    v-model:open="open"
    :content="content"
    :title="$t('localization.title')"
    :description="$t('localization.description')"
    :ui="{
      content: footerHeight ? 'h-(--footer-height)' : undefined,
      container: 'w-full max-w-(--ui-container) mx-auto px-6 pt-10 pb-12',
      title: 'text-xl font-medium',
      description: 'text-[15px]'
    }"
  >
    <slot />

    <template #body>
      <!-- Loaded when the drawer opens, the menus and their search weigh more than the rest of the header -->
      <LazyAppLocaleSelectFields
        :country="country"
        :language="language"
        :countries="countries"
        :languages="languages"
        @change="change"
      />
    </template>
  </component>

  <!-- The button alone until the drawer renders, a click renders it open -->
  <span
    v-else
    class="contents"
    @click="open = true"
  >
    <slot />
  </span>
</template>
