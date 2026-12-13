import type { NuxtError } from '#app'

/**
 * The error page of a blog, article, page or policy that failed to load: the page's 404 with `message`, like "Article
 * not found", when `server/api/content/` has no such file, or the request's error
 */
export const toContentError = (error: NuxtError, message: string) => error.status === 404 ? notFound(message) : toFatalError(error)

/**
 * The `lang` attribute of text from a blog, article, page or policy: the file's language when the market shows it
 * untranslated, in the default market's language, else `undefined`. Every title, excerpt, label and body read from a
 * file gets it, so screen readers and the browser's translation read it in its own language
 */
export const useContentLang = () => {
  const { language } = useLocalization()

  return (item?: { language: string } | null) => item && item.language !== language.value ? item.language : undefined
}
