import { defineCollection, defineContentConfig } from '@nuxt/content'
import { z } from 'zod'
import { articleSchema, blogSchema, pageSchema } from './shared/content'
import { menusSchema } from './shared/menus'

// The original markdown of a file, front matter included, next to the parsed `body` the pages render. The markdown
// version of each page for agents serves it as is
const rawbody = { rawbody: z.string() }

// The content of the store, files in `content/` read with Nuxt Content when the storefront is built. Every collection
// can be read by anyone through Nuxt Content's own routes, so only public content belongs here.
//
// Blogs, articles, pages and policies are markdown files in a folder per language, named after the language's file in
// `i18n/locales`, like `content/fr/`. A market shows the file of its language, or the default market's language's file
// when it isn't translated, see `server/utils/content.ts`. The file name is the handle in the URL:
//
// - `<language>/blogs/<blog>.md`: a blog, at `/blogs/<blog>`
// - `<language>/blogs/<blog>/<article>.md`: one of its articles, at `/blogs/<blog>/<article>`
// - `<language>/pages/<handle>.md`: a page, at `/pages/<handle>`
// - `<language>/policies/<handle>.md`: a policy, at `/policies/<handle>`
//
// The default market's language has every file: another language's file stands in nowhere, so a file in it alone would
// only exist in that language's markets. The handle `index` is reserved, see `shared/content.ts`.
//
// `shared/content.ts` has the front matter of each, which `modules/content.ts` checks. Headings start at `##`, the title
// is the page's `h1`. Images are files of `public/`, resized by Nuxt Image, see `public/images/content/`. Links to the
// store's pages are written without the market's prefix, like `/pages/contact`, which they get when they render. A
// component in `app/components/content/` can be used in the markdown, by its file name

export default defineContentConfig({
  collections: {
    // The header and footer menus, see `shared/menus.ts` for their shape and `useMenu()` for how they're shown
    menus: defineCollection({
      type: 'data',
      source: 'menus.yml',
      schema: menusSchema
    }),

    blogs: defineCollection({
      type: 'data',
      source: '*/blogs/*.md',
      schema: blogSchema
    }),

    articles: defineCollection({
      type: 'page',
      source: '*/blogs/*/*.md',
      schema: articleSchema.extend(rawbody)
    }),

    pages: defineCollection({
      type: 'page',
      source: '*/pages/*.md',
      schema: pageSchema.extend(rawbody)
    }),

    policies: defineCollection({
      type: 'page',
      source: '*/policies/*.md',
      schema: pageSchema.extend(rawbody)
    })
  }
})
