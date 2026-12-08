import { onBeforeUnmount, watch } from 'vue'

let lockCount = 0
let previousOverflow = ''

export function usePageScrollLock(active: () => boolean): void {
  let locked = false

  function release(): void {
    if (!locked) return
    locked = false
    lockCount--
    if (lockCount === 0) document.documentElement.style.overflow = previousOverflow
  }

  watch(active, (isActive) => {
    if (!import.meta.client) return
    if (!isActive) {
      release()
      return
    }
    if (locked) return
    if (lockCount === 0) previousOverflow = document.documentElement.style.overflow
    lockCount++
    locked = true
    document.documentElement.style.overflow = 'hidden'
  }, { immediate: true, flush: 'sync' })

  onBeforeUnmount(release)
}
