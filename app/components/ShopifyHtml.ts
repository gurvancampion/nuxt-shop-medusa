import { defineComarkPlugin } from '@comark/vue/parse'
import html from '@comark/vue/plugins/html'
import security from '@comark/vue/plugins/security'

const BLOCK = '(?:address|blockquote|div|dl|figure|h[1-6]|hr|iframe|li|link|meta|ol|p|script|section|style|table|tbody|td|th|thead|tr|ul)'
const BLOCK_OPEN = new RegExp(`\\s*(<${BLOCK}[\\s>/])`, 'gi')
const BLOCK_CLOSE = new RegExp(`(</${BLOCK}>)\\s*`, 'gi')

// Comark parses the HTML as markdown, so the editor's output is reshaped first, outside of `<pre>` blocks:
// indented lines would become code blocks, and blocks or text that aren't separated by a blank line
// would end up nested in a single paragraph, which the browser splits and hydration then fails
const shopify = defineComarkPlugin(() => ({
  name: 'shopify',
  pre(state) {
    state.markdown = state.markdown
      .split(/(<pre[\s\S]*?<\/pre>)/i)
      .map((part, index) => index % 2
        ? part
        : part
            .replace(/^[ \t]+/gm, '')
            .replace(BLOCK_OPEN, '\n\n$1')
            .replace(BLOCK_CLOSE, '$1\n\n'))
      .join('')
  }
}))

// Renders the HTML of the Shopify editor (articles, pages and policies) with the Nuxt UI prose components
// Only the HTML plugin is registered, so merchant text is never read as components, attributes or bare links
// The reading style of each element lives in `ui.prose` of the app config, the body text style lives here
export default defineMarkdownComponent({
  name: 'ShopifyHtml',
  class: 'text-[17px]/[1.7] text-toned text-pretty *:first:mt-0 *:last:mb-0',
  registerDefaultPlugins: false,
  autoClose: false,
  // The page title is the only `h1`, so headings of the merchant start at `h2`
  transformNode: ({ tag }) => tag === 'h1' ? { tag: 'h2' } : undefined,
  plugins: [
    shopify(),
    html(),
    // Shopify pages can embed the scripts and stylesheets of apps, like the data sharing opt-out form
    security({ blockedTags: ['script', 'style', 'link', 'meta'] })
  ]
})
