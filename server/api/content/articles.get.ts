// The latest articles of a blog, `?blog=<handle>`, or of every blog, for the mega menu's articles panel. `?limit=`
// keeps the first ones, 3 by default. An unknown blog has none
export default defineContentHandler(async (event, language) => {
  const { blog, limit = '3' } = getQuery(event)
  const count = Number(limit)

  if ((blog !== undefined && typeof blog !== 'string') || !Number.isInteger(count) || count < 1 || count > 24) {
    throw createError({ status: 400, statusText: 'Bad Request' })
  }

  if (blog !== undefined && !isContentHandle(blog)) return []

  return listArticles(event, language, { blog, limit: count })
})
