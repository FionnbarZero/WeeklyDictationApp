import type { ForgePiece, ForgePoint, ForgeTarget } from './contracts'

export const DEMO_LEAD_IN_MS = 900
export const DEMO_PICKUP_MS = 700
export const DEMO_MOVE_MS = 1800
export const DEMO_PAUSE_MS = 900
export const REVEAL_MS = 3500
export const SNAP_DISTANCE = 15

export function nextPuzzlePiece(target: ForgeTarget, placed: readonly string[]): ForgePiece | undefined {
  const acceptedStrokes = target.pieces
    .filter((piece) => placed.includes(piece.id))
    .reduce((count, piece) => count + piece.strokeIndices.length, 0)
  return target.pieces.find((piece) => piece.strokeIndices[0] === acceptedStrokes && !placed.includes(piece.id))
}

export function pieceAnchor(target: ForgeTarget, piece: ForgePiece): ForgePoint {
  const points = piece.strokeIndices.flatMap((index) => target.strokes[index])
  return [
    (Math.min(...points.map((point) => point[0])) + Math.max(...points.map((point) => point[0]))) / 2,
    (Math.min(...points.map((point) => point[1])) + Math.max(...points.map((point) => point[1]))) / 2,
  ]
}

export function clientToBoard(
  clientX: number,
  clientY: number,
  bounds: Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>,
): ForgePoint {
  return [((clientX - bounds.left) / bounds.width) * 100, ((clientY - bounds.top) / bounds.height) * 100]
}

export function pieceFits(target: ForgeTarget, piece: ForgePiece, point: ForgePoint): boolean {
  const anchor = pieceAnchor(target, piece)
  return Math.hypot(point[0] - anchor[0], point[1] - anchor[1]) <= SNAP_DISTANCE
}

export function validateTargets(targets: readonly ForgeTarget[]): boolean {
  return (
    targets.length > 0 &&
    new Set(targets.map((target) => target.id)).size === targets.length &&
    targets.every((target) => {
      const covered = target.pieces.flatMap((piece) => [...piece.strokeIndices]).sort((a, b) => a - b)
      return (
        target.targetText &&
        target.word &&
        target.audioSrc &&
        target.strokes.length > 0 &&
        target.outlines.length === target.strokes.length &&
        target.strokes.every((stroke) => stroke.length >= 2) &&
        target.pieces.length > 0 &&
        new Set(target.pieces.map((piece) => piece.id)).size === target.pieces.length &&
        target.pieces.every(
          (piece) =>
            piece.strokeIndices.length > 0 &&
            piece.strokeIndices.every((strokeIndex, index) => strokeIndex === piece.strokeIndices[0] + index),
        ) &&
        covered.length === target.strokes.length &&
        covered.every((value, index) => value === index)
      )
    })
  )
}
