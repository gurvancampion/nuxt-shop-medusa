import { renderMarkdown } from '@comark/vue/render'
import { parseUntrustedMarkdown } from '#shared/markdown'

// Store data goes into the agent markdown as is, so the characters that would end a link text or a table cell, or start
// markdown of their own, are escaped. Titles, option values and the like are written in the admin, so they are
// untrusted, see `shared/markdown.ts`

/** Line breaks and runs of spaces as one space, so a value stays on its line */
const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim()

export const escapeLinkText = (text: string) => oneLine(text).replace(/[\\[\]<>]/g, '\\$&')

export const escapeTableCell = (text: string) => oneLine(text).replace(/[\\|<>]/g, '\\$&')

/**
 * Text from the store or a URL, like a title or a search term, in a heading or a paragraph: on one line, with every
 * character that could make a link, an image, emphasis, code, raw HTML or a heading escaped
 */
export const escapeMarkdownText = (text: string) => oneLine(text).replace(/[\\`*_[\]<>#~{}]/g, '\\$&')

/**
 * Untrusted markdown, like a product description, as markdown again: the elements the product page renders and nothing
 * else, its headings two levels down like on the page, and every other character written as text, so raw HTML, images,
 * components and links to other protocols come out as text or not at all, see `renderUntrustedMarkdown`
 */
export const untrustedToMarkdown = async (markdown: string) =>
  (await renderMarkdown({ nodes: await parseUntrustedMarkdown(markdown) })).replace(/\n{3,}/g, '\n\n').trim()

const FRONT_MATTER = /^---[ \t]*\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/
const FENCE = /^ {0,3}(`{3,}|~{3,})/
const INLINE_CODE = /(`+)[\s\S]*?\1/g

// A link to a path of the store, `[text](/pages/contact)` or a definition `[text]: /pages/contact`
const INLINE_LINK = /(!?\[(?:[^\]\\]|\\.)*\]\()(\/[^\s)"#?]*)/g
const LINK_DEFINITION = /^( {0,3}\[[^\]]+\]:[ \t]*)(\/[^\s"#?]*)/

// A page of the store rather than an image or a file of `public/`, or a server route, which have a dot in their last
// segment, like `/images/linen.jpg` or `/llms.txt`, or start with `/_` or `/api/`
const isPagePath = (path: string) => !/^\/(?:[/\\_]|api(?:\/|$))/.test(path) && !path.slice(path.lastIndexOf('/')).includes('.')

/**
 * The markdown of a blog article, a page or a policy file as its twin serves it: the file's own text without its front
 * matter, whose title and description the twin's front matter already has. Links to the store's pages are written
 * without the market's prefix, like `/pages/contact`, and get the market's `prefix` like on the page, see
 * `ContentLink.vue`. Code blocks and code spans are left as written
 */
export const contentFileMarkdown = (rawbody: string, prefix: string) => {
  const body = rawbody.replace(FRONT_MATTER, '').trim()

  if (!prefix) return body

  let fence: string | undefined

  return body.split('\n').map((line) => {
    const opening = FENCE.exec(line)?.[1]

    if (fence) {
      if (opening && opening[0] === fence[0] && opening.length >= fence.length && !line.slice(line.indexOf(opening) + opening.length).trim()) fence = undefined

      return line
    }

    if (opening) {
      fence = opening

      return line
    }

    const localize = (text: string) => text.replace(INLINE_LINK, (match, lead: string, path: string) =>
      !lead.startsWith('!') && isPagePath(path) ? `${lead}${prefix}${path}` : match)

    if (LINK_DEFINITION.test(line)) {
      return line.replace(LINK_DEFINITION, (match, lead: string, path: string) => isPagePath(path) ? `${lead}${prefix}${path}` : match)
    }

    // Code spans are kept as they are, the text around them gets the prefix
    let result = ''
    let index = 0

    for (const match of line.matchAll(INLINE_CODE)) {
      result += localize(line.slice(index, match.index)) + match[0]
      index = match.index + match[0].length
    }

    return result + localize(line.slice(index))
  }).join('\n')
}
