import { candidateContentFingerprint } from '../curriculum/identity.ts'
import type { WeeklyDatasetCandidate } from '../curriculum/model.ts'
import type { Dataset, Word } from '../domain/contracts.ts'
import { grade5PresentationPreview } from '../grade5PresentationPreview/policy.ts'
import { isGrade5AssessmentSource } from '../grade5PresentationPreview/sourceIdentity.ts'
import { grade5ReadingReviewPreview } from '../grade5RecognitionReview/policy.ts'
import type { LearningHubActivity } from '../learningHub/contracts.ts'
import { isExactPinyin } from '../learningModules/dictation-streak/runtime/pinyin.ts'
import { LEARNING_MODULE_CATALOG, learningModuleCatalogEntry, learningModuleVisible } from './catalog.ts'
import { supportedForgeWord } from './radicalForgeFacts.ts'
import type {
  LearningModuleCapability,
  LearningModuleChoice,
  LearningModuleCohort,
  LearningModuleContextRound,
  LearningModuleId,
  LearningModulePack,
  LearningModuleSelectionRound,
  LearningModuleSequenceRound,
  LearningModuleTerm,
} from './contracts.ts'
import { dictationAudioText, withDictationContent } from './dictationContent.ts'
import { eligibleGameTier, GAME_POLICY_VERSION, rotatingGameTerms } from './policy.ts'
import type { NinjaSkillsProfile } from './profiles.ts'
import { withSupplementalContent } from './supplemental.ts'

function distinctTerms(terms: readonly LearningModuleTerm[]) {
  const seen = new Set<string>()
  return terms.filter((term) => {
    if (!term.occurrenceId || !term.text.trim() || seen.has(term.occurrenceId)) return false
    seen.add(term.occurrenceId)
    return true
  })
}

function distinctTermsByText(terms: readonly LearningModuleTerm[]) {
  const seen = new Set<string>()
  return terms.filter((term) => {
    const text = term.text.trim()
    if (!text || seen.has(text)) return false
    seen.add(text)
    return true
  })
}

function selectedScope(
  id: LearningModuleId,
  cohort: LearningModuleCohort,
  included: number,
  eligible: number,
  visit: number,
) {
  const available = distinctTermsByText(cohort.terms.filter((term) => term.role !== 'choice-only' && eligibleGameTier(id, term.tier))).length
  const generated = cohort.terms.some((term) => eligibleGameTier(id, term.tier) && term.supplementalVersion)
  return {
    selection: { policyVersion: GAME_POLICY_VERSION, visit, available, eligible, included },
    scopeNote: `${included} of ${available} source targets this round; ${eligible} have usable content.${generated ? ' Supporting language is generated and validated, not teacher-authored.' : ''}`,
  }
}

function termFromWord(word: Word): LearningModuleTerm {
  return {
    occurrenceId: word.id,
    text: word.text.trim(),
    tier: word.tier || 'tier-1',
    ...(word.learningModule?.meaning ? { meaning: word.learningModule.meaning } : {}),
    ...(word.learningModule?.pinyinText ? { pinyinText: word.learningModule.pinyinText } : {}),
    ...(word.learningModule?.pinyinSteps ? { pinyinSteps: word.learningModule.pinyinSteps } : {}),
    ...(word.learningModule?.context ? { context: word.learningModule.context } : {}),
  }
}

function datasetProvenance(dataset: Dataset): LearningModuleCohort['provenance'][number] | null {
  const source =
    dataset.source ||
    (dataset.sourceDeckId && dataset.sourceSlideId
      ? {
          sourceType: 'google-slides' as const,
          sourceDocumentId: dataset.sourceDeckId,
          sourceUnitId: dataset.sourceSlideId,
          adapterId: 'grade-2-google-slides-legacy-projection',
        }
      : null)
  if (!source) return null
  const vocabulary = dataset.vocabulary || { tier1: dataset.words, tier2: [], tier3: [] }
  const occurrences = (words: readonly Word[]) =>
    words.map((word, index) => ({
      text: word.text,
      sourcePosition: index + 1,
      targetOccurrenceId: word.id,
      ...(word.learningModule ? { learningModule: word.learningModule } : {}),
    }))
  const contentFingerprint =
    dataset.contentFingerprint ||
    candidateContentFingerprint({
      grade: dataset.grade,
      schoolYear: dataset.schoolYear,
      assignedWeek: { startDate: dataset.startDate, endDate: dataset.endDate },
      tier1: occurrences(vocabulary.tier1),
      tier2: occurrences(vocabulary.tier2),
      tier3: occurrences(vocabulary.tier3),
    })
  return { datasetId: dataset.id, contentFingerprint, source }
}

