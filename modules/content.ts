import type { FSWatcher } from 'node:fs'
import type { ZodType } from 'zod'

import { existsSync, readFileSync, readdirSync, statSync, watch } from 'node:fs'
import { basename, resolve } from 'node:path'
import { defineNuxtModule, useLogger } from 'nuxt/kit'
import { parseDocument } from 'yaml'
import { z } from 'zod'
import { articleSchema, blogSchema, contentHandle, pageSchema, reservedContentHandles } from '../shared/content'

// The markdown files of a language folder, `content/<language>/`, with the front matter of each, see `content.config.ts`
const kinds: Array<{ pattern: RegExp, schema: ZodType }> = [
  { pattern: /^blogs\/([^/]+)\.md$/, schema: blogSchema },
  { pattern: /^blogs\/([^/]+)\/([^/]+)\.md$/, schema: articleSchema },
  { pattern: /^pages\/([^/]+)\.md$/, schema: pageSchema },
  { pattern: /^policies\/([^/]+)\.md$/, schema: pageSchema }
]

const collections = new Set(['blogs', 'articles', 'pages', 'policies'])

/**
 * The front matter of a file as Nuxt Content reads it, through `remark-mdc`: the YAML from a first `---` line to the
 * next line starting with `---`, `undefined` when there's none. `rest` is the file without it
 */
const splitFrontMatter = (text: string) => {
  const end = text.startsWith('---') ? text.indexOf('\n---') : -1

  if (end === -1) return undefined

  const carriageReturn = text[end - 1] === '\r'

  return { yaml: text.slice(4, end - (carriageReturn ? 1 : 0)), rest: text.slice(end + 4 + (carriageReturn ? 1 : 0)) }
}

// Whether a value holds itself, which a YAML alias inside its own anchor makes, like `tags: &tags [*tags]`
const isCircular = (value: unknown, parents = new Set<unknown>()): boolean => {
  if (typeof value !== 'object' || value === null) return false
  if (parents.has(value)) return true

  parents.add(value)

  const circular = Object.values(value).some(child => isCircular(child, parents))

  parents.delete(value)

  return circular
}

/**
 * The data of a file's front matter, or why it can't be read. Nuxt Content takes what it can of YAML with an error,
 * but throws on an alias it can't resolve, like `title: *missing`, or one inside its own anchor, which would crash
 * `nuxt dev`
 */
const readFrontMatter = (text: string): { data: unknown } | { error: string } => {
  const yaml = splitFrontMatter(text)?.yaml

  if (!yaml) return { data: {} }

  const document = parseDocument(yaml, { prettyErrors: true })
  const [yamlError] = document.errors

  if (yamlError) return { error: yamlError.message }

  let data: unknown

  try {
    data = document.toJSON() ?? {}
  } catch (error) {
    return { error: (error as Error).message }
  }

  return isCircular(data) ? { error: 'An alias is inside its own anchor, like `tags: &tags [*tags]`' } : { data }
}

/**
 * What's wrong with the blogs, articles, pages and policies of `content/`, one line or block per file, or an empty list:
 * a folder that isn't a language of `i18n/locales`, a file no collection reads, a handle that can't be a URL, a file
 * missing from `defaultLanguage`, front matter that doesn't match `shared/content.ts`, an article without its blog, or
 * an image missing from `public/`
 */
