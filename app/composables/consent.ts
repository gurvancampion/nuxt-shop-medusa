/** What the visitor chose for non-essential cookies, `undefined` until they choose */
export type ConsentChoice = 'accepted' | 'refused'

/**
 * The visitor's cookie consent, so analytics can wait for it, and a way to show the consent banner again, like the
 * footer's cookie preferences link does. Until the banner lands, there is never a choice and nothing opens
 */
export const useConsent = () => {
  const choice = computed<ConsentChoice | undefined>(() => undefined)

  const open = () => {}

  return { choice, open }
}
