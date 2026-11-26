/**
 * What a conversation with the assistant can hold, so a request stays the size of a shopping conversation. The browser
 * writes the whole request, so these limit its cost, not what it asks: a rate limit in the Vercel Firewall does the
 * rest. A page offers about 17 tools, about 17 KB of definitions, and the largest result, a collection from Shopify's
 * `browse_store`, is about 22 KB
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