export function learningModuleCohortFromDatasets(
  id: string,
  label: string,
  datasets: readonly Dataset[],
): LearningModuleCohort | null {
  const provenance = datasets.map(datasetProvenance)
  if (!datasets.length || provenance.some((item) => !item)) return null
  if (datasets.some((dataset) => dataset.grade !== datasets[0].grade || dataset.schoolYear !== datasets[0].schoolYear))
    return null
  const terms = datasets.flatMap((dataset) => {
    const words = dataset.vocabulary
      ? [...dataset.vocabulary.tier1, ...dataset.vocabulary.tier2, ...dataset.vocabulary.tier3]
      : dataset.words
    return words.map((word) => ({ ...termFromWord(word), datasetId: dataset.id }))
  })
  return {
    id,
    label,
    grade: datasets[0].grade,
    schoolYear: datasets[0].schoolYear,
    terms: distinctTerms(terms),
    provenance: provenance.filter((item): item is NonNullable<typeof item> => Boolean(item)),
  }
}

export function learningModuleCohortFromCandidate(candidate: WeeklyDatasetCandidate): LearningModuleCohort | null {
  if (!candidate.datasetId || !candidate.contentFingerprint || candidate.status !== 'valid') return null
  const terms = (['tier1', 'tier2', 'tier3'] as const).flatMap((tierKey) => {
    const tier = tierKey === 'tier1' ? 'tier-1' : tierKey === 'tier2' ? 'tier-2' : 'tier-3'
    return candidate[tierKey].map(
      (word): LearningModuleTerm => ({
        occurrenceId: word.targetOccurrenceId || '',
        datasetId: candidate.datasetId!,
        text: word.text.trim(),
        tier,
        ...(word.learningModule?.meaning ? { meaning: word.learningModule.meaning } : {}),
        ...(word.learningModule?.pinyinText ? { pinyinText: word.learningModule.pinyinText } : {}),
        ...(word.learningModule?.pinyinSteps ? { pinyinSteps: word.learningModule.pinyinSteps } : {}),
        ...(word.learningModule?.context ? { context: word.learningModule.context } : {}),
      }),
    )
  })
  return {
    id: candidate.datasetId,
    label: candidate.dateRangeLabel || candidate.rawDate || 'Current cohort',
    grade: candidate.grade,
    schoolYear: candidate.schoolYear,
    terms: distinctTerms(terms),
    provenance: [
      {
        datasetId: candidate.datasetId,
        contentFingerprint: candidate.contentFingerprint,
        source: candidate.source,
      },
    ],
  }
}

function choice(term: LearningModuleTerm): LearningModuleChoice {
  return { id: `choice:${term.occurrenceId}`, label: term.text }
}

function unavailable(moduleId: LearningModuleId, reason: string): LearningModuleCapability {
  return { status: 'unavailable', moduleId, reason }
}

function ready(pack: LearningModulePack): LearningModuleCapability {
  return { status: 'ready', pack }
}

function selectionChoices(terms: readonly LearningModuleTerm[], targetIndex: number) {
  const target = terms[targetIndex]
  const rotated = [...terms.slice(targetIndex + 1), ...terms.slice(0, targetIndex)]
  const selected = [target, ...rotated].slice(0, Math.min(3, terms.length))
  const shift = targetIndex % selected.length
  return [...selected.slice(shift), ...selected.slice(0, shift)].map(choice)
}

function exactContextParts(term: LearningModuleTerm) {
  const sentence = term.context?.sentence.trim() || ''
  if (!sentence || sentence.length > 256 || sentence === term.text) return null
  const first = sentence.indexOf(term.text)
  if (first < 0 || first !== sentence.lastIndexOf(term.text)) return null
  return { before: sentence.slice(0, first), after: sentence.slice(first + term.text.length) }
}

