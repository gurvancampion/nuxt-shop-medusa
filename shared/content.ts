import { z } from 'zod'

// The front matter of the blogs, articles, pages and policies in `content/<language>/`. `content.config.ts` gives these
// schemas to Nuxt Content, which only types its queries with them, and `modules/content.ts` checks every file against
// them when the storefront starts and builds

const missing = (what: string) => (issue: { input: unknown }) => issue.input === undefined ? `Missing ${what}` : undefined

const text = (what: string) => z.string({ error: missing(what) }).trim().min(1, `Expected ${what}`)

/** The file name of a blog, article, page or policy, which is its handle in the URL, like `privacy-policy` */
export const contentHandle = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/**
 * Handles no file can take. Nuxt Content gives `index.md` the path of its folder, like `/en/pages` or, for an article,
 * its blog's `/en/blogs/journal`, so anything that reads the collections' paths would take it for the folder itself.
 * The routes of the content, `app/pages/blogs/`, `app/pages/pages/` and `app/pages/policies/`, have no other name of
 * their own under a handle
 */
export const reservedContentHandles: readonly string[] = ['index']

/** Whether `value` can be the handle of a blog, an article, a page or a policy */
export const isContentHandle = (value: unknown): value is string =>
  typeof value === 'string' && contentHandle.test(value) && !reservedContentHandles.includes(value)

/**
 * An image: a file of `public/`, like `/images/blog/linen.jpg`, which Nuxt Image resizes, or an `https://` URL of a
 * host listed in `NUXT_IMAGE_DOMAINS`
 */
export const contentImageSchema = z.strictObject({
  src: z.string({ error: missing('`src`, like `/images/blog/linen.jpg`') })
    .regex(/^(?:\/(?![/\\])|https:\/\/)[^\s\\]+$/, 'Expected a path of `public/` like `/images/blog/linen.jpg`, or an `https://` URL'),
  alt: z.string({ error: missing('`alt`, the text read in place of the image, empty when it is decorative') }),
  // Its size in pixels, which keeps its place on the page while it loads
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional()
}, { error: issue => issue.code === 'invalid_type' ? 'Expected `src` and `alt`' : undefined })

/** `content/<language>/blogs/<blog>.md`: a blog, whose articles are the files of the folder with the same name */
export const blogSchema = z.strictObject({
  title: text('`title`'),
  // For search engines and link previews
  description: z.string().optional()
})

/** `content/<language>/blogs/<blog>/<article>.md`: an article */
export const articleSchema = z.strictObject({
  title: text('`title`'),
  // The excerpt: a sentence or two, shown in the lists of articles, under the title and in link previews. Nuxt Content
  // keeps the name `excerpt` for the part of the body above a `<!--more-->` comment
  description: text('`description`, the excerpt, a sentence or two shown in the lists of articles'),
  image: contentImageSchema,
  author: text('`author`, a name'),
  // When it was published, `YYYY-MM-DD`. Articles are listed newest first
  date: z.iso.date('Expected `date` as `YYYY-MM-DD`'),
  tags: z.array(z.string().trim().min(1, 'Expected a tag')).default([])
})

/** `content/<language>/pages/<handle>.md` and `content/<language>/policies/<handle>.md`: a page or a policy */
export const pageSchema = z.strictObject({
  title: text('`title`'),
  // For search engines and link previews. The first paragraph when it is missing
  description: z.string().optional()
})

export type ContentImage = z.infer<typeof contentImageSchema>

/**
 * An article, a page or a policy as search matches it, see `listSearchContent` in `server/utils/content.ts`. `path`
 * is its page without the market's prefix, like `/blogs/journal/behind-the-seams` or `/policies/refund-policy`
 */
export interface ContentSearchEntry {
  kind: 'article' | 'page' | 'policy'
  path: string
  /** The language of its file, the default language's when it isn't translated */
  language: string
  title: string
  description?: string
  /** An article's tags */
  tags?: string[]
  /** An article's cover */
  image?: ContentImage
}
