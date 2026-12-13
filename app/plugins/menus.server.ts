import type { Menus } from '#shared/menus'

// Reads both menus of `content/menus.yml` in every language on the server render, for `useMenu()`. They travel to the
// browser in the page's payload, so no browser code queries Nuxt Content, which would bundle and download its SQLite
// build and the collection's dump
export default defineNuxtPlugin({
  name: 'menus',
  async setup() {
    const file = await queryCollection('menus').first()

    useState<Menus>('menus').value = { 'main-menu': file?.['main-menu'] ?? [], 'footer': file?.footer ?? [] }
  }
})