function dictationPack(cohort: LearningModuleCohort, profile: NinjaSkillsProfile, visit = 0): LearningModuleCapability {
  const eligible = distinctTermsByText(cohort.terms).filter((term) => {
    const characters = Array.from(term.text)
    return (
      eligibleGameTier('dictation-streak', term.tier) &&
      /^[\u3400-\u9fff]+$/u.test(term.text) &&
      exactContextParts(term) &&
      term.pinyinSteps?.length === characters.length &&
      term.pinyinSteps.every(
        (step, index) =>
          isExactPinyin(step.pinyin, step.pinyin) &&
          step.candidates.length >= 2 &&
          step.candidates.length <= 8 &&
          new Set(step.candidates).size === step.candidates.length &&
          step.candidates.every((candidate) => /^[\u3400-\u9fff]$/u.test(candidate)) &&
          step.candidates.includes(characters[index]),
      )
    )
  })
  const terms = rotatingGameTerms('dictation-streak', eligible, profile.maximumItems['dictation-streak'], visit)
  if (!terms.length)
    return unavailable(
      'dictation-streak',
      'Coming soon: Dictation Streak needs validated Pinyin choices and context sentences from both tiers.',
    )
  return ready({
    moduleId: 'dictation-streak',
    title: learningModuleCatalogEntry('dictation-streak').title,
    cohort,
    ...selectedScope('dictation-streak', cohort, terms.length, eligible.length, visit),
    rounds: terms.map((term) => ({
      id: `dictation:${term.occurrenceId}`,
      targetId: term.occurrenceId,
      targetText: term.text,
      audioText: dictationAudioText(term.text, term.context!.sentence.trim()),
      instruction: 'Listen, type each Pinyin syllable, then choose the correct character.',
      ...(term.pinyinText ? { pinyinText: term.pinyinText } : {}),
      pinyinSteps: term.pinyinSteps!,
    })),
  })
}

function speedMatchPack(
  cohort: LearningModuleCohort,
  profile: NinjaSkillsProfile,
  visit = 0,
): LearningModuleCapability {
  const meanings = new Set<string>()
  const eligible = distinctTermsByText(
    cohort.terms.filter(
      (term) => eligibleGameTier('speed-match', term.tier) && term.meaning?.trim() && term.meaning.length <= 100,
    ),
  ).filter((term) => {
    const meaning = term.meaning!.trim().toLowerCase()
    if (meanings.has(meaning)) return false
    meanings.add(meaning)
    return true
  })
  // The approved PDF is one shared reading/writing cohort. Deduplicating that
  // cohort must not make matching unavailable because it has no second cohort.
  const sharedAssessment =
    grade5PresentationPreview &&
    cohort.grade === 'Grade 5' &&
    cohort.provenance.length > 0 &&
    cohort.provenance.every((source) => isGrade5AssessmentSource(source.source))
  // This exact owner-reviewed recognition assessment has only reading targets.
  // Keep ordinary mixed-tier rules unchanged and rotate bounded reading boards.
  const readingReview =
    grade5ReadingReviewPreview &&
    cohort.grade === 'Grade 5' &&
    cohort.provenance.length === 1 &&
    cohort.provenance[0].source.sourceType === 'owner-assessment' &&
    cohort.provenance[0].source.sourceDocumentId === '1TFZKSM5B8zJsO470_acttS1OrnHftpoS' &&
    cohort.provenance[0].source.adapterId === 'grade5-owner-reading-review-nov6-v1' &&
    cohort.terms.length === 50 &&
    cohort.terms.every((term) => term.tier === 'tier-2')
  const terms = sharedAssessment
    ? eligible
    : rotatingGameTerms(
        readingReview ? 'memory-flip' : 'speed-match',
        eligible,
        profile.maximumItems['speed-match'],
        visit,
      )
  if (terms.length < 2)
    return unavailable(
      'speed-match',
      'Shuriken Match needs distinct validated English meanings for targets from both Tier 1 and Tier 2.',
    )
  return ready({
    moduleId: 'speed-match',
    title: learningModuleCatalogEntry('speed-match').title,
    cohort,
    ...selectedScope('speed-match', cohort, terms.length, eligible.length, visit),
    pairs: terms.map((term) => ({
      id: `meaning:${term.occurrenceId}`,
      targetId: term.occurrenceId,
      left: { id: `word:${term.occurrenceId}`, label: term.text },
      right: { id: `meaning:${term.occurrenceId}:answer`, label: term.meaning! },
    })),
  })
}

function targetBlastPack(
  cohort: LearningModuleCohort,
  profile: NinjaSkillsProfile,
  visit = 0,
): LearningModuleCapability {
  const pool = distinctTermsByText(cohort.terms.filter((term) => eligibleGameTier('target-blast', term.tier)))
  if (pool.length < 2)
    return unavailable('target-blast', 'Shadow Strike Dojo needs at least two distinct Tier 2 source targets.')
  const terms = rotatingGameTerms('target-blast', pool, profile.maximumItems['target-blast'], visit)
  const rounds: LearningModuleSelectionRound[] = terms.map((term) => ({
    id: `shadow:${term.occurrenceId}`,
    targetId: term.occurrenceId,
    targetText: term.text,
    cueText: 'Listen, then strike the matching character',
    audioText: term.text,
    choices: selectionChoices(
      pool,
      pool.findIndex((candidate) => candidate.occurrenceId === term.occurrenceId),
    ),
    correctChoiceId: choice(term).id,
  }))
  return ready({
    moduleId: 'target-blast',
    title: learningModuleCatalogEntry('target-blast').title,
    cohort,
    ...selectedScope('target-blast', cohort, terms.length, pool.length, visit),
    rounds,
  })
}

