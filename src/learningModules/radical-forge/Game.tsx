import { activityClock } from '../../activity/activityLifecycle.ts'
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
} from 'react'
import {
  ArrowRight,
  Check,
  CheckCheck,
  Eraser,
  Eye,
  Flame,
  Hammer,
  Lightbulb,
  PencilLine,
  RotateCcw,
  Sparkles,
  Undo2,
  Volume2,
} from 'lucide-react'
import { KINDER_WEEK_17 } from './data/kinderWeek17'
import { GRADE_2_DEC_7_TARGETS } from './data/grade2Dec7'
import { WORD_TEST_TEMPLATE } from './data/wordTest'
import { ForgeShell } from './runtime/GameShell'
import { CreationChallenge, type CreationKind } from './CreationChallenge'
import { WordWritingRound } from './WordWritingRound'
import type {
  ForgeAttempt,
  ForgeDrawing,
  ForgeHelpEvent,
  ForgePiece,
  ForgePoint,
  ForgeTarget,
  RadicalForgeProps,
} from './runtime/contracts'
import {
  clientToBoard,
  DEMO_LEAD_IN_MS,
  DEMO_MOVE_MS,
  DEMO_PAUSE_MS,
  DEMO_PICKUP_MS,
  nextPuzzlePiece,
  pieceAnchor,
  pieceFits,
  REVEAL_MS,
  validateTargets,
} from './runtime/puzzle'
import { Grid, Ink, Outlines, WritingPad, inkPath } from './runtime/WritingPad'
import { playCreationSound, playRetrySound } from './runtime/feedback'
import { HINT_MOVE_MS, HINT_RETURN_MS, useHints } from './runtime/useHints'
import './styles.css'

type Phase = 'word-intro' | 'preview' | 'puzzle' | 'reveal' | 'write' | 'check' | 'word-write' | 'reward' | 'complete'
type Drag = {
  pieceId: string
  pointerId: number
  x: number
  y: number
  originX: number
  originY: number
  moved: boolean
}
type DemoStage = 'waiting' | 'highlight' | 'moving' | 'settled' | 'finished'
type DemoFlight = { left: number; top: number; size: number; dx: number; dy: number; scale: number }

function pieceLabel(piece: ForgePiece) {
  return piece.strokeIndices.length > 1
    ? `Strokes ${piece.strokeIndices[0] + 1}–${piece.strokeIndices[piece.strokeIndices.length - 1] + 1}`
    : `Stroke ${piece.strokeIndices[0] + 1}`
}

function VocabularyWord({ target }: { readonly target: ForgeTarget }) {
  const characters = Array.from(target.word)
  return (
    <>
      {characters.map((character, index) => (
        <b
          key={index}
          className={characters.length > 1 && index === (target.wordCharacterIndex || 0) ? 'is-current' : undefined}
        >
          {character}
        </b>
      ))}
    </>
  )
}

function WordProgress({
  position,
  total,
  confirmed = false,
}: {
  readonly position: number
  readonly total: number
  readonly confirmed?: boolean
}) {
  return (
    <div
      className="rf-word-progress"
      role="group"
      aria-label={`Word progress: character ${position + 1} of ${total}${confirmed ? ', finished' : ''}`}
    >
      <span>
        Character {position + 1} of {total}
      </span>
      {Array.from({ length: total }, (_, index) => (
        <i
          key={index}
          className={
            index < position || (index === position && confirmed) ? 'is-done' : index === position ? 'is-current' : ''
          }
          aria-hidden="true"
        >
          {index < position || (index === position && confirmed) ? <Check size={15} /> : index + 1}
        </i>
      ))}
    </div>
  )
}

function Craft({
  kind,
  small = false,
  color,
}: {
  readonly kind: ForgeTarget['reward']
  readonly small?: boolean
  readonly color?: string
}) {
  return (
    <svg className={`rf-craft${small ? ' is-small' : ''}`} viewBox="0 0 200 160" aria-hidden="true">
      <ellipse cx="100" cy="141" rx="66" ry="8" fill="#dce3d4" />
      {kind === 'tree' ? (
        <>
          <path d="M89 92h22v48H89z" fill="#a27750" />
          <path d="M99 107v32" stroke="#805d40" strokeWidth="3" />
          <path d="M100 14 147 77h-22l32 41H43l31-41H53z" fill="#5e8974" />
          <path d="M100 14v104H43l31-41H53z" fill="#77a087" />
          <path d="m80 56 8 8m32 20 8 8m-56 12 5 5" stroke="#e6d2a1" strokeWidth="4" strokeLinecap="round" />
        </>
      ) : kind === 'bridge' ? (
        <>
          <path d="M26 122q72-31 148 0v17H26Z" fill="#91b9b5" />
          <path d="M35 102h130v20H35Z" fill="#bd8958" stroke="#8e663f" strokeWidth="3" />
          <path
            d="M68 103v18m32-18v18m32-18v18M36 80v58m128-58v58"
            stroke="#8e663f"
            strokeWidth="5"
            strokeLinecap="round"
          />
          <path d="M37 86q63 20 126 0" fill="none" stroke="#be9c64" strokeWidth="5" />
          <path d="M44 132h22m47 7h34" stroke="#d9e8da" strokeWidth="3" strokeLinecap="round" />
        </>
      ) : kind === 'lantern' ? (
        <>
          <path d="M100 13v28" stroke="#9b8154" strokeWidth="4" strokeLinecap="round" />
          <rect x="75" y="34" width="50" height="12" rx="5" fill="#b89c60" />
          <ellipse cx="100" cy="85" rx="46" ry="43" fill="#c58458" />
          <path
            d="M85 45c-18 25-18 56 0 79m30-79c18 25 18 56 0 79M100 43v84"
            fill="none"
            stroke="#e0b87c"
            strokeWidth="4"
          />
          <path d="M58 85h84" stroke="#d69b63" strokeWidth="3" />
          <rect x="77" y="124" width="46" height="9" rx="4" fill="#9f8350" />
          <path d="M100 133v16m-7-8v8m14-8v8" stroke="#ba965a" strokeWidth="3" strokeLinecap="round" />
        </>
      ) : (
        <>
          <path d="m61 91 20-40h45l28 40" fill={color || '#bf6243'} />
          <path d="m88 62-14 29h30V62zm26 0v29h26l-20-29z" fill="#eaf0e5" />
          <rect x="35" y="89" width="133" height="39" rx="12" fill={color || '#bf6243'} />
          <path d="M39 96h123" stroke="#e7bc90" strokeWidth="4" />
          <circle cx="65" cy="129" r="16" fill="#304b43" />
          <circle cx="65" cy="129" r="7" fill="#e6d2a1" />
          <circle cx="139" cy="129" r="16" fill="#304b43" />
          <circle cx="139" cy="129" r="7" fill="#e6d2a1" />
          <rect x="155" y="100" width="10" height="8" rx="3" fill="#ffe7a1" />
        </>
      )}
      <path d="m164 35 3 7 8 2-8 3-3 7-2-7-8-3 8-2zm-128 5 2 5 6 2-6 2-2 5-2-5-6-2 6-2z" fill="#c9a766" />
    </svg>
  )
}

