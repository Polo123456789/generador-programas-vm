<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { MeetingException } from '~/utils/assignments'

interface Props {
  exception?: MeetingException
  weekDate: string
}

const props = defineProps<Props>()
const emit = defineEmits<{
  cancelMeeting: []
  markCircuitOverseerVisit: []
  clearCircuitOverseerVisit: []
}>()

const root = ref<HTMLElement | null>(null)
const open = ref(false)
const menu = ref<HTMLElement | null>(null)
const menuPosition = ref<Record<string, string>>({})
const isVisit = computed(() => props.exception?.type === 'circuitOverseerVisit')

function updateMenuPosition(): void {
  if (!import.meta.client || !open.value || !root.value || !menu.value) return
  if (!window.matchMedia('(max-width: 639px)').matches) {
    menuPosition.value = {}
    return
  }
  const rect = root.value.getBoundingClientRect()
  const width = Math.min(256, document.documentElement.clientWidth - 32)
  const left = Math.max(16, Math.min(rect.right - width, document.documentElement.clientWidth - width - 16))
  const availableTop = rect.bottom + menu.value.offsetHeight + 8 <= window.innerHeight
    ? rect.bottom + 4
    : rect.top - menu.value.offsetHeight - 4
  const top = Math.max(8, Math.min(availableTop, window.innerHeight - menu.value.offsetHeight - 8))
  menuPosition.value = { position: 'fixed', left: `${left}px`, top: `${top}px`, width: `${width}px`, right: 'auto', marginTop: '0' }
}

watch(open, async (isOpen) => {
  if (!isOpen) {
    menuPosition.value = {}
    return
  }
  await nextTick()
  updateMenuPosition()
})

function hideMenu(): void {
  open.value = false
}

function closeMenu(): void {
  hideMenu()
  void nextTick(() => root.value?.querySelector('button')?.focus({ preventScroll: true }))
}

function closeAndEmit(action: 'cancel' | 'markVisit' | 'clearVisit'): void {
  open.value = false
  if (action === 'cancel') emit('cancelMeeting')
  if (action === 'markVisit') emit('markCircuitOverseerVisit')
  if (action === 'clearVisit') emit('clearCircuitOverseerVisit')
}

function handleOutsidePointer(event: PointerEvent): void {
  if (open.value && !root.value?.contains(event.target as Node)) open.value = false
}

onMounted(() => {
  document.addEventListener('pointerdown', handleOutsidePointer)
  window.addEventListener('scroll', updateMenuPosition, { passive: true })
  window.addEventListener('resize', updateMenuPosition)
})
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', handleOutsidePointer)
  window.removeEventListener('scroll', updateMenuPosition)
  window.removeEventListener('resize', updateMenuPosition)
})
</script>

<template>
  <div ref="root" class="dont-print relative shrink-0" @keydown.esc.stop="closeMenu">
    <button
      type="button"
      class="flex size-7 max-sm:size-11 items-center justify-center rounded text-xl leading-none text-gray-500 hover:bg-gray-100 hover:text-gray-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
      aria-haspopup="menu"
      :aria-expanded="open"
      :aria-label="`Opciones especiales para ${weekDate}`"
      @click="open = !open"
    >
      <span aria-hidden="true">⋯</span>
    </button>

    <div
      v-if="open"
      ref="menu"
      role="menu"
      :style="menuPosition"
      class="absolute right-0 top-full z-20 mt-1 w-64 max-w-[calc(100dvw-2rem)] sm:right-auto sm:left-0 overflow-hidden rounded-lg border border-gray-200 bg-white py-1 text-sm font-normal shadow-lg"
    >
      <template v-if="!exception">
        <button
          type="button"
          role="menuitem"
          class="block w-full px-4 py-2 max-sm:min-h-11 text-left text-red-700 hover:bg-red-50 focus:bg-red-50 focus:outline-none"
          @click="closeAndEmit('cancel')"
        >
          Cancelar reunión
        </button>
        <button
          type="button"
          role="menuitem"
          class="block w-full px-4 py-2 max-sm:min-h-11 text-left text-gray-800 hover:bg-gray-100 focus:bg-gray-100 focus:outline-none"
          @click="closeAndEmit('markVisit')"
        >
          Marcar visita del superintendente
        </button>
      </template>
      <button
        v-else-if="isVisit"
        type="button"
        role="menuitem"
        class="block w-full px-4 py-2 max-sm:min-h-11 text-left text-gray-800 hover:bg-gray-100 focus:bg-gray-100 focus:outline-none"
        @click="closeAndEmit('clearVisit')"
      >
        Quitar visita del superintendente
      </button>
    </div>
  </div>
</template>
