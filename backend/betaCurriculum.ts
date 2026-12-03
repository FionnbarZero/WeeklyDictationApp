import { createHash } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import {
  sourceIds,
  inspectSnapshot,
  retainsCurriculumWeeks,
  type CurriculumSnapshot,
} from '../src/familyBeta/curriculum.ts'
import type { BetaGrade } from '../src/familyBeta/model.ts'
import type { CurriculumSourcePayload, SheetSourceUnit } from '../src/curriculum/model.ts'
import { projectGrade2CurriculumPresentation } from '../src/curriculum/grade2CurriculumSnapshot.ts'
import { slideText } from '../src/slidesImporter.ts'

export function projectCurriculum(grade: BetaGrade, payload: CurriculumSourcePayload): CurriculumSourcePayload {
  if (grade === 'Kindergarten') {
    if (payload.sourceType !== 'google-sheets') throw new Error('Expected a Google Sheet.')
    return {
      spreadsheetId: payload.spreadsheetId,
      sourceType: 'google-sheets',
      sheets: (payload.sheets || []).map((sheet) => {
        const rows = sheet.values || []
        const heading = rows.findIndex((row) =>
          row.some((cell) => typeof cell === 'string' && /^Mandarin\s*$/i.test(cell.trim())),
        )
        if (heading < 0) return { ...sheet, values: [] }
        const column = rows[heading].findIndex((cell) => typeof cell === 'string' && /^Mandarin\s*$/i.test(cell.trim()))
        return {
          sheetId: sheet.sheetId,
          title: sheet.title,
          values: [['Mandarin'], [rows[heading + 1]?.[column] || '']],
        }
      }),
    }
  }
  if (payload.sourceType !== 'google-slides') throw new Error('Expected Google Slides.')
  if (grade === 'Grade 2') return { sourceType: 'google-slides', ...projectGrade2CurriculumPresentation(payload) }
  return {
    ...payload,
    slides: (payload.slides || []).map((slide) => ({
      objectId: slide.objectId,
      pageElements: (slide.pageElements || []).filter((element) => {
        const e = element as { shape?: unknown; table?: { tableRows?: unknown[] } }
        return e.shape
          ? /^Week\s/i.test(slideText({ pageElements: [element] }).trim())
          : e.table
            ? /Mandarin/.test(JSON.stringify(e.table.tableRows?.[0]))
            : false
      }),
    })),
  }
}

export function buildCurriculumSnapshot(
  grade: BetaGrade,
  payload: CurriculumSourcePayload,
  sourceModifiedAt: string,
  now = new Date(),
): CurriculumSnapshot {
  const projected = projectCurriculum(grade, payload)
  const snapshot: CurriculumSnapshot = {
    schema: 1,
    grade,
    sourceId: sourceIds[grade],
    retrievedAt: now.toISOString(),
    sourceModifiedAt,
    contentSha256: createHash('sha256').update(JSON.stringify(projected)).digest('hex'),
    payload: projected,
  }
  inspectSnapshot(snapshot)
  return snapshot
}

/** Carry the last validated targets for a revised tab into the next reinforcement cycle.
 * The original tab identity stays with the words. The current calendar still follows Google. */
export function prepareCurriculumRefresh(previous: CurriculumSnapshot, incoming: CurriculumSnapshot) {
  if (Date.parse(previous.retrievedAt) > Date.parse(incoming.retrievedAt))
    throw new Error('Refusing an older curriculum refresh.')
  const old = inspectSnapshot(previous)
  let snapshot = incoming
  let next = inspectSnapshot(snapshot)
  if (
    incoming.grade === 'Kindergarten' &&
    incoming.payload.sourceType === 'google-sheets' &&
    previous.payload.sourceType === 'google-sheets'
  ) {
    const previousSheets = new Map(
      [...(previous.payload.sheets || []), ...(previous.payload.reviewSheets || [])].map((sheet) => [
        String(sheet.sheetId),
        sheet,
      ]),
    )
    const previousLessons = new Map(old.practiceDatasets.map((dataset) => [dataset.id, dataset]))
    const reviewSheets: SheetSourceUnit[] = []
    for (const candidate of next.candidates) {
      if (candidate.status !== 'no-instruction' || !candidate.datasetId) continue
      const prior = previousLessons.get(candidate.datasetId)
      const sheet = previousSheets.get(candidate.source.sourceUnitId)
      if (prior?.source?.sourceUnitId === candidate.source.sourceUnitId && sheet) reviewSheets.push(sheet)
    }
    if (reviewSheets.length) {
      const payload = { ...incoming.payload, reviewSheets }
      snapshot = {
        ...incoming,
        payload,
        contentSha256: createHash('sha256').update(JSON.stringify(payload)).digest('hex'),
      }
      next = inspectSnapshot(snapshot)
    }
  }
  if (!retainsCurriculumWeeks(old, next)) throw new Error('Curriculum refresh would remove a valid week.')
  return snapshot
}

export async function publishCurriculumSnapshot(path: string, snapshot: CurriculumSnapshot) {
  inspectSnapshot(snapshot)
  let old: CurriculumSnapshot | undefined
  try {
    old = JSON.parse(await readFile(path, 'utf8')) as CurriculumSnapshot
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
  }
  if (old) snapshot = prepareCurriculumRefresh(old, snapshot)
  await mkdir(dirname(path), { recursive: true })
  const temporary = `${path}.${process.pid}.tmp`
  await writeFile(temporary, `${JSON.stringify(snapshot, null, 2)}\n`)
  await rename(temporary, path)
}
