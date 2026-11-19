// Keeps the market cookie on the market of the page, including after a visit from a link to another market
export default defineNuxtPlugin((nuxtApp) => {
  const market = useMarketCookie()

  watch(nuxtApp.$i18n.locale, (locale) => {
    market.value = locale
  }, { immediate: true })
})
