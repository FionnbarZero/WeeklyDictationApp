import type { Dataset } from '../domain/contracts.ts'
import { resolveDatasetLifecycles } from '../domain.ts'
import type { LearningHubSection } from '../learningHub/contracts.ts'
import type { WeeklyDatasetCandidate } from '../curriculum/model.ts'
import { learningModuleCapability, learningModuleCohortFromDatasets } from '../ninjaSkills/content.ts'
import { GAME_POLICIES } from '../ninjaSkills/policy.ts'
import { LEARNING_MODULE_CATALOG, learningModuleVisible } from '../ninjaSkills/catalog.ts'
import { NINJA_SKILLS_PROFILES } from '../ninjaSkills/profiles.ts'
import { gameCheckpointComplete, type GameCheckpoint } from '../ninjaSkills/progress.ts'
import type { BetaGrade, BetaResult } from './model.ts'

export type PracticeChannel = 'writing' | 'reading'
export function channelWords(dataset: Dataset, channel: PracticeChannel) {
  return channel === 'writing' ? dataset.vocabulary?.tier1 || dataset.words : dataset.vocabulary?.tier2 || []
}
export function latestEarlierTargets(datasets: readonly Dataset[], date: string, channel: PracticeChannel) {
  return [...datasets]
    .filter((dataset) => dataset.startDate < date && channelWords(dataset, channel).length)
    .sort((a, b) => b.startDate.localeCompare(a.startDate))
    .slice(0, 1)
}
export function channelCohort(datasets: Dataset[], channel: PracticeChannel, label: string) {
  const cohort = learningModuleCohortFromDatasets(`${channel}:${datasets.map((d) => d.id).join(':')}`, label, datasets)
  return cohort
    ? { ...cohort, terms: cohort.terms.filter((term) => term.tier === (channel === 'writing' ? 'tier-1' : 'tier-2')) }
    : null
}

/** Keep the newest resumable round for each module. A completed checkpoint is
 * retained until its immutable aggregate score is visible in the result
 * ledger, so a storage or sync interruption can retry delivery safely. */
export function resumableGameCheckpoints(
  checkpoints: readonly GameCheckpoint[], completed: readonly BetaResult[], childId: string, grade: BetaGrade,
) {
  const delivered = (checkpoint: GameCheckpoint) => gameCheckpointComplete(checkpoint) && completed.some(result =>
    result.id === checkpoint.attemptId && result.childId === childId && result.grade === grade &&
    result.channel === 'game' && result.activity === checkpoint.pack.title &&
    result.datasetIds.length === checkpoint.pack.cohort.provenance.length &&
    checkpoint.pack.cohort.provenance.every(source => result.datasetIds.includes(source.datasetId)))
  const selected = new Map<string, GameCheckpoint>()
  for (const checkpoint of [...checkpoints]
    .filter(value => value.scope.childId === childId && value.scope.grade === grade && !delivered(value))
    .sort((a, b) => (b.reviewedAt || b.startedAt).localeCompare(a.reviewedAt || a.startedAt)))
    if (!selected.has(checkpoint.scope.gameId)) selected.set(checkpoint.scope.gameId, checkpoint)
  return selected
}
/** Existing games retain each tier's earlier relevant week independently.
 * Kindergarten Radical Forge uses the latest arrived writing lesson only. */
