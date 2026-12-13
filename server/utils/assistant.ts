import type { H3Event } from 'h3'

import { isIP, SocketAddress } from 'node:net'

/**
 * The shopping assistant is off until its model key is set: the page offers no button, shortcut or panel, and
 * `/api/assistant` answers 404. The key stays on the server, the browser only reads `public.assistant.enabled`, which
 * `server/plugins/assistant.ts` sets from this
 */
export const isAssistantEnabled = () => !!process.env.AI_GATEWAY_API_KEY?.trim()

let settings: { rateLimit: number, rateLimitWindow: number, proxyHops: number } | undefined

/**
 * The rate limit's settings. One that isn't valid falls back to its default, with a warning when the server starts,
 * since `server/plugins/assistant.ts` reads them then
 */
export const getAssistantRateLimit = () => settings ??= (() => {
  const config = useRuntimeConfig().assistant

  const read = (name: keyof typeof ASSISTANT_RATE_LIMIT, env: string, valid: (value: number) => boolean, expected: string) => {
    const value = config[name] as unknown

    if (typeof value === 'number' && valid(value)) return value

    console.warn(`[assistant] \`${env}\` must be ${expected}, not ${JSON.stringify(value)}. Using ${ASSISTANT_RATE_LIMIT[name]}.`)

    return ASSISTANT_RATE_LIMIT[name]
  }

  return {
    rateLimit: read('rateLimit', 'NUXT_ASSISTANT_RATE_LIMIT', value => Number.isInteger(value) && value > 0, 'a positive integer'),
    rateLimitWindow: read('rateLimitWindow', 'NUXT_ASSISTANT_RATE_LIMIT_WINDOW', value => Number.isFinite(value) && value > 0, 'a positive number of seconds'),
    proxyHops: read('proxyHops', 'NUXT_ASSISTANT_PROXY_HOPS', value => Number.isInteger(value) && value >= 0, 'a non-negative integer')
  }
})()

/**
 * The bucket an address counts in, or `undefined` when it isn't an IP address. It accepts what a socket or a proxy
 * gives: a bare address, `ip:port` and `[ipv6]:port`. IPv4-mapped IPv6 counts as the IPv4 address, and the rest of
 * IPv6 by /64, since one visitor usually holds a whole /64
 */
const toBucket = (value: string | undefined) => {
  const host = value && (isIP(value) ? value : SocketAddress.parse(value)?.address)

  if (!host || !isIP(host)) return
  if (isIP(host) === 4) return host

  // The URL parser writes IPv6 in one form: lower case, zeros compressed, IPv4-mapped as `::ffff:hhhh:hhhh`
  const ip = new URL(`http://[${host.replace(/%.*$/, '')}]`).hostname.slice(1, -1)
  const mapped = /^::ffff:([\da-f]{1,4}):([\da-f]{1,4})$/.exec(ip)

  if (mapped) return [mapped[1]!, mapped[2]!].flatMap(group => [Number.parseInt(group, 16) >> 8, Number.parseInt(group, 16) & 255]).join('.')

  const [head = '', tail = ''] = ip.split('::')
  const start = head ? head.split(':') : []
  const end = tail ? tail.split(':') : []
  const groups = ip.includes('::') ? [...start, ...Array(8 - start.length - end.length).fill('0'), ...end] : start

  return `${groups.slice(0, 4).join(':')}::`
}

/**
 * Who sent the request. Each proxy in front of the server appends the address it was reached from to `X-Forwarded-For`,
 * so with `proxyHops` proxies the visitor is that many entries from the end. The entries before it are written by the
 * visitor and could be anything, so with fewer entries than proxies, or one that isn't an address, the header is
 * ignored. Then, as with no proxy, the visitor is the address of the connection
 */
const getVisitor = (event: H3Event, proxyHops: number) => {
  const forwarded = proxyHops > 0 ? getRequestHeader(event, 'x-forwarded-for')?.split(',').map(entry => entry.trim()) ?? [] : []

  return (forwarded.length && forwarded.length >= proxyHops ? toBucket(forwarded.at(-proxyHops)) : undefined)
    ?? toBucket(event.context.clientAddress ?? event.node.req.socket.remoteAddress)
    ?? 'unknown'
}

/**
 * Counts the visitor's requests to the assistant in fixed windows, in the `assistant` storage mount of `nuxt.config.ts`,
 * and answers 429 past the limit. Each step of a reply is a request: the browser sends the conversation again after
 * every tool call. The count is read then written, so with a shared store like Redis, simultaneous requests from
 * several instances can go past the limit: a strict cap belongs at the reverse proxy
 */
export const limitAssistantRequests = async (event: H3Event) => {
  const { rateLimit, rateLimitWindow, proxyHops } = getAssistantRateLimit()
  const storage = useStorage<{ count: number, reset: number }>('assistant')

  // Storage keys use `:` as a separator, which IPv6 addresses are full of
  const key = `visitors:${getVisitor(event, proxyHops).replaceAll(':', '_')}`
  const now = Date.now()
  const entry = await storage.getItem(key)
  const bucket = entry && entry.reset > now ? entry : { count: 0, reset: now + rateLimitWindow * 1000 }
  const remaining = Math.ceil((bucket.reset - now) / 1000)

  // Past the limit nothing is written, so the window ends when it began to
  if (bucket.count >= rateLimit) {
    const minutes = Math.ceil(remaining / 60)

    setResponseHeader(event, 'retry-after', remaining)

    throw createError({
      statusCode: 429,
      statusMessage: `You've sent the assistant too many messages. Try again in ${minutes} minute${minutes > 1 ? 's' : ''}.`
    })
  }

  bucket.count++

  await storage.setItem(key, bucket, { ttl: remaining })
}
