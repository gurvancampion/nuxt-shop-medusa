import type { CollectionQueryGroup } from '@nuxt/content'
import type { H3Event } from 'h3'
import type { ContentImage, ContentSearchEntry } from '#shared/content'

import { queryCollection } from '@nuxt/content/server'
import { defaultMarket, markets } from '#markets'
import { isContentHandle as isHandle } from '#shared/content'

// The blogs, articles, pages and policies of `content/<language>/`, read from Nuxt Content's collections, see
// `content.config.ts`. Only the server queries them: a query in the browser would download Nuxt Content's SQLite build
// and the collection's dump. Pages read them through `server/api/content/`, and the markdown pages, the sitemap and
// search can call these functions directly.
//
// A market shows each file in its language, or in the default market's language when that file isn't translated. A
// file is `<language>/<path>`, its stem in the collection, like `fr/pages/about`: the market's language comes first,
// and the default language's file of the same path stands in for a missing one. `modules/content.ts` makes sure the
// default language has every file, so a page every list links to exists in every market

/** A blog, from `<language>/blogs/<handle>.md` */
export interface ContentBlog {
  handle: string
  /** The language of its file, the default language's when it isn't translated */
  language: string
  title: string
  description?: string
}

/** An article as the lists show it, from `<language>/blogs/<blog>/<handle>.md` */
export interface ContentArticleSummary {
  blog: string
  handle: string
  language: string
  title: string
  /** Its excerpt, a sentence or two */
  description: string
  image: ContentImage
  author: string
  /** `YYYY-MM-DD` */
  date: string
  tags: string[]
}

/** An article with its parsed markdown, its `body`, which `<ContentBody>` renders */
export type ContentArticle = NonNullable<Awaited<ReturnType<typeof findArticle>>>

/** A page or a policy, from `<language>/pages/<handle>.md` or `<language>/policies/<handle>.md` */
export type ContentPage = NonNullable<Awaited<ReturnType<typeof findPage>>>

/** The languages of the markets, the only ones content is read in */
const languages = new Set(markets.map(market => market.language))

/** The languages a market reads content in, best first: its own, then the default market's */
export const contentLanguages = (language: string) => [...new Set([language, defaultMarket.language])]

/** Whether a URL segment can be the handle of a blog, an article, a page or a policy, see `shared/content.ts` */
export const isContentHandle = isHandle

/**
 * A route of `server/api/content/`. It gets the `language` query, the market's language, which the page sends since
 * these routes have no market in their URL, and a language without a market answers 400. Its answer is the same for
 * every visitor and only changes with a deploy, so it's cached like the pages that read it, see `server/plugins/cache.ts`
 */
export const defineContentHandler = <T>(handler: (event: H3Event, language: string) => Promise<T>) => defineEventHandler(async (event) => {
  const { language } = getQuery(event)

  if (typeof language !== 'string' || !languages.has(language)) throw createError({ status: 400, statusText: 'Bad Request' })

  const data = await handler(event, language)

  setResponseHeaders(event, {
    'cache-control': 'public, max-age=120, s-maxage=120',
    'cdn-cache-control': 'public, max-age=3600, stale-while-revalidate=86400'
  })

  return data
})

/**
 * The 404 of a blog, article, page or policy that doesn't exist. A route parameter that can't be a handle is one too,
 * so it never reaches a query
 */
export const contentNotFound = () => createError({ status: 404, statusText: 'Not Found' })

const splitStem = (stem: string) => {
  const [language = '', ...path] = stem.split('/')

  return { language, path: path.join('/'), handle: path.at(-1) ?? '' }
}

// Whether the page of a file can be found, its handles being ones the routes take. `modules/content.ts` fails the build
// on any other file, which `nuxt dev` only reports
const hasHandles = (path: string) => path.split('/').slice(1).every(isContentHandle)

/**
 * One file for each path, in the best of the languages, keeping the order of `items`: the market's language when the
 * file is translated, else the default market's. A file whose handle no route takes is left out. For a query of its
 * own, like one that selects `rawbody`, with `translationStems` or a `stem LIKE '<language>/<folder>/%'` condition
 * for each of `contentLanguages(language)`
 */
export const pickTranslations = <T extends { stem: string }>(items: T[], language: string) => {
  const order = contentLanguages(language)
  const best = new Map<string, number>()

  for (const item of items) {
    const { language, path } = splitStem(item.stem)
    const rank = order.indexOf(language)

    if (rank !== -1 && rank < (best.get(path) ?? Infinity) && hasHandles(path)) best.set(path, rank)
  }

  return items.filter((item) => {
    const { language, path } = splitStem(item.stem)

    return best.get(path) === order.indexOf(language)
  })
}

/** A query condition for the files of a folder, like `pages`, in each of the market's languages */
const inFolder = (language: string, folder: string) => <T>(group: CollectionQueryGroup<T>) =>
  contentLanguages(language).reduce((query, code) => query.where('stem', 'LIKE', `${code}/${folder}/%`), group)

/** The stems of one file in each of the market's languages, like `fr/pages/about` and `en/pages/about` */
export const translationStems = (language: string, path: string) => contentLanguages(language).map(code => `${code}/${path}`)

const toBlog = (item: { stem: string, title: string, description?: string }): ContentBlog => ({
  handle: splitStem(item.stem).handle,
  language: splitStem(item.stem).language,
  title: item.title,
  description: item.description || undefined
})

// The fields of an article in the lists, without its markdown
const articleFields = ['stem', 'title', 'description', 'image', 'author', 'date', 'tags'] as const

