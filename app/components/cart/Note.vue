<script setup lang="ts">
import * as z from 'zod'

import { CART_NOTE_MAX_LENGTH, cartNote, cleanNote } from '#shared/cart'

const cart = useCart()

// The note as saved in the cart's metadata, see `CART_NOTE_KEY`. It's shown as text, like everything the shopper types
const savedNote = computed(() => cartNote(cart.cart.value))

const note = ref(savedNote.value)
const pending = ref(false)
const error = ref<string>()
/** Read once the note is saved */
const status = ref('')

// The field follows the cart, like after a reload or a change in another tab, unless the shopper is writing in it
watch(savedNote, (value) => {
  if (!pending.value) note.value = value
})

watch(note, () => {
  error.value = undefined
  status.value = ''
})

const unchanged = computed(() => cleanNote(note.value) === savedNote.value)

const save = async () => {
  if (unchanged.value || pending.value) return

  pending.value = true

  const result = await cart.saveNote(note.value)

  pending.value = false

  if (!result.ok) {
    error.value = result.message

    return result
  }

  note.value = result.note
  await nextTick()
  status.value = result.note ? $t('cart.note.saved') : $t('cart.note.removed')

  return result
}

// Fills in the field and saves it like the button does, so the shopper sees the note
useAgentTool(defineAgentTool({
  name: 'save_note',
  description: 'Write a note to the store on the cart, like delivery instructions or a gift message, or clear it with an empty note. Use when the user wants to tell the store something about their order.',
  input: z.object({
    note: z.string().max(CART_NOTE_MAX_LENGTH).describe(`The note, ${CART_NOTE_MAX_LENGTH} characters at most. It replaces the note already on the cart.`)
  })
}), {
  async execute(input) {
    note.value = input.note

    await nextTick()

    if (unchanged.value) return savedNote.value ? `The cart already has this note: ${savedNote.value}` : 'The cart has no note.'

    const result = await save()

    if (!result) throw new Error('The note is already being saved. Try again once it is done.')
    if (!result.ok) throw new Error(result.message)

    return result.note ? `Saved the note: ${result.note}` : 'Removed the note.'
  }
})
</script>

<template>
  <form
    class="w-full"
    @submit.prevent="save"
  >
    <UFormField
      :ui="{ label: 'text-default' }"
      :label="$t('cart.note.label')"
      :error="error"
      :hint="note.length > CART_NOTE_MAX_LENGTH * 0.8 ? `${note.length}/${CART_NOTE_MAX_LENGTH}` : undefined"
    >
      <UTextarea
        v-model="note"
        data-vaul-no-drag
        name="note"
        :placeholder="$t('cart.note.placeholder')"
        :maxlength="CART_NOTE_MAX_LENGTH"
        :rows="3"
        class="w-full"
        :ui="{ base: 'px-3.5 py-3 sm:text-sm/[1.5] resize-y' }"
      />

      <template
        v-if="error"
        #error="{ error: text }"
      >
        <span role="alert">{{ text }}</span>
      </template>
    </UFormField>

    <div class="mt-2.5 flex items-center gap-3">
      <UButton
        type="submit"
        color="neutral"
        variant="soft"
        size="sm"
        class="px-4 transition-opacity"
        :class="{ 'opacity-50 cursor-default': unchanged && !pending }"
        :aria-disabled="unchanged || undefined"
        :loading="pending"
        :label="$t('cart.note.save')"
      />

      <span
        class="text-xs text-muted"
        role="status"
      >
        {{ status }}
      </span>
    </div>
  </form>
</template>
