import { isNinjaReentryReading } from './ninjaReentryIdentity.ts'
import { packWritingWorkspace, unpackWritingWorkspace } from './writingWorkspaceCodec.ts'

type HistoryRecord = {
  schema: number
  envelope: { activityModule: string }
  assessments: unknown[]
  reviewedTrials: unknown[]
}

/** Both the device and cloud keep the same lossless checkpoint. The envelope
 * stays visible for ownership checks; only repetitive reviewed facts are packed. */
export function encodeAcquisitionRecord(record: HistoryRecord) {
  const raw = JSON.stringify(record)
  if (record.schema !== 1 || !isNinjaReentryReading(record.envelope.activityModule) || raw.length < 350_000) return raw
  const { assessments, reviewedTrials, ...header } = record
  return JSON.stringify({
    ...header,
    packedReviews: packWritingWorkspace(JSON.stringify([assessments, reviewedTrials])),
  })
}

export function decodeAcquisitionRecord(raw: string) {
  const record = JSON.parse(raw)
  if (!record || typeof record !== 'object' || !('packedReviews' in record)) return record
  if (
    record.schema !== 1 ||
    !isNinjaReentryReading(record.envelope?.activityModule) ||
    'assessments' in record ||
    'reviewedTrials' in record
  )
    throw new Error('This reading checkpoint is inconsistent. Your saved work was preserved.')
  const { packedReviews, ...header } = record
  const history = JSON.parse(unpackWritingWorkspace(packedReviews))
  if (
    !Array.isArray(history) ||
    history.length !== 2 ||
    !history.every(Array.isArray) ||
    !Number.isSafeInteger(header.envelope.revision) ||
    history[0].length > history[1].length ||
    history[1].length > header.envelope.revision
  )
    throw new Error('This reading history could not be opened. Your saved work was preserved.')
  return { ...header, assessments: history[0], reviewedTrials: history[1] }
}
