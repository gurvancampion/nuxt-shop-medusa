// @ts-check
import withNuxt from './.nuxt/eslint.config.mjs'

export default withNuxt({
  // `api/` is the demo backend, a Medusa application with its own tooling
  ignores: ['api/**']
})
