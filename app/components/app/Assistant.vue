<script setup lang="ts">
import type { DynamicToolUIPart, ToolUIPart } from 'ai'

import { createMCPClient, Experimental_WebMCPTransport as WebMCPTransport } from '@ai-sdk/mcp'
import { useChat } from '@ai-sdk/vue'
import { Markdown } from '@comark/vue'
import security from '@comark/vue/plugins/security'
import { isPartStreaming, isToolStreaming } from '@nuxt/ui/utils/ai'
import { DefaultChatTransport, getToolName, isTextUIPart, isToolUIPart, lastAssistantMessageIsCompleteWithToolCalls } from 'ai'
import { initBotId } from 'botid/client/core'

// Vercel checks the requests to the assistant come from a browser, see `server/api/assistant.post.ts`
initBotId({ protect: [{ path: '/api/assistant', method: 'POST' }] })

const { open } = useAssistant()

// The panel mounts on its first open, with `open` already true: the sidebar would render expanded without a transition,
// and on phones its slideover wouldn't open. It stays closed for a paint first, like Vue's `Transition` does
const painted = ref(false)

onMounted(() => requestAnimationFrame(() => requestAnimationFrame(() => painted.value = true)))

const panelOpen = computed({
  get: () => painted.value && open.value,
  set: value => open.value = value
})

const { t, te, locale } = useI18n()
const route = useRoute()

const plugins = [security({ blockedTags: ['script', 'style', 'iframe', 'object', 'embed', 'form'] })]

const input = ref('')

// Where the visitor is, which the model reads with each message
const page = () => ({ path: route.fullPath, title: document.title })

// The tools run in this tab: the WebMCP client reads them from the page, Shopify's and the app's, and runs the calls
const ready = ref(false)
const setupError = ref<Error>()

const connecting = createMCPClient({ transport: new WebMCPTransport({ modelContext: getModelContext()! }) })
  .then((value) => {
    ready.value = true

    return value
  })

connecting.catch((cause: unknown) => setupError.value = cause instanceof Error ? cause : new Error(String(cause)))

// Closes the client, also one still connecting when the panel unmounts
onBeforeUnmount(() => connecting.then(value => value.close()).catch(() => {}))

// Stopping aborts the page's tool calls in progress and keeps their results from starting another model turn, until the
// visitor sends a message again
const running = new Set<AbortController>()
let halted = false

// What the model reads for a call the visitor stopped, the panel shows its own short label
const STOPPED = 'The visitor stopped this request and no longer wants it. Don\'t do it again unless they ask for it again.'

const { messages, status, error, sendMessage, stop: stopChat, addToolOutput, clearError } = useChat({
  transport: new DefaultChatTransport({
    api: '/api/assistant',
    // The tools change with the page, so each request sends the ones on screen
    async prepareSendMessagesRequest({ messages }) {
      const { tools } = await (await connecting).listTools()

      return { body: { messages, tools, page: page(), locale: locale.value } }
    }
  }),
  sendAutomaticallyWhen: options => !halted && lastAssistantMessageIsCompleteWithToolCalls(options),
  async onToolCall({ toolCall }) {
    if (!toolCall.dynamic) return

    const controller = new AbortController()

    running.add(controller)

    try {
      // The model only reads `content`, `structuredContent` is the same result parsed and would count twice against
      // the limits of a request
      const { structuredContent: _, ...output } = await (await connecting).callTool({
        name: toolCall.toolName,
        arguments: toolCall.input as Record<string, unknown>,
        options: { signal: controller.signal }
      })

      addToolOutput({ tool: toolCall.toolName, toolCallId: toolCall.toolCallId, output })
    } catch (cause) {
      addToolOutput({
        tool: toolCall.toolName,
        toolCallId: toolCall.toolCallId,
        state: 'output-error',
        errorText: controller.signal.aborted ? STOPPED : cause instanceof Error ? cause.message : String(cause)
      })
    } finally {
      running.delete(controller)
    }
  }
})

