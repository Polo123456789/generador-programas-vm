import { describe, expect, test } from 'bun:test'
import type { MeetingProgram, ProgramWeek } from '../app/utils/assignments'
import type { Participant } from '../app/utils/participants'
import { PARTICIPANT_ROLES } from '../app/utils/participants'
import { createCandidateWarningPreview } from '../app/utils/candidateWarnings'
import { rankParticipants, rankPartners } from '../app/utils/participantRecommendations'
import { buildProgramHistory } from '../app/utils/history'

const people: Participant[] = ['a', 'b', 'c', 'd'].map(id => ({
  id, name: id.toUpperCase(), gender: 'M', hidden: false, eligibleRoles: PARTICIPANT_ROLES,
}))
function week(date: string): ProgramWeek {
  return {
    date, songs: [1, 2, 3], assignedReading: 'Texto', presidentId: null, finalPrayerId: null,
    bookConductorId: null, bookReaderId: null,
    treasures: { title: 'Tesoros', duration: 10, participantId: null },
    gems: { title: 'Perlas', duration: 10, participantId: null },
    reading: { title: 'Lectura', duration: 4, participantId: null },
    school: [{ title: 'Conversación', duration: 3, conductorId: null, studentId: null }], livingSpeeches: [],
  }
}
function program(): MeetingProgram {
  return { id: 'p', createdAt: 1, calendarYear: 2026, weeks: [week('7-13 De Septiembre'), week('14-20 De Septiembre')] }
}
function preview(p: MeetingProgram, slotKey = '1:gems', primaryId?: string, needsCompanion = false) {
  return createCandidateWarningPreview({ program: p, slotKey, primaryId, needsCompanion }, people)
}
function ranking(p: MeetingProgram, slotKey: string, primaryId?: string) {
  return {
    participants: people, history: buildProgramHistory(p), role: 'school' as const,
    targetProgramId: p.id, targetSlotKey: slotKey, targetWeekDate: p.weeks[1]!.date,
    targetCalendarOrder: Date.UTC(2026, 8, 14),
    warningContext: { program: p, slotKey, primaryId, needsCompanion: true },
  }
}

