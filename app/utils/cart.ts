import type { CartDataFromHandlers, createCartServerHandlers } from '@shopify/hydrogen'
import type { CART_FRAGMENT } from '#shared/cart'

import { createCartComponents } from '@shopify/hydrogen/vue'

/** The cart handlers with the fields that `CART_FRAGMENT` adds */
export type CartHandlers = ReturnType<typeof createCartServerHandlers<{ fragment: typeof CART_FRAGMENT }>>

export type CartData = CartDataFromHandlers<CartHandlers>

export type CartLine = CartData['lines']['nodes'][number]

export const { CartProvider, useCart, useCartForm } = createCartComponents<CartHandlers>()
