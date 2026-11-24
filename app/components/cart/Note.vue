<script setup lang="ts">
const savedNote = useCart(state => state.data.note ?? '')
const pending = useCart(state => state.pending.note)
const errors = useCart(state => state.errors.note.userErrors)

const { formProps, register } = useCartForm()

const note = ref(savedNote.value)

watch([savedNote, pending], () => {
  if (!pending.value) note.value = savedNote.value
})

const unchanged = computed(() => note.value === savedNote.value)

const skipUnchanged = (event: SubmitEvent) => {
  if (unchanged.value) event.preventDefault()
}

/**
 * Write a note to the store on the cart, like delivery instructions or a gift message. Use when the user wants to tell
 * the store something about their order.
 * @tool
 */
async function saveNote() {
  // An unchanged note leaves the button disabled, so an agent's call stops before this
  await until(() => !!pending.value, 1000)
  await until(() => !pending.value, 10000)

  return errors.value[0]?.message ?? (savedNote.value ? 'Saved the note.' : 'Removed the note.')
}
</script>

<template>
  <!-- `saveNote` runs after the cart's own handler, which sends the note to Shopify -->
  <form
    v-bind="formProps({ beforeSubmit: skipUnchanged })"
    class="w-full"
    @submit="saveNote"
  >
    <UFormField
      :ui="{ label: 'text-default' }"
      :label="$t('cart.note.label')"
      :error="errors[0]?.message"
    >
      <UTextarea
        v-model="note"
        data-vaul-no-drag
        v-bind="register('note', { defaultValue: savedNote })"
        :placeholder="$t('cart.note.placeholder')"
        :rows="3"
        class="w-full"
        :ui="{ base: 'px-3.5 py-3 sm:text-sm/[1.5] resize-y' }"
      />
    </UFormField>

    <UButton
      type="submit"
      v-bind="register('note-update')"
      color="neutral"
      variant="soft"
      size="sm"
      class="mt-2.5 px-4 transition-opacity"
      :class="{ 'opacity-50 cursor-default': unchanged && !pending }"
      :aria-disabled="unchanged || undefined"
      :loading="pending"
      :label="$t('cart.note.save')"
    />
  </form>
</template>
