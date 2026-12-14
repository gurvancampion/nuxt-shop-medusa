// The search term and how it is matched outside the search index. Products are matched by the search route,
// `POST /store/search`, see `loadListing`. Collections, categories, articles and pages are few and already in the
// browser or the server's content, so the search palette, and the server routes that answer agents, match them here
// the same way the index matches a term in the palette: every word, the last one as the start of a word

/** The longest term the storefront searches for, in characters. Longer ones are cut, the rest of the URL is kept */
export const MAX_SEARCH_TERM_LENGTH = 200

// Invisible characters, which are removed: a zero-width non-joiner or joiner (U+200C, U+200D) unless it sits between
// two letters, marks, digits or symbols, where it is part of a word in Persian or the Indic scripts, or of a compound
// emoji. Then every other format character (zero-width spaces, direction marks and overrides, soft hyphens, byte order
// marks…) and unpaired surrogates
const INVISIBLE = /(?<![\p{L}\p{M}\p{N}\p{S}])[\u200C\u200D]|[\u200C\u200D](?![\p{L}\p{M}\p{N}\p{S}])|[^\P{Cf}\u200C\u200D]|\p{Cs}/gu

/**
 * A term from a URL, a form or an agent, ready for the search route:
 * - a zero-width non-joiner or joiner between two visible characters is kept, so `می‌خواهم` and `👩‍💻` stay whole. Every
 *   other format character, and unpaired surrogates, are removed, so they never split a word
 * - control characters (NUL included, which PostgreSQL refuses), line breaks and every kind of space become one space
 * - it is cut to `MAX_SEARCH_TERM_LENGTH` characters, then trimmed
 *
 * `undefined` when nothing is left, like for a term of only spaces or invisible characters. Everything else is kept:
 * quotes, `%`, `_` and the query syntax of a search engine are words or nothing to the search route
 */
export const normalizeSearchTerm = (value: string | null | undefined) => {
  const term = [...(value ?? '').replace(INVISIBLE, '').replace(/[\p{Cc}\p{Zl}\p{Zp}\s]+/gu, ' ').trim()]
    .slice(0, MAX_SEARCH_TERM_LENGTH)
    .join('')

  // Cutting can leave a joiner at the end, with nothing left to join
  return term.replace(INVISIBLE, '').trim() || undefined
}

// Lower case, without accents, so `ete` finds `été`, as the search index does
const fold = (text: string) => text.normalize('NFD').replace(/\p{M}+/gu, '').toLowerCase()

/** The words of a text, folded: letters and digits, everything else separates them */
export const searchWords = (text: string | null | undefined) => text ? fold(text).split(/[^\p{L}\p{N}]+/u).filter(Boolean) : []

/**
 * How well a term matches a text that has a title and other fields: 2 when every word of the term starts a word of
 * the title, 1 when each starts a word of any field, 0 when one doesn't. `words` is `searchWords(term)`
 */
export const searchScore = (words: string[], title: string, ...fields: (string | string[] | null | undefined)[]) => {
  if (!words.length) return 0

  const matches = (texts: string[]) => words.every(word => texts.some(text => text.startsWith(word)))
  const titleWords = searchWords(title)

  if (matches(titleWords)) return 2

  return matches([...titleWords, ...fields.flat().flatMap(field => searchWords(field))]) ? 1 : 0
}

/**
 * The items a term matches, those that match by their title first, each in their own order otherwise. `fields` gives
 * an item's title, then its other fields
 */
export const matchSearch = <T>(items: T[], term: string | undefined, fields: (item: T) => [title: string, ...rest: (string | string[] | null | undefined)[]]) => {
  const words = searchWords(term)

  return items
    .map(item => ({ item, score: searchScore(words, ...fields(item)) }))
    .filter(entry => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .map(entry => entry.item)
}
