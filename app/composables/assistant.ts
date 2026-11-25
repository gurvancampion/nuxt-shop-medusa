import type { Experimental_WebMCPModelContext as WebMCPModelContext } from '@ai-sdk/mcp'

/** The page's WebMCP tools, in Chrome with the origin trial or the flag. The assistant runs them in the tab */
export const getModelContext = () => {
  const context = (document as Document & { modelContext?: Partial<WebMCPModelContext> }).modelContext

  return context?.getTools && context.executeTool ? context as WebMCPModelContext : undefined
}

/**
 * The assistant panel. Its code loads on the first open, and only browsers with WebMCP offer it, since it acts through
 * the page's tools
 */
export const useAssistant = () => {
  const open = useState('assistant-open', () => false)
  const mounted = useState('assistant-mounted', () => false)
  const supported = useState('assistant-supported', () => false)
  // The height of a bar pinned to the bottom of the screen, like the product page's buy bar, which the button sits above
  const offset = useState('assistant-offset', () => 0)

  const toggle = () => {
    mounted.value = true
    open.value = !open.value
  }

  return { open, mounted, supported, offset, toggle }
}
