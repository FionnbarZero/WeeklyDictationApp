import { assessNextStroke } from '../learningModules/radical-forge/runtime/strokeAssessment.ts'
import type { ForgePoint } from '../learningModules/radical-forge/runtime/contracts.ts'
import type { LearningModuleAttempt, LearningModulePack } from './contracts.ts'
import { RADICAL_FORGE_FACTS } from './radicalForgeFacts.ts'

/** Validate transient ink, then let the shared ledger retain only reviewed facts. */
export function reviewForgeWriting(
  pack: Extract<LearningModulePack, { moduleId: 'radical-forge' }>,
  attempt: LearningModuleAttempt,
) {
  const round = pack.rounds.find((item) => item.id === attempt.promptId && item.targetId === attempt.targetId)
  const paths = attempt.response
  if (
    !round ||
    !Array.isArray(paths) ||
    paths.length > 64 ||
    attempt.assessmentMode !== 'self-assessment' ||
    typeof attempt.correct !== 'boolean'
  )
    throw new Error('This writing response belongs to a different word.')
  let offset = 0
  for (const character of Array.from(round.targetText)) {
    const guide = RADICAL_FORGE_FACTS[character as keyof typeof RADICAL_FORGE_FACTS]
    if (!guide) throw new Error('This word has no verified writing guide.')
    for (let stroke = 0; stroke < guide.strokes.length; stroke++) {
      const path: unknown = paths[offset++]
      if (typeof path !== 'string' || path.length > 32768) throw new Error('Invalid writing path.')
      const matches = [...path.matchAll(/([ML])(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g)]
      if (
        matches.length < 2 ||
        matches.length > 2048 ||
        matches.map((match) => match[0]).join(' ') !== path ||
        matches.some((match, index) => match[1] !== (index ? 'L' : 'M'))
      )
        throw new Error('Invalid writing path.')
      const points: ForgePoint[] = matches.map((match) => [Number(match[2]), Number(match[3])])
      if (points.some((point) => point.some((coordinate) => !Number.isFinite(coordinate))))
        throw new Error('Invalid writing coordinates.')
      if (!assessNextStroke(guide, points, stroke).accepted)
        throw new Error('The writing must follow the word’s verified stroke order.')
    }
  }
  if (offset !== paths.length) throw new Error('Finish every character in this word before saving.')
  return attempt.correct
}