const check = (rootDir: string, languages: string[], defaultLanguage: string) => {
  const root = resolve(rootDir, 'content')
  const errors: string[] = []

  if (!existsSync(root)) return errors

  const folders = readdirSync(root).filter(name => !name.startsWith('.') && statSync(resolve(root, name)).isDirectory())
  const files = folders.flatMap(language => (readdirSync(resolve(root, language), { recursive: true }) as string[])
    .map(path => path.replaceAll('\\', '/'))
    .filter(path => !path.split('/').some(part => part.startsWith('.')) && statSync(resolve(root, language, path)).isFile())
    .map(path => ({ language, path })))

  for (const language of folders) {
    if (!languages.includes(language)) {
      errors.push(`\`content/${language}/\` isn't a language of \`i18n/locales\`, expected one of ${languages.join(', ')}.`)
    }
  }

  // A market shows the file of its language, or the default language's. The default language has to have every file,
  // so that a page, and the blog of an article, exist in every market whatever their language. A file of another
  // language alone would answer 404 in the others, where its alternate links and the lists would still point
  const inDefaultLanguage = new Set(files.filter(file => file.language === defaultLanguage).map(({ path }) => path))

  for (const { language, path } of files) {
    const file = `content/${language}/${path}`
    const kind = kinds.find(({ pattern }) => pattern.test(path))

    if (!kind) {
      errors.push(`\`${file}\` isn't read: expected \`blogs/<blog>.md\`, \`blogs/<blog>/<article>.md\`, \`pages/<handle>.md\` or \`policies/<handle>.md\`.`)
      continue
    }

    const handles = kind.pattern.exec(path)!.slice(1)
    const issues: string[] = []

    for (const handle of handles) {
      if (!contentHandle.test(handle)) issues.push(`\`${handle}\` can't be a handle in a URL: use lower case letters, digits and single hyphens`)
      else if (reservedContentHandles.includes(handle)) issues.push(`\`${handle}\` is reserved, Nuxt Content would take the file for its folder: rename it`)
    }

    if (language !== defaultLanguage && !inDefaultLanguage.has(path)) {
      issues.push(`No \`content/${defaultLanguage}/${path}\`: the default market's language, \`${defaultLanguage}\`, needs every file, the markets of other languages show it when they have no translation. Add it, or delete this one`)
    }

    if (handles.length === 2 && language === defaultLanguage && !inDefaultLanguage.has(`blogs/${handles[0]}.md`)) {
      issues.push(`No blog \`${handles[0]}\`: add \`content/${defaultLanguage}/blogs/${handles[0]}.md\``)
    }

    const frontMatter = readFrontMatter(readFileSync(resolve(root, language, path), 'utf8'))

    if ('error' in frontMatter) {
      issues.push(`Its front matter isn't valid YAML: ${frontMatter.error}`)
    } else {
      const result = kind.schema.safeParse(frontMatter.data)

      if (!result.success) {
        issues.push(z.prettifyError(result.error))
      } else {
        const image = (result.data as { image?: { src: string } }).image

        if (image?.src.startsWith('/') && !existsSync(resolve(rootDir, 'public', decodeURI(image.src.slice(1))))) {
          issues.push(`Its image \`${image.src}\` isn't in \`public/\``)
        }
      }
    }

    if (issues.length) errors.push(`\`${file}\`:\n${issues.join('\n')}`)
  }

  return errors
}

// Nuxt Content only types its queries with a collection's schema: it stores a file whatever its front matter, and a
// misspelled field would leave a blank title or an article out of date order. So the files are checked here, against
// `shared/content.ts`: when `nuxt dev` starts and on each save, where errors are logged, and when the storefront is
// built, where they fail the build
export default defineNuxtModule({
  meta: {
    name: 'content-files'
  },

  setup(_options, nuxt) {
    const logger = useLogger('content')
    const { rootDir } = nuxt.options

    // The languages the storefront has a file for in `i18n/locales`, a folder of any other language would never show
    const languages = () => readdirSync(resolve(rootDir, 'i18n/locales'))
      .filter(name => name.endsWith('.json'))
      .map(name => basename(name, '.json'))

    // The default market's language, which every market falls back to. `modules/markets.ts`, set up before the local
    // modules, reads the markets from the backend: without one, the storefront has a single `en-us` market
    const defaultLanguage = nuxt.options.i18n?.defaultLocale?.split('-')[0] || 'en'

    const errors = check(rootDir, languages(), defaultLanguage)

    if (errors.length) {
      const message = `The content files don't match \`shared/content.ts\`:\n${errors.join('\n')}`

      // `nuxt prepare` runs on install and before type checking, it only warns
      if (!nuxt.options.dev && !nuxt.options._prepare) {
        const fatal = `${message}\nFix them and build again.`

        // Without the module's stack, which says nothing about the files
        throw Object.assign(new Error(fatal), { stack: fatal })
      }

      logger.error(message)
    }

    if (!nuxt.options.dev) return

    // Nuxt Content throws on front matter it can't read, an alias like `title: *missing`. When `nuxt dev` starts, it
    // leaves the file out. Its file watcher would instead throw, which restarts `nuxt dev`, so a save stores the file
    // without its front matter, reported below
    let watching = false

    nuxt.hook('ready', () => {
      watching = true
    })

    nuxt.hook('content:file:beforeParse', (context) => {
      const { body } = context.file

      if (!watching || !collections.has(context.collection.name) || typeof body !== 'string' || !('error' in readFrontMatter(body))) return

      context.file.body = splitFrontMatter(body)!.rest
    })

    // Checked again on each save. The folder is watched as a whole, editors often save by replacing a file
    let last = errors.length
    let timer: ReturnType<typeof setTimeout> | undefined
    let watcher: FSWatcher | undefined

    try {
      watcher = watch(resolve(rootDir, 'content'), { recursive: true }, () => {
        clearTimeout(timer)
        timer = setTimeout(() => {
          const next = check(rootDir, languages(), defaultLanguage)

          if (next.length) logger.error(`The content files don't match \`shared/content.ts\`:\n${next.join('\n')}`)
          else if (last) logger.success('The content files are valid again.')

          last = next.length
        }, 100)
      })

      watcher.on('error', () => watcher?.close())
    } catch {
      logger.warn('Can\'t watch `content/`, restart `nuxt dev` after creating it.')
    }

    nuxt.hook('close', () => {
      clearTimeout(timer)
      watcher?.close()
    })
  }
})
