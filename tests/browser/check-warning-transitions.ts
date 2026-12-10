// Run with Bun after candidate-warning-smoke.mjs. Compare UI text with warnings
// actually added to the persisted program by the real selection handlers.
import { readFileSync } from 'node:fs'
import { strict as assert } from 'node:assert'
import { runSanityChecks, SANITY_RULE_LABELS } from '../../app/utils/sanity'
import type { SanityFinding } from '../../app/utils/sanity'
import type { MeetingProgram } from '../../app/utils/assignments'
import type { Participant } from '../../app/utils/participants'
interface Transition {
  width: number
  kind: string
  before: MeetingProgram
  after: MeetingProgram
  people: Participant[]
  slot: string
  affected: string[]
  selected: string
  primary?: string
  predicted: string
}
const key = (slot: string): string => slot.replace(/(:school:\d+):(conductor|student)$/, '$1')
const fingerprint = (f: SanityFinding): string => JSON.stringify([f.rule, [...f.participantIds].sort(), [...f.slotKeys].sort(), f.reason])
const transitions: Transition[] = JSON.parse(readFileSync(`${process.env.VM_ARTIFACTS || '/tmp/candidate-warning-smoke'}/transitions.json`, 'utf8'))
for (const t of transitions) {
  const before = new Set(runSanityChecks({ program: t.before, participants: t.people }).map(fingerprint))
  const added = runSanityChecks({ program: t.after, participants: t.people }).filter(f => !before.has(fingerprint(f))
    && f.participantIds.some(id => t.affected.includes(id))
    && f.slotKeys.some(slot => key(slot) === t.slot))
  const expected = [...new Set(added.map(f => {
    const subject = f.participantIds.includes(t.selected) ? '' : `${t.people.find(p => p.id === t.primary)?.name}: `
    return `${subject}${SANITY_RULE_LABELS[f.rule]}: ${f.reason}`
  }))].join(' ')
  assert.equal(t.predicted, expected, `${t.kind} at ${t.width}px must match actual added warnings`)
}
console.log(`PASS: ${transitions.length} UI predictions equal warnings from persisted interactions`)
