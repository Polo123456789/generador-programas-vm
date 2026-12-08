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
    expect(ranked.filter(c => c.selectionWarnings?.length).map(c => c.participant.id)).toEqual(['a', 'b'])
    expect(new Set(ranked.map(c => c.participant.id))).toEqual(new Set(previousOrder.map(c => c.participant.id)))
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
