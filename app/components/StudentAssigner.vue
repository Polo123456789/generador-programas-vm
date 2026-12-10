<script setup lang="ts">
import { computed, nextTick, ref, shallowRef, watch } from 'vue'
import type { AssignmentHistoryRecord, ParticipantRole } from '~/utils/participants'
import type { ParticipantRecommendation, PartnerRankingPriority } from '~/utils/participantRecommendations'
import { rankParticipants, rankPartners } from '~/utils/participantRecommendations'
import { getSchoolHistoryWeekRecords } from '~/utils/historyPreview'
import { usePageScrollLock } from '~/composables/usePageScrollLock'
import { assignmentControlId } from '~/utils/programProgress'

interface Props {
  modelValue: string | null
  companionValue?: string | null
  needsCompanion?: boolean
  canChooseStudentCount?: boolean
  role: ParticipantRole
  weekDate: string
  programId: string
  calendarOrder: number
  chronologicalOrder: number
  slotKey: string
  assignmentTitle: string
  accessibleName: string
}

const props = withDefaults(defineProps<Props>(), {
  companionValue: null,
  needsCompanion: false,
  canChooseStudentCount: false,
})
const emit = defineEmits<{
  'update:modelValue': [value: string | null]
  'update:companionValue': [value: string | null]
  'update:needsCompanion': [value: boolean]
}>()

const { program } = usePersistentProgram()
const { assignmentHistory, getParticipantName, participants } = useParticipants()
const phase = ref<'primary' | 'companion' | null>(null)
const selectedPrimaryId = ref<string | null>(null)
const selectedNeedsCompanion = ref(false)
const partnerRankingPriority = ref<PartnerRankingPriority>('timeTogether')
const dialog = ref<HTMLElement | null>(null)
const triggerButton = ref<HTMLButtonElement | null>(null)
const selectedGroup = ref<'M' | 'F'>('F')
interface HistoryPreview {
  assignment: AssignmentHistoryRecord
  participantId: string
  trigger: HTMLButtonElement
}
const historyPreview = shallowRef<HistoryPreview | null>(null)
const candidateList = ref<HTMLElement | null>(null)
const historyBack = ref<HTMLButtonElement | null>(null)
let candidateScrollTop = 0
const historyWeek = computed(() => historyPreview.value
  ? getSchoolHistoryWeekRecords(assignmentHistory.value, historyPreview.value.assignment)
  : [])

async function openHistory(assignment: AssignmentHistoryRecord, participantId: string, trigger: HTMLButtonElement): Promise<void> {
  candidateScrollTop = candidateList.value?.scrollTop ?? 0
  historyPreview.value = { assignment, participantId, trigger }
  await nextTick()
  historyBack.value?.focus()
}

async function returnToCandidates(): Promise<void> {
  const trigger = historyPreview.value?.trigger
  historyPreview.value = null
  await nextTick()
  if (candidateList.value) candidateList.value.scrollTop = candidateScrollTop
  trigger?.focus({ preventScroll: true })
}

function handleEscape(): void {
  if (historyPreview.value) void returnToCandidates()
  else close()
}

function historyParticipantNames(assignment: AssignmentHistoryRecord): string {
  return assignment.participantIds.map(getParticipantName).join(' / ')
}

const candidates = computed(() => rankParticipants({
  participants: participants.value,
  history: assignmentHistory.value,
  role: props.role,
  targetWeekDate: props.weekDate,
  targetProgramId: props.programId,
  targetCalendarOrder: props.calendarOrder,
  targetChronologicalOrder: props.chronologicalOrder,
  targetSlotKey: props.slotKey,
  warningContext: program.value?.id === props.programId ? {
    program: program.value, slotKey: props.slotKey, needsCompanion: selectedNeedsCompanion.value,
  } : undefined,
}))
const maleCandidates = computed(() => candidates.value.filter(candidate => candidate.participant.gender === 'M'))
const femaleCandidates = computed(() => candidates.value.filter(candidate => candidate.participant.gender === 'F'))
const primaryCandidates = computed(() => (
  props.role === 'school' && !selectedNeedsCompanion.value
    ? maleCandidates.value
    : candidates.value
))
const companions = computed(() => selectedPrimaryId.value
  ? rankPartners({
      participants: participants.value,
      history: assignmentHistory.value,
      primaryId: selectedPrimaryId.value,
      role: props.role,
      targetWeekDate: props.weekDate,
      targetProgramId: props.programId,
      targetCalendarOrder: props.calendarOrder,
      targetChronologicalOrder: props.chronologicalOrder,
      targetSlotKey: props.slotKey,
      warningContext: program.value?.id === props.programId ? {
        program: program.value, slotKey: props.slotKey, needsCompanion: selectedNeedsCompanion.value,
        primaryId: selectedPrimaryId.value,
      } : undefined,
    }, partnerRankingPriority.value)
  : [])
