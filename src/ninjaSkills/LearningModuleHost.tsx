import { lazy, Suspense } from 'react'
import { GameDestination } from './gameDestination.ts'
import './surface.css'
import type {
  LearningModuleAttempt,
  LearningModulePack,
  LearningModuleSummary,
  PlayLearningModuleAudio,
} from './contracts.ts'

const DictationStreak = lazy(() =>
  import('../learningModules/dictation-streak/Game.tsx').then((module) => ({ default: module.DictationStreak })),
)
const SpeedMatch = lazy(() =>
  import('../learningModules/speed-match/Game.tsx').then((module) => ({ default: module.SpeedMatch })),
)
const TargetBlast = lazy(() =>
  import('../learningModules/target-blast/Game.tsx').then((module) => ({ default: module.TargetBlast })),
)
const MemoryLanterns = lazy(() =>
  import('../learningModules/memory-lanterns/Game.tsx').then((module) => ({ default: module.MemoryFlip })),
)
const ContextGapDash = lazy(() =>
  import('../learningModules/context-gap-dash/Game.tsx').then((module) => ({ default: module.ContextGapDash })),
)
const SushiScramble = lazy(() =>
  import('../learningModules/sushi-scramble/Game.tsx').then((module) => ({ default: module.SentenceScramble })),
)
const RadicalForgeGame = lazy(() => import('../familyBeta/RadicalForgeGame.tsx').then(module => ({ default: module.RadicalForgeGame })))

export type LearningModuleHostProps = {
  readonly pack: LearningModulePack
  readonly playAudio: PlayLearningModuleAudio
  readonly onExit: () => void
  readonly onAttempt?: (attempt: LearningModuleAttempt) => void
  readonly onComplete: (summary: LearningModuleSummary) => void
  readonly correctionPolicy?: 'prompt-correct'
  readonly destination?: 'Spirit Realm' | 'Boss Games'
}

export function LearningModuleHost({
  pack,
  playAudio,
  onExit,
  onAttempt,
  onComplete,
  correctionPolicy,
  destination,
}: LearningModuleHostProps) {
  const shared = {
    title: pack.title,
    eyebrow: `${pack.cohort.grade} · ${destination || 'Practice your Ninja Skills'}`,
    playAudio,
    onExit,
    onAttempt,
    onComplete,
  }

  return (
    <GameDestination value={destination || 'Ninja Skills'}>
      <div
        className="ninja-game-surface"
        data-report-activity={pack.title}
        data-report-phase="game"
        data-report-game={pack.moduleId}
        data-report-module={pack.moduleId}
      >
        <Suspense
          fallback={
            <main className="page loading-surface" role="status">
              Loading {pack.title}…
            </main>
          }
        >
          {pack.moduleId === 'radical-forge' ? (
            <RadicalForgeGame pack={pack} playAudio={playAudio} onExit={onExit} onAttempt={onAttempt} onComplete={onComplete} />
          ) : pack.moduleId === 'dictation-streak' ? (
            <DictationStreak {...shared} rounds={pack.rounds} />
          ) : pack.moduleId === 'speed-match' ? (
            <SpeedMatch {...shared} pairs={pack.pairs} correctionPolicy={correctionPolicy} />
          ) : pack.moduleId === 'target-blast' ? (
            <TargetBlast {...shared} rounds={pack.rounds} />
          ) : pack.moduleId === 'memory-flip' ? (
            <MemoryLanterns {...shared} pairs={pack.pairs} />
          ) : pack.moduleId === 'context-gap-dash' ? (
            <ContextGapDash {...shared} rounds={pack.rounds} />
          ) : (
            <SushiScramble {...shared} rounds={pack.rounds} />
          )}
        </Suspense>
      </div>
    </GameDestination>
  )
}
