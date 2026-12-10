import type { ForgePoint, ForgeTarget } from './contracts'

export type StrokeRejection = 'order' | 'direction' | 'shape' | 'complete'
type Match = { fits: boolean; score: number; forward: boolean }

// Match the precision retained by inkPath before accepting or displaying ink.
export function recordedStroke(points: readonly ForgePoint[]): ForgePoint[] {
  return points.map(([x, y]) => [Number(x.toFixed(2)), Number(y.toFixed(2))])
}

function distance(a: ForgePoint, b: ForgePoint) {
  return Math.hypot(a[0] - b[0], a[1] - b[1])
}

function length(points: readonly ForgePoint[]) {
  return points.slice(1).reduce((sum, point, index) => sum + distance(points[index], point), 0)
}

function distanceToPath(point: ForgePoint, path: readonly ForgePoint[]) {
  let nearest = Infinity
  for (let index = 1; index < path.length; index++) {
    const start = path[index - 1],
      end = path[index]
    const dx = end[0] - start[0],
      dy = end[1] - start[1]
    const magnitude = dx * dx + dy * dy
    const t = magnitude
      ? Math.max(0, Math.min(1, ((point[0] - start[0]) * dx + (point[1] - start[1]) * dy) / magnitude))
      : 0
    nearest = Math.min(nearest, distance(point, [start[0] + t * dx, start[1] + t * dy]))
  }
  return nearest
}

function deviation(points: readonly ForgePoint[], path: readonly ForgePoint[]) {
  const step = Math.max(1, Math.floor(points.length / 24))
  const samples = points.filter((_, index) => index % step === 0 || index === points.length - 1)
  return samples.reduce((sum, point) => sum + distanceToPath(point, path), 0) / samples.length
}

function matchStroke(drawn: readonly ForgePoint[], guide: readonly ForgePoint[]): Match {
  if (drawn.length < 2 || guide.length < 2) return { fits: false, score: Infinity, forward: false }
  const from = drawn[0],
    to = drawn[drawn.length - 1]
  const start = guide[0],
    end = guide[guide.length - 1]
  const ratio = length(drawn) / length(guide)
  const startDistance = distance(from, start),
    endDistance = distance(to, end)
  const pathDeviation = deviation(drawn, guide),
    coverageDeviation = deviation(guide, drawn)
  const forward = (to[0] - from[0]) * (end[0] - start[0]) + (to[1] - from[1]) * (end[1] - start[1]) > 0
  return {
    fits:
      forward &&
      startDistance <= 16 &&
      endDistance <= 16 &&
      ratio >= 0.45 &&
      ratio <= 2 &&
      pathDeviation <= 9 &&
      coverageDeviation <= 9,
    score: startDistance + endDistance + pathDeviation + coverageDeviation + Math.abs(Math.log(ratio)) * 4,
    forward,
  }
}

// Only the next source-ordered stroke can be accepted. Comparing other strokes
// prevents a nearby parallel stroke from being credited as the expected one.
export function assessNextStroke(
  target: Pick<ForgeTarget, 'strokes'>,
  drawn: readonly ForgePoint[],
  acceptedCount: number,
): { accepted: boolean; reason?: StrokeRejection } {
  const guide = target.strokes[acceptedCount]
  if (!guide) return { accepted: false, reason: 'complete' }
  const expected = matchStroke(drawn, guide)
  const belongsElsewhere = target.strokes.some((stroke, index) => {
    if (index === acceptedCount) return false
    const other = matchStroke(drawn, stroke)
    return other.fits && (!expected.fits || other.score + 1 < expected.score * 0.8)
  })
  if (belongsElsewhere) return { accepted: false, reason: 'order' }
  if (!expected.forward) return { accepted: false, reason: 'direction' }
  return expected.fits ? { accepted: true } : { accepted: false, reason: 'shape' }
}
