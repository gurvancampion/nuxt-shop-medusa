import { renderMarkdown } from '@comark/vue/render'
import { parseUntrustedMarkdown } from '#shared/markdown'

// Text from the store, the content files' front matter or a URL goes into the agent markdown: titles, descriptions,
// option names and values, collection, category and tag names, article titles and authors, search terms. It's written
// in the admin or by a visitor, so it's untrusted, see `shared/markdown.ts`. Each place it goes has one rule, below, and
// every value goes through the rule of its place: it stays text on its own line, and can't end the link, the cell or
// the line it's in, nor start a heading, a list, a quote, a code block, a link, an image, an autolink or raw HTML.
// A bare `https://…` stays as written, which some renderers show as a link to that very address

/**
 * Line breaks, control characters and runs of spaces as one space, so a value stays on its line. The front matter, which
 * the module writes with `JSON.stringify`, gets its title and description this way
 */
export const oneLine = (text: string) => text.replace(/[\s\p{Cc}]+/gu, ' ').trim()

// The ASCII punctuation that starts inline markdown: escapes, code, emphasis, strikethrough, links and images, autolinks
// and raw HTML, headings, and the attributes and components of MDC
const INLINE_MARKUP = /[\\`*_~[\]<>#{}]/g

/**
 * Text in a heading, a paragraph, a list item or a link's text, `[text](…)`: on one line, inline markup escaped with a
 * backslash, and the start of a block escaped too, in case the text starts its line, like `- `, `+ `, `1. `, `1) `,
 * `=` or `::`
 */
export const escapeMarkdownText = (text: string) => oneLine(text)
  .replace(INLINE_MARKUP, '\\$&')
  .replace(/^[-+=:]/, '\\$&')
  .replace(/^(\d+)([.)])/, '$1\\$2')

/** Text in a link, `[text](…)`, by the rule of `escapeMarkdownText`, which escapes both brackets */
export const escapeLinkText = escapeMarkdownText

/** Text in a table cell: the rule of `escapeMarkdownText`, and `|`, which would end the cell */
export const escapeTableCell = (text: string) => escapeMarkdownText(text).replace(/\|/g, '\\|')

const REFERENCES: Record<string, string> = { '&': '&amp;', '\\': '&#92;', '[': '&#91;', ']': '&#93;', '<': '&lt;', '>': '&gt;', '`': '&#96;' }

/**
 * Text the module writes into a line of its own, the title and description of an entry of `llms.txt`, `- [title](…):
 * description`, and of `/sitemap.md`, `- [title](…)`: on one line, and the characters that could end the link, start
 * code, an autolink or raw HTML written as character references. Not with a backslash: `/sitemap.md` escapes `\`, `[` and
 * `]` itself, which would show the backslash. A `&` stays as is unless it would start a reference
 */
export const escapeListedText = (text: string) => oneLine(text).replace(/&(?=#?\w+;)|[\\[\]<>`]/g, character => REFERENCES[character]!)

/**
 * A URL from the store as a link or an image's target, `[…](url)`, like a product's thumbnail: an absolute `http` or
 * `https` URL, serialized so it has no space, line break, `<` or `>`, with its parentheses encoded so it can't end the
 * target. Any other URL, like `javascript:`, gives `undefined`, and the link or image is left out
 */
export const markdownUrl = (url: string | null | undefined) => {
  if (!url) return

  try {
    const parsed = new URL(url)

    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return

    return parsed.href.replace(/[()]/g, character => character === '(' ? '%28' : '%29')
  } catch {
    // Not a URL
  }
}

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
