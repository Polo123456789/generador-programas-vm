import type { MeetingProgram } from './assignments'
import type { Participant } from './participants'
import { getProgramSlots } from './programSlots'
import { runSanityChecks, SANITY_RULE_LABELS } from './sanity'
import type { SanityFinding } from './sanity'

export interface CandidateWarningContext {
  program: MeetingProgram
  slotKey: string
  needsCompanion: boolean
  primaryId?: string
}

function assignmentKey(key: string): string {
  return key.replace(/(:school:\d+):(conductor|student)$/, '$1')
}

function fingerprint(finding: SanityFinding): string {
  return JSON.stringify([finding.rule, [...finding.participantIds].sort(), [...finding.slotKeys].sort(), finding.reason])
}

// Pure preview: reuse the actual checks on a private copy, never the live program.
export function createCandidateWarningPreview(
  context: CandidateWarningContext,
  participants: Participant[],
): (participantId: string) => string[] {
  const { program, slotKey, needsCompanion, primaryId } = context
  const key = assignmentKey(slotKey)
  const slots = getProgramSlots(program)
  if (!slots.some(slot => assignmentKey(slot.key) === key)) return () => []
  const baseline = runSanityChecks({ program, participants })
  const existing = new Set(baseline.map(fingerprint))

  const [weekIndex, kind, index] = key.split(':')
  return (participantId) => {
    // Copy only the path being edited; checks read the untouched program branches.
    const weeks = [...program.weeks]
    const week = { ...weeks[Number(weekIndex)]! }
    weeks[Number(weekIndex)] = week
    const copy: MeetingProgram = { ...program, weeks }
    if (kind === 'school') {
      week.school = [...week.school]
      const part = { ...week.school[Number(index)]! }
      week.school[Number(index)] = part
      part.conductorId = primaryId ?? participantId
      if (needsCompanion) part.studentId = primaryId ? participantId : null
      else delete part.studentId
    } else if (kind === 'living') week.livingSpeeches = week.livingSpeeches.map((part, i) => i === Number(index) ? { ...part, participantId } : part)
    else if (kind === 'treasures' || kind === 'gems' || kind === 'reading') week[kind] = { ...week[kind], participantId }
    else if (kind === 'president' || kind === 'bookConductor' || kind === 'bookReader' || kind === 'finalPrayer') week[`${kind}Id`] = participantId
    else return []

    const afterSlots = getProgramSlots(copy)
    // Choosing a companion commits the staged conductor too, so include new warnings
    // caused by that conductor in this same assignment, never unrelated people.
    const affected = new Set([participantId, ...(primaryId ? [primaryId] : [])])
    return [...new Set(runSanityChecks({ program: copy, participants }).filter((finding) => {
      if (!finding.participantIds.some(id => affected.has(id)) || existing.has(fingerprint(finding))) return false
      if (finding.slotKeys.length) return finding.slotKeys.some(slot => assignmentKey(slot) === key)
      // Global frequency checks have no slot keys. Ignore existing/improving warnings.
      const prior = baseline.some(before => before.id === finding.id)
      if (!prior) return true
      return finding.rule === 'highFrequency'
        && finding.participantIds.some(id => affected.has(id)
          && afterSlots.filter(slot => slot.participantId === id).length
            > slots.filter(slot => slot.participantId === id).length)
    }).map((finding) => {
      const subject = finding.participantIds.includes(participantId) ? ''
        : `${participants.find(person => person.id === primaryId)?.name ?? primaryId}: `
      return `${subject}${SANITY_RULE_LABELS[finding.rule]}: ${finding.reason}`
    }))]
  }
}
