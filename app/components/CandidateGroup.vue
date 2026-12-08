<script setup lang="ts">
import type { AssignmentHistoryRecord } from '~/utils/participants'
import type { ParticipantRecommendation } from '~/utils/participantRecommendations'

interface Props {
  candidates: ParticipantRecommendation[]
  label: string
  tone: 'blue' | 'pink'
  emptyHistoryLabel: string
  showWeekPreview?: boolean
  hideMobileHeading?: boolean
}

const props = defineProps<Props>()
const emit = defineEmits<{
  select: [participantId: string]
  preview: [assignment: AssignmentHistoryRecord, participantId: string, trigger: HTMLButtonElement]
}>()

function historyLabel(candidate: ParticipantRecommendation): string {
  return candidate.lastAssignmentDate
    ? `Última participación: ${candidate.lastAssignmentDate}`
    : props.emptyHistoryLabel
}
</script>

<template>
  <section class="min-w-0 [overflow-wrap:anywhere]">
    <h3
      class="mb-3 border-b pb-2 font-bold"
      :class="[tone === 'blue' ? 'border-blue-200 text-blue-800' : 'border-pink-200 text-pink-800', { 'max-sm:hidden': hideMobileHeading }]"
    >
      {{ label }}
    </h3>
    <p v-if="candidates.length === 0" class="rounded-lg bg-gray-50 px-3 py-5 text-center text-sm text-gray-500">
      No hay estudiantes disponibles
    </p>
    <div v-else class="space-y-2">
      <div
        v-for="(candidate, index) in candidates"
        :key="candidate.participant.id"
        class="relative min-w-0 w-full rounded-xl border p-4 text-left transition hover:border-amber-400 hover:bg-amber-50 focus:outline-none focus:ring-2 focus:ring-amber-500"
        :class="index === 0 && !candidate.intervalWeeksRemaining && !candidate.selectionWarnings?.length ? 'border-amber-400 bg-amber-50' : 'border-gray-200 bg-white'"
        @click="emit('select', candidate.participant.id)"
      >
        <button
          type="button"
          class="candidate-choice block w-full rounded text-left focus:outline-none focus:ring-2 focus:ring-amber-500"
          :aria-label="`Elegir a ${candidate.participant.name}`"
          @click.stop="emit('select', candidate.participant.id)"
        >
          <span class="flex flex-wrap items-center justify-between gap-2 max-sm:flex-col max-sm:items-start">
            <span class="font-semibold text-gray-950">{{ candidate.participant.name }}</span>
            <span v-if="index === 0 && !candidate.intervalWeeksRemaining && !candidate.selectionWarnings?.length" class="rounded-full bg-amber-200 px-2 py-0.5 text-xs font-bold text-amber-900">
              Recomendado
            </span>
          </span>
          <span class="mt-1 block text-sm font-semibold text-amber-800 sm:hidden">Elegir ›</span>
        </button>
        <p class="mt-1 text-sm text-gray-600">
          <AssignmentWeekTooltip
            v-if="showWeekPreview && candidate.lastAssignment"
            :assignment="candidate.lastAssignment"
            :participant-id="candidate.participant.id"
            @choose="emit('select', candidate.participant.id)"
            @preview="(assignment, participantId, trigger) => emit('preview', assignment, participantId, trigger)"
          >
            {{ historyLabel(candidate) }}
          </AssignmentWeekTooltip>
          <template v-else>{{ historyLabel(candidate) }}</template>
        </p>
        <p v-if="candidate.selectionWarnings?.length || (candidate.selectionWarnings === undefined && candidate.assignedThisWeek)" class="mt-1 text-xs text-gray-500">
          {{ candidate.selectionWarnings?.join(' ') || 'Ya tiene una asignación esta semana' }}
        </p>
        <p v-if="candidate.intervalWeeksRemaining" class="mt-1 text-xs text-gray-500">
          Intervalo personal: faltan {{ candidate.intervalWeeksRemaining }} semana(s) para volver a recomendarlo.
        </p>
      </div>
    </div>
  </section>
</template>