const toArticleSummary = (item: { stem: string, title: string, description: string, image: ContentImage, author: string, date: string, tags: string[] }): ContentArticleSummary => {
  const { language, path, handle } = splitStem(item.stem)

  return {
    blog: path.split('/')[1]!,
    handle,
    language,
    title: item.title,
    description: item.description,
    image: item.image,
    author: item.author,
    date: item.date,
    tags: item.tags ?? []
  }
}

/** Every blog, by title */
export const listBlogs = async (event: H3Event, language: string) => {
  const items = await queryCollection(event, 'blogs')
    .orWhere(inFolder(language, 'blogs'))
    .select('stem', 'title', 'description')
    .all()

  return pickTranslations(items, language).map(toBlog).sort((a, b) => a.title.localeCompare(b.title, language))
}

/** A blog, or `undefined` when it doesn't exist */
export const findBlog = async (event: H3Event, language: string, handle: string) => {
  const items = await queryCollection(event, 'blogs')
    .where('stem', 'IN', translationStems(language, `blogs/${handle}`))
    .select('stem', 'title', 'description')
    .all()

  const [item] = pickTranslations(items, language)

  return item && toBlog(item)
}

/**
 * The articles of a blog, or of every blog without one, newest first, at most `limit`. Only the articles whose blog
 * exists in the market, whose page the article route finds
 */
export const listArticles = async (event: H3Event, language: string, { blog, limit }: { blog?: string, limit?: number } = {}) => {
  const [items, blogs] = await Promise.all([
    queryCollection(event, 'articles')
      .orWhere(inFolder(language, blog ? `blogs/${blog}` : 'blogs'))
      .select(...articleFields)
      .order('date', 'DESC')
      .order('stem', 'ASC')
      .all(),
    queryCollection(event, 'blogs')
      .orWhere(inFolder(language, 'blogs'))
      .select('stem')
      .all()
  ])

  const handles = new Set(pickTranslations(blogs, language).map(item => splitStem(item.stem).handle))

  return pickTranslations(items, language)
    .map(toArticleSummary)
    .filter(article => handles.has(article.blog))
    .slice(0, limit)
}

/** An article with its parsed markdown, or `undefined` when it doesn't exist */
export const findArticle = async (event: H3Event, language: string, blog: string, handle: string) => {
  const items = await queryCollection(event, 'articles')
    .where('stem', 'IN', translationStems(language, `blogs/${blog}/${handle}`))
    .select(...articleFields, 'body')
    .all()

  const [item] = pickTranslations(items, language)

  return item && { ...toArticleSummary(item), body: item.body }
}

const pageFields = ['stem', 'title', 'description'] as const

/** The pages or the policies, by handle, without their markdown */
export const listPages = async (event: H3Event, language: string, collection: 'pages' | 'policies') => {
  const items = await queryCollection(event, collection)
    .orWhere(inFolder(language, collection))
    .select(...pageFields)
    .all()

  return pickTranslations(items, language)
    .map(item => ({
      handle: splitStem(item.stem).handle,
      language: splitStem(item.stem).language,
      title: item.title,
      description: item.description || undefined
    }))
    .sort((a, b) => a.handle.localeCompare(b.handle))
}

/** A page or a policy with its parsed markdown, or `undefined` when it doesn't exist */
export const findPage = async (event: H3Event, language: string, collection: 'pages' | 'policies', handle: string) => {
  const items = await queryCollection(event, collection)
    .where('stem', 'IN', translationStems(language, `${collection}/${handle}`))
    .select(...pageFields, 'body')
    .all()

  const [item] = pickTranslations(items, language)

  return item && {
    handle,
    language: splitStem(item.stem).language,
    title: item.title,
    description: item.description || undefined,
    body: item.body
  }
}

/** The most articles `listSearchContent` gives, the newest. Pages and policies are all there */
export const SEARCH_CONTENT_ARTICLES = 100

/**
 * What search matches in a market's language, with the fallback of the other lists: the newest articles of every
 * blog, then the pages and the policies, by handle. Without their markdown, so a store with many articles still sends
 * a small list. Match a term against it with `matchSearch` from `#shared/search`
 */
export const listSearchContent = async (event: H3Event, language: string): Promise<ContentSearchEntry[]> => {
  const [articles, pages, policies] = await Promise.all([
    listArticles(event, language, { limit: SEARCH_CONTENT_ARTICLES }),
    listPages(event, language, 'pages'),
    listPages(event, language, 'policies')
  ])

  return [
    ...articles.map(article => ({
      kind: 'article' as const,
      path: `/blogs/${article.blog}/${article.handle}`,
      language: article.language,
      title: article.title,
      description: article.description,
      tags: article.tags,
      image: article.image
    })),
    ...pages.map(page => ({ kind: 'page' as const, path: `/pages/${page.handle}`, language: page.language, title: page.title, description: page.description })),
    ...policies.map(policy => ({ kind: 'policy' as const, path: `/policies/${policy.handle}`, language: policy.language, title: policy.title, description: policy.description }))
  ]
}

/**
 * The file of an article, a page or a policy as written, front matter included, with the title and description of its
 * front matter, or `undefined` when it doesn't exist. `path` is its path in a language's folder, like `pages/about` or
 * `blogs/journal/behind-the-seams`, with the fallback of the other functions: the market's language, else the default
 * market's. The markdown page for agents serves it, see `contentFileMarkdown`
 */
export const findContentFile = async (event: H3Event, language: string, collection: 'articles' | 'pages' | 'policies', path: string) => {
  const items: { stem: string, title: string, description?: string, rawbody: string }[] = await queryCollection(event, collection)
    .where('stem', 'IN', translationStems(language, path))
    .select('stem', 'title', 'description', 'rawbody')
    .all()

  const [item] = pickTranslations(items, language)

  return item && {
    language: splitStem(item.stem).language,
    title: item.title,
    description: item.description || undefined,
    rawbody: item.rawbody
  }
}
