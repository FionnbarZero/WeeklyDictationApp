import type { BetaGrade } from '../familyBeta/model.ts'
import { learningModuleCapability } from '../ninjaSkills/content.ts'
import type { LearningModulePack } from '../ninjaSkills/contracts.ts'
import { NINJA_SKILLS_PROFILES } from '../ninjaSkills/profiles.ts'

type RotationStore = Pick<Storage, 'getItem' | 'setItem'>

/** Share assignment history across Spirit Realm games. Words never assigned to
 * this child come first, then the words least recently offered. Opening menus,
 * pausing, and returning from a report never reserve a new round. */
function reserve<T>(
  storage: RotationStore,
  child: string,
  grade: BetaGrade,
  choose: (rank: (word: string) => number) => { game: T; words: string[] },
) {
  if (!child) throw new Error('Choose a child before opening a Spirit Realm game.')
  const key = `family-beta-activity:${child}:spirit-word-rotation-v1:${grade}`
  const raw = storage.getItem(key)
  const history: unknown = raw === null ? [] : JSON.parse(raw)
  if (!Array.isArray(history) || history.some((word) => typeof word !== 'string'))
    throw new Error('The saved Spirit Realm word order could not be read.')
  const ranks = new Map(history.map((word: string, i: number) => [word, i]))
  const { game, words } = choose((word) => ranks.get(word) ?? -1)
  const assigned = new Set(words)
  // Move the opening prompt to the end as well, so small pools vary their
  // starting word even when the entire eligible pool fits in every round.
  const updated = [...history.filter((word) => !assigned.has(word)), ...words.slice(1), ...words.slice(0, 1)]
  const encoded = JSON.stringify(updated)
  storage.setItem(key, encoded)
  if (storage.getItem(key) !== encoded) throw new Error('The new Spirit Realm round could not be saved.')
  return game
}

export function reserveMaintenanceGame(
  storage: RotationStore,
  child: string,
  grade: BetaGrade,
  pack: LearningModulePack,
) {
  return reserve(storage, child, grade, (rank) => {
    const terms = [...pack.cohort.terms].sort((a, b) => rank(a.text) - rank(b.text))
    const next = learningModuleCapability(pack.moduleId, { ...pack.cohort, terms }, NINJA_SKILLS_PROFILES[grade])
    if (next.status !== 'ready') throw new Error(next.reason)
    const byId = new Map(terms.map((term) => [term.occurrenceId, term.text]))
    const prompts = 'pairs' in next.pack ? next.pack.pairs : next.pack.rounds
    return { game: next.pack, words: prompts.map((prompt) => byId.get(prompt.targetId)!) }
  })
}

export function reserveSpiritListening(storage: RotationStore, child: string, grade: BetaGrade, pool: string[]) {
  return reserve(storage, child, grade, (rank) => {
    const words = [...new Set(pool)].sort((a, b) => rank(a) - rank(b)).slice(0, 5)
    return { game: words, words }
  })
}
