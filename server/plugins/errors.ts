// Pages throw their 404s as fatal so client navigation shows the error page, but Nitro logs every fatal error as a
// request error. A product, collection or article that doesn't exist is expected, so it stays out of the logs. The
// `error` hook runs before the error handlers, and the error page reads the message from the error, not this flag
export default defineNitroPlugin((nitroApp) => {
  nitroApp.hooks.hook('error', (error) => {
    const { statusCode, unhandled } = error as { statusCode?: number, unhandled?: boolean }

    if (statusCode === 404 && !unhandled) (error as { fatal?: boolean }).fatal = false
  })
})
