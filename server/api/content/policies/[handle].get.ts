// A policy with its parsed markdown, and every policy for the side navigation, for `/policies/<handle>`
export default defineContentHandler(async (event, language) => {
  const handle = getRouterParam(event, 'handle')

  const [policy, policies] = await Promise.all([
    isContentHandle(handle) ? findPage(event, language, 'policies', handle) : undefined,
    listPages(event, language, 'policies')
  ])

  if (!policy) throw contentNotFound()

  return { policy, policies }
})