export function reinforcementGames(
  datasets: readonly Dataset[], anchor: string, grade: BetaGrade,
  completed: readonly BetaResult[] = [], childId = '', includeEarlierChoices = false,
) {
  const sources = datasets.filter(dataset => dataset.grade === grade)
  const writing = latestEarlierTargets(sources, anchor, 'writing')
  const reading = latestEarlierTargets(sources, anchor, 'reading')
  return LEARNING_MODULE_CATALOG.filter(entry => learningModuleVisible(entry.id, grade)).map(entry => {
    const tiers: readonly string[] = GAME_POLICIES[entry.id].tiers
    const channels = (['writing', 'reading'] as const).filter(channel => tiers.includes(channel === 'writing' ? 'tier-1' : 'tier-2'))
    const writingForGame = entry.id === 'radical-forge'
      ? [...sources].filter(dataset => dataset.startDate <= anchor && channelWords(dataset, 'writing').length).sort((a, b) => b.startDate.localeCompare(a.startDate)).slice(0, 1)
      : writing
    const cohorts = channels.map(channel => channelCohort(channel === 'writing' ? writingForGame : reading, channel, entry.id === 'radical-forge' ? 'Current writing targets' : 'Earlier targets'))
      .filter(cohort => cohort !== null)
    const selected = [...new Map(channels.flatMap(channel => channel === 'writing' ? writingForGame : reading).map(dataset => [dataset.id, dataset])).values()]
    const terms = cohorts.flatMap(item => item.terms)
    if (includeEarlierChoices && grade === 'Kindergarten' && entry.id === 'context-gap-dash' && writing[0]) {
      const available = new Set(terms.map(term => term.text))
      if (available.size > 0 && available.size < 3) {
        const prior = sources.filter(dataset => dataset.startDate < writing[0].startDate)
          .sort((a, b) => b.startDate.localeCompare(a.startDate))
        for (const dataset of prior) {
          const earlier = channelCohort([dataset], 'writing', 'Earlier choices')
          const added = earlier?.terms.filter(term => {
            if (available.size >= 3 || available.has(term.text)) return false
            available.add(term.text)
            return true
          }) || []
          if (added.length) {
            selected.push(dataset)
            terms.push(...added.map(term => ({ ...term, role: 'choice-only' as const })))
          }
          if (available.size >= 3) break
        }
      }
    }
    const base = learningModuleCohortFromDatasets(`game:${selected.map(dataset => dataset.id).join(':')}`, entry.id === 'radical-forge' ? 'Current writing targets' : 'Earlier relevant writing/reading targets', selected)
    const cohort = base ? { ...base, terms } : null
    // Distinct immutable completions, not wrong answers or upload retries. This
    // cursor reflects the confirmed history available on this device.
    const visit = new Set(completed.filter(result => result.childId === childId && result.grade === grade && result.channel === 'game' &&
      result.activity === entry.title && result.datasetIds.length === selected.length && selected.every(dataset => result.datasetIds.includes(dataset.id)))
      .map(result => result.id)).size
    return { capability: learningModuleCapability(entry.id, cohort, NINJA_SKILLS_PROFILES[grade], visit),
      channel: channels.length === 1 ? channels[0] : 'mixed' as const, datasets: selected }
  })
}

export function sectionDatasets<Launch>(
  section: LearningHubSection<Launch>,
  datasets: Dataset[],
  candidates: WeeklyDatasetCandidate[],
  date: string,
) {
  const arrived = datasets.filter((d) => d.startDate <= date)
  const direct = arrived.filter((d) => section.cohorts.some((c) => c.id === d.id))
  if (direct.length) return direct
  if (arrived[0]?.grade === 'Grade 2') {
    const lifecycle = resolveDatasetLifecycles(datasets, new Date(`${date}T12:00:00-07:00`))
    if (section.id === 'spirit-realm') return lifecycle.mastered
    if (section.id === 'final-boss') return lifecycle.testReview ? [lifecycle.testReview] : []
    return lifecycle.acquisition ? [lifecycle.acquisition] : []
  }
  const unitIds = new Set(
    candidates
      .filter(
        (c) =>
          c.curriculumUnit &&
          section.cohorts.some((cohort) => cohort.id.startsWith(`__kindergarten-${c.curriculumUnit!.id}-`)),
      )
      .map((c) => c.curriculumUnit!.id),
  )
  return arrived.filter((d) =>
    candidates.some((c) => c.datasetId === d.id && c.curriculumUnit && unitIds.has(c.curriculumUnit.id)),
  )
}