function memoryPack(cohort: LearningModuleCohort, profile: NinjaSkillsProfile, visit = 0): LearningModuleCapability {
  const eligible = distinctTermsByText(cohort.terms.filter((term) => eligibleGameTier('memory-flip', term.tier)))
  const terms = rotatingGameTerms('memory-flip', eligible, profile.maximumItems['memory-flip'], visit)
  if (terms.length < 2)
    return unavailable('memory-flip', 'Memory Lanterns needs at least two distinct Tier 2 source targets.')
  return ready({
    moduleId: 'memory-flip',
    title: learningModuleCatalogEntry('memory-flip').title,
    cohort,
    ...selectedScope('memory-flip', cohort, terms.length, eligible.length, visit),
    pairs: terms.map((term) => ({
      id: `memory:${term.occurrenceId}`,
      targetId: term.occurrenceId,
      left: { id: `memory:${term.occurrenceId}:one`, label: term.text },
      right: { id: `memory:${term.occurrenceId}:two`, label: term.text },
    })),
  })
}

function contextPack(cohort: LearningModuleCohort, profile: NinjaSkillsProfile, visit = 0): LearningModuleCapability {
  const pool = distinctTermsByText(cohort.terms.filter((term) => eligibleGameTier('context-gap-dash', term.tier)))
  const eligible = pool.filter((term) => term.role !== 'choice-only' && exactContextParts(term))
  const terms = rotatingGameTerms('context-gap-dash', eligible, profile.maximumItems['context-gap-dash'], visit)
  if (pool.length < 3 || !terms.length)
    return unavailable(
      'context-gap-dash',
      'Context Gap Dash needs a validated sentence and at least three distinct Tier 1 choices.',
    )
  const rounds: LearningModuleContextRound[] = terms.map((term) => {
    const parts = exactContextParts(term)!
    const index = pool.findIndex((candidate) => candidate.occurrenceId === term.occurrenceId)
    return {
      id: `context:${term.occurrenceId}`,
      targetId: term.occurrenceId,
      targetText: term.text,
      cueText: `${parts.before}____${parts.after}`,
      audioText: term.context!.sentence,
      sentenceBefore: parts.before,
      sentenceAfter: parts.after,
      choices: selectionChoices(pool, index),
      correctChoiceId: choice(term).id,
    }
  })
  return ready({
    moduleId: 'context-gap-dash',
    title: learningModuleCatalogEntry('context-gap-dash').title,
    cohort,
    ...selectedScope('context-gap-dash', cohort, terms.length, eligible.length, visit),
    rounds,
  })
}

function sentencePack(cohort: LearningModuleCohort, profile: NinjaSkillsProfile, visit = 0): LearningModuleCapability {
  const eligible = distinctTermsByText(cohort.terms).filter((term) => {
    const sentence = term.context?.sentence.trim() || ''
    const tokens = term.context?.tokens || []
    return (
      eligibleGameTier('sentence-scramble', term.tier) &&
      exactContextParts(term) &&
      tokens.length >= 2 &&
      tokens.length <= 64 &&
      tokens.every((token) => token.trim()) &&
      tokens.join('') === sentence
    )
  })
  const terms = rotatingGameTerms('sentence-scramble', eligible, profile.maximumItems['sentence-scramble'], visit)
  if (!terms.length)
    return unavailable(
      'sentence-scramble',
      'Sushi Scramble needs a validated Tier 1 sentence and explicit ordered tokens.',
    )
  const rounds: LearningModuleSequenceRound[] = terms.map((term) => {
    const tokens = term.context!.tokens.map((label, index) => ({
      id: `token:${term.occurrenceId}:${index + 1}`,
      label,
    }))
    return {
      id: `sentence:${term.occurrenceId}`,
      targetId: term.occurrenceId,
      targetText: term.context!.sentence,
      audioText: term.context!.sentence,
      tokens: scrambleTokens(tokens, `${term.occurrenceId}:${visit}`),
      correctTokenIds: tokens.map((token) => token.id),
    }
  })
  return ready({
    moduleId: 'sentence-scramble',
    title: learningModuleCatalogEntry('sentence-scramble').title,
    cohort,
    ...selectedScope('sentence-scramble', cohort, terms.length, eligible.length, visit),
    rounds,
  })
}

