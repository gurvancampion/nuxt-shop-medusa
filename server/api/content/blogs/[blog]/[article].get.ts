// An article with its parsed markdown, its blog and the blog's two latest other articles, for
// `/blogs/<blog>/<article>`
export default defineContentHandler(async (event, language) => {
  const [blogHandle, articleHandle] = [getRouterParam(event, 'blog'), getRouterParam(event, 'article')]

  if (!isContentHandle(blogHandle) || !isContentHandle(articleHandle)) throw contentNotFound()

  const [blog, article, latest] = await Promise.all([
    findBlog(event, language, blogHandle),
    findArticle(event, language, blogHandle, articleHandle),
    listArticles(event, language, { blog: blogHandle, limit: 3 })
  ])

  if (!blog || !article) throw contentNotFound()

  return { blog, article, more: latest.filter(item => item.handle !== article.handle).slice(0, 2) }
})
