// The server render can't reach the server utilities, so it finds the request's token storage on the event, see
// `app/plugins/medusa.ts`. The cookie is only read when a client asks for the token
export default defineNitroPlugin((nitroApp) => {
  nitroApp.hooks.hook('request', (event) => {
    useCustomerTokenStorage(event)
  })
})
