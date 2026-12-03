import { BETA_GRADES, type BetaGrade } from '../familyBeta/model.ts'

export const spiritWordKey = (child: string, grade: BetaGrade) =>
  `family-beta-activity:${child}:spirit-word-rotation-v1:${grade}`
export function isSpiritWordKey(key: string, child: string) {
  return BETA_GRADES.some((grade) => key === spiritWordKey(child, grade))
}

// Assignment numbers are logical clocks. Offline devices can offer different
// words at the same time, and keep both assignments when they reconnect.
export function readSpiritWordHistory(raw: string | null) {
  const values: unknown = raw === null ? [] : JSON.parse(raw)
  const ranks = new Map<string, number>()
  if (!Array.isArray(values)) throw new Error('The saved Spirit Realm word order could not be read.')
  for (const entry of values) {
    if (
      !Array.isArray(entry) ||
      entry.length !== 2 ||
      typeof entry[0] !== 'string' ||
      !entry[0] ||
      !Number.isSafeInteger(entry[1]) ||
      entry[1] < 1 ||
      ranks.has(entry[0])
    )
      throw new Error('The saved Spirit Realm word order could not be read.')
    ranks.set(entry[0], entry[1])
  }
  return ranks
}

export function encodeSpiritWordHistory(ranks: Map<string, number>) {
  return JSON.stringify([...ranks].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
}

export function mergeSpiritWordHistories(local: string, online: string) {
  const ranks = readSpiritWordHistory(local)
  for (const [word, rank] of readSpiritWordHistory(online)) ranks.set(word, Math.max(rank, ranks.get(word) || 0))
  return encodeSpiritWordHistory(ranks)
}
