import { readFileSync } from 'node:fs'
import { GRADE2_DECK_ID } from '../../src/config.ts'
import { buildCurriculumSnapshot } from '../../backend/betaCurriculum.ts'

const weeks = JSON.parse(readFileSync(new URL('./grade2-november-vocabulary.json', import.meta.url), 'utf8')) as {
  objectId: string
  week: string
  vocabulary: string[][]
}[]
const text = (...runs: string[]) => ({ text: { textElements: runs.map((content) => ({ textRun: { content } })) } })
const legend = { shape: text('Tier 1: I can say, read, listen, and write.  Tier 2: I can say, read, and listen.') }

// Teacher vocabulary cells retain their original formatting boundaries. Other
// subjects and the legend are exclusion probes, in alternating slide order.
export const novemberGrade2 = {
  sourceType: 'google-slides' as const,
  presentationId: GRADE2_DECK_ID,
  slides: weeks.map(({ objectId, week, vocabulary }, i) => {
    const mandarin = {
      table: {
        tableRows: [{ tableCells: [text('Mandarin')] }, { tableCells: vocabulary.map((runs) => text(...runs)) }],
      },
    }
    const other = { table: { tableRows: [{ tableCells: [text('Math'), text('Tier 1: 无关')] }] } }
    return {
      objectId,
      pageElements: [{ shape: text(week) }, ...(i % 2 ? [mandarin, legend, other] : [legend, other, mandarin])],
    }
  }),
}
export const novemberGrade2Snapshot = () => buildCurriculumSnapshot('Grade 2', novemberGrade2, '2026-12-02T18:00:00Z')
