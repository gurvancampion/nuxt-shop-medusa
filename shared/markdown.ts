import type { ElementNode, Node } from '@comark/vue/parse'

import { createMarkdownParser } from '@comark/vue/parse'
import security from '@comark/vue/plugins/security'
import { render } from '@comark/vue/render'

// Markdown from the backend, like a product description, rendered to HTML. Anyone with access to the admin, or to a
// product import, writes it, so it is treated as untrusted. Pages import this module lazily and call it while rendering
// on the server, so the parser stays out of the pages' scripts: a navigation reads the HTML from the page's payload

/** The elements plain markdown makes. Anything else is dropped */
const ALLOWED_TAGS = ['p', 'br', 'strong', 'em', 'del', 'a', 'ul', 'ol', 'li', 'blockquote', 'code', 'pre', 'hr', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'table', 'thead', 'tbody', 'tr', 'th', 'td']

// Only markdown: HTML stays text, and the Comark syntax for components (`::name`) and attributes (`{onclick="…"}`)
// stays off with the other default plugins, front matter included. The security plugin then keeps the allowed tags and
// drops a link whose protocol isn't one of these, like `javascript:`, as a second line of defence
const parse = createMarkdownParser({
  registerDefaultPlugins: false,
  autoClose: false,
  plugins: [security({ allowedTags: ALLOWED_TAGS, allowedProtocols: ['http', 'https', 'mailto', 'tel'] })]
})

const HEADING = /^h([1-6])$/

/**
 * Headings start two levels down, under the page's `h1` and its section headings, and lose the `id` the parser gives
 * them, which could clash with one of the page's
 */
const adjust = (node: Node): Node => {
  // Text, and comments, whose tag is `null`
  if (typeof node === 'string' || node[0] === null) return node

  const [tag, props, ...children] = node as ElementNode
  const level = HEADING.exec(tag)?.[1]

  if (!level) return [tag, props, ...children.map(adjust)]

  const { id: _id, ...rest } = props

  return [`h${Math.min(Number(level) + 2, 6)}`, rest, ...children.map(adjust)]
}

/** The text of a document, for a meta description or structured data: one line per block, spaces collapsed */
const toText = (nodes: Node[]): string => nodes
  .map(node => typeof node === 'string' ? node : node[0] === null ? '' : toText((node as ElementNode).slice(2) as Node[]))
  .join('')

/**
 * The nodes of untrusted markdown, with only the elements of plain markdown and the headings two levels down, see
 * `renderUntrustedMarkdown`. The markdown pages for agents write them back as markdown, see `server/utils/markdown.ts`
 */
export const parseUntrustedMarkdown = async (markdown: string) => (await parse(markdown)).nodes.map(adjust)

/**
 * Untrusted markdown as HTML to render with `v-html`, and as plain text. Plain text is valid markdown, so a description
 * without formatting comes back as its paragraphs
 */
export const renderUntrustedMarkdown = async (markdown: string) => {
  const nodes = await parseUntrustedMarkdown(markdown)

  return {
    html: await render({ nodes }, { format: 'text/html' }),
    text: nodes.map(node => toText([node]).replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n')
  }
}
