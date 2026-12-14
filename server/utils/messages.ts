import { defaultMarket } from '#markets'
import de from '../../i18n/locales/de.json'
import en from '../../i18n/locales/en.json'
import es from '../../i18n/locales/es.json'
import fr from '../../i18n/locales/fr.json'
import it from '../../i18n/locales/it.json'

// The pages' own text on the server, for what a server route writes the way a page does, like the title of the all
// products page in a markdown page for agents. Every file of `i18n/locales` is here: a language whose file isn't
// imported reads the default market's language, then English

const messages: Record<string, unknown> = { de, en, es, fr, it }

const lookup = (language: string, key: string) => {
  const value = key.split('.').reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], messages[language])

  return typeof value === 'string' ? value : undefined
}

/**
 * A message of `i18n/locales/<language>.json` by its key, like `collection.allProducts.title`, with its `{name}`
 * parameters replaced. Only plain messages: the plural and linked forms of vue-i18n aren't read here
 */
export const serverMessage = (language: string, key: string, params: Record<string, string | number> = {}) => {
  const message = lookup(language, key) ?? lookup(defaultMarket.language, key) ?? lookup('en', key) ?? key

  return message.replace(/\{(\w+)\}/g, (match, name: string) => name in params ? String(params[name]) : match)
}
