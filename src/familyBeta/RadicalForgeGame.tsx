import { useEffect, useRef, useState } from 'react'
import { activityClock } from '../activity/activityLifecycle.ts'
import { stopActiveAudio } from '../audio/promptAudio.ts'
import { RadicalForge } from '../learningModules/radical-forge/Game.tsx'
import { KINDER_WEEK_17 } from '../learningModules/radical-forge/data/kinderWeek17.ts'
import type { ForgeSummary, ForgeTarget } from '../learningModules/radical-forge/runtime/contracts.ts'
import type {
  LearningModuleAttempt,
  LearningModulePack,
  LearningModuleSummary,
  PlayLearningModuleAudio,
} from '../ninjaSkills/contracts.ts'

type ForgePack = Extract<LearningModulePack, { moduleId: 'radical-forge' }>

export function RadicalForgeGame({
  pack,
  playAudio,
  cleared = [],
  onAttempt,
  onComplete,
  onExit,
  resumeWeek,
}: {
  readonly pack: ForgePack
  readonly playAudio: PlayLearningModuleAudio
  readonly cleared?: readonly string[]
  readonly onAttempt?: (attempt: LearningModuleAttempt) => void | Promise<unknown>
  readonly onComplete: (summary: LearningModuleSummary) => void | Promise<unknown>
  readonly onExit: () => void
  readonly resumeWeek?: string
}) {
  const [position, setPosition] = useState(() => {
    const first = pack.rounds.findIndex((round) => !cleared.includes(round.id))
    return first < 0 ? pack.rounds.length : first
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const busy = useRef(false)
  const lifetime = useRef(new AbortController())
  useEffect(() => {
    const controller = new AbortController()
    lifetime.current = controller
    return () => controller.abort()
  }, [])
  const reviewed = useRef<LearningModuleAttempt[]>([])
  const pending = useRef<{ attempts: LearningModuleAttempt[]; next: number } | null>(null)
  const round = pack.rounds[position]
  const targets: ForgeTarget[] = round
    ? Array.from(round.targetText).map((character, index, characters) => {
        const source = KINDER_WEEK_17.find((target) => target.targetText === character)
        if (!source) throw new Error('This writing word needs verified stroke pieces.')
        return {
          ...source,
          id: `${round.id}:character:${index}`,
          word: round.targetText,
          wordCharacterIndex: index,
          wordCharacterCount: characters.length,
          pinyin: round.pinyinText || source.pinyin,
          meaning: round.cueText || source.meaning,
          reward: characters.length > 1 ? 'car' : source.reward,
        }
      })
    : []

  async function finish(summary?: ForgeSummary) {
    if (busy.current || activityClock.paused) return
    busy.current = true
    const signal = lifetime.current.signal
    setSaving(true)
    setError('')
    try {
      if (!pending.current) {
        const responses = summary
          ? summary.attempts.filter((attempt) => targets.length === 1 || attempt.responseKind === 'word')
          : []
        if (round && (!responses.length || !responses[responses.length - 1]?.correct))
          throw new Error('Finish this writing word before saving your creation.')
        pending.current = {
          next: 0,
          attempts: responses.map((attempt) => ({
            gameId: 'radical-forge',
            promptId: round.id,
            targetId: round.targetId,
            correct: attempt.correct,
            response: attempt.response,
            assessmentMode: 'self-assessment',
          })),
        }
      }
      // Keep the exact next response in memory across save failures. Reviewed ink
      // never goes into the checkpoint; only target-level facts are retained.
      while (pending.current.next < pending.current.attempts.length) {
        const attempt = pending.current.attempts[pending.current.next]
        await onAttempt?.(attempt)
        reviewed.current.push(attempt)
        pending.current.next++
      }
      await activityClock.waitUntilRunning(signal)
      if (position + 1 < pack.rounds.length) {
        pending.current = null
        setPosition((current) => current + 1)
      } else {
        const attempts = reviewed.current
        await onComplete({
          gameId: 'radical-forge',
          attempts,
          attempted: attempts.length,
          correct: attempts.filter((attempt) => attempt.correct).length,
        })
      }
    } catch (cause) {
      if (signal.aborted) return
      try {
        await activityClock.waitUntilRunning(signal)
      } catch {
        return
      }
      setError(
        `Your creation is still here. ${cause instanceof Error ? cause.message : 'Saving could not be confirmed.'}`,
      )
    } finally {
      busy.current = false
      if (!signal.aborted) setSaving(false)
    }
  }

  return (
    <div
      className="forge-integrated"
      data-report-activity="Radical Forge"
      data-report-week={resumeWeek}
      data-report-game="radical-forge"
      data-report-phase={saving || error ? 'save-writing-word' : 'game'}
    >
      {(saving || error) && (
        <section className="forge-save-status" aria-label="Saving Radical Forge">
          <p role={error ? 'alert' : 'status'}>{error || 'Saving your completed word…'}</p>
          {error && (
            <button type="button" onClick={() => void finish()}>
              Retry saving creation
            </button>
          )}
          <button type="button" disabled={saving} onClick={onExit}>
            Back to Ninja Skills
          </button>
        </section>
      )}
      <div inert={saving || Boolean(error)} aria-busy={saving}>
        {round ? (
          <RadicalForge
            key={round.id}
            targets={targets}
            profileId="kinder"
            lessonLabel={`${resumeWeek ? `Saved words · ${resumeWeek}` : pack.cohort.label} · Word ${position + 1} of ${pack.rounds.length}`}
            completionLabel={position + 1 < pack.rounds.length ? 'Next word' : 'Back to Ninja Skills'}
            lessonMode={targets.length > 1 ? 'word' : 'characters'}
            playWord={playAudio}
            stopWord={stopActiveAudio}
            onExit={onExit}
            onComplete={(summary) => void finish(summary)}
          />
        ) : (
          <section className="page">
            <h1>Your creations are ready.</h1>
            <p>Your completed writing words are saved. Finish returning to Ninja Skills.</p>
            <button type="button" onClick={() => void finish()}>
              Finish saving creations
            </button>
            <button type="button" onClick={onExit}>
              Back to Ninja Skills
            </button>
          </section>
        )}
      </div>
    </div>
  )
}
