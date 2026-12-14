import type { ServerResponse } from 'node:http'

// `server/plugins/cache.ts` gives the CDN an hour of a cached route's response when the request starts, before anyone
// knows what the response will be. Some of them must not be kept, and are sent without it:
// - a redirect, like the 307 `nuxt-agent-discovery` answers a page asked for as markdown with `Accept: text/markdown`.
//   A CDN that doesn't key on `Vary` would otherwise send every visitor of the page to its markdown version
// - an error the route answers itself without throwing, like a page's markdown version that doesn't exist, which the
//   module proxies with its 404 status
// - a response that says not to keep it, like a page rendered without part of its data, `no-store`
// A server error is kept nowhere, like a page's in `server/plugins/cache.ts`: the module answers a markdown version
// that failed with `no-cache`, which would still let a cache store it
// The check runs when the status line is written, so it sees the final status and headers, whichever handler sent them
export default defineNitroPlugin((nitroApp) => {
  nitroApp.hooks.hook('request', (event) => {
    const response = event.node.res
    const writeHead = response.writeHead

    response.writeHead = function (this: ServerResponse, ...args: Parameters<ServerResponse['writeHead']>) {
      const status = typeof args[0] === 'number' ? args[0] : this.statusCode

      if (status >= 500) this.setHeader('cache-control', 'no-store')

      const cacheControl = String(this.getHeader('cache-control') ?? '')

      if (status >= 300 || /\b(?:no-store|no-cache|private)\b/.test(cacheControl)) this.removeHeader('cdn-cache-control')

      return writeHead.apply(this, args)
    } as ServerResponse['writeHead']
  })
})
