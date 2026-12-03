import { buildCurriculumSnapshot } from '../../backend/betaCurriculum.ts'
import { KINDERGARTEN_SHEETS_ID } from '../../src/config.ts'
import type { SheetSourceUnit } from '../../src/curriculum/model.ts'

export function tab(sheetId: number, title: string, content: string): SheetSourceUnit {
  return { sheetId, title, values: [['Mandarin'], [content]] }
}

export const october = tab(
  1920432369,
  'Week 11 10/26',
  'Unit 2: Needs and Environment\nWriting character 大、马\nHigh frequency word 绿色、黄色、吃',
)
export const project = tab(546918657, 'Week 12 11/02', 'Unit 2: Needs and Environment\n- Final Project Creating')
export const oldWords = tab(
  804009333,
  'Week 14 11/16',
  'Unit 3 Long Ago and Now\nWriting character 木、车\nHigh frequency word 玩具、汽车、方',
)
export const assessment = tab(804009333, 'Week 14 11/16', 'Unit 2 End of Unit Assessment')
export const crafts = tab(830074174, 'Week 15 11/23', 'Thanksgiving Crafts')
export const newWords = tab(
  1195986455,
  'Week 16 11/30',
  'Unit 3 Long Ago and Now\n- Transportation\n- Writing character 火、飞\n- High frequency word 火车、飞机、看',
)

export function weeklyPlan(sheets: SheetSourceUnit[], date = '2026-12-02') {
  return buildCurriculumSnapshot(
    'Kindergarten',
    { sourceType: 'google-sheets', spreadsheetId: KINDERGARTEN_SHEETS_ID, sheets },
    '',
    new Date(date + 'T18:00:00Z'),
  )
}
