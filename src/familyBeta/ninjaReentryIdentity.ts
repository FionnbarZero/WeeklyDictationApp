import type { AcquisitionTarget } from '../acquisition/contracts.ts'
import { acquisitionDigest } from '../acquisition/persistence/identity.ts'

/** A teacher revision can give the same week a different ordered word set. */
export function ninjaReentryModule(channel: 'writing' | 'reading', words: readonly AcquisitionTarget[]) {
  return `ninja-reentry-${channel}-${acquisitionDigest(words.map(({ id, text }) => [id, text]))}`
}

export function isNinjaReentryWriting(module: string) {
  return /^ninja-reentry-writing-[a-f0-9]{16}(?::restart-[a-f0-9]{16})?$/.test(module)
}

export function isNinjaReentryReading(module: string) {
  return /^ninja-reentry-reading-[a-f0-9]{16}(?::restart-[a-f0-9]{16})?$/.test(module)
}
