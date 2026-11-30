import { initBotId } from 'botid/client/core'

// Vercel checks the requests to the assistant come from a browser, see `server/api/assistant.post.ts`
export default defineNuxtPlugin({
  enforce: 'pre',
  setup() {
    initBotId({ protect: [{ path: '/api/assistant', method: 'POST' }] })
  }
})