export function RadicalForge({
  targets: suppliedTargets,
  profileId = 'kinder',
  lessonLabel,
  lessonMode = 'characters',
  playWord,
  stopWord,
  completionLabel = 'Back to Ninja Skills',
  onExit,
  onAttempt,
  onComplete,
}: RadicalForgeProps) {
  const targets: readonly ForgeTarget[] =
    suppliedTargets ?? (profileId === 'grade-2' ? GRADE_2_DEC_7_TARGETS : KINDER_WEEK_17)
  const gameId = profileId === 'grade-2' ? 'radical-forge-grade-2' : 'radical-forge-kinder'
  const wordLesson = lessonMode === 'word'
  const gradeLabel = wordLesson
    ? 'Word test workshop'
    : profileId === 'grade-2'
      ? '2nd grade workshop'
      : 'Kinder workshop'
  const visibleLesson = lessonLabel || (profileId === 'grade-2' ? 'WEEK OF DEC 7–11' : 'WEEK 17 · DEC 7')
  const [index, setIndex] = useState(0)
  const [phase, setPhase] = useState<Phase>(wordLesson ? 'word-intro' : 'preview')
  const [demoPieceIndex, setDemoPieceIndex] = useState(-1)
  const [demoLandedCount, setDemoLandedCount] = useState(0)
  const [demoStage, setDemoStage] = useState<DemoStage>('waiting')
  const [demoRun, setDemoRun] = useState(0)
  const [demoFlight, setDemoFlight] = useState<DemoFlight | null>(null)
  const workspace = useRef<HTMLElement>(null)
  const demoPieceElements = useRef(new Map<string, SVGSVGElement>())
  const puzzlePieceElements = useRef(new Map<string, SVGSVGElement>())
  const helpHistory = useRef<ForgeHelpEvent[]>([])
  const [placed, setPlaced] = useState<string[]>([])
  const [selected, setSelected] = useState<string | null>(null)
  const [drag, setDrag] = useState<Drag | null>(null)
  const dragRef = useRef<Drag | null>(null)
  const board = useRef<SVGSVGElement>(null)
  const [cursor, setCursor] = useState<ForgePoint>([50, 50])
  const [status, setStatus] = useState('Start with stroke 1. Find where it belongs.')
  const [writingStatus, setWritingStatus] = useState('Start with stroke 1.')
  const [drawing, setDrawing] = useState<ForgeDrawing>([])
  const [padResetKey, setPadResetKey] = useState(0)
  const [attempts, setAttempts] = useState<ForgeAttempt[]>([])
  const [creationColors, setCreationColors] = useState<Record<string, string>>({})
  const [wordConfirmed, setWordConfirmed] = useState(false)
  const [audioState, setAudioState] = useState<'ready' | 'playing' | 'blocked'>('ready')
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const audioRequest = useRef(0)
  const hostAudio = useRef({ playWord, stopWord })
  hostAudio.current = { playWord, stopWord }
  const externalAudio = useRef(false)
  const assessed = useRef(false)
  const target = targets[index]
  const challengeKind: CreationKind | null =
    (profileId === 'kinder' || wordLesson) && (target?.reward === 'bridge' || target?.reward === 'car')
      ? target.reward
      : null
  const valid =
    validateTargets(targets) &&
    (!wordLesson ||
      (targets.length === Array.from(targets[0]?.word || '').length &&
        targets.every(
          (item, position) =>
            item.word === targets[0].word &&
            item.targetText === Array.from(item.word)[position] &&
            item.wordCharacterIndex === position &&
            item.wordCharacterCount === targets.length,
        )))
  const allPlaced = Boolean(target && placed.length === target.pieces.length)
  const writingComplete = Boolean(target && drawing.length === target.strokes.length)
  const nextPiece = target ? nextPuzzlePiece(target, placed) : undefined
  const hintScope = phase === 'puzzle' && !allPlaced ? 'puzzle' : phase === 'write' && !writingComplete ? 'write' : null
  const hints = useHints(
    hintScope,
    `${target?.id}:${phase}:${phase === 'puzzle' ? nextPiece?.id : drawing.length}:${padResetKey}`,
    (level) => {
      if (!hintScope) return
      helpHistory.current.push({
        phase: hintScope,
        level,
        strokeNumber: hintScope === 'puzzle' ? (nextPiece?.strokeIndices[0] || 0) + 1 : drawing.length + 1,
        ...(hintScope === 'puzzle' && nextPiece ? { pieceId: nextPiece.id } : {}),
      })
    },
  )
  const hintFlight = phase === 'puzzle' && ['move', 'hold', 'return'].includes(hints.mode)
  const showModel = phase === 'preview' || phase === 'reveal'
  const demoPieces = target ? [...target.pieces].sort((a, b) => a.strokeIndices[0] - b.strokeIndices[0]) : []
  const demoPiece = demoPieces[demoPieceIndex]
  const flyingPiece = phase === 'preview' && demoStage === 'moving' ? demoPiece : hintFlight ? nextPiece : undefined
  const demoPlaced = demoPieces.slice(0, demoLandedCount)
  const previewFinished = demoStage === 'finished'
  const currentStep = ['preview', 'puzzle', 'reveal'].includes(phase) ? 0 : ['write', 'check'].includes(phase) ? 1 : 2

  const stopAudio = useCallback(() => {
    audioRequest.current += 1
    if (externalAudio.current) {
      externalAudio.current = false
      hostAudio.current.stopWord?.()
    }
    const audio = audioRef.current
    if (audio) {
      audio.onended = null
      audio.onerror = null
      audio.onplaying = null
      audio.pause()
    }
    audioRef.current = null
  }, [])

  const hearWord = useCallback(() => {
    if (!target || activityClock.paused) return
    stopAudio()
    const request = audioRequest.current
    if (hostAudio.current.playWord) {
      externalAudio.current = true
      setAudioState('playing')
      try {
        void Promise.resolve(hostAudio.current.playWord(target.word))
          .then(() => {
            if (request === audioRequest.current) {
              externalAudio.current = false
              setAudioState('ready')
            }
          })
          .catch(() => {
            if (request === audioRequest.current) {
              externalAudio.current = false
              setAudioState('blocked')
            }
          })
      } catch {
        externalAudio.current = false
        setAudioState('blocked')
      }
      return
    }
    const audio = new Audio(target.audioSrc)
    audioRef.current = audio
    audio.preload = 'auto'
    audio.onplaying = () => {
      if (request === audioRequest.current) setAudioState('playing')
    }
    audio.onended = () => {
      if (request === audioRequest.current) setAudioState('ready')
    }
    audio.onerror = () => {
      if (request === audioRequest.current) setAudioState('blocked')
    }
    void audio.play().catch(() => {
      if (request === audioRequest.current) setAudioState('blocked')
    })
  }, [stopAudio, target])

  useEffect(() => {
    if (
      phase === 'word-intro' ||
      phase === 'preview' ||
      phase === 'reveal' ||
      phase === 'write' ||
      phase === 'word-write'
    )
      hearWord()
    else {
      stopAudio()
      setAudioState('ready')
    }
    return stopAudio
  }, [phase, hearWord, stopAudio])

  useEffect(
    () =>
      activityClock.subscribe((paused) => {
        if (paused) {
          stopAudio()
          dragRef.current = null
          setDrag(null)
        } else if (['word-intro', 'preview', 'reveal', 'write', 'word-write'].includes(phase)) hearWord()
      }),
    [phase, hearWord, stopAudio],
  )

  useEffect(() => {
    if (phase !== 'reveal' && phase !== 'word-intro') return
    const timer = activityClock.setTimeout(() => {
      setPhase(phase === 'word-intro' ? 'preview' : 'write')
    }, REVEAL_MS)
    return () => activityClock.clearTimeout(timer)
  }, [index, phase])

  useLayoutEffect(() => {
    if (phase !== 'preview' || !target) return
    // The adult-model trial uses the same pieces and positions as the child's
    // puzzle, with time to look, follow the move, and see each piece settle.
    setDemoPieceIndex(-1)
    setDemoLandedCount(0)
    setDemoStage('waiting')
    setDemoFlight(null)
  }, [phase, target, demoRun])

  const demoFlightReady = demoFlight !== null
  useEffect(() => {
    if (phase !== 'preview' || !target || demoStage === 'finished') return
    let delay: number
    let advance: () => void
    if (demoStage === 'waiting') {
      delay = DEMO_LEAD_IN_MS
      advance = () => {
        setDemoPieceIndex(0)
        setDemoStage('highlight')
      }
    } else if (demoStage === 'highlight') {
      delay = DEMO_PICKUP_MS
      advance = () => setDemoStage('moving')
    } else if (demoStage === 'moving') {
      if (!demoFlightReady) return
      // Follow the visible animation rather than globally scheduled deadlines.
      // Reduced-motion mode and missed animation events use a local fallback.
      delay = DEMO_MOVE_MS + (window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 400)
      advance = finishDemoMove
    } else {
      delay = DEMO_PAUSE_MS
      advance = () => {
        if (demoPieceIndex + 1 < target.pieces.length) {
          setDemoPieceIndex((current) => current + 1)
          setDemoStage('highlight')
        } else setDemoStage('finished')
      }
    }
    const timer = activityClock.setTimeout(advance, delay)
    return () => activityClock.clearTimeout(timer)
  }, [phase, target, demoStage, demoPieceIndex, demoFlightReady, demoRun])

  function finishDemoMove() {
    if (phase !== 'preview' || demoStage !== 'moving') return
    setDemoLandedCount(demoPieceIndex + 1)
    setDemoStage('settled')
    setDemoFlight(null)
  }

  useLayoutEffect(() => {
    if (!flyingPiece || !target) {
      setDemoFlight(null)
      return
    }
    const measure = () => {
      const source = (phase === 'preview' ? demoPieceElements : puzzlePieceElements).current.get(flyingPiece.id)
      if (!source || !board.current || !workspace.current) return
      const from = source.getBoundingClientRect(),
        to = board.current.getBoundingClientRect(),
        area = workspace.current.getBoundingClientRect()
      const anchor = pieceAnchor(target, flyingPiece)
      const endX = to.left + (anchor[0] / 100) * to.width,
        endY = to.top + (anchor[1] / 100) * to.height
      setDemoFlight({
        left: endX - area.left - workspace.current.clientLeft - to.width / 2,
        top: endY - area.top - workspace.current.clientTop - to.width / 2,
        size: to.width,
        dx: from.left + from.width / 2 - endX,
        dy: from.top + from.height / 2 - endY,
        scale: Math.min(from.width, from.height) / to.width,
      })
    }
    measure()
    const observer = new ResizeObserver(measure)
    if (board.current) observer.observe(board.current)
    if (workspace.current) observer.observe(workspace.current)
    return () => observer.disconnect()
  }, [phase, flyingPiece, target, demoRun, hints.requestId])

  useEffect(() => {
    if (!hints.level) return
    if (hintScope === 'puzzle' && nextPiece) {
      const label = pieceLabel(nextPiece).toLowerCase()
      setStatus(
        hints.mode === 'piece'
          ? `Look for the glowing piece: ${label}.`
          : hints.mode === 'position'
            ? `Here is where ${label} belongs. Now you try.`
            : hints.busy
              ? 'Watch this piece. Then place it yourself.'
              : `Your turn. Place ${label}.`,
      )
    } else if (hintScope === 'write') {
      setWritingStatus(
        hints.mode === 'start'
          ? `Watch where stroke ${drawing.length + 1} starts.`
          : hints.busy
            ? `Watch stroke ${drawing.length + 1}. Then try it yourself.`
            : `Your turn. Write stroke ${drawing.length + 1}.`,
      )
    }
  }, [hints.mode, hints.level, hintScope, nextPiece, drawing.length, hints.busy])

  function choosePiece(pieceId: string, focusBoard = false) {
    if (activityClock.paused) return
    setSelected(pieceId)
    setCursor([50, 50])
    setStatus(`Place stroke ${nextPiece ? nextPiece.strokeIndices[0] + 1 : 1} next.`)
    if (focusBoard) requestAnimationFrame(() => board.current?.focus({ preventScroll: true }))
  }

  function placePiece(pieceId: string, x: number, y: number) {
    if (activityClock.paused) return
    if (!target || !board.current || phase !== 'puzzle' || hints.busy || placed.includes(pieceId)) return
    const piece = target.pieces.find((item) => item.id === pieceId)
    if (!piece) return
    const expected = nextPuzzlePiece(target, placed)
    if (expected?.id !== piece.id) {
      setStatus(`Stroke ${expected ? expected.strokeIndices[0] + 1 : 1} comes next. Try that piece first.`)
      playRetrySound()
      return
    }
    const point = clientToBoard(x, y, board.current.getBoundingClientRect())
    if (point.some((value) => value < 0 || value > 100)) {
      setStatus('Bring the piece into the square.')
      return
    }
    if (pieceFits(target, piece, point)) {
      setPlaced((current) => [...current, pieceId])
      setSelected(null)
      setStatus(
        placed.length + 1 === target.pieces.length
          ? 'All the strokes fit, in order. Ready to forge!'
          : `That fits! Stroke ${piece.strokeIndices[piece.strokeIndices.length - 1] + 2} is next.`,
      )
    } else {
      const anchor = pieceAnchor(target, piece)
      const dx = point[0] - anchor[0],
        dy = point[1] - anchor[1]
      setSelected(pieceId)
      setStatus(
        Math.abs(dx) > Math.abs(dy)
          ? `Try a little ${dx > 0 ? 'left' : 'right'}.`
          : `Try a little ${dy > 0 ? 'higher' : 'lower'}.`,
      )
    }
  }

  function boardKeys(event: KeyboardEvent<SVGSVGElement>) {
    if (activityClock.paused) return
    if (!selected || !board.current) return
    const movement: Record<string, ForgePoint> = {
      ArrowLeft: [-3, 0],
      ArrowRight: [3, 0],
      ArrowUp: [0, -3],
      ArrowDown: [0, 3],
    }
    if (movement[event.key]) {
      event.preventDefault()
      const delta = movement[event.key]
      setCursor((point) => [
        Math.max(0, Math.min(100, point[0] + delta[0])),
        Math.max(0, Math.min(100, point[1] + delta[1])),
      ])
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      const bounds = board.current.getBoundingClientRect()
      placePiece(
        selected,
        bounds.left + (cursor[0] / 100) * bounds.width,
        bounds.top + (cursor[1] / 100) * bounds.height,
      )
    } else if (event.key === 'Escape') {
      setSelected(null)
    }
  }

  function finishDrag(event: PointerEvent<HTMLButtonElement>) {
    const value = dragRef.current
    if (!value || value.pointerId !== event.pointerId) return
    // A released pointer can lose capture before pointerup in embedded browsers.
    // Clear the gesture first so a later pointerup cannot place it twice.
    dragRef.current = null
    setDrag(null)
    if (value.moved) placePiece(value.pieceId, event.clientX, event.clientY)
    else choosePiece(value.pieceId)
  }

  function restartPuzzle() {
    if (activityClock.paused) return
    if (!target) return
    if (!assessed.current) {
      const attempt: ForgeAttempt = {
        gameId,
        promptId: target.id,
        targetId: target.id,
        correct: false,
        response: drawing.map(inkPath),
        assessmentMode: 'self-assessment',
        support: supportForAttempt(),
        ...(wordLesson ? ({ responseKind: 'character', word: target.word } as const) : {}),
      }
      setAttempts((current) => [...current, attempt])
      onAttempt?.(attempt)
    }
    assessed.current = false
    setPlaced([])
    setSelected(null)
    setDrawing([])
    helpHistory.current = []
    setStatus('Start with stroke 1. Let’s build it once more.')
    setWritingStatus('Start with stroke 1.')
    setPhase('preview')
  }

  function confirmWriting() {
    if (activityClock.paused) return
    if (!target || !writingComplete || phase !== 'check' || assessed.current) return
    assessed.current = true
    const attempt: ForgeAttempt = {
      gameId,
      promptId: target.id,
      targetId: target.id,
      correct: true,
      response: drawing.map(inkPath),
      assessmentMode: 'self-assessment',
      support: supportForAttempt(),
      ...(wordLesson ? ({ responseKind: 'character', word: target.word } as const) : {}),
    }
    setAttempts((current) => [...current, attempt])
    onAttempt?.(attempt)
    if (challengeKind && !wordLesson) playCreationSound('forge')
    setPhase(wordLesson && index + 1 === targets.length ? 'word-write' : 'reward')
  }

  function nextTarget() {
    if (activityClock.paused) return
    if (index + 1 === targets.length) {
      setPhase('complete')
      return
    }
    setIndex((current) => current + 1)
    setPlaced([])
    setSelected(null)
    setDrawing([])
    helpHistory.current = []
    setStatus('Start with stroke 1. Find where it belongs.')
    setWritingStatus('Start with stroke 1.')
    assessed.current = false
    setPhase('preview')
  }

  const completed = phase === 'complete' ? targets.length : index + (phase === 'reward' ? 1 : 0)
  const collection = wordLesson ? targets.slice(-1) : targets
  const selectedPiece = target?.pieces.find((piece) => piece.id === (drag?.pieceId || selected))
  const boardSize = board.current?.getBoundingClientRect().width || 400

  function supportForAttempt() {
    return {
      helpUsed: helpHistory.current.length > 0,
      hintCount: helpHistory.current.length,
      hints: helpHistory.current.map((hint) => ({ ...hint })),
    }
  }

  return (
    <ForgeShell
      onExit={onExit}
      completed={wordLesson ? Number(wordConfirmed) : completed}
      total={wordLesson ? 1 : targets.length}
      gradeLabel={gradeLabel}
    >
      {!valid || !target ? (
        <section className="rf-ending">
          <h1>There are no puzzle targets yet.</h1>
          <button className="rf-primary" onClick={onExit}>
            Back to Ninja Skills
          </button>
        </section>
      ) : phase === 'word-intro' ? (
        <section className="rf-ending rf-word-intro">
          <span className="rf-eyebrow">ONE WORD · {targets.length} CHARACTERS · ONE CREATION</span>
          <h1>Listen. Build. Begin.</h1>
          <div className="rf-word-intro-model">
            {Array.from(target.word).map((character, position) => (
              <div key={position}>
                <strong lang="zh-Hans">{character}</strong>
                <span>Character {position + 1}</span>
              </div>
            ))}
          </div>
          <p>
            <b>{target.pinyin}</b> · {target.meaning}
          </p>
          <p>Write both characters to start your car’s adventure.</p>
          <div className="rf-small-actions">
            <AudioButton state={audioState} onPlay={hearWord} />
            <button className="rf-primary" onClick={() => setPhase('preview')}>
              Let’s begin <ArrowRight size={18} />
            </button>
          </div>
        </section>
      ) : phase === 'complete' ? (
        <section className="rf-ending">
          <span className="rf-eyebrow">WORKSHOP COMPLETE</span>
          <h1>Look what you made.</h1>
          <p>
            {wordLesson
              ? 'One whole word. One new adventure. All yours.'
              : `${targets.length} characters. ${targets.length} little creations. All yours.`}
          </p>
          <div className="rf-collection">
            {collection.map((item) => (
              <div key={item.id}>
                <Craft kind={item.reward} color={creationColors[item.id]} />
                <strong lang="zh-Hans">{wordLesson ? item.word : item.targetText}</strong>
                <span>{item.meaning}</span>
              </div>
            ))}
          </div>
          <button
            className="rf-primary"
            onClick={() => {
              if (!activityClock.paused)
                onComplete({
                  gameId,
                  attempted: attempts.length,
                  correct: attempts.filter((attempt) => attempt.correct).length,
                  attempts,
                })
            }}
          >
            {completionLabel} <ArrowRight size={18} />
          </button>
        </section>
      ) : phase === 'word-write' ? (
        <WordWritingRound
          targets={targets}
          audioState={audioState}
          onPlayAudio={hearWord}
          onAssess={(responses, correct, support) => {
            if (wordConfirmed) return
            const characters = targets.map((item, position) => ({
              targetId: item.id,
              targetText: item.targetText,
              response: responses[position].map(inkPath),
            }))
            const attempt: ForgeAttempt = {
              gameId,
              promptId: `${targets[0].id}:whole-word`,
              targetId: target.word,
              responseKind: 'word',
              word: target.word,
              characters,
              correct,
              response: characters.flatMap((character) => character.response),
              assessmentMode: 'self-assessment',
              support,
            }
            setAttempts((current) => [...current, attempt])
            onAttempt?.(attempt)
            if (correct) {
              setWordConfirmed(true)
              if (challengeKind) playCreationSound('forge')
              setPhase('reward')
            }
          }}
        />
      ) : phase === 'reward' && wordLesson && index + 1 < targets.length ? (
        <section className="rf-ending rf-word-milestone">
          <span className="rf-eyebrow">ONE CHARACTER CLOSER</span>
          <h1>First character complete!</h1>
          <WordProgress position={index} total={targets.length} confirmed />
          <div className="rf-word-stamp">
            <svg viewBox="0 0 100 100" role="img" aria-label="Your finished character">
              <Ink drawing={drawing} />
            </svg>
            <CheckCheck size={25} />
          </div>
          <p>One more character to unlock your creation.</p>
          <AudioButton state={audioState} onPlay={hearWord} />
          <button className="rf-primary" onClick={nextTarget}>
            Next character <ArrowRight size={18} />
          </button>
        </section>
      ) : phase === 'reward' && challengeKind ? (
        <CreationChallenge
          key={target.id}
          kind={challengeKind}
          word={target.word}
          pinyin={target.pinyin}
          meaning={target.meaning}
          continueLabel={
            wordLesson ? 'See my creation' : index + 1 < targets.length ? 'Next creation' : 'See my creations'
          }
          onContinue={nextTarget}
          onColorChange={(color) => setCreationColors((current) => ({ ...current, [target.id]: color }))}
        />
      ) : phase === 'reward' ? (
        <section className="rf-ending rf-reward" aria-live="polite">
          <span className="rf-eyebrow">
            <Sparkles size={15} /> FRESH FROM THE FORGE
          </span>
          <h1>You made a little {target.reward}.</h1>
          <Craft kind={target.reward} />
          <div className="rf-reward-word">
            <strong lang="zh-Hans">
              <VocabularyWord target={target} />
            </strong>
            <span>
              {target.pinyin} · {target.meaning}
            </span>
          </div>
          <p>You built it. You remembered it. You wrote it.</p>
          <button className="rf-primary" onClick={nextTarget}>
            {index + 1 < targets.length ? 'Next creation' : 'See my creations'} <ArrowRight size={18} />
          </button>
        </section>
      ) : (
        <>
          <header className="rf-heading">
            <div>
              <p className="rf-eyebrow">
                {visibleLesson} · CHARACTER {index + 1} OF {targets.length}
              </p>
              <h1>
                {phase === 'preview'
                  ? challengeKind === 'bridge'
                    ? 'Help our ninja cross.'
                    : challengeKind === 'car'
                      ? 'Let’s build a ninja ride.'
                      : 'Watch me build it.'
                  : phase === 'puzzle'
                    ? 'Build the character.'
                    : phase === 'reveal'
                      ? 'You found the fit.'
                      : phase === 'check'
                        ? 'Take a little look.'
                        : 'Now, make it yours.'}
              </h1>
            </div>
            {wordLesson ? (
              <WordProgress position={index} total={targets.length} />
            ) : (
              <ol className="rf-steps" aria-label="Learning steps">
                {[
                  ['Build', Hammer],
                  ['Write', PencilLine],
                  ['Create', Sparkles],
                ].map(([label, Icon], step) => {
                  const StepIcon = Icon as typeof Hammer
                  return (
                    <li
                      key={String(label)}
                      className={step < currentStep ? 'is-done' : step === currentStep ? 'is-current' : ''}
                      aria-current={step === currentStep ? 'step' : undefined}
                    >
                      <span>{step < currentStep ? <Check size={14} /> : <StepIcon size={14} />}</span>
                      {String(label)}
                    </li>
                  )
                })}
              </ol>
            )}
          </header>
          {phase === 'reveal' && (
            <div className="rf-word-cue">
              <strong lang="zh-Hans">
                <VocabularyWord target={target} />
              </strong>
              <span>
                <b>{target.pinyin}</b>
                {target.meaning}
              </span>
            </div>
          )}
          <section
            ref={workspace}
            className={`rf-workspace rf-phase-${phase}`}
            aria-label="Character workshop"
            onPointerDownCapture={hints.activity}
            onKeyDownCapture={hints.activity}
          >
            {phase === 'check' ? (
              <div className="rf-comparison">
                <div>
                  <span>Your writing</span>
                  <div className="rf-square">
                    <svg viewBox="0 0 100 100" role="img" aria-label="Your completed writing">
                      <Grid />
                      <Ink drawing={drawing} />
                    </svg>
                  </div>
                </div>
                <div>
                  <span>The character</span>
                  <div className="rf-square">
                    <svg viewBox="0 0 100 100" role="img" aria-label={`Model character ${target.targetText}`}>
                      <Grid />
                      <Outlines target={target} />
                    </svg>
                  </div>
                </div>
              </div>
            ) : (
              <div className="rf-board-wrap">
                <div className="rf-board-label">
                  <span>
                    {phase === 'write'
                      ? 'YOUR WRITING SQUARE'
                      : phase === 'puzzle'
                        ? 'THE ASSEMBLY SQUARE'
                        : phase === 'preview'
                          ? 'WATCH THE PUZZLE COME TOGETHER'
                          : 'TAKE A GOOD LOOK'}
                  </span>
                  <span>
                    {phase === 'puzzle' ? (
                      `${placed.length} / ${target.pieces.length} pieces`
                    ) : phase === 'preview' ? (
                      demoPieceIndex < 0 ? (
                        'Get ready'
                      ) : (
                        `${demoLandedCount} / ${target.pieces.length} pieces`
                      )
                    ) : (
                      <i />
                    )}
                  </span>
                </div>
                <div className={`rf-square${allPlaced && phase === 'puzzle' ? ' is-complete' : ''}`}>
                  {phase === 'write' ? (
                    <WritingPad
                      target={target}
                      drawing={drawing}
                      onChange={(value) => {
                        setDrawing(value)
                        setWritingStatus(
                          value.length === target.strokes.length
                            ? 'All strokes accepted, in order.'
                            : `Good! Write stroke ${value.length + 1} next.`,
                        )
                      }}
                      onRejected={(reason) => {
                        setWritingStatus(
                          `${reason === 'direction' ? 'Check the direction.' : reason === 'shape' ? 'Try that stroke again.' : 'Keep the stroke order.'} Stroke ${drawing.length + 1} comes next.`,
                        )
                        playRetrySound()
                      }}
                      resetKey={padResetKey}
                      hintMode={hints.mode}
                      hintRequestId={hints.requestId}
                      onHintAnimationEnd={hints.advanceAnimation}
                      inputDisabled={hints.busy}
                    />
                  ) : (
                    <svg
                      ref={board}
                      viewBox="0 0 100 100"
                      className="rf-puzzle-board"
                      role={phase === 'puzzle' ? 'application' : 'img'}
                      aria-label={
                        phase === 'puzzle'
                          ? 'Puzzle square'
                          : phase === 'preview'
                            ? `Puzzle demonstration for ${target.targetText}`
                            : `Character model ${target.targetText}`
                      }
                      aria-describedby={phase === 'puzzle' ? 'rf-puzzle-help' : undefined}
                      tabIndex={phase === 'puzzle' ? 0 : undefined}
                      onKeyDown={boardKeys}
                      onClick={(event) => {
                        if (selected) placePiece(selected, event.clientX, event.clientY)
                      }}
                    >
                      <Grid />
                      {phase === 'preview' ? (
                        <g className="rf-intro-model">
                          <Outlines target={target} pieces={demoPlaced} />
                        </g>
                      ) : (
                        showModel && (
                          <g className="rf-model">
                            <Outlines target={target} />
                          </g>
                        )
                      )}
                      {phase === 'puzzle' && hints.mode === 'position' && nextPiece && (
                        <g className="rf-hint-outline" aria-hidden="true">
                          <Outlines target={target} pieces={[nextPiece]} />
                        </g>
                      )}
                      {phase === 'puzzle' && (
                        <g className="rf-placed">
                          <Outlines
                            target={target}
                            pieces={target.pieces.filter((piece) => placed.includes(piece.id))}
                          />
                        </g>
                      )}
                      {selected && phase === 'puzzle' && (
                        <circle className="rf-keyboard-cursor" cx={cursor[0]} cy={cursor[1]} r="2.5" />
                      )}
                    </svg>
                  )}
                </div>
                <div className="rf-board-note">
                  {phase === 'write' ? (
                    <>
                      <PencilLine size={14} /> From memory, in your own handwriting.
                    </>
                  ) : phase === 'puzzle' ? (
                    <>
                      <span className="rf-mini-dots">
                        <i />
                        <i />
                        <i />
                        <i />
                      </span>{' '}
                      Four small pieces. One whole idea.
                    </>
                  ) : (
                    <>
                      <Eye size={14} />{' '}
                      {phase === 'preview'
                        ? 'Watch a piece move. See where it fits.'
                        : 'The model will tuck away in a moment.'}
                    </>
                  )}
                </div>
              </div>
            )}
            <aside className="rf-side">
              {phase === 'preview' ? (
                <>
                  <div className="rf-panel-heading">
                    <span className="rf-tool-icon">
                      <Hammer size={20} />
                    </span>
                    <div>
                      <p className="rf-eyebrow">WATCH FIRST · THEN YOU TRY</p>
                      <h2>Let’s build it together.</h2>
                    </div>
                  </div>
                  <p className="rf-demo-word">
                    <strong>{target.pinyin}</strong> · {target.meaning}
                    {(target.wordCharacterCount || 1) > 1 && (
                      <span className="rf-word-position">
                        {' '}
                        · character {(target.wordCharacterIndex || 0) + 1} of {target.wordCharacterCount}
                      </span>
                    )}
                  </p>
                  <p className="rf-help">Each piece moves from the tray into its place, in stroke order.</p>
                  <div className="rf-piece-tray rf-demo-tray" aria-label="Demonstration pieces">
                    {[...target.pieces].reverse().map((piece) => {
                      const landed = demoPlaced.some((placedPiece) => placedPiece.id === piece.id)
                      const active = demoPiece?.id === piece.id && !landed && !previewFinished
                      return (
                        <div
                          key={piece.id}
                          data-demo-card={piece.id}
                          className={`rf-piece rf-demo-piece${active ? ' is-selected' : ''}${landed ? ' is-placed' : ''}${active && demoStage === 'moving' ? ' is-lifted' : ''}`}
                        >
                          {landed ? (
                            <CheckCheck size={27} />
                          ) : (
                            <svg
                              ref={(element) => {
                                if (element) demoPieceElements.current.set(piece.id, element)
                                else demoPieceElements.current.delete(piece.id)
                              }}
                              viewBox="0 0 100 100"
                              aria-hidden="true"
                            >
                              <Outlines target={target} pieces={[piece]} centered />
                            </svg>
                          )}
                          <span>{landed ? 'Fitted' : pieceLabel(piece)}</span>
                        </div>
                      )
                    })}
                  </div>
                  <p className="rf-status rf-demo-status" role="status">
                    {previewFinished
                      ? 'All together. Now it’s your turn!'
                      : demoPiece
                        ? `Watch ${pieceLabel(demoPiece).toLowerCase()} ${demoStage === 'settled' ? 'settle into place.' : 'move into place.'}`
                        : 'First, watch how the pieces fit.'}
                  </p>
                  <div className="rf-small-actions">
                    <button
                      className="rf-quiet"
                      disabled={!previewFinished}
                      onClick={() => {
                        setDemoRun((current) => current + 1)
                        hearWord()
                      }}
                    >
                      <RotateCcw size={16} /> Watch again
                    </button>
                    <AudioButton state={audioState} onPlay={hearWord} />
                  </div>
                  <button className="rf-primary" disabled={!previewFinished} onClick={() => setPhase('puzzle')}>
                    Your turn <ArrowRight size={18} />
                  </button>
                </>
              ) : phase === 'puzzle' ? (
                <>
                  <div className="rf-panel-heading">
                    <span className="rf-tool-icon">
                      <Hammer size={20} />
                    </span>
                    <div>
                      <p className="rf-eyebrow">THE BUILDING BLOCKS</p>
                      <h2>Your pieces</h2>
                    </div>
                  </div>
                  <p className="rf-help">Fit the strokes in order. Drag, or tap a piece and then its place.</p>
                  <p className="rf-sr-only" id="rf-puzzle-help">
                    Choose a piece with Enter. Use arrow keys in the square to move the placement cursor, then Enter to
                    place. Escape deselects.
                  </p>
                  <div className="rf-piece-tray">
                    {[...target.pieces].reverse().map((piece) => (
                      <button
                        type="button"
                        key={piece.id}
                        className={`rf-piece${selected === piece.id ? ' is-selected' : ''}${placed.includes(piece.id) ? ' is-placed' : ''}${nextPiece?.id === piece.id && hints.mode !== 'none' ? ' is-hinted' : ''}${nextPiece?.id === piece.id && hintFlight ? ' is-lifted' : ''}`}
                        style={{ '--piece-color': piece.color } as CSSProperties}
                        disabled={placed.includes(piece.id) || hints.busy}
                        aria-label={`Puzzle piece ${piece.strokeIndices[0] + 1}${placed.includes(piece.id) ? ', placed' : ''}`}
                        aria-pressed={selected === piece.id}
                        onClick={(event) => {
                          if (event.detail === 0) choosePiece(piece.id, true)
                        }}
                        onPointerDown={(event) => {
                          if (activityClock.paused) return
                          if (event.pointerType === 'mouse' && event.button !== 0) return
                          event.preventDefault()
                          event.currentTarget.setPointerCapture(event.pointerId)
                          const value = {
                            pieceId: piece.id,
                            pointerId: event.pointerId,
                            x: event.clientX,
                            y: event.clientY,
                            originX: event.clientX,
                            originY: event.clientY,
                            moved: false,
                          }
                          dragRef.current = value
                          setDrag(value)
                          setSelected(piece.id)
                        }}
                        onPointerMove={(event) => {
                          const previous = dragRef.current
                          if (!previous || previous.pointerId !== event.pointerId) return
                          const value = {
                            ...previous,
                            x: event.clientX,
                            y: event.clientY,
                            moved:
                              previous.moved ||
                              Math.hypot(event.clientX - previous.originX, event.clientY - previous.originY) > 6,
                          }
                          dragRef.current = value
                          setDrag(value)
                        }}
                        onPointerUp={finishDrag}
                        onPointerCancel={() => {
                          dragRef.current = null
                          setDrag(null)
                        }}
                        onLostPointerCapture={(event) => {
                          if (event.buttons === 0) finishDrag(event)
                          else {
                            dragRef.current = null
                            setDrag(null)
                          }
                        }}
                      >
                        {placed.includes(piece.id) ? (
                          <CheckCheck size={27} />
                        ) : (
                          <svg
                            ref={(element) => {
                              if (element) puzzlePieceElements.current.set(piece.id, element)
                              else puzzlePieceElements.current.delete(piece.id)
                            }}
                            viewBox="0 0 100 100"
                            aria-hidden="true"
                          >
                            <Outlines target={target} pieces={[piece]} centered />
                          </svg>
                        )}
                        <span>{placed.includes(piece.id) ? 'Fitted' : pieceLabel(piece)}</span>
                      </button>
                    ))}
                  </div>
                  <p className="rf-status" role="status">
                    {status}
                  </p>
                  <div className="rf-small-actions">
                    <HelpButton hints={hints} disabled={allPlaced} />
                    <AudioButton state={audioState} onPlay={hearWord} />
                  </div>
                  <button
                    className="rf-primary"
                    disabled={!allPlaced}
                    onClick={() => {
                      setSelected(null)
                      setPhase('reveal')
                    }}
                  >
                    <Flame size={18} /> Forge the character <ArrowRight size={17} />
                  </button>
                </>
              ) : phase === 'write' ? (
                <>
                  <span className="rf-tool-icon">
                    <PencilLine size={22} />
                  </span>
                  <p className="rf-eyebrow">THE MEMORY MOMENT</p>
                  <h2>Can your hand remember?</h2>
                  <p className="rf-help">
                    Write{' '}
                    {(target.wordCharacterCount || 1) > 1
                      ? `character ${(target.wordCharacterIndex || 0) + 1} of ${target.wordCharacterCount}`
                      : 'the character'}{' '}
                    for <strong>{target.meaning}</strong>.
                  </p>
                  <div className="rf-small-actions rf-assistance-actions">
                    <HelpButton hints={hints} disabled={writingComplete} />
                    <AudioButton state={audioState} onPlay={hearWord} />
                  </div>
                  <p className="rf-status rf-writing-status" role="status">
                    {writingStatus}
                  </p>
                  <div className="rf-writing-tools">
                    <button
                      className="rf-quiet"
                      disabled={!drawing.length}
                      onClick={() => {
                        hints.cancel()
                        setPadResetKey((current) => current + 1)
                        setDrawing((current) => current.slice(0, -1))
                        setWritingStatus(`Write stroke ${drawing.length} next.`)
                      }}
                    >
                      <Undo2 size={16} /> Undo
                    </button>
                    <button
                      className="rf-quiet"
                      onClick={() => {
                        hints.cancel()
                        setPadResetKey((current) => current + 1)
                        setDrawing([])
                        setWritingStatus('Start with stroke 1.')
                      }}
                    >
                      <Eraser size={16} /> Clear
                    </button>
                  </div>
                  <button
                    className="rf-primary"
                    disabled={!writingComplete}
                    onClick={() => {
                      if (writingComplete) setPhase('check')
                    }}
                  >
                    Check my writing <ArrowRight size={17} />
                  </button>
                </>
              ) : phase === 'check' ? (
                <>
                  <span className="rf-tool-icon">
                    <CheckCheck size={22} />
                  </span>
                  <p className="rf-eyebrow">A LITTLE SELF-CHECK</p>
                  <h2>Does yours match?</h2>
                  <p className="rf-help">Look at the strokes and where they fit together.</p>
                  <button className="rf-primary" onClick={confirmWriting}>
                    <Check size={18} /> Mine matches
                  </button>
                  <button className="rf-quiet" onClick={restartPuzzle}>
                    <RotateCcw size={16} /> Build it once more
                  </button>
                </>
              ) : (
                <>
                  <div className="rf-project">
                    <span className="rf-eyebrow">TODAY’S LITTLE CREATION</span>
                    <Craft kind={target.reward} />
                    <span className="rf-project-name">A little {target.reward}</span>
                  </div>
                  <h2>Keep its shape in mind.</h2>
                  <p className="rf-help">Next, the model disappears. You’ll write the whole character.</p>
                  <AudioButton state={audioState} onPlay={hearWord} />
                  <button className="rf-primary" onClick={() => setPhase('write')}>
                    Ready to write <ArrowRight size={18} />
                  </button>
                  <div className="rf-preview-timer" key={`${index}-${phase}`} aria-hidden="true">
                    <i style={{ animationDuration: `${REVEAL_MS}ms` }} />
                  </div>
                </>
              )}
            </aside>
            {flyingPiece && demoFlight && (
              <div
                className={`rf-demo-flight${hintFlight ? ` rf-hint-flight${hints.mode === 'hold' ? ' is-held' : hints.mode === 'return' ? ' is-returning' : ''}` : ''}`}
                key={`${phase === 'preview' ? `demo-${demoRun}` : `hint-${hints.requestId}`}-${flyingPiece.id}`}
                data-flying-piece={flyingPiece.id}
                aria-hidden="true"
                onAnimationEnd={(event) => {
                  if (event.target === event.currentTarget) {
                    if (phase === 'preview') finishDemoMove()
                    else hints.advanceAnimation()
                  }
                }}
                style={
                  {
                    left: demoFlight.left,
                    top: demoFlight.top,
                    width: demoFlight.size,
                    height: demoFlight.size,
                    '--rf-flight-dx': `${demoFlight.dx}px`,
                    '--rf-flight-dy': `${demoFlight.dy}px`,
                    '--rf-flight-scale': demoFlight.scale,
                    animationDuration: `${hintFlight ? (hints.mode === 'return' ? HINT_RETURN_MS : HINT_MOVE_MS) : DEMO_MOVE_MS}ms`,
                  } as CSSProperties
                }
              >
                <svg viewBox="0 0 100 100">
                  <Outlines target={target} pieces={[flyingPiece]} centered />
                </svg>
              </div>
            )}
          </section>
        </>
      )}
      {drag?.moved && selectedPiece && target && (
        <div
          className="rf-drag-ghost"
          aria-hidden="true"
          style={{ left: drag.x - boardSize / 2, top: drag.y - boardSize / 2, width: boardSize, height: boardSize }}
        >
          <svg viewBox="0 0 100 100">
            <Outlines target={target} pieces={[selectedPiece]} centered />
          </svg>
        </div>
      )}
    </ForgeShell>
  )
}

