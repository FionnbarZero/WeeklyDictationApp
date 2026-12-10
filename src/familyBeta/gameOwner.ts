import type { GameScope } from '../ninjaSkills/progress.ts'
import type { FamilyActivitySlot } from './activitySlots.ts'
import type { BetaProfile } from './model.ts'

export type FamilyGameOwner = {
  familyId: string
  writerId: string
  profile: BetaProfile
  week: string
  stillOwner: () => boolean
}
export type FamilyGameWindow = Window & {
  familyGameOwner?: (source: Window) => FamilyGameOwner
  familyGameSession?: { discard: () => Promise<void>; checkpoint?: () => { scope: GameScope } }
  familyGameOpeningScope?: GameScope
}

/** Embedded games own their saved scope, including a resumed original week. */
export function gameScopeIsMounted(
  slot: Pick<FamilyActivitySlot, 'profile' | 'week' | 'game'>,
  scope: GameScope,
  installed: readonly (GameScope | undefined)[] = [],
) {
  if (slot.profile.id !== scope.childId || slot.profile.grade !== scope.grade) return false
  if (slot.week === scope.week && slot.game?.pack.moduleId === scope.gameId) return true
  return installed.some(
    (value) =>
      value &&
      value.childId === scope.childId &&
      value.grade === scope.grade &&
      value.week === scope.week &&
      value.gameId === scope.gameId,
  )
}
