import { schoolYearToken } from '../curriculum/identity.ts'
import type { WeeklyDatasetCandidate } from '../curriculum/model.ts'
import type { Dataset, Word } from '../domain/contracts.ts'

const startDate = '2026-12-08'
const schoolYear = '2026–2027'
const id = 'kindergarten__2026-27__unit-3-assessment-v1'
const grade = 'Kindergarten'

// Transcribed from the owner's Mandarin Unit 3 assessment columns. The
// tracker and its individual assessment records are separate from the app.
const writing = ['火', '飞', '车', '多', '少', '子', '衣', '木']
const reading = ['火车', '飞机', '看', '玩具', '汽车', '方', '和', '子', '工', '衣', '这是', '什么']

function words(texts: string[], tier: 'tier-1' | 'tier-2'): Word[] {
  return texts.map((text, index) => ({
    id: `${id}:${tier}:${index + 1}`,
    datasetId: id,
    text,
    sentence: '',
    grade,
    language: 'mandarin',
    tier,
    activityType: tier === 'tier-1' ? 'dictation' : 'reading',
  }))
}

const tier1 = words(writing, 'tier-1')
const unitThree: Dataset = {
  id,
  grade,
  schoolYear,
  startDate,
  endDate: startDate,
  dateRange: 'Unit 3 · Long Ago and Now',
  description: 'Kindergarten Unit 3 assessment',
  importStatus: 'valid',
  words: tier1,
  vocabulary: { tier1, tier2: words(reading, 'tier-2'), tier3: [] },
}

/** The owner selected the full Unit 3 assessment for this term. The next
 * scheduled unit assessment returns the app to normal workbook selection. */
export function kindergartenUnitThreeAssessment(candidates: readonly WeeklyDatasetCandidate[], date: string) {
  if (date < startDate || date >= '2027-09-01') return null
  const laterAssessment = candidates.some(
    (candidate) =>
      candidate.normalizedStartDate &&
      candidate.normalizedStartDate <= date &&
      candidate.status === 'no-instruction' &&
      candidate.noInstructionReason === 'unit-review' &&
      schoolYearToken(candidate.schoolYear) === '2026-27' &&
      Number(candidate.curriculumUnit?.id.slice('unit-'.length)) > 3,
  )
  return laterAssessment ? null : unitThree
}
