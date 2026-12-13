// Every blog in the market's language, with its number of articles, for `/blogs`
export default defineContentHandler(async (event, language) => {
  const [blogs, articles] = await Promise.all([listBlogs(event, language), listArticles(event, language)])

  return blogs.map(blog => ({ ...blog, articles: articles.filter(article => article.blog === blog.handle).length }))
})