function HelpButton({ hints, disabled }: { readonly hints: ReturnType<typeof useHints>; readonly disabled: boolean }) {
  return (
    <button
      className={`rf-quiet rf-help-button${hints.nudge ? ' is-nudged' : ''}`}
      type="button"
      disabled={disabled || hints.busy}
      onClick={hints.request}
      data-hint-level={hints.level}
    >
      <Lightbulb size={17} /> Help me
    </button>
  )
}

function AudioButton({
  state,
  onPlay,
}: {
  readonly state: 'ready' | 'playing' | 'blocked'
  readonly onPlay: () => void
}) {
  return (
    <button className="rf-quiet rf-audio" type="button" onClick={onPlay} aria-label="Hear the word">
      <Volume2 size={17} />
      {state === 'playing' ? 'Listening…' : state === 'blocked' ? 'Tap to hear' : 'Hear the word'}
    </button>
  )
}

export function RadicalForgeGrade2(props: Omit<RadicalForgeProps, 'profileId'>) {
  if (
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('lesson') === WORD_TEST_TEMPLATE.id
  )
    return <RadicalForgeWordTest {...props} />
  return <RadicalForge {...props} profileId="grade-2" />
}

export function RadicalForgeWordTest(
  props: Omit<RadicalForgeProps, 'profileId' | 'targets' | 'lessonLabel' | 'lessonMode'>,
) {
  function clearTestLink() {
    if (typeof window === 'undefined') return
    const url = new URL(window.location.href)
    if (url.searchParams.get('lesson') !== WORD_TEST_TEMPLATE.id) return
    url.searchParams.delete('lesson')
    window.history.replaceState(window.history.state, '', url)
  }
  return (
    <RadicalForge
      {...props}
      profileId="grade-2"
      targets={WORD_TEST_TEMPLATE.targets}
      lessonLabel={WORD_TEST_TEMPLATE.label}
      lessonMode="word"
      onExit={() => {
        clearTestLink()
        props.onExit()
      }}
      onComplete={(summary) => {
        clearTestLink()
        props.onComplete(summary)
      }}
    />
  )
}
