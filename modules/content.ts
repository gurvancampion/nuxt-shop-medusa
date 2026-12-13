import type { FSWatcher } from 'node:fs'
import type { ZodType } from 'zod'

import { existsSync, readFileSync, readdirSync, statSync, watch } from 'node:fs'
import { basename, resolve } from 'node:path'
import { defineNuxtModule, useLogger } from 'nuxt/kit'
import { parseDocument } from 'yaml'
import { z } from 'zod'
import { articleSchema, blogSchema, contentHandle, pageSchema } from '../shared/content'

// The markdown files of a language folder, `content/<language>/`, with the front matter of each, see `content.config.ts`
const kinds: Array<{ pattern: RegExp, schema: ZodType }> = [
  { pattern: /^blogs\/([^/]+)\.md$/, schema: blogSchema },
  { pattern: /^blogs\/([^/]+)\/([^/]+)\.md$/, schema: articleSchema },
  { pattern: /^pages\/([^/]+)\.md$/, schema: pageSchema },
  { pattern: /^policies\/([^/]+)\.md$/, schema: pageSchema }
]

// Front matter as Nuxt Content reads it: YAML between two `---` lines at the top of the file
const frontMatter = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/

/**
 * What's wrong with the blogs, articles, pages and policies of `content/`, one line or block per file, or an empty list:
 * a folder that isn't a language of `i18n/locales`, a file no collection reads, a handle that can't be a URL, front
 * matter that doesn't match `shared/content.ts`, an article without its blog, or an image missing from `public/`
 */
const check = (rootDir: string, languages: string[]) => {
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

  // The blogs of every language, an article needs its blog in at least one of them
  const blogs = new Set(files.map(({ path }) => /^blogs\/([^/]+)\.md$/.exec(path)?.[1]).filter(Boolean))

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
    }

    if (handles.length === 2 && !blogs.has(handles[0])) {
      issues.push(`No blog \`${handles[0]}\`: add \`content/<language>/blogs/${handles[0]}.md\``)
    }

    const text = readFileSync(resolve(root, language, path), 'utf8')
    const document = parseDocument(frontMatter.exec(text)?.[1] ?? '', { prettyErrors: true })
    const [yamlError] = document.errors

    if (yamlError) {
      issues.push(`Its front matter isn't valid YAML: ${yamlError.message}`)
    } else {
      const result = kind.schema.safeParse(document.toJSON() ?? {})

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

    const errors = check(rootDir, languages())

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

    // Checked again on each save. The folder is watched as a whole, editors often save by replacing a file
    let last = errors.length
    let timer: ReturnType<typeof setTimeout> | undefined
    let watcher: FSWatcher | undefined

    try {
      watcher = watch(resolve(rootDir, 'content'), { recursive: true }, () => {
        clearTimeout(timer)
        timer = setTimeout(() => {
          const next = check(rootDir, languages())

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
