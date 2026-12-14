/**
 * What a conversation with the assistant can hold, so a request stays the size of a shopping conversation. The browser
 * writes the whole request, so these limit its cost, not how often it is sent. When they were set, a page offered about
 * 17 tools, about 17 KB of definitions, and the largest result, a collection from the `browse_store` tool, was about
 * 22 KB. With the store tools of `app/components/app/StoreTools.ts`, a page offers at most 14 tools, about 8 KB. Their
 * lists are capped: 20 products a page, about 3.5 KB; 30 variants and 30 values an option, about 4.5 KB for a product
 * with 80 variants; 20 of each section of the store. A policy `get_page` reads whole is up to 8 KB
 */
export const ASSISTANT_LIMITS = {
  tools: 40,
  messages: 40,
  /** A message the visitor writes, in characters */
  text: 2000,
  /** A reply of the model, in characters: 1,024 output tokens are about 4,000 */
  reply: 8000,
  /** The tool calls of one reply, each the model's own step */
  steps: 12,
  /** The tool definitions, a tool result or the model's reasoning, in characters */
  part: 48_000,
  /** The whole request, in characters */
  body: 512_000
} as const

/**
 * The defaults of the assistant's rate limit, see `runtimeConfig.assistant` in `nuxt.config.ts`. The server falls back
 * to them when a setting is invalid
 */
export const ASSISTANT_RATE_LIMIT = {
  /** Requests one visitor can send in each window */
  rateLimit: 30,
  /** The window, in seconds */
  rateLimitWindow: 10 * 60,
  /** The reverse proxies in front of the server */
  proxyHops: 0
}
