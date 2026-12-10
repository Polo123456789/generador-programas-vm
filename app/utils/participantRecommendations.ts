import type {
  AssignmentHistoryRecord,
  Participant,
  ParticipantRole,
} from './participants'
import { createCandidateWarningPreview } from './candidateWarnings'
import type { CandidateWarningContext } from './candidateWarnings'
import { isWeeklyLoadRole } from './sanity/helpers'
import { isParticipantEligible } from './participants'
import { inferWeekCalendarOrder, parseWeekStart } from './weekDates'

export interface ParticipantRecommendation {
  participant: Participant
  lastAssignment: AssignmentHistoryRecord | null
  lastAssignmentDate: string | null
  lastTimeTogether: string | null
  selectionWarnings?: string[]
  assignedThisWeek: boolean
  intervalWeeksRemaining: number
}

export type PartnerRankingPriority = 'timeTogether' | 'assignment'

interface RecommendationContext {
  participants: Participant[]
  history: AssignmentHistoryRecord[]
  role: ParticipantRole
  targetWeekDate: string
  targetProgramId?: string
  targetCalendarOrder?: number
  targetChronologicalOrder?: number
  targetSlotKey?: string
  warningContext?: CandidateWarningContext
}

interface PartnerRecommendationContext extends RecommendationContext {
  primaryId: string
}

export function rankParticipants({
  participants,
  history,
  role,
  targetWeekDate,
  targetProgramId,
  targetCalendarOrder,
  targetChronologicalOrder,
  targetSlotKey,
  warningContext,
}: RecommendationContext): ParticipantRecommendation[] {
  const target: RankingTarget = {
    weekDate: targetWeekDate,
    targetProgramId,
    targetCalendarOrder,
    targetChronologicalOrder,
    targetSlotKey,
  }
  const preview = warningContext ? createCandidateWarningPreview(warningContext, participants) : undefined
  const relevantHistory = historyBeforeTarget(history, target)
  return participants
    .filter(participant => isParticipantEligible(participant, role))
    .map((participant) => {
      const lastAssignment = latestAssignment(relevantHistory, participant.id, role, target) ?? null
      return {
        participant,
        selectionWarnings: preview?.(participant.id),
        assignedThisWeek: relevantHistory.some(record => isWeeklyLoadRole(record.assignmentRole) && record.participantIds.includes(participant.id) && effectiveOffset(record, target) === 0),
        lastAssignment,
        lastAssignmentDate: lastAssignment?.weekDate ?? null,
        lastTimeTogether: null,
        intervalWeeksRemaining: intervalWeeksRemaining(participant, relevantHistory, target),
      }
    })
    .sort((left, right) => (
      compareWeeklyAssignment(left, right) || compareInterval(left, right) || compareHistoryDates(
        left.lastAssignment ?? undefined,
        right.lastAssignment ?? undefined,
        target,
      ) || compareNames(left.participant, right.participant)
    ))
    .sort(compareSelectionWarnings)
}

export function rankPartners({
  participants,
  history,
  primaryId,
  role,
  targetWeekDate,
  targetProgramId,
  targetCalendarOrder,
  targetChronologicalOrder,
  targetSlotKey,
  warningContext,
}: PartnerRecommendationContext, priority: PartnerRankingPriority = 'timeTogether'): ParticipantRecommendation[] {
  const primary = participants.find(participant => participant.id === primaryId)
  if (!primary) return []
  const target: RankingTarget = {
    weekDate: targetWeekDate,
    targetProgramId,
    targetCalendarOrder,
    targetChronologicalOrder,
    targetSlotKey,
  }
  const preview = warningContext ? createCandidateWarningPreview(warningContext, participants) : undefined
  const relevantHistory = historyBeforeTarget(history, target)

  return participants
    .filter(participant => (
      participant.id !== primaryId
      && participant.gender === primary.gender
      && isParticipantEligible(participant, role)
    ))
    .map((participant) => {
      const lastAssignment = latestAssignment(relevantHistory, participant.id, role, target) ?? null
      return {
        participant,
        selectionWarnings: preview?.(participant.id),
        assignedThisWeek: relevantHistory.some(record => isWeeklyLoadRole(record.assignmentRole) && record.participantIds.includes(participant.id) && effectiveOffset(record, target) === 0),
        lastAssignment,
        lastAssignmentDate: lastAssignment?.weekDate ?? null,
        lastTimeTogether: latestPairAssignment(relevantHistory, primaryId, participant.id, target)?.weekDate ?? null,
        intervalWeeksRemaining: intervalWeeksRemaining(participant, relevantHistory, target),
      }
    })
    .sort((left, right) => {
      const weeklyComparison = compareWeeklyAssignment(left, right)
      if (weeklyComparison) return weeklyComparison
      const intervalComparison = compareInterval(left, right)
      if (intervalComparison) return intervalComparison
      const pairComparison = compareHistoryDates(
        latestPairAssignment(relevantHistory, primaryId, left.participant.id, target),
        latestPairAssignment(relevantHistory, primaryId, right.participant.id, target),
        target,
      )
      const assignmentComparison = compareHistoryDates(
        left.lastAssignment ?? undefined,
        right.lastAssignment ?? undefined,
        target,
      )

      return priority === 'timeTogether'
        ? pairComparison || assignmentComparison || compareNames(left.participant, right.participant)
        : assignmentComparison || pairComparison || compareNames(left.participant, right.participant)
    })
    .sort(compareSelectionWarnings)
}

function compareWeeklyAssignment(left: ParticipantRecommendation, right: ParticipantRecommendation): number {
  // Exact previews replace the legacy weekly heuristic, including for unchanged edits
  // and prayer. Otherwise it can silently demote a candidate with no new warning.
  if (left.selectionWarnings !== undefined && right.selectionWarnings !== undefined) return 0
  return Number(left.assignedThisWeek) - Number(right.assignedThisWeek)
}

