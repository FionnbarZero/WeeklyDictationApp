import { activityClock } from '../../../activity/activityLifecycle.ts'
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import type { ForgeDrawing, ForgePiece, ForgePoint, ForgeTarget } from './contracts'
import { clientToBoard, pieceAnchor } from './puzzle'
import { assessNextStroke, recordedStroke, type StrokeRejection } from './strokeAssessment'
import { HINT_STROKE_MS, type HintMode } from './useHints'

export function Grid() {
  return (
    <g className="rf-grid" aria-hidden="true">
      <path d="M50 0v100M0 50h100M0 0l100 100M100 0 0 100" />
    </g>
  )
}

export function Outlines({
  target,
  pieces = target.pieces,
  centered = false,
}: {
  readonly target: ForgeTarget
  readonly pieces?: readonly ForgePiece[]
  readonly centered?: boolean
}) {
  const anchor = centered && pieces.length === 1 ? pieceAnchor(target, pieces[0]) : [50, 50]
  const layout = target.outlineLayout || { scale: 1, x: 0, y: 0 }
  return (
    <g transform={`translate(${50 - anchor[0]} ${50 - anchor[1]})`}>
      <g transform={`translate(${layout.x} ${layout.y}) scale(${layout.scale})`}>
        <g transform="translate(0 90) scale(.1 -.1)">
          {pieces.map((piece) => (
            <g key={piece.id} fill={piece.color} data-piece-id={piece.id}>
              {piece.strokeIndices.map((index) => (
                <path key={index} d={target.outlines[index]} />
              ))}
            </g>
          ))}
        </g>
      </g>
    </g>
  )
}

export function inkPath(stroke: readonly ForgePoint[]) {
  return stroke.map(([x, y], index) => `${index ? 'L' : 'M'}${x.toFixed(2)} ${y.toFixed(2)}`).join(' ')
}

export function Ink({ drawing }: { readonly drawing: ForgeDrawing }) {
  return (
    <g className="rf-ink">
      {drawing.map((stroke, index) => (
        <path key={index} d={inkPath(stroke)} />
      ))}
    </g>
  )
}

