import { describe, expect, test } from 'bun:test'
import type { AssignmentHistoryRecord, Participant } from '../app/utils/participants'
import { PARTICIPANT_ROLES } from '../app/utils/participants'
import { buildProgramHistory } from '../app/utils/history'
import type { MeetingProgram } from '../app/utils/assignments'
import { rankParticipants, rankPartners } from '../app/utils/participantRecommendations'

const participants: Participant[] = [
  participant('ana', 'Ana', 'F'),
  participant('beatriz', 'Beatriz', 'F'),
  participant('carla', 'Carla', 'F'),
  participant('diego', 'Diego', 'M'),
]

describe('participant recommendations', () => {
  test('prayer alone does not demote or annotate; a counted assignment still does, including in combination', () => {
    const target = Date.UTC(2026, 8, 7)
    const people = participants.map(p => ({ ...p, gender: 'M' as const, eligibleRoles: PARTICIPANT_ROLES }))
    const context = {
      participants: people, role: 'gems' as const,
      targetWeekDate: '7-13 De Septiembre', targetCalendarOrder: target,
      history: [calendarHistory('prayer', ['ana'], target, 'finalPrayer', '7-13 De Septiembre')],
    }
    for (const rank of [() => rankParticipants(context), () => rankPartners({ ...context, primaryId: 'diego' })]) {
      expect(rank()[0]).toMatchObject({ participant: { id: 'ana' }, assignedThisWeek: false })
      expect(rank().every(c => !c.assignedThisWeek)).toBe(true)
    }
    context.history.push(calendarHistory('reading', ['ana'], target, 'reading', '7-13 De Septiembre'))
    expect(rankParticipants(context).at(-1)).toMatchObject({ participant: { id: 'ana' }, assignedThisWeek: true })
    for (const priority of ['timeTogether', 'assignment'] as const) {
      expect(rankPartners({ ...context, primaryId: 'diego' }, priority).at(-1))
        .toMatchObject({ participant: { id: 'ana' }, assignedThisWeek: true })
    }
  })

  test('shared program history omits cancelled weeks and book roles hidden during a visit', () => {
    const program: MeetingProgram = {
      id: 'p', createdAt: 1, calendarYear: 2026,
      weeks: [{
        date: '7-13 De Septiembre', songs: [1, 2, 3], assignedReading: 'Texto', presidentId: null,
        treasures: { title: 'Tesoros', duration: 10, participantId: null },
        gems: { title: 'Perlas', duration: 10, participantId: null },
        reading: { title: 'Lectura', duration: 4, participantId: null },
        school: [], livingSpeeches: [], finalPrayerId: 'ana', bookConductorId: 'ana', bookReaderId: 'beatriz',
        meetingException: { type: 'circuitOverseerVisit', serviceTalkSpeaker: '' },
      }],
    }
    const rank = () => rankParticipants({ participants, history: buildProgramHistory(program), role: 'school', targetWeekDate: program.weeks[0]!.date, targetCalendarOrder: Date.UTC(2026, 8, 7) })
    expect(rank().every(c => !c.assignedThisWeek)).toBe(true)
    delete program.weeks[0]!.meetingException
    expect(rank().find(c => c.participant.id === 'ana')?.assignedThisWeek).toBe(true)
    program.weeks[0]!.meetingException = { type: 'cancelled' }
    expect(rank().every(c => !c.assignedThisWeek)).toBe(true)
  })

  test('stably puts every already-assigned candidate last across roles and both partner priorities', () => {
    const target = Date.UTC(2026, 8, 7)
    const context = {
      participants,
      role: 'school' as const,
      targetWeekDate: '7-13 De Septiembre',
      targetCalendarOrder: target,
      history: [calendarHistory('busy', ['ana', 'carla'], target, 'reading', '7-13 De Septiembre')],
    }
    expect(rankParticipants(context).map(c => [c.participant.id, c.assignedThisWeek]))
      .toEqual([['beatriz', false], ['diego', false], ['ana', true], ['carla', true]])
    for (const priority of ['timeTogether', 'assignment'] as const) {
      expect(rankPartners({ ...context, primaryId: 'diego', participants: participants.map(p => ({ ...p, gender: 'M' as const })) }, priority)
        .map(c => [c.participant.id, c.assignedThisWeek]))
        .toEqual([['beatriz', false], ['ana', true], ['carla', true]])
    }
  })

  test('excludes the edited slot and future years but detects a different assignment in the same week', () => {
    const target = Date.UTC(2026, 8, 7)
    const own = { ...calendarHistory('own', ['ana'], target, 'school', '7-13 De Septiembre'), programId: 'p', slotKey: '0:school:0' }
    const context = {
      participants, role: 'school' as const, targetWeekDate: '7-13 De Septiembre',
      targetCalendarOrder: target, targetProgramId: 'p', targetSlotKey: '0:school:0',
      history: [own, calendarHistory('next-year', ['beatriz'], Date.UTC(2027, 8, 7), 'school', '7-13 De Septiembre')],
    }
    expect(rankParticipants(context).every(c => !c.assignedThisWeek)).toBe(true)
    expect(rankPartners({ ...context, primaryId: 'beatriz' }).every(c => !c.assignedThisWeek)).toBe(true)
    own.slotKey = '0:school:0:conductor'
    expect(rankParticipants(context).every(c => !c.assignedThisWeek)).toBe(true)
    own.slotKey = '0:school:1'
    expect(rankParticipants(context).find(c => c.participant.id === 'ana')?.assignedThisWeek).toBe(true)
  })

  test('demotes only the configured participant until the exact interval is reached', () => {
    const configured = { ...participant('ana', 'Ana', 'F'), minAssignmentIntervalWeeks: 4 }
    const context = {
      participants: [configured, participant('beatriz', 'Beatriz', 'F')],
      role: 'school' as const,
      targetWeekDate: '7-13 De Septiembre',
      targetCalendarOrder: Date.UTC(2026, 8, 7),
      history: [
        calendarHistory('ana-old', ['ana'], Date.UTC(2026, 7, 17), 'school', '17-23 De Agosto'),
        calendarHistory('beatriz-new', ['beatriz'], Date.UTC(2026, 7, 31), 'school', '31 De Agosto A 6 De Septiembre'),
      ],
    }
    const ranked = rankParticipants(context)
    expect(ranked.map(candidate => candidate.participant.id)).toEqual(['beatriz', 'ana'])
    expect(ranked[1]?.intervalWeeksRemaining).toBe(1)
    expect(rankParticipants({ ...context, targetCalendarOrder: Date.UTC(2026, 8, 14) })[0])
      .toMatchObject({ participant: { id: 'ana' }, intervalWeeksRemaining: 0 })
    expect(rankParticipants({ ...context, participants: context.participants.map(p => ({ ...p, minAssignmentIntervalWeeks: undefined })) })[0]?.participant.id).toBe('ana')
  })

  test('counts the latest assignment in any role, including being a companion', () => {
    const ranked = rankParticipants({
      participants: [{ ...participant('diego', 'Diego', 'M'), minAssignmentIntervalWeeks: 4 }],
      role: 'reading',
      targetWeekDate: '7-13 De Septiembre',
      targetCalendarOrder: Date.UTC(2026, 8, 7),
      history: [
        calendarHistory('old-reading', ['diego'], Date.UTC(2026, 6, 6), 'reading', '6-12 De Julio'),
        calendarHistory('new-school', ['other', 'diego'], Date.UTC(2026, 7, 31), 'school', '31 De Agosto A 6 De Septiembre'),
      ],
    })
    expect(ranked[0]).toMatchObject({ lastAssignmentDate: '6-12 De Julio', intervalWeeksRemaining: 3 })
  })

  test('keeps never-assigned participants available and ignores future and edited-slot history', () => {
    const target = Date.UTC(2026, 8, 7)
    const current = calendarHistory('current', ['ana'], target, 'school', '7-13 De Septiembre')
    current.programId = 'program'
    current.slotKey = '0:school:0'
    const context = {
      participants: [{ ...participant('ana', 'Ana', 'F'), minAssignmentIntervalWeeks: 4 }],
      role: 'school' as const,
      targetWeekDate: '7-13 De Septiembre',
      targetCalendarOrder: target,
      targetProgramId: 'program',
      targetSlotKey: '0:school:0',
      history: [current, calendarHistory('future', ['ana'], Date.UTC(2026, 8, 14), 'school', '14-20 De Septiembre')],
    }
    expect(rankParticipants(context)[0]?.intervalWeeksRemaining).toBe(0)
    current.slotKey = '0:school:1'
    expect(rankParticipants(context)[0]?.intervalWeeksRemaining).toBe(4)
  })

  test('applies the personal interval before either partner ranking priority', () => {
    const context = {
      participants: participants.map(p => p.id === 'carla' ? { ...p, minAssignmentIntervalWeeks: 8 } : p),
      primaryId: 'ana',
      role: 'school' as const,
      targetWeekDate: '7-13 De Septiembre',
      targetCalendarOrder: Date.UTC(2026, 8, 7),
      history: [
        calendarHistory('carla-old', ['carla'], Date.UTC(2026, 7, 3), 'school', '3-9 De Agosto'),
        calendarHistory('beatriz-new', ['ana', 'beatriz'], Date.UTC(2026, 7, 31), 'school', '31 De Agosto A 6 De Septiembre'),
      ],
    }
    for (const priority of ['timeTogether', 'assignment'] as const) {
      const ranked = rankPartners(context, priority)
      expect(ranked.map(candidate => candidate.participant.id)).toEqual(['beatriz', 'carla'])
      expect(ranked[1]?.intervalWeeksRemaining).toBe(3)
    }
  })

  test('calculates the interval across the year boundary', () => {
    const context = {
      participants: [{ ...participant('ana', 'Ana', 'F'), minAssignmentIntervalWeeks: 3 }],
      role: 'school' as const,
      targetWeekDate: '11-17 De Enero',
      targetCalendarOrder: Date.UTC(2027, 0, 11),
      history: [calendarHistory('december', ['ana'], Date.UTC(2026, 11, 28), 'legacySchool', '28 De Diciembre A 3 De Enero')],
    }
    expect(rankParticipants(context)[0]?.intervalWeeksRemaining).toBe(1)
    expect(rankParticipants({ ...context, targetCalendarOrder: undefined })[0]?.intervalWeeksRemaining).toBe(1)
  })

  test('orders every program role by that role and excludes ineligible participants', () => {
    PARTICIPANT_ROLES.forEach((role) => {
      const roleParticipants: Participant[] = [
        { ...participant(`${role}-new`, 'Participante reciente', 'M'), eligibleRoles: [role] },
        { ...participant(`${role}-old`, 'Participante anterior', 'M'), eligibleRoles: [role] },
        { ...participant(`${role}-ineligible`, 'No apto', 'M'), eligibleRoles: [] },
      ]
      const ranked = rankParticipants({
        participants: roleParticipants,
        role,
        targetWeekDate: '7-13 De Septiembre',
        history: [
          history(`recent-${role}`, [`${role}-new`], 30, role, '31 De Agosto A 6 De Septiembre'),
          history(`old-${role}`, [`${role}-old`], 10, role, '6-12 De Julio'),
        ],
      })

      expect(ranked.map(candidate => candidate.participant.id)).toEqual([`${role}-old`, `${role}-new`])
    })
  })

  test('puts students who have never participated first, then the oldest assignment', () => {
    const ranked = rankParticipants({
      participants,
      role: 'school',
      targetWeekDate: '7-13 De Septiembre',
      history: [
        history('ana-new', ['ana'], 30, 'school', 'Semana 3'),
        history('beatriz-old', ['beatriz'], 10, 'school', 'Semana 1'),
        history('beatriz-reading', ['beatriz'], 5, 'reading', 'Lectura antigua'),
      ],
    })

    expect(ranked.map(candidate => candidate.participant.id)).toEqual(['carla', 'diego', 'beatriz', 'ana'])
    expect(ranked[2]?.lastAssignmentDate).toBe('Semana 1')
    expect(ranked[2]?.lastAssignment?.id).toBe('beatriz-old')
  })

  test('treats migrated school history as relevant', () => {
    const ranked = rankParticipants({
      participants: participants.slice(0, 2),
      role: 'school',
      targetWeekDate: '7-13 De Septiembre',
      history: [history('legacy', ['ana'], 10, 'legacySchool', 'Semana antigua')],
    })

    expect(ranked.map(candidate => candidate.participant.id)).toEqual(['beatriz', 'ana'])
  })

  test('uses the displayed week instead of migration time for calendar ordering', () => {
    const ranked = rankParticipants({
      participants: participants.slice(0, 3),
      role: 'school',
      targetWeekDate: '7-13 De Septiembre',
      history: [
        history('ana-july', ['ana'], 300, 'legacySchool', '27 De Julio A 2 De Agosto'),
        history('beatriz-august', ['beatriz'], 100, 'legacySchool', '17-23 De Agosto'),
        history('carla-august', ['carla'], 200, 'legacySchool', '10-16 De Agosto'),
      ],
    })

    expect(ranked.map(candidate => candidate.participant.id)).toEqual(['ana', 'carla', 'beatriz'])
  })

  test('treats December as earlier than January when the target week is in January', () => {
    const ranked = rankParticipants({
      participants: participants.slice(0, 2),
      role: 'school',
      targetWeekDate: '11-17 De Enero',
      history: [
        history('ana-december', ['ana'], 10, 'school', '28 De Diciembre A 3 De Enero'),
        history('beatriz-january', ['beatriz'], 20, 'school', '4-10 De Enero'),
      ],
    })

    expect(ranked.map(candidate => candidate.participant.id)).toEqual(['ana', 'beatriz'])
  })

  test('uses history order to distinguish the same calendar week in different years', () => {
    const targetOrder = Date.UTC(2027, 0, 11)
    const ranked = rankParticipants({
      participants: participants.slice(0, 2),
      role: 'school',
      targetWeekDate: '11-17 De Enero',
      targetCalendarOrder: targetOrder,
      targetChronologicalOrder: targetOrder,
      history: [
        calendarHistory('ana-current-december', ['ana'], Date.UTC(2026, 11, 28), 'school', '28 De Diciembre A 3 De Enero'),
        calendarHistory('beatriz-previous-december', ['beatriz'], Date.UTC(2025, 11, 28), 'school', '28 De Diciembre A 3 De Enero'),
      ],
    })

    expect(ranked.map(candidate => candidate.participant.id)).toEqual(['beatriz', 'ana'])
  })

  test('orders the same annual cycle correctly across January and December', () => {
    const ranked = rankParticipants({
      participants: participants.slice(0, 2),
      role: 'school',
      targetWeekDate: '11-17 De Enero',
      targetCalendarOrder: Date.UTC(2027, 0, 11),
      targetChronologicalOrder: Date.UTC(2027, 0, 11),
      history: [
        calendarHistory('ana-previous-january', ['ana'], Date.UTC(2026, 0, 4), 'school', '4-10 De Enero'),
        calendarHistory('beatriz-december', ['beatriz'], Date.UTC(2026, 11, 22), 'school', '22-28 De Diciembre'),
      ],
    })

    expect(ranked.map(candidate => candidate.participant.id)).toEqual(['ana', 'beatriz'])
  })

  test('ignores later weeks from the program currently being assigned', () => {
    const future = history('ana-future', ['ana'], 30, 'school', '17-23 De Agosto')
    future.programId = 'current'
    const previous = history('beatriz-previous', ['beatriz'], 10, 'school', '27 De Julio A 2 De Agosto')

    const ranked = rankParticipants({
      participants: participants.slice(0, 2),
      role: 'school',
      targetWeekDate: '3-9 De Agosto',
      targetProgramId: 'current',
      targetChronologicalOrder: 20,
      history: [future, previous],
    })

    expect(ranked.map(candidate => candidate.participant.id)).toEqual(['ana', 'beatriz'])
    expect(ranked[0]?.lastAssignmentDate).toBeNull()
  })

  test('ignores a future week from another recently created program', () => {
    const targetOrder = Date.UTC(2026, 7, 3)
    const future = calendarHistory('ana-future', ['ana'], Date.UTC(2026, 7, 17), 'school', '17-23 De Agosto')
    future.updatedAt = Date.UTC(2026, 0, 1)
    future.programId = 'other'
    const previous = calendarHistory('beatriz-previous', ['beatriz'], Date.UTC(2026, 6, 27), 'school', '27 De Julio A 2 De Agosto')

    const ranked = rankParticipants({
      participants: participants.slice(0, 2),
      role: 'school',
      targetWeekDate: '3-9 De Agosto',
      targetProgramId: 'current',
      targetCalendarOrder: targetOrder,
      targetChronologicalOrder: targetOrder,
      history: [future, previous],
    })

    expect(ranked.map(candidate => candidate.participant.id)).toEqual(['ana', 'beatriz'])
    expect(ranked[0]?.lastAssignmentDate).toBeNull()
  })

  test('excludes only the slot being edited and keeps other assignments in the same week', () => {
    const targetOrder = Date.UTC(2026, 8, 7)
    const currentSlot = history('current-slot', ['ana'], targetOrder, 'school', '7-13 De Septiembre')
    currentSlot.programId = 'current'
    currentSlot.slotKey = '0:school:0'
    const otherSlot = history('other-slot', ['beatriz'], targetOrder, 'school', '7-13 De Septiembre')
    otherSlot.programId = 'current'
    otherSlot.slotKey = '0:school:1'

    const ranked = rankParticipants({
      participants: participants.slice(0, 2),
      role: 'school',
      targetWeekDate: '7-13 De Septiembre',
      targetProgramId: 'current',
      targetChronologicalOrder: targetOrder,
      targetSlotKey: '0:school:0',
      history: [currentSlot, otherSlot],
    })

    expect(ranked.map(candidate => candidate.participant.id)).toEqual(['ana', 'beatriz'])
    expect(ranked[0]?.lastAssignmentDate).toBeNull()
    expect(ranked[1]?.lastAssignmentDate).toBe('7-13 De Septiembre')
  })

  test('recommends same-gender partners by oldest pairing, then individual participation', () => {
    const context: Parameters<typeof rankPartners>[0] = {
      participants,
      primaryId: 'ana',
      role: 'school',
      targetWeekDate: '7-13 De Septiembre',
      history: [
        history('ana-beatriz', ['ana', 'beatriz'], 40, 'school', 'Juntas reciente'),
        history('ana-carla', ['ana', 'carla'], 10, 'school', 'Juntas antigua'),
        history('carla-latest', ['carla'], 50, 'school', 'Carla reciente'),
      ],
    }
    const ranked = rankPartners(context)

    expect(ranked.map(candidate => candidate.participant.id)).toEqual(['carla', 'beatriz'])
    expect(ranked[0]?.lastTimeTogether).toBe('Juntas antigua')
    expect(ranked.some(candidate => candidate.participant.id === 'diego')).toBe(false)

    const rankedByAssignment = rankPartners(context, 'assignment')

    expect(rankedByAssignment.map(candidate => candidate.participant.id)).toEqual(['beatriz', 'carla'])
  })

  test('prioritizes partners who have never appeared together', () => {
    const ranked = rankPartners({
      participants,
      primaryId: 'ana',
      role: 'school',
      targetWeekDate: '7-13 De Septiembre',
      history: [history('ana-beatriz', ['ana', 'beatriz'], 1, 'school', 'Juntas')],
    })

    expect(ranked.map(candidate => candidate.participant.id)).toEqual(['carla', 'beatriz'])
    expect(ranked[0]?.lastTimeTogether).toBeNull()
  })
})

function participant(id: string, name: string, gender: 'M' | 'F'): Participant {
  return { id, name, gender, hidden: false, eligibleRoles: ['school', 'reading'] }
}

function history(
  id: string,
  participantIds: string[],
  chronologicalOrder: number,
  assignmentRole: AssignmentHistoryRecord['assignmentRole'],
  weekDate: string,
): AssignmentHistoryRecord {
  return {
    id,
    participantIds,
    assignmentRole,
    assignmentTitle: 'Parte',
    weekDate,
    chronologicalOrder,
    updatedAt: chronologicalOrder,
  }
}

function calendarHistory(
  id: string,
  participantIds: string[],
  calendarOrder: number,
  assignmentRole: AssignmentHistoryRecord['assignmentRole'],
  weekDate: string,
): AssignmentHistoryRecord {
  return {
    ...history(id, participantIds, calendarOrder, assignmentRole, weekDate),
    calendarOrder,
  }
}
