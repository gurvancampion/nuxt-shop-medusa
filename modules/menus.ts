import { readdirSync } from 'node:fs'
import { basename, resolve } from 'node:path'
import { defineNuxtModule, useLogger } from 'nuxt/kit'
import { z } from 'zod'
import { menusSchema } from '../shared/menus'

// Checks `content/menus.yml` against `shared/menus.ts` when Nuxt Content reads it. Nuxt Content only uses a schema to
// type its queries: a file that doesn't match would otherwise ship, with labels or links missing from the menus.
// `nuxt dev` logs what's wrong, a production build fails
export default defineNuxtModule({
  meta: {
    name: 'menus'
  },

  setup(_options, nuxt) {
    const logger = useLogger('menus')

    // The languages the storefront has a file for in `i18n/locales`, any other label would never show
    const languages = readdirSync(resolve(nuxt.options.rootDir, 'i18n/locales'))
      .filter(file => file.endsWith('.json'))
      .map(file => basename(file, '.json'))

    const schema = menusSchema.superRefine((menus, context) => {
      const check = (items: { label: Record<string, string>, children?: unknown[] }[], path: (string | number)[]) => items.forEach((item, index) => {
        for (const language of Object.keys(item.label)) {
          if (!languages.includes(language)) {
            context.addIssue({
              code: 'custom',
              path: [...path, index, 'label', language],
              message: `\`i18n/locales\` has no \`${language}.json\`, expected one of ${languages.join(', ')}`
            })
          }
        }

        if (item.children) check(item.children as typeof items, [...path, index, 'children'])
      })

      check(menus['main-menu'], ['main-menu'])
      check(menus.footer, ['footer'])
    })

    let error: Error | undefined

    nuxt.hook('content:file:afterParse', ({ collection, content }) => {
      if (collection.name !== 'menus') return

      // Nuxt Content keeps the fields its schema doesn't know in `meta`, so a misspelled menu ends up there
      const { 'main-menu': mainMenu, footer, meta } = content as Record<string, unknown> & { meta?: Record<string, unknown> }
      const result = schema.safeParse({ ...meta, 'main-menu': mainMenu, footer })

      if (result.success) {
        error = undefined
        return
      }

      error = new Error(`\`content/menus.yml\` doesn't match the shape in \`shared/menus.ts\`:\n${z.prettifyError(result.error)}`)
      logger.error(error.message)

      // Nuxt Content then leaves the file out and the menus are empty
      throw error
    })

    nuxt.hook('build:before', () => {
      if (error && !nuxt.options.dev) throw error
    })
  }
})
