import type { GameStorage } from '../ninjaSkills/progressStore.ts'
import { createGameProgressStore } from '../ninjaSkills/progressStore.ts'
import type { FamilyGameOwner } from './gameOwner.ts'
import { resumableGameCheckpoints } from './gamePools.ts'
import type { BetaResult } from './model.ts'

/** A saved Forge round is an explicit resume, never a replacement teacher list. */
export function forgeResumeCheckpoint(storage: GameStorage, owner: FamilyGameOwner, completed: readonly BetaResult[]) {
  if (!owner.stillOwner()) throw new Error('The active learner changed.')
  if (owner.profile.grade !== 'Kindergarten') return null
  const store = createGameProgressStore(storage, owner.familyId)
  const saved =
    resumableGameCheckpoints(
      store.checkpoints(owner.profile.id).filter((checkpoint) => checkpoint.scope.gameId === 'radical-forge'),
      completed,
      owner.profile.id,
      owner.profile.grade,
    ).get('radical-forge') || null
  if (!owner.stillOwner()) throw new Error('The active learner changed.')
  return saved
}
