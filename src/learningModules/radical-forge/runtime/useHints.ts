import { activityClock } from '../../../activity/activityLifecycle.ts'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'

export type HintScope = 'puzzle' | 'write' | null
export type HintMode = 'none' | 'piece' | 'position' | 'move' | 'hold' | 'return' | 'start' | 'stroke' | 'stroke-hold'
export const HINT_IDLE_MS = 15000
export const HINT_CUE_MS = 2500
export const HINT_MOVE_MS = 1800
export const HINT_RETURN_MS = 900
export const HINT_START_MS = 650
export const HINT_STROKE_MS = 2200

export function useHints(scope: HintScope, stepKey: string, onRequest: (level: number) => void) {
  const [mode, setMode] = useState<HintMode>('none')
  const [level, setLevel] = useState(0)
  const [requestId, setRequestId] = useState(0)
  const [nudge, setNudge] = useState(false)
  const levelRef = useRef(0)
  const idleTimer = useRef<number | undefined>(undefined)
  const busy = ['move', 'hold', 'return', 'start', 'stroke', 'stroke-hold'].includes(mode)

  const activity = useCallback(() => {
    activityClock.clearTimeout(idleTimer.current)
    setNudge(false)
    if (scope && !busy) idleTimer.current = activityClock.setTimeout(() => setNudge(true), HINT_IDLE_MS)
  }, [scope, busy, stepKey])

  useLayoutEffect(() => {
    levelRef.current = 0
    setLevel(0)
    setMode('none')
    setNudge(false)
  }, [scope, stepKey])

  useEffect(() => {
    activity()
    return () => activityClock.clearTimeout(idleTimer.current)
  }, [activity])

  function advanceAnimation() {
    setMode((current) =>
      current === 'move' ? 'hold' : current === 'return' ? 'none' : current === 'stroke' ? 'stroke-hold' : current,
    )
  }

  useEffect(() => {
    if (mode === 'none') return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const delay =
      mode === 'start'
        ? HINT_START_MS
        : mode === 'stroke'
          ? HINT_STROKE_MS + 400
          : mode === 'move'
            ? HINT_MOVE_MS + (reduced ? 0 : 400)
            : mode === 'return'
              ? HINT_RETURN_MS + (reduced ? 0 : 400)
              : mode === 'hold' || mode === 'stroke-hold'
                ? 700
                : HINT_CUE_MS
    const timer = activityClock.setTimeout(() => {
      if (mode === 'start') setMode('stroke')
      else if (mode === 'move' || mode === 'return' || mode === 'stroke') advanceAnimation()
      else setMode(mode === 'hold' ? 'return' : 'none')
    }, delay)
    return () => activityClock.clearTimeout(timer)
  }, [mode, requestId])

  function request() {
    if (activityClock.paused) return
    if (!scope || busy) return
    const next = scope === 'puzzle' ? Math.min(levelRef.current + 1, 3) : 2
    levelRef.current = next
    setLevel(next)
    setMode(scope === 'puzzle' ? (next === 1 ? 'piece' : next === 2 ? 'position' : 'move') : 'start')
    setRequestId((current) => current + 1)
    activity()
    onRequest(next)
  }

  function cancel() {
    levelRef.current = 0
    setMode('none')
    setLevel(0)
    activity()
  }

  return { mode, level, requestId, nudge, busy, activity, request, cancel, advanceAnimation }
}
