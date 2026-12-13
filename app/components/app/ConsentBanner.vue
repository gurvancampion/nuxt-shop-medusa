<script setup lang="ts">
// The cookie consent banner, mounted once by the layout. Shown on a first visit and when the footer's cookie
// preferences link reopens it, it covers the bottom of the screen without blocking the page
const { choice, ready, isOpen, opened, accept, refuse, close } = useConsent()

const id = useId()

// A cached page is the same for every visitor, so its HTML has the banner. This script runs before the first paint and
// marks the page when the visitor already chose, which hides the banner until the browser has read the choice.
// The template sets no Content-Security-Policy. A site that adds one must allow this inline script by its hash or a
// nonce, otherwise the browser blocks it and a returning visitor sees the banner on cached pages until they hydrate
if (!ready.value) {
  useHead({
    script: [{
      key: 'consent',
      innerHTML: `/(^|;\\s*)${consentCookieName}=(accepted|refused)(;|$)/.test(document.cookie)&&document.documentElement.setAttribute('data-consent','')`
    }]
  })
}

const root = useTemplateRef('root')

// Opened from a link, the banner takes focus so a keyboard or screen reader user lands in it and hears what it says,
// and the next tab reaches its buttons, also when it was already showing on a first visit. Closed with focus inside,
// focus goes back to that link, or to the page on a first visit, instead of falling to the body
let trigger: HTMLElement | null = null

watch(opened, () => {
  if (!root.value?.contains(document.activeElement)) trigger = document.activeElement as HTMLElement | null
  nextTick(() => root.value?.focus({ preventScroll: true }))
})

watch(isOpen, (value) => {
  if (value || !root.value?.contains(document.activeElement)) return

  const target = trigger?.isConnected ? trigger : document.getElementById('main')

  target?.focus({ preventScroll: true })
  trigger = null
})

function onEscape() {
  if (choice.value) close()
}
</script>

<template>
  <Transition
    enter-active-class="transition duration-200 ease-out motion-reduce:transition-none"
    enter-from-class="translate-y-2 opacity-0"
    leave-active-class="transition duration-150 ease-in motion-reduce:transition-none"
    leave-to-class="translate-y-2 opacity-0"
  >
    <div
      v-if="isOpen"
      class="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center p-4 sm:p-6"
      :class="{ 'in-data-consent:hidden': !ready }"
    >
      <section
        ref="root"
        :aria-labelledby="`${id}-title`"
        :aria-describedby="`${id}-description`"
        tabindex="-1"
        class="pointer-events-auto outline-none relative w-full max-w-3xl rounded-lg bg-default p-5 shadow-lg ring ring-default sm:flex sm:items-center sm:gap-8 sm:p-6"
        @keydown.esc="onEscape"
      >
        <div class="min-w-0 flex-1 pe-8 sm:pe-0">
          <h2
            :id="`${id}-title`"
            class="text-base font-medium text-highlighted"
          >
            {{ $t('consent.title') }}
          </h2>

          <p
            :id="`${id}-description`"
            class="mt-1.5 text-sm/[1.6] text-muted"
          >
            {{ $t('consent.description') }}
            <template v-if="choice">
              {{ $t(`consent.current.${choice}`) }}
            </template>
          </p>
        </div>

        <!-- Refusing is as easy as accepting: same size, side by side -->
        <div class="mt-4 flex shrink-0 gap-2 sm:mt-0">
          <UButton
            :label="$t('consent.refuse')"
            color="neutral"
            variant="soft"
            size="lg"
            class="flex-1 justify-center sm:min-w-28"
            @click="refuse"
          />

          <UButton
            :label="$t('consent.accept')"
            size="lg"
            class="flex-1 justify-center sm:min-w-28"
            @click="accept"
          />
        </div>

        <!-- Only once there is a choice to keep -->
        <UButton
          v-if="choice"
          icon="i-lucide-x"
          :aria-label="$t('consent.close')"
          color="neutral"
          variant="ghost"
          size="sm"
          class="absolute end-2 top-2"
          @click="close"
        />
      </section>
    </div>
  </Transition>
</template>
