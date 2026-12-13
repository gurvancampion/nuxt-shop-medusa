// The model key is read from the environment where the server runs, so a deployment turns the assistant on or off without
// a rebuild. The page reads the switch from the public runtime config, which each request resolves on its own, so it's
// set here on every one, whatever `NUXT_PUBLIC_ASSISTANT_ENABLED` says
export default defineNitroPlugin((nitroApp) => {
  const enabled = isAssistantEnabled()

  nitroApp.hooks.hook('request', (event) => {
    useRuntimeConfig(event).public.assistant.enabled = enabled
  })
})
