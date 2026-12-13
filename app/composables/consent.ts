/** What the visitor chose for non-essential cookies, `undefined` until they choose */
export type ConsentChoice = 'accepted' | 'refused'

/** The first-party cookie holding the choice, `accepted` or `refused` */
export const consentCookieName = 'consent'

// Written only by the browser, when the visitor chooses. Asked again after six months, the longest privacy regulators
// recommend keeping a choice, counted from the last time the visitor chose, even the same thing. Read and written as
// is, without the default JSON and URI decoding, so it holds exactly `accepted` or `refused`, the values the banner's
// head script accepts
const useConsentCookie = () => useCookie<string | undefined>(consentCookieName, {
  maxAge: 60 * 60 * 24 * 182,
  refresh: true,
  sameSite: 'lax',
  secure: import.meta.client && location.protocol === 'https:',
  decode: value => value ?? undefined,
  encode: value => value ?? ''
})

const toChoice = (value: unknown) => value === 'accepted' || value === 'refused' ? value : undefined

// The browser reads the choice of a cached page once, however many components call `useConsent` while it hydrates.
// Only set in the browser, which runs one app
let readScheduled = false

/**
 * The visitor's cookie consent, so analytics can wait for it, and a way to show the consent banner again, like the
 * footer's cookie preferences link does.
 *
 * The template ships no analytics. To add some, load them from a client plugin once `choice` is `accepted`, and never
 * before:
 *
 * ```ts
 * // app/plugins/analytics.client.ts
 * export default defineNuxtPlugin(() => {
 *   const { choice } = useConsent()
 *
 *   watch(choice, (value) => {
 *     if (value === 'accepted') loadAnalytics()
 *   }, { immediate: true })
 * })
 * ```
 *
 * A visitor who refuses after accepting has a script already running: stop it there, or reload the page.
 */
export const useConsent = () => {
  const nuxtApp = useNuxtApp()
  const cookie = useConsentCookie()

  // A cached page is rendered without the visitor's cookies (see `server/plugins/cache.ts`), so its choice isn't known
  // until the page has hydrated, and the browser reads it then. Other pages read it on the server
  const ready = useState('consent-ready', () => !useRequestEvent()?.context.cached)
  const choice = useState<ConsentChoice | undefined>('consent-choice', () => ready.value ? toChoice(cookie.value) : undefined)

  if (import.meta.client && !ready.value && !readScheduled) {
    const read = () => {
      choice.value = toChoice(cookie.value)
      ready.value = true
    }

    readScheduled = true

    if (nuxtApp.isHydrating) nuxtApp.hooks.hookOnce('app:suspense:resolve', read)
    else read()
  }

  // Asked to show again after a choice
  const reopened = useState('consent-reopened', () => false)
  // Counts the calls to `open`, so the banner takes focus on each, even when it was already showing
  const opened = useState('consent-opened', () => 0)

  const choose = (value: ConsentChoice) => {
    cookie.value = value
    choice.value = value
    reopened.value = false
  }

  return {
    /** `accepted` or `refused`, `undefined` until the visitor chooses, and while a cached page hydrates */
    choice: readonly(choice),
    /** Whether `choice` has been read, `false` only while a cached page hydrates */
    ready: readonly(ready),
    /**
     * Whether the banner shows. Also while the choice isn't known yet, so a cached page has the banner in its HTML for
     * a first visit, and the banner hides it before the first paint for a visitor who already chose
     */
    isOpen: computed(() => reopened.value || !choice.value),
    accept: () => choose('accepted'),
    refuse: () => choose('refused'),
    /** How many times `open` was called, which the banner watches to take focus */
    opened: readonly(opened),
    /** Shows the banner again, to change the choice, and moves focus into it */
    open: () => {
      reopened.value = true
      opened.value++
    },
    /** Hides the banner `open` showed, keeping the choice */
    close: () => { reopened.value = false }
  }
}
