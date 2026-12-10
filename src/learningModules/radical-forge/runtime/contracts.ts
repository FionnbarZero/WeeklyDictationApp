export type ForgePoint = readonly [x: number, y: number]
export type ForgeDrawing = ForgePoint[][]
export type ForgeProfileId = 'kinder' | 'grade-2'
export type ForgeGameId = 'radical-forge-kinder' | 'radical-forge-grade-2'

export type ForgeHelpEvent = {
  readonly phase: 'puzzle' | 'write'
  readonly level: number
  readonly strokeNumber: number
  readonly pieceId?: string
  readonly characterIndex?: number
}

export type ForgeSupport = {
  readonly helpUsed: boolean
  readonly hintCount: number
  readonly hints: readonly ForgeHelpEvent[]
}

export type ForgePiece = {
  readonly id: string
  readonly strokeIndices: readonly number[]
  readonly color: string
}

export type ForgeTarget = {
  readonly id: string
  readonly targetText: string
  readonly word: string
  readonly wordCharacterIndex?: number
  readonly wordCharacterCount?: number
  readonly pinyin: string
  readonly meaning: string
  readonly reward: 'tree' | 'bridge' | 'car' | 'lantern'
  readonly audioSrc: string
  readonly outlines: readonly string[]
  readonly outlineLayout?: { readonly scale: number; readonly x: number; readonly y: number }
  readonly strokes: readonly (readonly ForgePoint[])[]
  readonly pieces: readonly ForgePiece[]
  readonly source: { readonly provider: 'Hanzi Writer Data'; readonly version: string; readonly url: string }
}

export type ForgeAttempt = {
  readonly gameId: ForgeGameId
  readonly promptId: string
  readonly targetId: string
  readonly correct: boolean
  readonly response: readonly string[]
  readonly assessmentMode: 'self-assessment'
  readonly support?: ForgeSupport
  readonly responseKind?: 'character' | 'word'
  readonly word?: string
  readonly characters?: readonly {
    readonly targetId: string
    readonly targetText: string
    readonly response: readonly string[]
  }[]
}

export type ForgeSummary = {
  readonly gameId: ForgeGameId
  readonly attempted: number
  readonly correct: number
  readonly attempts: readonly ForgeAttempt[]
}

export type RadicalForgeProps = {
  readonly completionLabel?: string
  readonly profileId?: ForgeProfileId
  readonly lessonLabel?: string
  readonly lessonMode?: 'characters' | 'word'
  readonly playWord?: (word: string) => void | Promise<void>
  readonly stopWord?: () => void
  readonly targets?: readonly ForgeTarget[]
  readonly onExit: () => void
  readonly onAttempt?: (attempt: ForgeAttempt) => void
  readonly onComplete: (summary: ForgeSummary) => void
}
