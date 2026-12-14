// Kept apart from `useCheckout()`, so signing out, which every page can do, doesn't bring checkout into every page

/** The key of the session storage entry that remembers the last order this tab placed, see `useCheckout().placed` */
export const LAST_ORDER_KEY = 'checkout:last-order'

/** Forgets the last order this tab placed: on sign-out, so the next visitor isn't shown it */
export const forgetLastOrder = () => {
  try {
    sessionStorage.removeItem(LAST_ORDER_KEY)
  } catch {
    // Storage can be off, then nothing was kept
  }
}
