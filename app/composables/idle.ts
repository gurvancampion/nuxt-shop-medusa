// True once the page has hydrated and the browser is idle. For what nobody sees on load, like the other slides of a
// carousel, whose images would otherwise compete with the largest one for the bandwidth of a slow connection
export const useWhenIdle = () => {
  const idle = ref(false)

  onMounted(() => {
    const done = () => {
      idle.value = true
    }

    if ('requestIdleCallback' in window) window.requestIdleCallback(done, { timeout: 2000 })
    else setTimeout(done, 200)
  })

  return idle
}