async function stop() {
  halted = true
  running.forEach(controller => controller.abort())

  await stopChat()

  // A call the model was still writing never ran. It's closed as stopped, so the model doesn't read the request as
  // still to do
  messages.value = messages.value.map(message => message.role !== 'assistant'
    ? message
    : {
        ...message,
        parts: message.parts.map(part => part.type === 'dynamic-tool' && part.state !== 'output-available' && part.state !== 'output-error'
          ? { type: 'dynamic-tool', toolName: part.toolName, toolCallId: part.toolCallId, state: 'output-error', input: part.input ?? {}, errorText: STOPPED } satisfies DynamicToolUIPart
          : part)
      })
}

// The server's errors arrive as its JSON body, with a message for the visitor
const failure = computed(() => {
  const cause = error.value ?? setupError.value

  if (!cause) return undefined

  try {
    return new Error((JSON.parse(cause.message) as { message?: string }).message ?? cause.message)
  } catch {
    return cause
  }
})

const busy = computed(() => status.value === 'submitted' || status.value === 'streaming')

function ask(text: string) {
  if (!text.trim() || busy.value || !ready.value) return

  halted = false

  sendMessage({ text: text.trim(), metadata: { page: page() } })
  input.value = ''
}

async function clear() {
  await stop()
  clearError()
  messages.value = []
}

// Each call reads like the activity pill, Shopify's tools included
const toolText = (part: ToolUIPart | DynamicToolUIPart) => {
  const name = getToolName(part)

  const text = te(`agent.tools.${name}`) ? t(`agent.tools.${name}`) : t('assistant.tool', { name })

  if (part.state !== 'output-error') return text

  return `${text}: ${part.errorText === STOPPED ? t('assistant.stopped') : part.errorText}`
}

// Each call gets an icon, like the thinking indicator, so their labels line up
const TOOL_ICONS: Record<string, string> = {
  navigate: 'i-lucide-arrow-up-right',
  select_options: 'i-lucide-sliders-horizontal',
  add_to_cart: 'i-lucide-shopping-bag',
  apply_discount: 'i-lucide-tag',
  list_discounts: 'i-lucide-tag',
  save_note: 'i-lucide-pencil',
  filter_products: 'i-lucide-list-filter',
  set_market: 'i-lucide-globe',
  new_address: 'i-lucide-map-pin',
  edit_address: 'i-lucide-map-pin',
  save_address: 'i-lucide-map-pin',
  edit_profile: 'i-lucide-user-round',
  save_profile: 'i-lucide-user-round',
  search_catalog: 'i-lucide-search',
  get_product: 'i-lucide-shirt',
  show_variant: 'i-lucide-shirt',
  browse_store: 'i-lucide-layout-grid',
  get_cart: 'i-lucide-shopping-bag',
  create_cart: 'i-lucide-shopping-bag',
  update_cart: 'i-lucide-shopping-bag',
  cancel_cart: 'i-lucide-trash-2',
  proceed_to_checkout: 'i-lucide-credit-card',
  ask_business: 'i-lucide-store',
  get_ucp_profile: 'i-lucide-store',
  manage_orders: 'i-lucide-package',
  list_targets: 'i-lucide-file-text'
}

const toolIcon = (part: ToolUIPart | DynamicToolUIPart) => TOOL_ICONS[getToolName(part)] ?? 'i-lucide-wrench'

const suggestions = computed(() => [t('assistant.suggestions.search'), t('assistant.suggestions.returns'), t('assistant.suggestions.cart')])

// The panel stays mounted once opened, so the prompt's `autofocus` only fires the first time
const prompt = useTemplateRef('prompt')

watch(open, value => value && nextTick(() => prompt.value?.textareaRef?.focus()))

const prose = {
  prose: {
    p: { base: 'my-2 text-sm/6' },
    li: { base: 'my-0.5 text-sm/6' },
    ul: { base: 'my-2' },
    ol: { base: 'my-2' },
    h1: { base: 'text-base mb-2' },
    h2: { base: 'text-base mt-4 mb-2' },
    h3: { base: 'text-sm mt-3 mb-1.5' },
    table: { root: 'my-2' }
  }
}
</script>

