import type { H3Event } from 'h3'

import { isIP } from 'node:net'

/**
 * The shopping assistant is off until its model key is set: the page offers no button, shortcut or panel, and
 * `/api/assistant` answers 404. The key stays on the server, the browser only reads `public.assistant.enabled`, which
 * `server/plugins/assistant.ts` sets from this
 */
export const isAssistantEnabled = () => !!process.env.AI_GATEWAY_API_KEY?.trim()

// An IPv6 visitor usually holds a whole /64, so the limit counts its first four groups, not each address in it
const subnet = (address: string) => {
  const ip = address.replace(/%.*$/, '').replace(/^::ffff:(?=\d+\.)/i, '')

  if (isIP(ip) !== 6) return ip

  const [head = '', tail] = ip.split('::')
  const start = head ? head.split(':') : []
  const end = tail ? tail.split(':') : []
  const groups = tail === undefined ? start : [...start, ...Array(8 - start.length - end.length).fill('0'), ...end]

  return `${groups.slice(0, 4).map(group => Number.parseInt(group, 16).toString(16)).join(':')}::`
}

/**
 * Who sent the request. Each proxy in front of the server appends the address it was reached from to `X-Forwarded-For`,
 * so with `proxyHops` proxies the visitor is that many entries from the end. The entries before it are written by the
 * visitor and could be anything. With no proxy, the visitor is the address of the connection
 */
const getVisitor = (event: H3Event, proxyHops: number) => {
  const forwarded = getRequestHeader(event, 'x-forwarded-for')?.split(',').map(entry => entry.trim()).filter(Boolean)

  const address = proxyHops > 0 && forwarded?.length
    ? forwarded[Math.max(0, forwarded.length - proxyHops)]!
    : event.context.clientAddress ?? event.node.req.socket.remoteAddress

  return address ? subnet(address) : 'unknown'
}

/**
 * Counts the visitor's requests to the assistant in fixed windows, in the `assistant` storage mount of `nuxt.config.ts`,
 * and answers 429 past the limit. Each step of a reply is a request: the browser sends the conversation again after
 * every tool call
 */
export const limitAssistantRequests = async (event: H3Event) => {
  const { rateLimit, rateLimitWindow, proxyHops } = useRuntimeConfig(event).assistant
  const storage = useStorage<{ count: number, reset: number }>('assistant')

  // Storage keys use `:` as a separator, which IPv6 addresses are full of
  const key = `visitors:${getVisitor(event, proxyHops).replaceAll(':', '_')}`
  const now = Date.now()
  const entry = await storage.getItem(key)
  const bucket = entry && entry.reset > now ? entry : { count: 0, reset: now + rateLimitWindow * 1000 }

  bucket.count++

  await storage.setItem(key, bucket, { ttl: rateLimitWindow })

  if (bucket.count <= rateLimit) return

  const retryAfter = Math.ceil((bucket.reset - now) / 1000)
  const minutes = Math.ceil(retryAfter / 60)

  setResponseHeader(event, 'retry-after', retryAfter)

  throw createError({
    statusCode: 429,
    statusMessage: `You've sent the assistant too many messages. Try again in ${minutes} minute${minutes > 1 ? 's' : ''}.`
  })
}
