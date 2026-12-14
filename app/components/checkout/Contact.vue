<script setup lang="ts">
/**
 * Under checkout's email field, see the `contact` slot of `CheckoutInformation`: who is signed in, or a way to sign in.
 * A signed-in customer's email fills the field when the cart has none yet. Medusa sets the cart's email to the
 * customer's when the cart becomes theirs, and the shopper can change it for this order: the account's email stays as
 * it is. A signed-in customer whose account couldn't be read, like with the backend not answering, sees nothing here
 * and checks out as a guest would. It registers no agent tool
 */
const email = defineModel<string>('email', { required: true })

const cart = useCart()
const { customer, expired } = useCheckoutCustomer()
const { signInPath, signedIn } = useCustomerSession()
const route = useRoute()

const fill = () => {
  if (customer.value?.email && !email.value.trim()) email.value = customer.value.email
}

fill()

// The customer can arrive later, like after signing in in another tab
watch(() => customer.value?.email, fill)

// Medusa places the order in the account of the customer the cart belongs to
const owned = computed(() => !!customer.value && cart.cart.value?.customer?.id === customer.value.id)

const other = computed(() => !!customer.value?.email && !!email.value.trim()
  && email.value.trim().toLowerCase() !== customer.value.email.toLowerCase())

const { t } = useI18n()

const signedInText = computed(() => [
  t('checkoutAccount.signedIn', { email: customer.value?.email }),
  ...owned.value ? [t('checkoutAccount.owned')] : [],
  ...other.value ? [t('checkoutAccount.otherEmail')] : []
].join(' '))

// Back to this step once signed in, see `safeRedirectPath`
const signIn = computed(() => signInPath(route.fullPath))
</script>

<template>
  <p
    v-if="customer"
    class="mt-2 text-sm text-muted"
  >
    {{ signedInText }}
  </p>

  <UAlert
    v-else-if="expired"
    color="neutral"
    variant="soft"
    icon="i-lucide-clock"
    :description="$t('checkoutAccount.expired')"
    :actions="[{ label: $t('checkoutAccount.signIn'), to: signIn, color: 'neutral', variant: 'outline' }]"
    role="status"
    class="mt-3"
  />

  <p
    v-else-if="!signedIn"
    class="mt-2 text-sm text-muted"
  >
    {{ $t('checkoutAccount.guest') }}
    <ULink
      :to="signIn"
      class="text-default underline underline-offset-2 hover:text-highlighted"
    >
      {{ $t('checkoutAccount.signIn') }}
    </ULink>
  </p>
</template>
