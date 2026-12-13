// A page with its parsed markdown, for `/pages/<handle>`
export default defineContentHandler(async (event, language) => {
  const handle = getRouterParam(event, 'handle')

  const page = isContentHandle(handle) ? await findPage(event, language, 'pages', handle) : undefined

  if (!page) throw contentNotFound()

  return page
})
