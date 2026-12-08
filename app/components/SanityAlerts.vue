<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import type { SanityFinding, SanityRule } from '~/utils/sanity'
import { SANITY_RULE_LABELS } from '~/utils/sanity'
import type { ProgramSlot } from '~/utils/programSlots'
import { getSanityActions } from '~/utils/sanityActions'
import { assignmentControlId } from '~/utils/programProgress'

const props = defineProps<{
  findings: SanityFinding[]
  slots: ProgramSlot[]
}>()

const emit = defineEmits<{
  'highlight-assignments': [slotKeys: string[]]
}>()
const expanded = ref(false)
const detailsId = useId()
const { getParticipantName, participants } = useParticipants()
const actionsByFinding = computed(() => new Map(props.findings.map(finding => [
  finding.id,
  getSanityActions(finding, props.slots, participants.value),
])))

const groups = computed(() => {
  const grouped = new Map<SanityRule, SanityFinding[]>()
  props.findings.forEach((finding) => {
    const group = grouped.get(finding.rule) ?? []
    group.push(finding)
    grouped.set(finding.rule, group)
  })
  return [...grouped.entries()]
})

function participantNames(finding: SanityFinding): string {
  return finding.participantIds.map(getParticipantName).join(' y ')
}

function unique(values: string[]): string {
  return [...new Set(values)].join('; ')
}
</script>

<template>
  <section v-if="findings.length" class="sanity-alerts max-sm:[overflow-wrap:anywhere] dont-print mx-4 mb-5 rounded-lg border border-amber-300 bg-amber-50 p-4" :class="{ 'is-expanded': expanded }">
    <div class="sanity-heading mb-3 flex items-start gap-3">
      <span aria-hidden="true" class="text-xl">ⓘ</span>
      <div class="min-w-0 flex-1">
        <h2 class="font-bold text-amber-950">
          <span class="hidden sm:inline">Revisiones sugeridas ({{ findings.length }})</span>
          <button type="button" class="flex min-h-11 w-full items-center justify-between gap-2 text-left focus-visible:outline-2 focus-visible:outline-amber-800 sm:hidden" :aria-expanded="expanded" :aria-controls="`${detailsId}-description ${detailsId}-groups`" @click="expanded = !expanded">
            <span>Revisiones sugeridas ({{ findings.length }})</span>
            <span aria-hidden="true">{{ expanded ? '▴' : '▾' }}</span>
          </button>
        </h2>
        <p :id="`${detailsId}-description`" class="sanity-details text-sm text-amber-900">
          Son avisos informativos. No impiden guardar ni modifican el programa.
        </p>
      </div>
    </div>

    <div :id="`${detailsId}-groups`" class="sanity-details space-y-4">
      <div v-for="[rule, ruleFindings] in groups" :key="rule">
        <h3 class="mb-1 font-semibold text-amber-950">{{ SANITY_RULE_LABELS[rule] }}</h3>
        <ul class="list-disc space-y-1 pl-5 text-sm text-amber-950">
          <li v-for="finding in ruleFindings" :key="finding.id">
            <strong>{{ participantNames(finding) }}:</strong> {{ finding.reason }}
            <span v-if="finding.weeks.length"> Semanas: {{ unique(finding.weeks) }}.</span>
            <span v-if="finding.assignments.length"> Partes: {{ unique(finding.assignments) }}.</span>
            <a
              v-if="actionsByFinding.get(finding.id)?.length"
              :href="`#${assignmentControlId(actionsByFinding.get(finding.id)![0]!.key)}`"
              class="mt-1 mb-2 block w-fit rounded font-semibold underline underline-offset-2 hover:text-blue-800 focus-visible:outline-2 focus-visible:outline-amber-800"
              @click.prevent="emit('highlight-assignments', actionsByFinding.get(finding.id)!.map(action => action.key))"
            >
              {{ finding.rule === 'lowFrequency' ? 'Ver partes compatibles' : 'Revisar asignaciones' }}
              ({{ actionsByFinding.get(finding.id)!.length }})
            </a>
          </li>
        </ul>
      </div>
    </div>
  </section>
</template>
