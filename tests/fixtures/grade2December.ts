import { buildCurriculumSnapshot } from '../../backend/betaCurriculum.ts'
import { GRADE2_DECK_ID } from '../../src/config.ts'
import { novemberGrade2 } from './grade2November.ts'

const text = (...content: string[]) => ({
  text: { textElements: content.map((value) => ({ textRun: { content: value } })) },
})

/** Only the teacher's December 7 Mandarin vocabulary cells. The stroke-order
 * link on that slide independently lists 年、月、日、开始、吃、走路、去. */
export function decemberGrade2Snapshot(includeNovember = false) {
  return buildCurriculumSnapshot(
    'Grade 2',
    {
      sourceType: 'google-slides',
      presentationId: GRADE2_DECK_ID,
      slides: [
        ...(includeNovember ? novemberGrade2.slides : []),
        {
          objectId: 'h4f9df1c230d0ebf8_0_0',
          pageElements: [
            { shape: text('Week 12/7-12/11\n') },
            {
              table: {
                tableRows: [
                  { tableCells: [text('Mandarin\n')] },
                  {
                    tableCells: [
                      text('Vocabulary\n'),
                      text(
                        'Tier 1',
                        ': 年，（月，日）开始，吃，走路，去\n',
                        'Tier 2: 美国，出生，散步，公园，可爱，带......去......\n',
                        'Tier 3: 旧金山，牙齿，固体，滑雪，打雪仗，幼儿园，纽约，高楼\n',
                      ),
                    ],
                  },
                ],
              },
            },
          ],
        },
      ],
    },
    '2026-12-07T18:00:00Z',
  )
}
