import { agentDiscoveryOpenApi, getAgentSiteUrl } from '#agent-discovery'

// The API agents can call on this domain: the markdown version of each page and the discovery documents, which
// `nuxt-agent-discovery` describes from its config, and Shopify's UCP endpoint, which `@nuxtjs/shopify` forwards
export default defineEventHandler((event) => {
  const siteUrl = getAgentSiteUrl(event)

  const paths = {
    '/api/ucp/mcp': {
      post: {
        tags: ['Commerce'],
        operationId: 'callUcpMcpServer',
        summary: 'Universal Commerce Protocol (UCP) MCP endpoint',
        description: 'Shopify\'s MCP server for the catalog, carts and checkout, speaking JSON-RPC 2.0. Call `tools/list` for every tool and its schema. Each call needs `params.arguments.meta.ucp-agent.profile`, the URL of your agent\'s own UCP profile.',
        externalDocs: { description: 'UCP profile of the store', url: `${siteUrl}/.well-known/ucp` },
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/JsonRpcRequest' },
              example: { jsonrpc: '2.0', id: 1, method: 'tools/list', params: { arguments: { meta: { 'ucp-agent': { profile: 'https://agent.example.com/.well-known/ucp' } } } } }
            }
          }
        },
        responses: {
          200: {
            description: 'JSON-RPC 2.0 response. A request Shopify can\'t authenticate, negotiate or route answers with a top-level `error`. A tool that ran returns its outcome in `result.structuredContent`, so check its `ucp.status` and `messages`, like `item_unavailable`, rather than `isError` alone.',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/JsonRpcResponse' } } }
          },
          400: {
            description: 'The body isn\'t a JSON-RPC request.',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/JsonRpcResponse' } } }
          },
          422: {
            description: 'A call acting for a buyer, with a bearer token, is missing a valid `Shopify-Buyer-IP` header.',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/JsonRpcResponse' } } }
          },
          429: {
            description: 'Rate limited. Retry after the number of seconds in `Retry-After`.',
            headers: { 'Retry-After': { schema: { type: 'integer' } } },
            content: { 'application/json': { schema: { $ref: '#/components/schemas/JsonRpcResponse' } } }
          }
        }
      }
    }
  }

  const discovery = agentDiscoveryOpenApi(event, { paths })

  // Every market repeats the same pages under its prefix, like `/de-de/products/sweatpants`, so only the default market's
  // are listed and the description says how to reach the others. `/index` only exists as `/index.md`, the home page's twin
  const marketPaths = /^\/(?:raw\/)?(?:\{segment\}|[a-z]{2}-[a-z]{2})(?:[/.]|$)/
  const pagePaths = Object.fromEntries(Object.entries(discovery.paths).filter(([path]) => path !== '/index' && !marketPaths.test(path)))

  // The type the `Link` header and the API catalog announce
  setResponseHeader(event, 'content-type', 'application/vnd.oai.openapi+json')

  return {
    openapi: '3.1.0',
    info: {
      title: 'Nuxt Shop Template',
      version: '1.0.0',
      description: 'A Shopify storefront built with Nuxt UI. Read products, collections, pages and policies as markdown, and buy for a shopper through the UCP endpoint. Prices and availability follow the market in the URL: prefix a path with a market, like `/de-de/products/sweatpants.md` for prices in euros.'
    },
    servers: [{ url: siteUrl }],
    tags: [...discovery.tags, { name: 'Commerce', description: 'Catalog, carts and checkout through Shopify\'s Universal Commerce Protocol.' }],
    paths: { ...pagePaths, ...paths },
    components: {
      ...discovery.components,
      schemas: {
        ...discovery.components.schemas,
        JsonRpcRequest: {
          type: 'object',
          properties: {
            jsonrpc: { const: '2.0' },
            id: { type: ['string', 'integer'] },
            method: { type: 'string', examples: ['tools/list', 'tools/call'] },
            params: { type: 'object' }
          },
          required: ['jsonrpc', 'method']
        },
        JsonRpcResponse: {
          type: 'object',
          properties: {
            jsonrpc: { const: '2.0' },
            id: { type: ['string', 'integer', 'null'] },
            result: { type: 'object' },
            error: {
              type: 'object',
              properties: {
                code: { type: 'integer', description: 'JSON-RPC error code, like `-32600` for an invalid request or `-32601` for an unknown method.' },
                message: { type: 'string' },
                data: { description: 'Details about the error, like what to fix.' }
              },
              required: ['code', 'message']
            }
          },
          required: ['jsonrpc', 'id']
        }
      }
    }
  }
})
