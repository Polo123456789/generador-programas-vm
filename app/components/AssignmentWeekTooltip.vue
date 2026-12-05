<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useId } from 'vue'
import type { AssignmentHistoryRecord } from '~/utils/participants'
import { getSchoolHistoryWeekRecords } from '~/utils/historyPreview'

interface Props {
  assignment: AssignmentHistoryRecord
  participantId: string
}

const props = defineProps<Props>()
const emit = defineEmits<{ choose: [] }>()
const sheet = ref<HTMLDialogElement | null>(null)
const sheetTrigger = ref<HTMLButtonElement | null>(null)
const sheetOpen = ref(false)
const titleId = useId()
const { assignmentHistory, getParticipantName } = useParticipants()
const trigger = ref<HTMLElement | null>(null)
const isOpen = ref(false)
const tooltipPosition = ref<Record<string, string>>({})
let openTimer: ReturnType<typeof setTimeout> | null = null
let closeTimer: ReturnType<typeof setTimeout> | null = null

const weekAssignments = computed(() => (
  getSchoolHistoryWeekRecords(assignmentHistory.value, props.assignment)
))

function participantNames(assignment: AssignmentHistoryRecord): string {
  return assignment.participantIds
    .map(participantId => getParticipantName(participantId))
    .join(' / ')
}

async function openSheet(): Promise<void> {
  cancelOpen()
  cancelClose()
  isOpen.value = false
  sheetOpen.value = true
  await nextTick()
  sheet.value?.showModal()
}

function closeSheet(): void {
  sheet.value?.close()
  sheetOpen.value = false
  void nextTick(() => sheetTrigger.value?.focus())
}

function chooseOnDesktop(): void {
  if (!window.matchMedia('(max-width: 639px)').matches) emit('choose')
}

function scheduleOpen(): void {
  if (window.matchMedia('(max-width: 639px)').matches) return
  cancelClose()
  if (isOpen.value || openTimer) return
  openTimer = setTimeout(() => {
    openTimer = null
    isOpen.value = true
    void nextTick(updatePosition)
  }, 600)
}

function scheduleClose(): void {
  cancelOpen()
  if (!isOpen.value || closeTimer) return
  closeTimer = setTimeout(() => {
    closeTimer = null
    isOpen.value = false
  }, 140)
}

function cancelOpen(): void {
  if (!openTimer) return
  clearTimeout(openTimer)
  openTimer = null
}

function cancelClose(): void {
  if (!closeTimer) return
  clearTimeout(closeTimer)
  closeTimer = null
}

function updatePosition(): void {
  if (!trigger.value || !import.meta.client) return

  const rect = trigger.value.getBoundingClientRect()
  const width = 352
  const margin = 12
  const gap = 8
  const availableBelow = window.innerHeight - rect.bottom - gap - margin
  const availableAbove = rect.top - gap - margin
  const placeBelow = availableBelow >= 240 || availableBelow >= availableAbove
  const availableHeight = Math.max(144, Math.min(384, placeBelow ? availableBelow : availableAbove))
  const left = Math.min(
    Math.max(rect.left, margin),
    Math.max(margin, window.innerWidth - width - margin),
  )

  tooltipPosition.value = {
    left: `${left}px`,
    top: `${placeBelow ? rect.bottom + gap : rect.top - gap}px`,
    maxHeight: `${availableHeight}px`,
    transform: placeBelow ? 'none' : 'translateY(-100%)',
  }
}

onBeforeUnmount(() => {
  cancelOpen()
  cancelClose()
})
</script>

<template>
  <span
    ref="trigger"
    class="relative z-10 cursor-help border-b border-dotted border-gray-400 max-sm:border-0"
    @click.stop="chooseOnDesktop"
    @mouseenter="scheduleOpen"
    @mouseleave="scheduleClose"
  >
    <slot />
  </span>
  <button
    ref="sheetTrigger"
    type="button"
    class="relative z-10 mt-2 block min-h-11 rounded-md border border-gray-300 px-3 py-2 text-sm font-semibold text-amber-800 focus-visible:outline-2 focus-visible:outline-amber-600 sm:hidden"
    :aria-label="`Ver semana: ${assignment.weekDate}`"
    aria-haspopup="dialog"
    @click.stop="openSheet"
  >Ver semana</button>

  <Teleport to="body">
    <dialog
      v-if="sheetOpen"
      ref="sheet"
      :aria-labelledby="titleId"
      class="dont-print fixed inset-x-0 bottom-0 top-auto m-0 max-h-[85dvh] w-full max-w-none overflow-y-auto overscroll-contain rounded-t-2xl border-0 bg-white p-0 text-left shadow-2xl backdrop:bg-black/60"
      @cancel.prevent="closeSheet"
      @keydown.tab.prevent="sheet?.querySelector('button')?.focus()"
      @click.self="closeSheet"
    >
      <header class="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-gray-200 bg-gray-50 px-4 py-3">
        <div>
          <p class="text-xs font-semibold uppercase tracking-wide text-amber-700">Seamos Mejores Maestros</p>
          <h2 :id="titleId" class="mt-0.5 text-sm font-bold text-gray-950">{{ assignment.weekDate }}</h2>
        </div>
        <button type="button" autofocus class="min-h-11 shrink-0 rounded-md px-3 py-2 font-semibold text-gray-700 focus-visible:outline-2 focus-visible:outline-amber-600" @click="closeSheet">Cerrar</button>
      </header>
      <ul class="p-2">
        <li v-for="weekAssignment in weekAssignments" :key="weekAssignment.id" class="rounded-lg px-3 py-2" :class="weekAssignment.participantIds.includes(participantId) ? 'bg-amber-50' : ''">
          <p class="text-sm font-semibold text-gray-900">{{ weekAssignment.assignmentTitle }}</p>
          <p class="mt-0.5 text-xs text-gray-600">{{ participantNames(weekAssignment) }}</p>
        </li>
      </ul>
    </dialog>
    <aside
      v-if="isOpen"
      role="tooltip"
      class="dont-print fixed z-[70] flex w-[22rem] max-w-[calc(100vw-1.5rem)] flex-col overflow-hidden rounded-xl border border-gray-200 bg-white text-left shadow-2xl"
      :style="tooltipPosition"
      @mouseenter="cancelClose"
      @mouseleave="scheduleClose"
    >
      <header class="shrink-0 border-b border-gray-200 bg-gray-50 px-4 py-3">
        <p class="text-xs font-semibold uppercase tracking-wide text-amber-700">Seamos Mejores Maestros</p>
        <p class="mt-0.5 text-sm font-bold text-gray-950">{{ assignment.weekDate }}</p>
      </header>
      <ul class="min-h-0 overflow-y-auto p-2">
        <li
          v-for="weekAssignment in weekAssignments"
          :key="weekAssignment.id"
          class="rounded-lg px-3 py-2"
          :class="weekAssignment.participantIds.includes(participantId) ? 'bg-amber-50' : ''"
        >
          <p class="text-sm font-semibold text-gray-900">{{ weekAssignment.assignmentTitle }}</p>
          <p class="mt-0.5 text-xs text-gray-600">{{ participantNames(weekAssignment) }}</p>
        </li>
      </ul>
    </aside>
  </Teleport>
</template>
