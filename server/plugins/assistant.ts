// The model key is read from the environment where the server runs, so a deployment turns the assistant on or off without
// a rebuild. The page reads the switch from the public runtime config, which each request resolves on its own, so it's
// set here on every one, whatever `NUXT_PUBLIC_ASSISTANT_ENABLED` says
export default defineNitroPlugin((nitroApp) => {
  const enabled = isAssistantEnabled()

  // Reads the rate limit's settings now, so an invalid one is reported when the server starts
  if (enabled) getAssistantRateLimit()

  nitroApp.hooks.hook('request', (event) => {
    useRuntimeConfig(event).public.assistant.enabled = enabled
  })
})
