import type { NuxtError } from '#app'

/**
 * The error page of a blog, article, page or policy that failed to load: the page's 404 with `message`, like "Article
 * not found", when `server/api/content/` has no such file, or the request's error
 */
export const toContentError = (error: NuxtError, message: string) => error.status === 404 ? notFound(message) : toFatalError(error)
