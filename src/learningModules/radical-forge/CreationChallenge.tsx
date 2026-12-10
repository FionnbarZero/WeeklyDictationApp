import { activityClock } from '../../activity/activityLifecycle.ts'
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { ArrowRight, Check, Hammer, Rocket, RotateCcw, Sparkles } from 'lucide-react'
import { playCreationSound } from './runtime/feedback'
import { ChallengeArtwork, type CreationKind, type CreationPlayState } from './CreationArtwork'

export type { CreationKind } from './CreationArtwork'
export const CAR_COLORS = [
  { name: 'Sunset', color: '#bf6243' },
  { name: 'Ocean', color: '#357a91' },
  { name: 'Plum', color: '#825a8f' },
] as const

export function CreationChallenge({
  kind,
  word,
  pinyin,
  meaning,
  continueLabel,
  onContinue,
  onColorChange,
}: {
  readonly kind: CreationKind
  readonly word: string
  readonly pinyin: string
  readonly meaning: string
  readonly continueLabel: string
  readonly onContinue: () => void
  readonly onColorChange: (color: string) => void
}) {
  const [state, setState] = useState<CreationPlayState>('forging')
  const [planks, setPlanks] = useState(0)
  const [color, setColor] = useState<string>(CAR_COLORS[0].color)
  const [run, setRun] = useState(0)
  const stateRef = useRef(state)
  stateRef.current = state

  function landed() {
    if (activityClock.paused) return
    if (stateRef.current !== 'playing') return
    stateRef.current = 'won'
    setState('won')
    playCreationSound('win')
  }

  useEffect(() => {
    if (state !== 'forging' && state !== 'playing') return
    const timer = activityClock.setTimeout(
      () => {
        if (state === 'forging') setState('ready')
        else landed()
      },
      state === 'forging' ? 1100 : kind === 'bridge' ? 3300 : 2900,
    )
    return () => activityClock.clearTimeout(timer)
  }, [state, kind])

  function placePlank(index: number) {
    if (activityClock.paused) return
    if (state !== 'ready' || index !== planks) return
    playCreationSound('place')
    setPlanks(index + 1)
    if (index === 2) setState('playing')
  }

  function replay() {
    if (activityClock.paused) return
    setPlanks(0)
    setState('ready')
    setRun((current) => current + 1)
  }

  const won = state === 'won'
  const status =
    state === 'forging'
      ? 'A little spark… your creation is coming to life!'
      : kind === 'bridge'
        ? won
          ? 'You got our ninja across! A little fox came to say hello.'
          : state === 'playing'
            ? 'Bridge ready! Here comes our ninja.'
            : `Tap the glowing gap to lay a plank. ${planks} of 3 fitted.`
        : won
          ? 'What a jump! Your car made it to the flag.'
          : state === 'playing'
            ? 'Up the ramp… and over the river!'
            : 'Choose your car’s color, then launch!'

  return (
    <section className={`rf-adventure rf-adventure-${kind}`} aria-label="Test your creation" data-play-state={state}>
      <header className="rf-adventure-heading">
        <span className="rf-eyebrow">
          <Sparkles size={15} /> TEST YOUR CREATION!
        </span>
        <h1>
          {kind === 'bridge'
            ? won
              ? 'You built a way across!'
              : 'Your wood became a bridge.'
            : won
              ? 'You made the jump!'
              : 'Let’s take it for a jump.'}
        </h1>
      </header>
      <div className="rf-adventure-stage">
        <ChallengeArtwork key={run} kind={kind} state={state} planks={planks} color={color} onLanded={landed} />
        <div className="rf-scene-location" aria-hidden="true">
          <Sparkles size={12} />
          {kind === 'bridge' ? 'WHISPERING WOODS' : 'RIVER RUN'}
        </div>
        {kind === 'bridge' && !won && (
          <div className="rf-plank-slots">
            {[0, 1, 2].map((index) => (
              <button
                key={index}
                type="button"
                className={`rf-plank-slot${planks === index ? ' is-next' : ''}${index < planks ? ' is-fitted' : ''}`}
                style={{ left: `${((210 + index * 80) / 640) * 100}%` }}
                aria-label={`Place bridge plank ${index + 1}`}
                disabled={state !== 'ready' || index !== planks}
                onClick={() => placePlank(index)}
              >
                <Hammer size={20} />
                <span>{index + 1}</span>
              </button>
            ))}
          </div>
        )}
        {state === 'forging' && (
          <div className="rf-forge-moment" aria-hidden="true">
            <div className="rf-forge-glow" />
            <svg className="rf-forge-anvil" viewBox="0 0 140 70">
              <path
                d="M5 8h130l-21 19H90l-5 24 23 10v6H29v-6l23-10-5-24H25Z"
                fill="#3c5960"
                stroke="#27414b"
                strokeWidth="3"
              />
              <path d="M5 8h130l-21 10H24Z" fill="#8ba6a0" />
              <path d="M59 29v19m-18 13h55" stroke="#6d8c88" strokeWidth="3" strokeLinecap="round" />
            </svg>
            <span className="rf-forge-hammer">
              <Hammer size={45} />
            </span>
            {Array.from({ length: 8 }, (_, index) => (
              <i key={index} style={{ '--spark-angle': `${index * 45}deg` } as CSSProperties} />
            ))}
          </div>
        )}
      </div>
      <p className="rf-adventure-status" role="status">
        {status}
      </p>
      {kind === 'car' && !won && (
        <div className="rf-car-controls">
          <div className="rf-car-colors" role="group" aria-label="Car color">
            {CAR_COLORS.map((option) => (
              <button
                key={option.name}
                type="button"
                aria-label={`${option.name} car`}
                aria-pressed={color === option.color}
                disabled={state !== 'ready'}
                onClick={() => {
                  if (activityClock.paused) return
                  setColor(option.color)
                  onColorChange(option.color)
                  playCreationSound('place')
                }}
                style={{ '--car-color': option.color } as CSSProperties}
              >
                <span>{color === option.color && <Check size={18} />}</span>
                {option.name}
              </button>
            ))}
          </div>
          {!won && (
            <button
              className="rf-primary rf-launch"
              type="button"
              disabled={state !== 'ready'}
              onClick={() => {
                if (activityClock.paused) return
                setState('playing')
                playCreationSound('launch')
              }}
            >
              <Rocket size={20} /> {state === 'playing' ? 'Flying!' : 'Launch my car'}
            </button>
          )}
        </div>
      )}
      {won && (
        <div className="rf-adventure-finish">
          <button className="rf-quiet" type="button" onClick={replay}>
            <RotateCcw size={16} /> Play again
          </button>
          <button
            className="rf-primary"
            type="button"
            onClick={() => {
              if (!activityClock.paused) onContinue()
            }}
          >
            {continueLabel} <ArrowRight size={18} />
          </button>
        </div>
      )}
      <div className="rf-reward-word rf-adventure-word">
        <strong lang="zh-Hans">{word}</strong>
        <span>
          {pinyin} · {meaning}
        </span>
      </div>
    </section>
  )
}
