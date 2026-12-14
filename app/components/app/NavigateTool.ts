// The `navigate` WebMCP tool, which opens another page of the store. Nuxt offers it on every page once it's
// registered, so the storefront turns Nuxt's off (`experimental.webmcp.navigate` in `nuxt.config.ts`) and offers the
// same tool from this component instead, which `app.vue` and `error.vue` leave out of checkout pages: they offer no
// tool at all. Like Nuxt's, it lists the app's pages, shallowest first, as many as its description has room for. It renders
// nothing
export default defineComponent({
  name: 'AppNavigateTool',
  setup() {
    const router = useRouter()

    // The most characters an agent reads of a tool's description, like Nuxt's own tools
    const DESCRIPTION_BUDGET = 500
    const INTRO = 'Go to a page in this app. Use when the user asks for another page, or when an action they want is on a different page.'

    const description = (() => {
      const pages = [...new Set(router.getRoutes().map(route => route.path).filter(path => !path.includes('pathMatch')))]
        .sort((a, b) => a.split('/').length - b.split('/').length || a.localeCompare(b))
      const listed: string[] = []
      let text = INTRO

      for (const page of pages) {
        const next = `${INTRO} Pages: ${[...listed, page].join(', ')}, and ${pages.length - listed.length - 1} more.`

        if (next.length > DESCRIPTION_BUDGET) break

        listed.push(page)
        text = `${INTRO} Pages: ${listed.join(', ')}${listed.length < pages.length ? `, and ${pages.length - listed.length} more` : ''}.`
      }

      return text
    })()

    // A JSON schema rather than a zod one: the component is on every page, zod would land in the entry chunk
    useAgentTool(defineAgentTool<{ path: string }>({
      name: 'navigate',
      description,
      inputSchema: {
        type: 'object',
        properties: {
          path: { type: 'string', description: 'The path to open, with any dynamic segments filled in.' }
        },
        required: ['path']
      }
    }), {
      async execute({ path }) {
        if (await router.push(path)) throw new Error(`Could not open ${path}.`)

        return { path: router.currentRoute.value.fullPath, title: document.title }
      }
    })

    return () => null
  }
})
