import type { Menus } from '#shared/menus'
import type { ListingSort } from '#shared/utils/listing'
import type { StoreToolsContext } from '~/utils/store-tools'

// The WebMCP tools of the store that are on every page but checkout's, like `navigate`: they search the catalog, read a
// product, open one on a variant, browse the collections, read a policy or a page, read and change the cart, and open
// the checkout. `app.vue` and `error.vue` leave this component out of checkout pages, which offer no tool at all, so an
// agent can never pay or place an order: `proceed_to_checkout` only opens the page. Their calls go through Nuxt's
// registry like every tool of the app, so `AppAgentActivity` shows them and the visitor can stop them, whoever the
// agent is. It renders nothing.
//
// It's on every page, so the entry chunk only holds the definitions, with JSON schemas rather than zod ones. What a call
// runs, `app/utils/store-tools.ts`, loads on the first call
// `update_cart` calls reach `store-tools.ts` in the order they came, even while the first one loads it: each waits for
// the one before to have it, then takes its turn there, see `inCartTurn`
let cartCalls: Promise<unknown> = Promise.resolve()

export default defineComponent({
  name: 'AppStoreTools',
  setup() {
    const { t, locale } = useI18n()

    // Read here, in the component's setup: a tool call runs outside of it
    const context: StoreToolsContext = {
      nuxtApp: useNuxtApp(),
      router: useRouter(),
      route: useRoute(),
      routeBaseName: useRouteBaseName(),
      localePath: useLocalePath(),
      market: useMarket(),
      t: key => t(key),
      locale,
      cart: useCart(),
      drawer: useCartDrawer(),
      // `useAssistant().open`, read by its key: the composable would land in the entry chunk
      assistantOpen: useState<boolean>('assistant-open', () => false),
      menus: useState<Menus | undefined>('menus'),
      store: useAppConfig().store
    }

    const tools = () => import('~/utils/store-tools')

    const pagination = {
      type: 'object',
      properties: {
        limit: { type: 'integer', minimum: 1, maximum: 20, description: 'How many products to return, 6 by default. For browse_store without a collection, how many of each list, 20 by default.' },
        cursor: { type: 'string', description: 'The cursor of the previous result, for the next products.' }
      }
    }

    // Read-only tools that return what the store wrote, like product titles and descriptions
    const reads = { readOnlyHint: true, untrustedContentHint: true }

    useAgentTool(defineAgentTool<StoreToolInput<'searchCatalog'>>({
      name: 'search_catalog',
      description: 'Search the store\'s products by keywords, in the country, language and currency on screen. Returns each product\'s id, URL, price, availability and options. Use when the user looks for a product, then read one with get_product.',
      annotations: reads,
      inputSchema: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'The user\'s words, like "green hoodie".' },
          filters: {
            type: 'object',
            properties: {
              min_price: { type: 'number', minimum: 0, description: 'The lowest price, in the currency on screen, like 20.' },
              max_price: { type: 'number', minimum: 0, description: 'The highest price, in the currency on screen, like 50.' },
              on_sale: { type: 'boolean', description: 'Only products on sale.' }
            }
          },
          pagination
        },
        required: ['query']
      }
    }), { execute: async (input, { signal }) => (await tools()).searchCatalog(context, input, signal) })

    useAgentTool(defineAgentTool<StoreToolInput<'getProduct'>>({
      name: 'get_product',
      description: 'Read a product: its description, options and variants with their id, price and stock, in the currency on screen. Without an id, the product on screen. With selected options, only the variants that match. Use before talking about a product or adding it to the cart.',
      annotations: reads,
      inputSchema: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'A product id, a variant id, or a product handle like "classic-tee". The product on screen by default.' },
          selected: {
            type: 'array',
            description: 'Options the user picked, like [{"name":"Size","label":"M"}], in the language on screen.',
            items: {
              type: 'object',
              properties: { name: { type: 'string' }, label: { type: 'string' } },
              required: ['name', 'label']
            }
          }
        }
      }
    }), { execute: async (input, { signal }) => (await tools()).getProduct(context, input, signal) })

    useAgentTool(defineAgentTool<StoreToolInput<'showVariant'>>({
      name: 'show_variant',
      description: 'Open a product\'s page on one of its variants, so the user sees its images, price and stock, and the page\'s own tools like add_to_cart. Use when the user wants to see a product.',
      // It returns the product's title and option values, which the store wrote
      annotations: { untrustedContentHint: true },
      inputSchema: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'A variant id, or a product id or handle for the product with the options of the page.' }
        },
        required: ['id']
      }
    }), { execute: async (input, { signal }) => (await tools()).showVariant(context, input, signal) })

    useAgentTool(defineAgentTool<StoreToolInput<'browseStore'>>({
      name: 'browse_store',
      description: 'Browse the store. Without a collection: its departments, collections, product types, pages and policies, 20 of each at a time. With one: its products, as its page lists them, in the currency on screen. Use when the user wants to see what the store sells.',
      annotations: reads,
      inputSchema: {
        type: 'object',
        properties: {
          collection: { type: 'string', description: 'A handle from the list without a collection, like "men", or "all" for every product.' },
          type: { type: 'string', description: 'A product type\'s handle, like "tops", to narrow the collection to.' },
          // `COLLECTION_SORTS`, written out: `shared/utils/listing.ts` would land in the entry chunk
          sort: { type: 'string', enum: ['collection-default', 'title-ascending', 'title-descending', 'price-ascending', 'price-descending', 'created-ascending', 'created-descending'] satisfies ListingSort[], description: 'The order, the page\'s by default: newest first.' },
          pagination
        }
      }
    }), { execute: async (input, { signal }) => (await tools()).browseStore(context, input, signal) })

    useAgentTool(defineAgentTool<StoreToolInput<'getPage'>>({
      name: 'get_page',
      description: 'Read a policy or a page of the store as markdown, in the language on screen: shipping, refund, privacy, terms, or a page like about or contact. Use for questions about delivery, returns, privacy, terms or the store itself.',
      annotations: reads,
      inputSchema: {
        type: 'object',
        properties: {
          path: { type: 'string', description: 'Its path, like "/policies/refund-policy", "/policies/shipping-policy" or "/pages/about". browse_store lists them.' }
        },
        required: ['path']
      }
    }), { execute: async (input, { signal }) => (await tools()).getPage(context, input, signal) })

    useAgentTool(defineAgentTool<StoreToolInput<'getCart'>>({
      name: 'get_cart',
      description: 'Read the user\'s cart: its lines with their id, variant id, quantity and price, the discounts and the total. Use before talking about the cart, or to find the line to change.',
      annotations: reads,
      inputSchema: { type: 'object', properties: {} }
    }), { execute: async (input, { signal }) => (await tools()).getCart(context, input, signal) })

    useAgentTool(defineAgentTool<StoreToolInput<'updateCart'>>({
      name: 'update_cart',
      description: 'Change the user\'s cart: each item sets how many of a variant or a line the cart holds, which adds it, changes its quantity, or removes it with 0. Lines not listed stay. Returns the cart, and a message for each item that failed, like one out of stock. If the user stops it, the items already sent may be in the cart: read it with get_cart.',
      annotations: { untrustedContentHint: true },
      inputSchema: {
        type: 'object',
        properties: {
          line_items: {
            type: 'array',
            minItems: 1,
            maxItems: 10,
            items: {
              type: 'object',
              properties: {
                item: {
                  type: 'object',
                  properties: { id: { type: 'string', description: 'A variant id, or a line id from get_cart.' } },
                  required: ['id']
                },
                quantity: { type: 'integer', minimum: 0, maximum: 99, description: 'How many the cart holds after the change, 0 to remove.' }
              },
              required: ['item', 'quantity']
            }
          }
        },
        required: ['line_items']
      }
    }), {
      execute: (input, { signal }) => {
        const turn = cartCalls.then(tools)
        const result = turn.then(module => module.updateCart(context, input, signal))

        cartCalls = turn.catch(() => {})

        return result
      }
    })

    useAgentTool(defineAgentTool<StoreToolInput<'proceedToCheckout'>>({
      name: 'proceed_to_checkout',
      description: 'Open the checkout page, where the user enters their address, chooses shipping and pays themselves. The checkout page has no tool at all, so do this last, once the cart holds what the user wants and they asked to check out.',
      inputSchema: { type: 'object', properties: {} }
    }), { execute: async (input, { signal }) => (await tools()).proceedToCheckout(context, input, signal) })

    return () => null
  }
})

/** The input a tool of `app/utils/store-tools.ts` takes */
type StoreToolInput<K extends keyof typeof import('~/utils/store-tools')> = Parameters<typeof import('~/utils/store-tools')[K]>[1]
