import { useLayoutEffect, useRef } from 'react'
import { academyRelease } from '../familyBeta/academyRelease.ts'

type BackHandler = { priority: number; available: () => boolean; run: () => void }
type AcademyWindow = Window & { academyBack?: { add: (handler: BackHandler) => () => void } }
const marker = 'mandarinAcademyBack'

// One top-level entry represents the visible in-app Back action. The frames
// never make history entries, so replacing a week's frame or switching children
// cannot leave entries pointing at a removed document or another child's work.
function controller(owner: AcademyWindow) {
  if (owner.academyBack) return owner.academyBack
  const handlers = new Set<BackHandler>()
  const current = () =>
    [...handlers].filter((handler) => handler.available()).sort((a, b) => b.priority - a.priority)[0]
  const guarded = () => owner.history.state?.[marker] === true
  let armed = guarded()

  function arm() {
    if (!guarded() && current()) owner.history.pushState({ ...owner.history.state, [marker]: true }, '')
    armed = guarded()
  }

  owner.addEventListener('popstate', () => {
    const wasArmed = armed
    armed = guarded()
    if (!wasArmed || armed) return
    const handler = current()
    if (!handler) {
      // The user already returned to the app's entrance with its own controls.
      // Continue past our same-page entry so Back can leave the app naturally.
      owner.history.back()
      return
    }
    handler.run()
    // React may still be returning from the activity or closing the overlay.
    owner.requestAnimationFrame(arm)
  })
  return (owner.academyBack = {
    add(handler) {
      handlers.add(handler)
      arm()
      return () => handlers.delete(handler)
    },
  })
}

export function useAcademyBack(enabled: boolean, priority: number, onBack: () => void) {
  const back = useRef(onBack)
  back.current = onBack
  useLayoutEffect(() => {
    if (!academyRelease) return
    const owner = window.parent as AcademyWindow
    const frame = window.frameElement as HTMLIFrameElement | null
    if (owner !== window && !frame?.hasAttribute('data-family-slot')) return
    const navigation = controller(owner)
    if (!enabled) return
    return navigation.add({
      priority,
      available: () => !frame || (frame.isConnected && frame.dataset.familyActive === 'true' && !frame.hidden),
      run: () => back.current(),
    })
  }, [enabled, priority])
}
