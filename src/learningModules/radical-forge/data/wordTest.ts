import { GRADE_2_DEC_7_TARGETS } from './grade2Dec7'

// Reuse the verified outlines, stroke groups and full-word recording. To try
// another word, select all of its character rounds in word order here.
export const WORD_TEST_TEMPLATE = {
  id: 'two-character-test',
  label: 'TWO-CHARACTER WORD TEST',
  word: '开始',
  targets: GRADE_2_DEC_7_TARGETS.filter((target) => target.word === '开始').map((target) => ({
    ...target,
    id: `word-test-${target.id}`,
    reward: 'car' as const,
  })),
} as const