function scrambleTokens(tokens: readonly LearningModuleChoice[], seedText: string) {
  const shuffled = [...tokens]
  let seed = 2166136261
  for (const char of seedText) seed = Math.imul(seed ^ char.charCodeAt(0), 16777619) >>> 0
  for (let index = shuffled.length - 1; index > 0; index--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    const next = seed % (index + 1)
    ;[shuffled[index], shuffled[next]] = [shuffled[next], shuffled[index]]
  }
  if (shuffled.every((token, index) => token.label === tokens[index].label)) {
    const other = shuffled.findIndex((token) => token.label !== shuffled[0].label)
    if (other > 0) [shuffled[0], shuffled[other]] = [shuffled[other], shuffled[0]]
  }
  return shuffled
}

export function learningModuleCapabilities(
  cohort: LearningModuleCohort | null,
  profile: NinjaSkillsProfile,
): readonly LearningModuleCapability[] {
  return LEARNING_MODULE_CATALOG.filter(entry => learningModuleVisible(entry.id, profile.grade)).map((entry) => learningModuleCapability(entry.id, cohort, profile))
}

export function learningModuleCapability(
  id: LearningModuleId,
  cohort: LearningModuleCohort | null,
  profile: NinjaSkillsProfile,
  visit = 0,
  pinned = false,
): LearningModuleCapability {
  if (!cohort || !cohort.provenance.length || cohort.grade !== profile.grade)
    return unavailable(id, `Validated ${profile.grade} source targets are needed for this game.`)
  const builders = {
    'radical-forge': forgePack,
    'dictation-streak': dictationPack,
    'speed-match': speedMatchPack,
    'target-blast': targetBlastPack,
    'memory-flip': memoryPack,
    'context-gap-dash': contextPack,
    'sentence-scramble': sentencePack,
  }
  // A saved pack must not gain new supporting language when a catalog grows.
  // Fresh launches hydrate once; review rebuilds only the captured teaching data.
  const supported = pinned ? cohort : withSupplementalContent(cohort)
  return builders[id](
    !pinned && id === 'dictation-streak' ? withDictationContent(supported) : supported,
    profile,
    visit,
  )
}

function forgePack(cohort: LearningModuleCohort, profile: NinjaSkillsProfile, visit = 0): LearningModuleCapability {
  if (profile.grade !== 'Kindergarten') return unavailable('radical-forge', 'Radical Forge is available in Kindergarten.')
  const eligible = distinctTermsByText(cohort.terms.filter(term => term.tier === 'tier-1' && term.role !== 'choice-only')).filter(term => supportedForgeWord(term.text) && (Array.from(term.text).length === 1 || Boolean(term.meaning && term.pinyinText)))
  const terms = rotatingGameTerms('radical-forge', eligible, profile.maximumItems['radical-forge'], visit)
  if (!terms.length) return unavailable('radical-forge', 'Stroke pieces for these assigned writing words are not ready yet.')
  return ready({ moduleId: 'radical-forge', title: learningModuleCatalogEntry('radical-forge').title, cohort,
    ...selectedScope('radical-forge', cohort, terms.length, eligible.length, visit),
    rounds: terms.map(term => ({ id: `forge:${term.occurrenceId}`, targetId: term.occurrenceId, targetText: term.text, audioText: term.text,
      ...(term.meaning ? { cueText: term.meaning } : {}), ...(term.pinyinText ? { pinyinText: term.pinyinText } : {}) })) })
}

export function learningModuleActivities<Launch>(
  cohort: LearningModuleCohort | null,
  profile: NinjaSkillsProfile,
  launch: (pack: LearningModulePack) => Launch,
): LearningHubActivity<Launch>[] {
  return learningModuleCapabilities(cohort, profile).map((capability) => {
    const entry = learningModuleCatalogEntry(
      capability.status === 'ready' ? capability.pack.moduleId : capability.moduleId,
    )
    return {
      id: `learning-module:${entry.id}`,
      eyebrow: entry.eyebrow,
      title: entry.title,
      description: entry.description,
      icon: entry.icon,
      ...(capability.status === 'unavailable'
        ? { note: capability.reason }
        : capability.pack.scopeNote
          ? { note: capability.pack.scopeNote }
          : {}),
      action:
        capability.status === 'ready'
          ? { kind: 'launch', label: `Start ${entry.title}`, launch: launch(capability.pack) }
          : { kind: 'disabled', label: 'Coming soon', reason: capability.reason },
    }
  })
}
