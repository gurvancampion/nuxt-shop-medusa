// A blog and its articles, newest first, for `/blogs/<blog>`
export default defineContentHandler(async (event, language) => {
  const handle = getRouterParam(event, 'blog')

  const blog = isContentHandle(handle) ? await findBlog(event, language, handle) : undefined

  if (!blog) throw contentNotFound()

  return { blog, articles: await listArticles(event, language, { blog: blog.handle }) }
})
