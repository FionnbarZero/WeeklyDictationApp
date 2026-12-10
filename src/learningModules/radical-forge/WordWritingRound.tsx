import { activityClock } from '../../activity/activityLifecycle.ts'
import { useEffect, useRef, useState } from 'react'
import { ArrowRight, Check, Eraser, Lightbulb, RotateCcw, Undo2, Volume2 } from 'lucide-react'
import type { ForgeDrawing, ForgeHelpEvent, ForgeSupport, ForgeTarget } from './runtime/contracts'
import { playRetrySound } from './runtime/feedback'
import { Grid, Ink, Outlines, WritingPad } from './runtime/WritingPad'
import { useHints } from './runtime/useHints'

export function WordWritingRound({
  targets,
  audioState,
  onPlayAudio,
  onAssess,
}: {
  readonly targets: readonly ForgeTarget[]
  readonly audioState: 'ready' | 'playing' | 'blocked'
  readonly onPlayAudio: () => void
  readonly onAssess: (drawings: readonly ForgeDrawing[], correct: boolean, support: ForgeSupport) => void
}) {
  const [drawings, setDrawings] = useState<ForgeDrawing[]>(() => targets.map(() => []))
  const [stage, setStage] = useState<'write' | 'check'>('write')
  const [resetKey, setResetKey] = useState(0)
  const [message, setMessage] = useState('Write the whole word from memory. Start in the first box.')
  const helpHistory = useRef<ForgeHelpEvent[]>([])
  const assessmentLock = useRef(false)
  const active = drawings.findIndex((drawing, index) => drawing.length < targets[index].strokes.length)
  const complete = active === -1
  const nextStroke = active >= 0 ? drawings[active].length : 0
  const hints = useHints(
    stage === 'write' && !complete ? 'write' : null,
    `${active}:${nextStroke}:${resetKey}:${stage}`,
    (level) => {
      helpHistory.current.push({ phase: 'write', level, strokeNumber: nextStroke + 1, characterIndex: active })
    },
  )

  useEffect(() => {
    if (stage === 'write' && active > 0) onPlayAudio()
  }, [active, stage, onPlayAudio])

  useEffect(() => {
    if (!hints.level || active < 0) return
    setMessage(
      hints.mode === 'start'
        ? `Watch where character ${active + 1}, stroke ${nextStroke + 1} starts.`
        : hints.busy
          ? `Watch the next stroke in box ${active + 1}. Then try it yourself.`
          : `Your turn. Write character ${active + 1}, stroke ${nextStroke + 1}.`,
    )
  }, [hints.mode, hints.busy, hints.level, active, nextStroke])

  function undo() {
    if (activityClock.paused) return
    let last = drawings.length - 1
    while (last >= 0 && !drawings[last].length) last--
    if (last < 0) return
    hints.cancel()
    setResetKey((value) => value + 1)
    setDrawings((current) => current.map((drawing, index) => (index === last ? drawing.slice(0, -1) : drawing)))
    setMessage(`Write character ${last + 1}, stroke ${drawings[last].length} again.`)
  }

  function clear() {
    if (activityClock.paused) return
    hints.cancel()
    setResetKey((value) => value + 1)
    setDrawings(targets.map(() => []))
    setMessage('Start the whole word again in the first box.')
  }

  function assess(correct: boolean) {
    if (activityClock.paused) return
    if (!complete || stage !== 'check' || assessmentLock.current) return
    assessmentLock.current = true
    onAssess(drawings, correct, {
      helpUsed: helpHistory.current.length > 0,
      hintCount: helpHistory.current.length,
      hints: [...helpHistory.current],
    })
    if (!correct) {
      clear()
      helpHistory.current = []
      setStage('write')
      assessmentLock.current = false
      onPlayAudio()
    }
  }

  return (
    <section
      className="rf-word-round"
      aria-label="Whole-word writing round"
      data-word-stage={stage}
      onPointerDownCapture={hints.activity}
      onKeyDownCapture={hints.activity}
    >
      <header>
        <p className="rf-eyebrow">FINAL WORD CHALLENGE</p>
        <h1>{stage === 'write' ? 'Now write them together.' : 'Check your whole word.'}</h1>
        <p>
          {targets[0].pinyin} · {targets[0].meaning}
        </p>
      </header>
      <div className="rf-word-pads">
        {targets.map((target, position) => {
          const finished = drawings[position].length === target.strokes.length
          return (
            <div
              className={`rf-word-pad${position === active && stage === 'write' ? ' is-active' : ''}${finished ? ' is-finished' : ''}`}
              key={target.id}
              data-word-character={position}
            >
              <span>
                Character {position + 1}
                {finished && <Check size={16} />}
              </span>
              <div className="rf-square">
                {stage === 'check' ? (
                  <svg viewBox="0 0 100 100" role="img" aria-label={`Your word, character ${position + 1}`}>
                    <Grid />
                    <Ink drawing={drawings[position]} />
                  </svg>
                ) : (
                  <WritingPad
                    target={target}
                    drawing={drawings[position]}
                    resetKey={resetKey}
                    label={`Write character ${position + 1} of ${targets.length} from memory`}
                    inputDisabled={position !== active || hints.busy}
                    hintMode={position === active ? hints.mode : 'none'}
                    hintRequestId={hints.requestId}
                    onHintAnimationEnd={hints.advanceAnimation}
                    onChange={(drawing) => {
                      if (position !== active || hints.busy) return
                      setDrawings((current) =>
                        current.map((previous, index) => (index === position ? drawing : previous)),
                      )
                      setMessage(
                        drawing.length === target.strokes.length
                          ? position + 1 === targets.length
                            ? 'Both characters are written. Check your whole word.'
                            : `First character ready. Now write character ${position + 2}.`
                          : `Character ${position + 1}: write stroke ${drawing.length + 1} next.`,
                      )
                    }}
                    onRejected={(reason) => {
                      setMessage(
                        `Character ${position + 1}: ${reason === 'direction' ? 'check the direction.' : 'try that stroke again.'} Stroke ${drawings[position].length + 1} comes next.`,
                      )
                      playRetrySound()
                    }}
                  />
                )}
              </div>
            </div>
          )
        })}
      </div>
      {stage === 'write' ? (
        <>
          <p className="rf-status rf-word-round-status" role="status">
            {message}
          </p>
          <div className="rf-small-actions">
            <button
              className={`rf-quiet rf-help-button${hints.nudge ? ' is-nudged' : ''}`}
              disabled={complete || hints.busy}
              onClick={hints.request}
            >
              <Lightbulb size={17} /> Help me
            </button>
            <button className="rf-quiet" aria-label="Hear the word" onClick={onPlayAudio}>
              <Volume2 size={17} />
              {audioState === 'playing' ? 'Listening…' : 'Hear the word'}
            </button>
          </div>
          <div className="rf-writing-tools">
            <button className="rf-quiet" onClick={undo} disabled={!drawings.some((drawing) => drawing.length)}>
              <Undo2 size={16} /> Undo
            </button>
            <button className="rf-quiet" onClick={clear}>
              <Eraser size={16} /> Clear word
            </button>
          </div>
          <button
            className="rf-primary"
            disabled={!complete}
            onClick={() => {
              if (complete) {
                hints.cancel()
                setStage('check')
              }
            }}
          >
            Check my word <ArrowRight size={17} />
          </button>
        </>
      ) : (
        <>
          <div className="rf-word-reference">
            <span>Model word</span>
            <div>
              {targets.map((target, position) => (
                <svg
                  key={target.id}
                  viewBox="0 0 100 100"
                  role="img"
                  aria-label={`Model for character ${position + 1} of ${targets.length}`}
                >
                  <Outlines target={target} />
                </svg>
              ))}
            </div>
          </div>
          <button className="rf-primary" onClick={() => assess(true)}>
            <Check size={18} /> My word matches
          </button>
          <button className="rf-quiet" onClick={() => assess(false)}>
            <RotateCcw size={16} /> Write word again
          </button>
        </>
      )}
    </section>
  )
}
