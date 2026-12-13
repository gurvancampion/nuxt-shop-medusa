import type { FSWatcher } from 'node:fs'

import { readFileSync, readdirSync, watch } from 'node:fs'
import { basename, dirname, resolve } from 'node:path'
import { defineNuxtModule, useLogger } from 'nuxt/kit'
import { parseDocument } from 'yaml'
import { z } from 'zod'
import { createMenusSchema } from '../shared/menus'

const file = 'content/menus.yml'

// What Nuxt Content stores instead of a file that doesn't pass the check, in `nuxt dev`
const emptyMenus = 'main-menu: []\nfooter: []\n'

/**
 * What's wrong with the text of `content/menus.yml`, or `undefined` when it's valid: missing, cut short for Nuxt Content
 * by a `---` line, not YAML, not the shape of `shared/menus.ts`, or, with `languages`, a label in a language
 * `i18n/locales` has no file for
 */
const check = (text: string | undefined, languages?: string[]) => {
  if (text === undefined) return `\`${file}\` is missing. It defines the header and footer menus, see \`shared/menus.ts\`.`

  // Nuxt Content reads a YAML file as front matter, `---\n<text>\n---`, which ends at the first line starting with `---`:
  // it would store what comes before, nothing when it's the first line, where YAML allows a document marker
  const marker = /^---/m.exec(text)

  if (marker) {
    const line = text.slice(0, marker.index).split('\n').length

    return `\`${file}\` has a line starting with \`---\`, line ${line}. Nuxt Content stops reading the file there, remove it.`
  }

  // The YAML parser Nuxt Content uses, through `remark-mdc`
  const document = parseDocument(text, { prettyErrors: true })

  const [yamlError] = document.errors

  // A line starting with `...` ends the YAML document, Nuxt Content would ignore what follows
  if (yamlError?.code === 'MULTIPLE_DOCS') {
    return `\`${file}\` has a line starting with \`...\`, line ${yamlError.linePos?.[0].line}. It ends the YAML document there, remove it.`
  }

  if (yamlError) return `\`${file}\` isn't valid YAML: ${yamlError.message}`

  let data: unknown

  try {
    data = document.toJSON()
  } catch (error) {
    return `\`${file}\` isn't valid YAML: ${(error as Error).message}`
  }

  if (data == null) return `\`${file}\` is empty. It defines the header and footer menus, see \`shared/menus.ts\`.`

  const result = createMenusSchema(languages).safeParse(data)

  if (!result.success) return `\`${file}\` doesn't match the shape in \`shared/menus.ts\`:\n${z.prettifyError(result.error)}`
}

// Nuxt Content only uses a schema to type its queries, and it skips files it has cached or fails to parse, so the file
// is checked here on its own: when `nuxt dev` starts and on each save, where an error is logged, and when the storefront
// is built, where it fails the build
export default defineNuxtModule({
  meta: {
    name: 'menus'
  },

  setup(_options, nuxt) {
    const logger = useLogger('menus')
    const path = resolve(nuxt.options.rootDir, file)

    const read = () => {
      try {
        return readFileSync(path, 'utf8')
      } catch {
        return undefined
      }
    }

    // The languages the storefront has a file for in `i18n/locales`, any other label would never show
    const languages = () => readdirSync(resolve(nuxt.options.rootDir, 'i18n/locales'))
      .filter(name => name.endsWith('.json'))
      .map(name => basename(name, '.json'))

    const error = check(read(), languages())

    if (error) {
      // `nuxt prepare` runs on install and before type checking, it only warns
      if (!nuxt.options.dev && !nuxt.options._prepare) {
        const message = `${error}\nFix it and build again.`

        // Without the module's stack, which says nothing about the file
        throw Object.assign(new Error(message), { stack: message })
      }

      logger.error(error)
    }

    if (!nuxt.options.dev) return

    // Nuxt Content never stores a file that isn't YAML or not the shape of the menus, which they couldn't render. When
    // `nuxt dev` starts, a parse error makes Content leave the file out. Its file watcher would instead throw, which
    // restarts `nuxt dev`, so a save stores empty menus. Content caches what it parses by the file's text, with another
    // checksum in the watcher, so these empty menus are never reused for the same text when `nuxt dev` starts or builds.
    // Labels in a language without a locale file render fine, they're only reported above
    let watching = false

    nuxt.hook('ready', () => {
      watching = true
    })

    nuxt.hook('content:file:beforeParse', (context) => {
      if (context.collection.name !== 'menus' || !check(context.file.body)) return

      if (!watching) throw new Error('See the `[menus]` error above.')

      context.file.body = emptyMenus
    })

    // Nuxt Content's watcher ignores a deleted file, and logs nothing about the shape, so the file is watched here too.
    // The directory is watched, as editors often save by replacing the file
    let last = error
    let timer: ReturnType<typeof setTimeout> | undefined
    let watcher: FSWatcher | undefined

    try {
      watcher = watch(dirname(path), (_event, name) => {
        if (name !== basename(file)) return

        clearTimeout(timer)
        timer = setTimeout(() => {
          const next = check(read(), languages())

          if (next) logger.error(next)
          else if (last) logger.success(`\`${file}\` is valid again.`)

          last = next
        }, 100)
      })

      // Like the directory being deleted, which ends the watch instead of crashing `nuxt dev`
      watcher.on('error', () => watcher?.close())
    } catch {
      logger.warn(`Can't watch \`${dirname(file)}\`, restart \`nuxt dev\` after creating it.`)
    }

    nuxt.hook('close', () => {
      clearTimeout(timer)
      watcher?.close()
    })
  }
})