function StrokeHint({
  target,
  strokeIndex,
  mode,
  requestId,
  onAnimationEnd,
}: {
  readonly target: ForgeTarget
  readonly strokeIndex: number
  readonly mode: HintMode
  readonly requestId: number
  readonly onAnimationEnd: () => void
}) {
  const clipId = `rf-help-${useId().replace(/:/g, '')}`
  const stroke = target.strokes[strokeIndex]
  if (!stroke || !['start', 'stroke', 'stroke-hold'].includes(mode)) return null
  if (mode === 'start')
    return <circle className="rf-writing-help-dot" cx={stroke[0][0]} cy={stroke[0][1]} r="2.4" aria-hidden="true" />
  const layout = target.outlineLayout || { scale: 1, x: 0, y: 0 }
  return (
    <g className="rf-writing-hint" aria-hidden="true" key={requestId}>
      <defs>
        <clipPath id={clipId} clipPathUnits="userSpaceOnUse">
          <path
            d={target.outlines[strokeIndex]}
            transform={`translate(${layout.x} ${layout.y}) scale(${layout.scale}) translate(0 90) scale(.1 -.1)`}
          />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clipId})`}>
        <path
          className={`rf-writing-hint-path${mode === 'stroke-hold' ? ' is-held' : ''}`}
          d={inkPath(stroke)}
          pathLength={1}
          style={{ animationDuration: `${HINT_STROKE_MS}ms` }}
          onAnimationEnd={(event) => {
            if (event.target === event.currentTarget) onAnimationEnd()
          }}
        />
      </g>
    </g>
  )
}

export function WritingPad({
  target,
  drawing,
  onChange,
  onRejected,
  resetKey,
  hintMode,
  hintRequestId,
  onHintAnimationEnd,
  inputDisabled,
  label,
}: {
  readonly target: ForgeTarget
  readonly drawing: ForgeDrawing
  readonly onChange: (drawing: ForgeDrawing) => void
  readonly onRejected: (reason: StrokeRejection) => void
  readonly resetKey: number
  readonly hintMode: HintMode
  readonly hintRequestId: number
  readonly onHintAnimationEnd: () => void
  readonly inputDisabled: boolean
  readonly label?: string
}) {
  const svg = useRef<SVGSVGElement>(null)
  const pointer = useRef<number | null>(null)
  const points = useRef<ForgePoint[]>([])
  const bounds = useRef<DOMRect | null>(null)
  const livePath = useRef<SVGPathElement>(null)
  const frame = useRef<number | null>(null)
  const [rejected, setRejected] = useState<ForgePoint[] | null>(null)

  const cancel = useCallback(() => {
    const previousPointer = pointer.current
    pointer.current = null
    points.current = []
    bounds.current = null
    if (frame.current !== null) cancelAnimationFrame(frame.current)
    frame.current = null
    livePath.current?.removeAttribute('d')
    if (previousPointer !== null && svg.current?.hasPointerCapture(previousPointer))
      svg.current.releasePointerCapture(previousPointer)
  }, [])

  useLayoutEffect(() => {
    cancel()
    setRejected(null)
    return cancel
  }, [cancel, resetKey])
  useLayoutEffect(() => {
    if (inputDisabled) cancel()
  }, [cancel, inputDisabled])
  useEffect(
    () =>
      activityClock.subscribe((paused) => {
        if (paused) cancel()
      }),
    [cancel],
  )
  useEffect(() => {
    if (!rejected) return
    const timer = activityClock.setTimeout(() => setRejected(null), 700)
    return () => activityClock.clearTimeout(timer)
  }, [rejected])

  function paint() {
    if (frame.current !== null) return
    frame.current = requestAnimationFrame(() => {
      frame.current = null
      if (pointer.current !== null) livePath.current?.setAttribute('d', inkPath(points.current))
    })
  }

  function addPoint(event: PointerEvent<SVGSVGElement>) {
    if (!bounds.current) return
    const point = clientToBoard(event.clientX, event.clientY, bounds.current)
    const previous = points.current[points.current.length - 1]
    if (!previous || Math.hypot(point[0] - previous[0], point[1] - previous[1]) > 0.2) points.current.push(point)
    paint()
  }

  function finish(event: PointerEvent<SVGSVGElement>) {
    if (pointer.current !== event.pointerId) return
    addPoint(event)
    const stroke = recordedStroke(points.current)
    cancel()
    if (stroke.length > 1) {
      const assessment = assessNextStroke(target, stroke, drawing.length)
      if (assessment.accepted) {
        setRejected(null)
        onChange([...drawing, stroke])
      } else {
        setRejected(stroke)
        onRejected(assessment.reason || 'shape')
      }
    }
  }

  return (
    <svg
      className="rf-writing-pad"
      ref={svg}
      viewBox="0 0 100 100"
      role="application"
      aria-label={label || 'Write the whole character from memory'}
      aria-disabled={inputDisabled}
      tabIndex={inputDisabled ? -1 : 0}
      onPointerDown={(event) => {
        if (activityClock.paused) return
        if (
          inputDisabled ||
          drawing.length >= target.strokes.length ||
          pointer.current !== null ||
          (event.pointerType === 'mouse' && event.button !== 0)
        )
          return
        event.preventDefault()
        pointer.current = event.pointerId
        bounds.current = event.currentTarget.getBoundingClientRect()
        event.currentTarget.setPointerCapture(event.pointerId)
        addPoint(event)
      }}
      onPointerMove={(event) => {
        if (pointer.current === event.pointerId) {
          event.preventDefault()
          addPoint(event)
        }
      }}
      onPointerUp={finish}
      onPointerCancel={(event) => {
        if (pointer.current === event.pointerId) cancel()
      }}
      onLostPointerCapture={(event) => {
        if (pointer.current !== event.pointerId) return
        if (event.buttons === 0) finish(event)
        else cancel()
      }}
    >
      <Grid />
      <StrokeHint
        target={target}
        strokeIndex={drawing.length}
        mode={hintMode}
        requestId={hintRequestId}
        onAnimationEnd={onHintAnimationEnd}
      />
      <Ink drawing={drawing} />
      {rejected && <path className="rf-rejected-ink" d={inkPath(rejected)} />}
      <g className="rf-ink">
        <path ref={livePath} className="rf-live-ink" />
      </g>
    </svg>
  )
}