describe('candidate warning preview', () => {
  test('reuses a real newly generated warning, ignores unrelated existing warnings, and never mutates input', () => {
    const p = program()
    p.weeks[0]!.gems.participantId = 'a'
    p.weeks[1]!.presidentId = 'c'
    p.weeks[1]!.reading.participantId = 'c'
    const snapshot = JSON.stringify(p)
    const check = preview(p)
    expect(check('a')).toEqual(['Misma asignación en semanas consecutivas: Recibió Perlas en dos semanas consecutivas.'])
    expect(check('b')).toEqual([])
    expect(check('a')).toEqual(check('a'))
    expect(JSON.stringify(p)).toBe(snapshot)
  })

  test('an unchanged edit does not inherit its own pre-existing warning', () => {
    const p = program()
    p.weeks[0]!.gems.participantId = 'a'
    p.weeks[1]!.gems.participantId = 'a'
    p.weeks[1]!.presidentId = 'a'
    expect(preview(p)('a')).toEqual([])
    expect(preview(p)('b')).toEqual([])
  })

  test('prayer does not count toward duplicates, but retains other real prayer warnings', () => {
    const p = program()
    p.weeks[1]!.finalPrayerId = 'a'
    expect(preview(p)('a')).toEqual([])
    p.weeks[1]!.presidentId = 'a'
    expect(preview(p)('a')).toEqual(['Varias partes en una semana: Aparece en 2 partes durante la misma semana.'])
    expect(preview(p, '1:finalPrayer')('b')).toEqual([])
    p.weeks[0]!.finalPrayerId = 'b'
    expect(preview(p, '1:finalPrayer')('b')[0]).toContain('Misma asignación en semanas consecutivas')
  })

  test('primary selection clears the previous companion; companion selection simulates the chosen primary', () => {
    const p = program()
    p.weeks[0]!.school[0]!.title = 'Parte anterior diferente'
    p.weeks[0]!.school[0]!.conductorId = 'a'
    p.weeks[0]!.school[0]!.studentId = 'b'
    p.weeks[1]!.school[0]!.conductorId = 'c'
    p.weeks[1]!.school[0]!.studentId = 'b'
    const snapshot = JSON.stringify(p)
    const primaryNotes = preview(p, '1:school:0', undefined, true)('a')
    expect(primaryNotes.some(note => note.startsWith('Pareja repetida'))).toBe(false)
    const notes = preview(p, '1:school:0', 'a', true)('b')
    expect(notes.some(note => note.startsWith('Pareja repetida'))).toBe(true)
    expect(new Set(notes).size).toBe(notes.length)
    expect(preview(p, '1:school:0', 'a', true)('d')).toEqual([])
    expect(JSON.stringify(p)).toBe(snapshot)
    const ranked = rankPartners({ ...ranking(p, '1:school:0', 'a'), primaryId: 'a' })
    expect(ranked.at(-1)?.participant.id).toBe('b')
    expect(ranked.at(-1)?.selectionWarnings?.some(note => note.startsWith('Pareja repetida'))).toBe(true)
  })

  test('companion choice includes new warnings from the staged conductor in this slot, with a clear subject', () => {
    const p = program()
    p.weeks[0]!.school[0]!.conductorId = 'a'
    p.weeks[1]!.presidentId = 'c'
    p.weeks[1]!.reading.participantId = 'c'
    const notes = preview(p, '1:school:0', 'a', true)('b')
    expect(notes).toEqual(['A: Misma asignación en semanas consecutivas: Recibió Conversación en dos semanas consecutivas.'])
    p.weeks[1]!.school[0]!.conductorId = 'a'
    expect(preview(p, '1:school:0', 'a', true)('b')).toEqual([])
  })

  test('unchanged edits and foreign history do not cause silent weekly demotion', () => {
    const p = program()
    p.weeks[1]!.presidentId = 'a'
    p.weeks[1]!.gems.participantId = 'a'
    const context = { ...ranking(p, '1:gems'), role: 'gems' as const }
    expect(rankParticipants(context).map(c => c.participant.id)).toEqual(['a', 'b', 'c', 'd'])
    expect(rankParticipants(context)[0]?.selectionWarnings).toEqual([])
    p.weeks[1]!.presidentId = null
    p.weeks[1]!.gems.participantId = null
    const foreign = { id: 'foreign', programId: 'other', slotKey: '1:reading', participantIds: ['a'], assignmentRole: 'reading' as const, assignmentTitle: 'Lectura', weekDate: p.weeks[1]!.date, calendarOrder: Date.UTC(2026, 8, 14), updatedAt: 1 }
    expect(rankParticipants({ ...context, history: [foreign] }).map(c => c.participant.id)).toEqual(['a', 'b', 'c', 'd'])
  })

  test('choosing prayer cannot silently demote someone for another counted assignment', () => {
    const p = program()
    p.weeks[1]!.presidentId = 'a'
    const ranked = rankParticipants({ ...ranking(p, '1:finalPrayer'), role: 'finalPrayer' })
    expect(ranked.map(c => c.participant.id)).toEqual(['a', 'b', 'c', 'd'])
    expect(ranked.every(c => c.selectionWarnings?.length === 0)).toBe(true)
  })

  test('an unchanged companion edit is not silently demoted by an existing duplicate warning', () => {
    const p = program()
    p.weeks[1]!.presidentId = 'a'
    p.weeks[1]!.school[0]!.conductorId = 'd'
    p.weeks[1]!.school[0]!.studentId = 'a'
    for (const priority of ['timeTogether', 'assignment'] as const) {
      const ranked = rankPartners({ ...ranking(p, '1:school:0', 'd'), primaryId: 'd' }, priority)
      expect(ranked.map(c => c.participant.id)).toEqual(['a', 'b', 'c'])
      expect(ranked[0]?.selectionWarnings).toEqual([])
    }
  })

  test('stable partition preserves prior order within safe and warning groups and eligibility', () => {
    const p = program()
    p.weeks[0]!.school[0]!.conductorId = 'a'
    p.weeks[1]!.presidentId = 'b'
    const context = ranking(p, '1:school:0')
    const ranked = rankParticipants(context)
    const previousOrder = rankParticipants({ ...context, warningContext: undefined })
      .filter(c => !c.assignedThisWeek).concat(rankParticipants({ ...context, warningContext: undefined }).filter(c => c.assignedThisWeek))
    // Within each preview group the existing interval/history/name comparator remains authoritative.
    expect(ranked.filter(c => !c.selectionWarnings?.length).map(c => c.participant.id)).toEqual(['c', 'd'])
    expect(ranked.filter(c => c.selectionWarnings?.length).map(c => c.participant.id)).toEqual(['b', 'a'])
    expect(new Set(ranked.map(c => c.participant.id))).toEqual(new Set(previousOrder.map(c => c.participant.id)))
  })

  test('copy-on-write previews do not mutate deeply frozen inputs for any assignment path', () => {
    const p = program()
    p.weeks[1]!.livingSpeeches.push({ title: 'Discurso', duration: 10, participantId: 'b' })
    const freeze = (value: unknown): void => {
      if (!value || typeof value !== 'object' || Object.isFrozen(value)) return
      Object.values(value).forEach(freeze)
      Object.freeze(value)
    }
    freeze(p)
    const snapshot = JSON.stringify(p)
    for (const slot of ['1:gems', '1:treasures', '1:reading', '1:president', '1:bookConductor', '1:bookReader', '1:finalPrayer', '1:living:0:livingSpeech', '1:school:0']) {
      expect(() => preview(p, slot)('a')).not.toThrow()
    }
    expect(() => preview(p, '1:school:0', 'b', true)('a')).not.toThrow()
    expect(JSON.stringify(p)).toBe(snapshot)
  })

  test('cancelled meetings and book roles hidden on visits cannot create preview warnings', () => {
    const p = program()
    p.weeks[1]!.meetingException = { type: 'cancelled' }
    expect(preview(p)('a')).toEqual([])
    p.weeks[1]!.meetingException = { type: 'circuitOverseerVisit', serviceTalkSpeaker: '' }
    p.weeks[1]!.bookConductorId = 'a'
    expect(preview(p)('a')).toEqual([])
    expect(preview(p, '1:bookConductor')('a')).toEqual([])
  })
})
