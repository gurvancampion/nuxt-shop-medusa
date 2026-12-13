import type { FormError } from '@nuxt/ui'

/** The shortest password the registration and reset forms accept. Medusa sets no rule of its own */
export const PASSWORD_MIN_LENGTH = 8

/**
 * Checks of the sign-in, registration and reset forms, as functions rather than a schema so the header's panel doesn't
 * load a validation library. Each returns the field's error, or nothing
 */
export const customerFieldErrors = (t: (key: string, params?: Record<string, unknown>) => string) => ({
  email: (name: string, value: string | undefined): FormError[] => {
    if (!value?.trim()) return [{ name, message: t('signIn.validation.required') }]

    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim()) ? [] : [{ name, message: t('signIn.validation.email') }]
  },

  required: (name: string, value: string | undefined): FormError[] => value ? [] : [{ name, message: t('signIn.validation.required') }],

  newPassword: (name: string, value: string | undefined): FormError[] => {
    if (!value) return [{ name, message: t('signIn.validation.required') }]

    return value.length >= PASSWORD_MIN_LENGTH ? [] : [{ name, message: t('signIn.validation.passwordLength', { count: PASSWORD_MIN_LENGTH }) }]
  }
})
