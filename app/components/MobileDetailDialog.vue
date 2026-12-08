<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, useId } from 'vue'
import { usePageScrollLock } from '~/composables/usePageScrollLock'

interface Props {
  title: string
  subtitle?: string
}

defineProps<Props>()
const emit = defineEmits<{ close: [] }>()
const titleId = useId()
const dialog = ref<HTMLDialogElement | null>(null)
const closeButton = ref<HTMLButtonElement | null>(null)
let previousFocus: HTMLElement | null = null
usePageScrollLock(() => true)

onMounted(() => {
  previousFocus = document.activeElement as HTMLElement | null
  dialog.value?.showModal()
  closeButton.value?.focus({ preventScroll: true })
})

onBeforeUnmount(() => {
  dialog.value?.close()
  void nextTick(() => previousFocus?.focus({ preventScroll: true }))
})
</script>

<template>
  <Teleport to="body">
    <dialog
      ref="dialog"
      :aria-labelledby="titleId"
      class="dont-print fixed top-0 left-0 m-0 flex h-dvh max-h-none w-dvw max-w-none flex-col border-0 bg-white p-0 text-left text-gray-950"
      @cancel.prevent="emit('close')"
      @keydown.tab.prevent="closeButton?.focus()"
    >
      <header class="flex max-h-[45dvh] shrink-0 items-start justify-between gap-3 overflow-y-auto border-b border-gray-200 px-4 py-4 pt-[max(1rem,env(safe-area-inset-top))]">
        <div class="min-w-0 [overflow-wrap:anywhere]">
          <p v-if="subtitle" class="mb-1 text-sm text-amber-800">{{ subtitle }}</p>
          <h2 :id="titleId" class="text-lg font-bold">{{ title }}</h2>
        </div>
        <button ref="closeButton" type="button" autofocus class="min-h-11 shrink-0 rounded-md border border-gray-300 px-3 py-2 text-sm font-semibold hover:bg-gray-50" @click="emit('close')">Cerrar</button>
      </header>
      <div class="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] [overflow-wrap:anywhere]">
        <slot />
      </div>
    </dialog>
  </Teleport>
</template>