const hasAssignment = computed(() => Boolean(props.modelValue || props.companionValue))
const modalTitle = computed(() => {
  if (phase.value === 'companion') {
    return `Elige al estudiante que acompañará a ${getParticipantName(selectedPrimaryId.value)}`
  }
  if (selectedNeedsCompanion.value) return 'Elige al conductor'
  if (props.role === 'president') return 'Elige al presidente'
  if (props.role === 'bookConductor') return 'Elige al conductor'
  if (props.role === 'bookReader') return 'Elige al lector'
  if (props.role === 'reading' || props.role === 'school') return 'Elige al estudiante'
  return 'Elige al participante'
})

usePageScrollLock(() => Boolean(phase.value))

watch(phase, async (currentPhase) => {
  if (!currentPhase) return
  await nextTick()
  dialog.value?.focus()
})

function open(): void {
  selectedPrimaryId.value = props.modelValue
  selectedNeedsCompanion.value = props.needsCompanion
  partnerRankingPriority.value = 'timeTogether'
  selectedGroup.value = 'F'
  phase.value = 'primary'
}

function switchGroup(group: 'M' | 'F'): void {
  selectedGroup.value = group === 'M' ? 'F' : 'M'
  void nextTick(() => document.getElementById(`${assignmentControlId(props.slotKey)}-tab-${selectedGroup.value}`)?.focus())
}

function close(): void {
  historyPreview.value = null
  phase.value = null
  selectedPrimaryId.value = null
  void nextTick(() => triggerButton.value?.focus())
}

function selectPrimary(participantId: string): void {
  if (selectedNeedsCompanion.value) {
    selectedPrimaryId.value = participantId
    phase.value = 'companion'
    return
  }

  emit('update:modelValue', participantId)
  if (props.canChooseStudentCount) emit('update:needsCompanion', false)
  close()
}

function selectCompanion(participantId: string): void {
  if (!selectedPrimaryId.value) return
  emit('update:modelValue', selectedPrimaryId.value)
  emit('update:companionValue', participantId)
  if (props.canChooseStudentCount) emit('update:needsCompanion', true)
  close()
}

function clearAssignment(): void {
  emit('update:modelValue', null)
  if (props.needsCompanion) emit('update:companionValue', null)
  close()
}

function primaryLabel(): string {
  return getParticipantName(props.modelValue)
}

function companionLabel(): string {
  return getParticipantName(props.companionValue)
}

function assignmentHistoryLabel(candidate: ParticipantRecommendation): string {
  return candidate.lastAssignmentDate
    ? `Última participación: ${candidate.lastAssignmentDate}`
    : 'Nunca ha participado en este cargo'
}

function togetherHistoryLabel(candidate: ParticipantRecommendation): string {
  return candidate.lastTimeTogether
    ? `Última vez juntos: ${candidate.lastTimeTogether}`
    : 'Nunca han participado juntos'
}

function triggerAccessibleName(): string {
  return `${hasAssignment.value ? 'Cambiar' : 'Elegir'}: ${props.accessibleName}`
}

function trapFocus(event: KeyboardEvent): void {
  if (!dialog.value) return
  const focusable = [...dialog.value.querySelectorAll<HTMLElement>(
    'button:not([disabled]), [href], input:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
  )].filter(element => element.getClientRects().length > 0)
  if (focusable.length === 0) {
    event.preventDefault()
    dialog.value.focus()
    return
  }

  const first = focusable[0]!
  const last = focusable[focusable.length - 1]!
  if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog.value)) {
    event.preventDefault()
    last.focus()
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault()
    first.focus()
  }
}
</script>