// Stable partition after all existing ranking criteria have run.
function compareSelectionWarnings(left: ParticipantRecommendation, right: ParticipantRecommendation): number {
  return Number(Boolean(left.selectionWarnings?.length)) - Number(Boolean(right.selectionWarnings?.length))
}

function compareInterval(left: ParticipantRecommendation, right: ParticipantRecommendation): number {
  return Number(left.intervalWeeksRemaining > 0) - Number(right.intervalWeeksRemaining > 0)
}

function intervalWeeksRemaining(
  participant: Participant,
  history: AssignmentHistoryRecord[],
  target: RankingTarget,
): number {
  const weeks = participant.minAssignmentIntervalWeeks
  if (!weeks || !Number.isSafeInteger(weeks) || weeks < 1) return 0
  const last = latestRecord(history.filter(record => record.participantIds.includes(participant.id)), target)
  if (!last) return 0
  const offset = effectiveOffset(last, target)
  if (offset === null) return 0
  return Math.max(0, weeks - Math.floor(-offset / (7 * 24 * 60 * 60 * 1000)))
}

function latestAssignment(
  history: AssignmentHistoryRecord[],
  participantId: string,
  role: ParticipantRole,
  target: RankingTarget,
): AssignmentHistoryRecord | undefined {
  return latestRecord(history.filter(record => (
    record.participantIds.includes(participantId)
    && historyRoleMatches(record.assignmentRole, role)
  )), target)
}

function latestPairAssignment(
  history: AssignmentHistoryRecord[],
  firstId: string,
  secondId: string,
  target: RankingTarget,
): AssignmentHistoryRecord | undefined {
  return latestRecord(history.filter(record => (
    record.participantIds.includes(firstId)
    && record.participantIds.includes(secondId)
  )), target)
}

function latestRecord(
  records: AssignmentHistoryRecord[],
  target: RankingTarget,
): AssignmentHistoryRecord | undefined {
  return records.reduce<AssignmentHistoryRecord | undefined>((latest, record) => (
    !latest || compareRecords(record, latest, target) > 0 ? record : latest
  ), undefined)
}

function compareHistoryDates(
  left: AssignmentHistoryRecord | undefined,
  right: AssignmentHistoryRecord | undefined,
  target: RankingTarget,
): number {
  if (!left && !right) return 0
  if (!left) return -1
  if (!right) return 1
  return compareRecords(left, right, target)
}

function compareRecords(
  left: AssignmentHistoryRecord,
  right: AssignmentHistoryRecord,
  target: RankingTarget,
): number {
  const leftOffset = effectiveOffset(left, target)
  const rightOffset = effectiveOffset(right, target)
  if (leftOffset !== null && rightOffset !== null) {
    return leftOffset - rightOffset || historyOrder(left) - historyOrder(right)
  }
  return historyOrder(left) - historyOrder(right)
}

interface RankingTarget {
  weekDate: string
  targetProgramId?: string
  targetCalendarOrder?: number
  targetChronologicalOrder?: number
  targetSlotKey?: string
}

function historyBeforeTarget(history: AssignmentHistoryRecord[], target: RankingTarget): AssignmentHistoryRecord[] {
  return history.filter((record) => {
    if (
      target.targetProgramId
      && target.targetSlotKey
      && record.programId === target.targetProgramId
      && record.slotKey?.replace(/(:school:\d+):(conductor|student)$/, '$1')
        === target.targetSlotKey.replace(/(:school:\d+):(conductor|student)$/, '$1')
    ) return false

    if (
      target.targetProgramId
      && target.targetChronologicalOrder !== undefined
      && record.programId === target.targetProgramId
      && record.chronologicalOrder !== undefined
      && record.chronologicalOrder > target.targetChronologicalOrder
    ) return false

    const offset = effectiveOffset(record, target)
    return offset === null || offset <= 0
  })
}

function historyOrder(record: AssignmentHistoryRecord): number {
  return record.chronologicalOrder ?? record.updatedAt
}

const YEAR_MILLISECONDS = 366 * 24 * 60 * 60 * 1000
const HALF_YEAR_MILLISECONDS = YEAR_MILLISECONDS / 2

function effectiveOffset(record: AssignmentHistoryRecord, target: RankingTarget): number | null {
  if (target.targetCalendarOrder !== undefined) {
    const recordCalendarOrder = record.calendarOrder
      ?? inferWeekCalendarOrder(record.weekDate, record.updatedAt)
    return recordCalendarOrder === null
      ? null
      : recordCalendarOrder - target.targetCalendarOrder
  }

  const weekDate = parseWeekStart(record.weekDate)
  const targetWeekDate = parseWeekStart(target.weekDate)
  if (!weekDate || !targetWeekDate) return null

  let calendarOffset = Date.UTC(2000, weekDate.monthIndex, weekDate.day)
    - Date.UTC(2000, targetWeekDate.monthIndex, targetWeekDate.day)
  if (calendarOffset > HALF_YEAR_MILLISECONDS) calendarOffset -= YEAR_MILLISECONDS
  if (calendarOffset < -HALF_YEAR_MILLISECONDS) calendarOffset += YEAR_MILLISECONDS
  return calendarOffset
}

function historyRoleMatches(
  historyRole: AssignmentHistoryRecord['assignmentRole'],
  role: ParticipantRole,
): boolean {
  if (historyRole === role) return true
  if (role === 'school') return historyRole === 'legacySchool'
  if (role === 'reading') return historyRole === 'legacyReading'
  return false
}

function compareNames(left: Participant, right: Participant): number {
  return left.name.localeCompare(right.name, 'es')
}