<template>
  <!-- Its dividers stay, transparent, like the site header's and the cart drawer's, also in the slideover it opens in on phones -->
  <USidebar
    v-model:open="panelOpen"
    side="right"
    :title="$t('assistant.title')"
    close
    breakpoint="xl"
    :style="{ '--sidebar-width': '24rem' }"
    :ui="{ inner: 'divide-transparent', body: 'pb-0', footer: 'flex-col items-stretch', actions: 'gap-0.5' }"
    :menu="{ ui: { content: 'divide-transparent' } }"
    class="bg-default"
  >
    <template #actions>
      <UTooltip
        v-if="messages.length"
        :text="$t('assistant.clear')"
      >
        <UButton
          icon="i-lucide-list-x"
          color="neutral"
          variant="ghost"
          :aria-label="$t('assistant.clear')"
          @click="clear"
        />
      </UTooltip>
    </template>

    <div
      v-if="!messages.length"
      class="flex flex-1 flex-col gap-4 pb-4"
    >
      <p class="text-sm/6 text-muted">
        {{ $t('assistant.intro') }}
      </p>

      <div class="flex flex-col items-start gap-2">
        <UButton
          v-for="suggestion in suggestions"
          :key="suggestion"
          :label="suggestion"
          color="neutral"
          variant="soft"
          size="sm"
          class="rounded-full px-3"
          :disabled="!ready"
          @click="ask(suggestion)"
        />
      </div>
    </div>

    <UTheme
      v-else
      :ui="prose"
    >
      <UChatMessages
        should-auto-scroll
        :messages="messages"
        :status="status"
        compact
        class="gap-2 px-0"
        :user="{ ui: { container: 'max-w-full', text: 'text-sm/6' } }"
      >
        <template #indicator>
          <!-- The indicator is a message of its own, under a reply it sits as close as the reply's tool calls -->
          <div
            class="flex items-center gap-1.5 text-muted"
            :class="messages.at(-1)?.role === 'assistant' && '-mt-3!'"
          >
            <AppAssistantIndicator />

            <UChatShimmer
              :text="$t('assistant.thinking')"
              class="text-sm"
            />
          </div>
        </template>

        <template #part="{ part, message, streaming }">
          <UChatTool
            v-if="isToolUIPart(part)"
            :text="toolText(part)"
            :icon="toolIcon(part)"
            :streaming="isToolStreaming(part, streaming)"
            :error="part.state === 'output-error'"
          />

          <Markdown
            v-else-if="isTextUIPart(part) && message.role === 'assistant'"
            :value="part.text"
            :streaming="isPartStreaming(part, streaming)"
            :plugins="plugins"
            class="*:first:mt-0 *:last:mb-0"
          />
        </template>
      </UChatMessages>
    </UTheme>

    <template #footer>
      <!-- The prompt disables itself on an error, the alert says why. Its reload button clears the error rather than
      regenerating the reply, which would run the page's tool calls again, like adding to the cart twice -->
      <UAlert
        v-if="failure"
        color="error"
        variant="soft"
        icon="i-lucide-circle-alert"
        :description="failure.message"
        class="mb-2"
      />

      <UChatPrompt
        ref="prompt"
        v-model="input"
        :error="failure"
        :maxlength="ASSISTANT_LIMITS.text"
        :disabled="!ready"
        :placeholder="$t('assistant.placeholder')"
        variant="soft"
        :ui="{ root: 'pe-2 has-[textarea:focus-visible]:outline-0', body: 'items-end pe-0', base: 'py-3' }"
        @submit="ask(input)"
      >
        <!-- The floating button's shape, solid on the prompt's light background. It stays at the bottom as the prompt
        grows, where the floating button was -->
        <UChatPromptSubmit
          v-bind="carouselArrow"
          variant="solid"
          submitted-color="neutral"
          submitted-variant="solid"
          streaming-color="neutral"
          streaming-variant="solid"
          :status="status"
          class="size-11 shrink-0 justify-center rounded-full"
          @stop="stop()"
          @reload="clearError()"
        />
      </UChatPrompt>
    </template>
  </USidebar>
</template>
