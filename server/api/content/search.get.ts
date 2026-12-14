// What the search palette matches as the shopper types, in the market's language: the newest articles, then the pages
// and the policies, see `listSearchContent`. The palette matches the term itself, so this answer only changes with the
// language and a deploy, and is cached like the other content routes. A caller can only choose the language: any other
// query is ignored, and the answer is never larger than the store's pages and its `SEARCH_CONTENT_ARTICLES` newest
// articles
export default defineContentHandler((event, language) => listSearchContent(event, language))