<template>
  <div class="assignment-control dont-print flex min-w-0 items-center gap-2">
    <div
      class="assignment-display min-w-0 flex-1 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm"
    >
      <template v-if="needsCompanion">
        <span class="font-medium">{{ primaryLabel() }}</span>
        <span class="px-1 text-gray-400" aria-hidden="true">/</span>
        <span class="font-medium">{{ companionLabel() }}</span>
      </template>
      <span v-else class="block truncate font-medium" :title="primaryLabel()">
        <template v-if="primaryLabel()">{{ primaryLabel() }}</template>
        <template v-else>&nbsp;</template>
      </span>
    </div>
    <button
      :id="assignmentControlId(slotKey)"
      ref="triggerButton"
      type="button"
      :aria-label="triggerAccessibleName()"
      class="shrink-0 rounded-md bg-amber-600 px-3 py-1.5 text-sm font-semibold text-white transition hover:bg-amber-700 focus:outline-none focus:ring-2 focus:ring-amber-500 focus:ring-offset-2 max-sm:border max-sm:border-gray-300 max-sm:bg-white max-sm:text-inherit max-sm:hover:bg-gray-50 max-sm:focus:ring-gray-400"
      @click="open"
    >
      <span class="assignment-mobile-names">
        <span v-if="role === 'bookConductor' || role === 'bookReader'" class="block text-xs">{{ role === 'bookConductor' ? 'Conductor' : 'Lector' }}</span>
        <span class="block">{{ primaryLabel() || 'Sin asignar' }}</span>
        <span v-if="needsCompanion" class="block">{{ companionLabel() || 'Sin asignar' }}</span>
      </span>
      <span class="assignment-action">{{ hasAssignment ? 'Cambiar' : 'Elegir' }}<span class="assignment-mobile-arrow" aria-hidden="true"> ›</span></span>
    </button>
  </div>

  <span class="only-print">
    {{ primaryLabel() }}<template v-if="needsCompanion"> / {{ companionLabel() }}</template>
  </span>

  <Teleport to="body">
    <div
      v-if="phase"
      class="dont-print fixed top-0 left-0 z-50 flex h-dvh w-dvw items-center justify-center bg-black/60 sm:p-6"
      @click.self="close"
      @keydown.esc.stop.prevent="handleEscape"
    >
      <section
        ref="dialog"
        role="dialog"
        aria-modal="true"
        :aria-labelledby="historyPreview ? 'student-history-title' : 'student-assigner-title'"
        tabindex="-1"
        class="flex h-full min-w-0 w-full max-w-4xl flex-col overflow-hidden bg-white sm:h-auto sm:max-h-[90dvh] sm:rounded-2xl sm:shadow-2xl"
        @keydown.tab="trapFocus"
      >
        <header v-show="!historyPreview" class="max-h-[45dvh] shrink-0 overflow-y-auto border-b border-gray-200 px-4 py-4 pt-[max(1rem,env(safe-area-inset-top))] sm:px-6">
          <div class="flex items-start justify-between gap-4">
            <div class="min-w-0 flex-1 [overflow-wrap:anywhere]">
              <p class="text-sm font-semibold text-amber-700">{{ assignmentTitle }} · {{ weekDate }}</p>
              <h2 id="student-assigner-title" class="mt-1 text-xl font-bold text-gray-950"><span class="sm:hidden">{{ phase === 'companion' ? 'Elige al acompañante' : modalTitle }}</span><span class="hidden sm:inline">{{ modalTitle }}</span></h2>
              <p v-if="phase === 'companion'" class="mt-1 text-sm font-medium text-gray-800 sm:hidden">Para {{ getParticipantName(selectedPrimaryId) }}</p>
              <p class="mt-1 hidden text-sm text-gray-600 sm:block">
                <template v-if="phase === 'companion'">
                  <template v-if="partnerRankingPriority === 'timeTogether'">
                    Primero aparecen quienes llevan más tiempo sin participar con esta persona; luego, quienes tienen la asignación más antigua.
                  </template>
                  <template v-else>
                    Primero aparecen quienes tienen la asignación más antigua; luego, quienes llevan más tiempo sin participar con esta persona.
                  </template>
                </template>
                <template v-else>
                  Primero aparecen quienes llevan más tiempo sin participar en este cargo.
                </template>
              </p>
              <p class="mt-1 text-sm text-gray-600 sm:hidden">
                {{ phase === 'companion'
                  ? partnerRankingPriority === 'timeTogether' ? 'Ordenados por tiempo sin participar juntos.' : 'Ordenados por asignación más antigua.'
                  : 'Ordenados por tiempo sin participar.' }}
              </p>
              <fieldset v-if="phase === 'companion'" class="mt-3">
                <legend class="sr-only">Criterio principal para ordenar estudiantes</legend>
                <div
                  class="inline-flex max-w-full flex-wrap rounded-lg border border-gray-300 bg-gray-100 p-1 max-sm:grid max-sm:w-full max-sm:grid-cols-2"
                  role="group"
                  aria-label="Ordenar primero por"
                >
                  <button
                    type="button"
                    :aria-pressed="partnerRankingPriority === 'timeTogether'"
                    aria-label="Tiempo sin participar juntos"
                    class="rounded-md px-3 py-1.5 text-sm font-semibold transition focus:outline-none focus:ring-2 focus:ring-amber-500"
                    :class="partnerRankingPriority === 'timeTogether' ? 'bg-white text-amber-800 shadow-sm' : 'text-gray-600 hover:text-gray-950'"
                    @click="partnerRankingPriority = 'timeTogether'"
                  >
                    <span class="sm:hidden">Tiempo juntos</span><span class="hidden sm:inline">Tiempo sin participar juntos</span>
                  </button>
                  <button
                    type="button"
                    :aria-pressed="partnerRankingPriority === 'assignment'"
                    aria-label="Asignación más antigua"
                    class="rounded-md px-3 py-1.5 text-sm font-semibold transition focus:outline-none focus:ring-2 focus:ring-amber-500"
                    :class="partnerRankingPriority === 'assignment' ? 'bg-white text-amber-800 shadow-sm' : 'text-gray-600 hover:text-gray-950'"
                    @click="partnerRankingPriority = 'assignment'"
                  >
                    <span class="sm:hidden">Última asignación</span><span class="hidden sm:inline">Asignación más antigua</span>
                  </button>
                </div>
              </fieldset>
            </div>
            <button
              type="button"
              aria-label="Cerrar selector"
              class="min-h-11 min-w-11 shrink-0 rounded-full p-2 text-xl leading-none text-gray-500 hover:bg-gray-100 hover:text-gray-900"
              @click="close"
            >
              ×
            </button>
          </div>
        </header>

        <template v-if="historyPreview">
          <header class="max-h-[50dvh] shrink-0 overflow-y-auto border-b border-gray-200 px-4 py-4 pt-[max(1rem,env(safe-area-inset-top))] sm:px-6">
            <div class="flex items-start justify-between gap-3">
              <button ref="historyBack" type="button" class="min-h-11 rounded-md border border-gray-300 px-3 py-2 text-left text-sm font-semibold text-gray-800 hover:bg-gray-50" @click="returnToCandidates">‹ Volver a candidatos</button>
              <button type="button" aria-label="Cerrar selector" class="min-h-11 min-w-11 shrink-0 rounded-full p-2 text-xl leading-none text-gray-500 hover:bg-gray-100" @click="close">×</button>
            </div>
            <p class="mt-3 text-sm text-gray-600 [overflow-wrap:anywhere]">Historial de {{ getParticipantName(historyPreview.participantId) }}</p>
            <h2 id="student-history-title" class="mt-1 text-xl font-bold text-gray-950 [overflow-wrap:anywhere]">{{ historyPreview.assignment.weekDate }}</h2>
            <p class="mt-1 text-xs font-semibold uppercase text-amber-700">Seamos Mejores Maestros</p>
          </header>
          <ul class="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-3 [overflow-wrap:anywhere] sm:flex-initial sm:px-4">
            <li v-for="assignment in historyWeek" :key="assignment.id" class="rounded-lg px-3 py-3" :class="assignment.participantIds.includes(historyPreview.participantId) ? 'bg-amber-50' : ''">
              <p class="text-sm font-semibold text-gray-900">{{ assignment.assignmentTitle }}</p>
              <p class="mt-1 text-sm text-gray-600">{{ historyParticipantNames(assignment) }}</p>
            </li>
          </ul>
        </template>

        <div v-show="!historyPreview" ref="candidateList" class="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:flex-initial sm:px-6 sm:py-5">
          <template v-if="phase === 'primary'">
            <fieldset v-if="canChooseStudentCount" class="mx-auto mb-5 max-w-xl rounded-xl border border-amber-200 bg-amber-50 p-4 max-sm:mb-3 max-sm:border-0 max-sm:bg-transparent max-sm:p-0">
              <legend class="sr-only px-1 text-sm font-bold text-gray-950 sm:not-sr-only">¿Cuántos estudiantes participan?</legend>
              <div class="mt-1 grid grid-cols-2 gap-2" role="group" aria-label="Cantidad de estudiantes">
                <button
                  type="button"
                  :aria-pressed="!selectedNeedsCompanion"
                  class="rounded-lg border px-3 py-2 text-sm font-semibold transition focus:outline-none focus:ring-2 focus:ring-amber-500 max-sm:min-h-11"
                  :class="!selectedNeedsCompanion ? 'border-amber-600 bg-amber-600 text-white' : 'border-gray-300 bg-white text-gray-800 hover:bg-gray-50'"
                  @click="selectedNeedsCompanion = false"
                >
                  1 estudiante
                </button>
                <button
                  type="button"
                  :aria-pressed="selectedNeedsCompanion"
                  class="rounded-lg border px-3 py-2 text-sm font-semibold transition focus:outline-none focus:ring-2 focus:ring-amber-500 max-sm:min-h-11"
                  :class="selectedNeedsCompanion ? 'border-amber-600 bg-amber-600 text-white' : 'border-gray-300 bg-white text-gray-800 hover:bg-gray-50'"
                  @click="selectedNeedsCompanion = true"
                >
                  2 estudiantes
                </button>
              </div>
              <p class="mt-2 hidden text-xs text-gray-600 sm:block">
                La opción inicial se detecta automáticamente al cargar el programa.
              </p>
            </fieldset>

            <p v-if="primaryCandidates.length === 0" class="py-10 text-center text-gray-500">
              No hay participantes disponibles. Revisa el padrón y sus aptitudes.
            </p>

            <div
              v-else-if="role === 'school' && selectedNeedsCompanion"
              class="candidate-groups grid grid-cols-1 gap-4 sm:grid-cols-2"
            >
              <div class="col-span-full grid grid-cols-2 gap-2 sm:hidden" role="tablist" aria-label="Grupo de estudiantes">
                <button
                  v-for="group in (['M', 'F'] as const)"
                  :id="`${assignmentControlId(slotKey)}-tab-${group}`"
                  :key="group"
                  type="button"
                  role="tab"
                  :aria-selected="selectedGroup === group"
                  :aria-controls="`${assignmentControlId(slotKey)}-group-${group}`"
                  :tabindex="selectedGroup === group ? 0 : -1"
                  class="min-h-11 rounded-lg border px-3 py-2 font-semibold focus-visible:outline-2 focus-visible:outline-amber-600"
                  :class="selectedGroup === group ? 'border-amber-600 bg-amber-50 text-amber-900' : 'border-gray-300 text-gray-700'"
                  @click="selectedGroup = group"
                  @keydown.right.prevent="switchGroup(group)"
                  @keydown.left.prevent="switchGroup(group)"
                >{{ group === 'M' ? 'Hombres' : 'Mujeres' }}</button>
              </div>
              <CandidateGroup
                :id="`${assignmentControlId(slotKey)}-group-M`"
                role="tabpanel"
                :aria-labelledby="`${assignmentControlId(slotKey)}-tab-M`"
                :class="{ 'mobile-group-hidden': selectedGroup !== 'M' }"
                :candidates="maleCandidates"
                hide-mobile-heading
                label="Hombres"
                tone="blue"
                empty-history-label="Nunca ha participado en esta parte"
                show-week-preview
                @select="selectPrimary"
                @preview="openHistory"
              />
              <CandidateGroup
                :id="`${assignmentControlId(slotKey)}-group-F`"
                role="tabpanel"
                :aria-labelledby="`${assignmentControlId(slotKey)}-tab-F`"
                :class="{ 'mobile-group-hidden': selectedGroup !== 'F' }"
                :candidates="femaleCandidates"
                hide-mobile-heading
                label="Mujeres"
                tone="pink"
                empty-history-label="Nunca ha participado en esta parte"
                show-week-preview
                @select="selectPrimary"
                @preview="openHistory"
              />
            </div>

            <div v-else class="mx-auto max-w-xl">
              <CandidateGroup
                :candidates="primaryCandidates"
                :label="role === 'school' ? 'Estudiantes disponibles' : 'Participantes disponibles'"
                tone="blue"
                :empty-history-label="role === 'school' ? 'Nunca ha participado en esta parte' : 'Nunca ha participado en este cargo'"
                :show-week-preview="role === 'school'"
                @select="selectPrimary"
                @preview="openHistory"
              />
            </div>
          </template>

          <div v-else class="mx-auto max-w-xl">
            <p v-if="companions.length === 0" class="py-10 text-center text-gray-500">
              No hay estudiantes disponibles del mismo género.
            </p>
            <div v-else class="space-y-2">
              <div
                v-for="(candidate, index) in companions"
                :key="candidate.participant.id"
                class="relative min-w-0 w-full rounded-xl border p-4 text-left transition [overflow-wrap:anywhere] hover:border-amber-400 hover:bg-amber-50 focus:outline-none focus:ring-2 focus:ring-amber-500"
                :class="index === 0 && !candidate.intervalWeeksRemaining && !candidate.selectionWarnings?.length ? 'border-amber-400 bg-amber-50' : 'border-gray-200 bg-white'"
                @click="selectCompanion(candidate.participant.id)"
              >
                <button
                  type="button"
                  class="candidate-choice block w-full rounded text-left focus:outline-none focus:ring-2 focus:ring-amber-500"
                  :aria-label="`Elegir a ${candidate.participant.name}`"
                  @click.stop="selectCompanion(candidate.participant.id)"
                >
                  <span class="flex flex-wrap items-center justify-between gap-2 max-sm:flex-col max-sm:items-start">
                    <span class="font-semibold text-gray-950">{{ candidate.participant.name }}</span>
                    <span v-if="index === 0 && !candidate.intervalWeeksRemaining && !candidate.selectionWarnings?.length" class="rounded-full bg-amber-200 px-2 py-0.5 text-xs font-bold text-amber-900">
                      Recomendado
                    </span>
                  </span>
                  <span class="mt-1 block text-sm font-semibold text-amber-800 sm:hidden">Elegir ›</span>
                </button>
                <p class="mt-1 text-sm font-medium text-gray-700">{{ togetherHistoryLabel(candidate) }}</p>
                <p class="mt-0.5 text-xs text-gray-500">
                  <AssignmentWeekTooltip
                    v-if="role === 'school' && candidate.lastAssignment"
                    :assignment="candidate.lastAssignment"
                    :participant-id="candidate.participant.id"
                    @choose="selectCompanion(candidate.participant.id)"
                    @preview="openHistory"
                  >
                    {{ assignmentHistoryLabel(candidate) }}
                  </AssignmentWeekTooltip>
                  <template v-else>{{ assignmentHistoryLabel(candidate) }}</template>
                </p>
                <p v-if="candidate.selectionWarnings?.length || (candidate.selectionWarnings === undefined && candidate.assignedThisWeek)" class="mt-1 text-xs text-gray-500">
                  {{ candidate.selectionWarnings?.join(' ') || 'Ya tiene una asignación esta semana' }}
                </p>
                <p v-if="candidate.intervalWeeksRemaining" class="mt-1 text-xs text-gray-500">
                  Intervalo personal: faltan {{ candidate.intervalWeeksRemaining }} semana(s) para volver a recomendarlo.
                </p>
              </div>
            </div>
          </div>
        </div>

        <footer v-show="!historyPreview" class="grid shrink-0 grid-cols-2 gap-2 border-t border-gray-200 bg-gray-50 px-4 py-3 pb-[max(.75rem,env(safe-area-inset-bottom))] sm:flex sm:flex-wrap sm:items-center sm:justify-between sm:gap-3 sm:px-6 sm:py-4" :class="{ 'max-sm:grid-cols-3': hasAssignment && phase === 'companion' }">
          <button
            v-if="hasAssignment"
            type="button"
            class="text-sm font-semibold text-red-700 hover:text-red-900 max-sm:min-h-11 max-sm:min-w-0 max-sm:rounded-md max-sm:border max-sm:border-gray-300 max-sm:bg-white max-sm:px-2 max-sm:py-2"
            @click="clearAssignment"
          >
            Quitar asignación
          </button>
          <span v-else class="max-sm:hidden" />
          <div class="contents sm:flex sm:gap-2">
            <button
              v-if="phase === 'companion'"
              type="button"
              class="rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-800 hover:bg-gray-100 max-sm:min-h-11 max-sm:min-w-0 max-sm:px-3"
              @click="phase = 'primary'"
            >
              Volver
            </button>
            <button
              type="button"
              class="rounded-md bg-gray-900 px-4 py-2 text-sm font-semibold text-white hover:bg-gray-700 max-sm:min-h-11 max-sm:min-w-0 max-sm:px-3"
              :class="{ 'max-sm:col-span-2': !hasAssignment && phase === 'primary' }"
              @click="close"
            >
              Cancelar
            </button>
          </div>
        </footer>
      </section>
    </div>
  </Teleport>
</template>
