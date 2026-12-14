import { DISCOUNT_NOTICE_COOKIE, discountCookieOptions, parseDiscountNotice, quotedCode } from '#shared/cart'

// What a discount link did with its code, see `server/routes/discount/[code].get.ts`: the page it leads to reads the
// outcome from a cookie once it has hydrated, removes the cookie and says it in a toast. Read in the browser only, so
// the page, which may be cached, renders the same for everyone
export default defineNuxtPlugin({
  name: 'discount-link',
  dependsOn: ['i18n:plugin'],
  setup(nuxtApp) {
    nuxtApp.hooks.hookOnce('app:suspense:resolve', () => {
      const value = readBrowserCookie(DISCOUNT_NOTICE_COOKIE)

      if (value === null) return

      writeBrowserCookie(DISCOUNT_NOTICE_COOKIE, null, discountCookieOptions(0, location.protocol === 'https:'))

      const notice = parseDiscountNotice(value)

      if (!notice) return

      const t = nuxtApp.$i18n.t
      const { outcome } = notice
      const code = quotedCode(notice.code)
      const title = {
        applied: t('cart.discount.link.applied', { code }),
        pending: t('cart.discount.link.pending', { code }),
        invalid: t('cart.discount.messages.invalid', { code }),
        inapplicable: t('cart.discount.messages.inapplicable', { code }),
        error: t('cart.discount.link.error', { code })
      }[outcome]
      const ok = outcome === 'applied' || outcome === 'pending'

      nuxtApp.runWithContext(() => useToast().add({
        title,
        icon: ok ? 'i-lucide-tag' : 'i-lucide-circle-alert',
        color: ok ? 'success' : 'error'
      }))
    })
  }
})
