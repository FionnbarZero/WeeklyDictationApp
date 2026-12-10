import { Fragment, lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { AppErrorBoundary } from '../AppErrorBoundary.tsx'
import { activityClock, confirmActivityDiscard } from '../activity/activityLifecycle.ts'
import { DEFAULT_SCHOOL_YEAR, firebaseConfigReady } from '../config.ts'
import { deviceAcceptancePreview } from '../deviceAcceptance/policy.ts'
import { localDateKey } from '../domain.ts'
import { type AuthState, signIn, signOut, subscribeAuth } from '../firebaseClient.ts'
import { createChild, ensureParentFamily, listChildren, updateChild } from '../firestoreClient.ts'
import { learningModuleCatalogEntry } from '../ninjaSkills/catalog.ts'
import type { LearningModulePack } from '../ninjaSkills/contracts.ts'
import type { GameCheckpoint } from '../ninjaSkills/progress.ts'
import { AudioCheck } from './AudioCheck.tsx'
import { academyRelease, connectedFamilyFixes } from './academyRelease.ts'
import { activityWorkspace, type FamilyActivitySlot } from './activitySlots.ts'
import { familyResultRepository } from './cloud.ts'
import { fetchCurriculum, gradeSlugs } from './curriculum.ts'
import { deviceExport } from './deviceExport.ts'
import { familyDeviceSyncRepository, PracticeSyncConflictError } from './deviceSync.ts'
import { deviceWriter } from './deviceWriter.ts'
import { type FamilyGameWindow, gameScopeIsMounted } from './gameOwner.ts'
import { latestEarlierTargets, reinforcementGames, resumableGameCheckpoints } from './gamePools.ts'
import type { FamilyContinuationWindow, LessonChannel } from './lessonContinuationRuntime.ts'
import {
  cacheLessonSource,
  discardSavedLesson,
  listSavedLessons,
  readSavedLesson,
  type SavedLessonLaunch,
  unfinishedFamilyLesson,
} from './lessonLaunch.ts'
import { BETA_GRADES, type BetaGrade, type BetaProfile, type BetaResult } from './model.ts'
import {
  isConnectionFailure,
  isFamilyAccessDenied,
  offlineFamilyKey,
  readOfflineFamily,
  rememberOfflineFamily,
} from './offlineFamily.ts'
import { ProblemReporter } from './ProblemReporter.tsx'
import { ResultHistory } from './ResultHistory.tsx'
import { assertSavedAttemptsMatch } from './resultHistory.ts'
import { assertResultCopiesMatch } from './resultLedger.ts'
import { acknowledgeResult, PROFILE_KEY, pendingResults, previewResults, RESULT_KEY } from './runtime.ts'
import { syncCompletedBeforePractice } from './syncProgress.ts'
import { createFamilyWorkspaceOwner, type FamilyWorkspaceWindow } from './workspaceOwner.ts'
import '../styles.css'
import './preview.css'
import { useAcademyBack } from '../activity/academyBack.ts'
import { grade5PresentationPreview, grade5Standalone } from '../grade5PresentationPreview/policy.ts'
import {
  grade5ReadingReviewPreview,
  isGrade5ReadingReview,
  preferredReadingReviewWeek,
} from '../grade5RecognitionReview/source.ts'
import { grade5RepairPreview } from '../grade5RepairPreview/policy.ts'
import { retiredStandaloneExperience, standaloneGamesRetired } from '../learningHub/standaloneGameRetirement.ts'
import { compactParentPreview } from '../regressionPreview/compactParentPolicy.ts'
import { regressionPreview } from '../regressionPreview/policy.ts'
import {
  automaticCurriculumPreview,
  curriculumCalendar,
  curriculumDateKey,
  curriculumMenuReady,
  scheduledCurriculumWeek,
  watchCurriculum,
} from './automaticCurriculum.ts'
import { gameRecoveryPreview, savedGameRecoveryExample } from './gameRecoveryPreview.ts'
import { grade2WetlandReviewPreview, wetlandReviewLabel } from './grade2WetlandReview.ts'
import { PreviewParentTools } from './PreviewParentTools.tsx'
import { ReadyActivityFrame } from './ReadyActivityFrame.tsx'

const ParentTools = compactParentPreview ? PreviewParentTools : Fragment
const ActivityFrame = automaticCurriculumPreview ? ReadyActivityFrame : 'iframe'

const AuthScreen = lazy(() => import('../auth/AuthScreen.tsx').then((m) => ({ default: m.AuthScreen })))
const DeviceAcceptance = deviceAcceptancePreview
  ? lazy(() => import('../deviceAcceptance/DeviceAcceptance.tsx').then((m) => ({ default: m.DeviceAcceptance })))
  : Fragment
const DeviceSyncCheck = deviceAcceptancePreview
  ? lazy(() => import('../deviceAcceptance/DeviceAcceptance.tsx').then((m) => ({ default: m.DeviceSyncCheck })))
  : Fragment
const routes: Record<BetaGrade, string> = {
  Kindergarten: 'kindergarten-learning-lab.html',
  'Grade 2': 'index.html',
  'Grade 5': 'grade5-learning-hub.html',
}
const initialProfiles: BetaProfile[] = BETA_GRADES.map((grade, i) => ({
  id: `${automaticCurriculumPreview ? 'automatic-curriculum-' : ''}preview-${i}`,
  nickname: `Learner ${i + 1}`,
  grade,
  active: true,
}))
const profileStorageKey = automaticCurriculumPreview ? 'automatic-curriculum-preview-profiles' : 'beta-preview-profiles'
const presentationGrades = grade5PresentationPreview ? (['Grade 5'] as const) : BETA_GRADES
const message = (error: unknown) => (error instanceof Error ? error.message : 'The operation could not be completed.')
const repairExample =
  import.meta.env.VITE_W1_CURRICULUM_PREVIEW === 'true' &&
  !firebaseConfigReady &&
  new URLSearchParams(location.search).get('example') === 'curriculum-repair'
let repairProfile: BetaProfile | null = null
const workspaceOwner = createFamilyWorkspaceOwner(localStorage)
;(window as FamilyWorkspaceWindow).familyWorkspaceOwner = workspaceOwner

function FamilyPreview() {
  const requested = new URLSearchParams(location.search).get('grade')
  const initialGrade = grade5PresentationPreview
    ? 'Grade 5'
    : BETA_GRADES.find((g) => gradeSlugs[g] === requested) || 'Kindergarten'
  const [auth, setAuth] = useState<AuthState>({
    status: firebaseConfigReady ? 'loading' : 'unconfigured',
    user: null,
    error: null,
  })
  const [profiles, setProfiles] = useState<BetaProfile[]>(
    firebaseConfigReady
      ? []
      : (() => {
          try {
            const saved: BetaProfile[] =
              JSON.parse(localStorage.getItem(profileStorageKey) || 'null') || initialProfiles
            return repairProfile && !saved.some((p) => p.id === repairProfile!.id) ? [...saved, repairProfile] : saved
          } catch {
            return repairProfile ? [...initialProfiles, repairProfile] : initialProfiles
          }
        })(),
  )
  const [selectedId, setSelectedId] = useState(
    repairProfile?.id || initialProfiles.find((p) => p.grade === initialGrade)!.id,
  )
  const [familyId, setFamilyId] = useState<string | null>(null)
  const [tab, showTab] = useState<'activities' | 'games' | 'progress' | 'parent'>(
    savedGameRecoveryExample ? 'games' : 'activities',
  )
  const previousTabs = useRef<(typeof tab)[]>([])
  function setTab(next: typeof tab) {
    if (next === tab) return
    if (next === 'activities') previousTabs.current = []
    else previousTabs.current.push(tab)
    showTab(next)
  }
  const [curricula, setCurricula] = useState<Partial<Record<BetaGrade, Awaited<ReturnType<typeof fetchCurriculum>>>>>(
    {},
  )
  const [week, setWeek] = useState('')
  const [curriculumDate, setCurriculumDate] = useState(() =>
    automaticCurriculumPreview ? curriculumDateKey() : localDateKey(new Date()),
  )
  const applyCurriculumRef = useRef<(loaded: Awaited<ReturnType<typeof fetchCurriculum>>) => void>(() => {})
  const appliedCurriculumToken = useRef('')
  const [results, setResults] = useState<BetaResult[]>([])
  const [historyCursor, setHistoryCursor] = useState({ owner: '', token: '' })
  const [error, setError] = useState('')
  const [activityError, setActivityError] = useState('')
  const [curriculumError, setCurriculumError] = useState('')
  const [curriculumRetry, setCurriculumRetry] = useState(0)
  const [status, setStatus] = useState(
    firebaseConfigReady
      ? 'Sign in to save across devices.'
      : 'One-device beta: scores and reports stay in this browser. Online syncing is not enabled.',
  )
  const [busy, setBusy] = useState(false)
  const [adultUnlocked, setAdultUnlocked] = useState(!firebaseConfigReady)
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [grade, setGrade] = useState<BetaGrade>(initialGrade)
  const [slots, setSlots] = useState<FamilyActivitySlot[]>([])
  const [resumingId, setResumingId] = useState<string | null>(null)
  const [savedLessonsOpen, setSavedLessonsOpen] = useState(false)
  const [savedLessons, setSavedLessons] = useState<{ owner: string; lessons: SavedLessonLaunch[]; warnings: string[] }>(
    { owner: '', lessons: [], warnings: [] },
  )
  const [resumeRefresh, setResumeRefresh] = useState(0)
  const [continuable, setContinuable] = useState<{ owner: string; channels: string[] }>({ owner: '', channels: [] })
  const [savedGames, setSavedGames] = useState<{
    owner: string
    checkpoints: GameCheckpoint[]
    warning: string
  }>({ owner: '', checkpoints: [], warning: '' })
  const resumeInFlight = useRef(false)
  const continueLessonRef = useRef<(source: Window, channel: LessonChannel) => Promise<boolean>>(async () => false)
  useEffect(() => {
    if (!connectedFamilyFixes) return
    const owner = window as FamilyContinuationWindow
    const continueLesson = (source: Window, channel: LessonChannel) => continueLessonRef.current(source, channel)
    owner.familyContinueLesson = continueLesson
    return () => {
      if (owner.familyContinueLesson === continueLesson) delete owner.familyContinueLesson
    }
  }, [])
  const slotsRef = useRef(slots)
  slotsRef.current = slots
  const [selectedSlots, setSelectedSlots] = useState<Record<string, string | undefined>>({})
  const syncing = useRef(false)
  const syncAgain = useRef(false)
  const refreshRef = useRef<() => Promise<void>>(async () => {})
  const [readyChildren, setReadyChildren] = useState<ReadonlySet<string>>(new Set())
  const [offlineShell, setOfflineShell] = useState(document.documentElement.dataset.offlineShell || '')
  const eligibleProfiles = grade5PresentationPreview ? profiles.filter((p) => p.grade === 'Grade 5') : profiles
  const child = eligibleProfiles.find((p) => p.id === selectedId && p.active) || eligibleProfiles.find((p) => p.active)
  const currentGrade = child?.grade || initialGrade
  const curriculum = curricula[currentGrade] || null
  const practiceReady = !firebaseConfigReady || Boolean(familyId && child && readyChildren.has(child.id))
  const today = automaticCurriculumPreview ? curriculumDate : localDateKey(new Date())
  const available =
    curriculum?.datasets.filter((d) => d.startDate <= today).sort((a, b) => b.startDate.localeCompare(a.startDate)) ||
    []
  const reviewWeek = preferredReadingReviewWeek(available, today, week)
  if (reviewWeek) available.sort((a, b) => Number(isGrade5ReadingReview(b)) - Number(isGrade5ReadingReview(a)))
  const dataset = available.find((d) => d.startDate === week) || available[0]
  const calendar =
    automaticCurriculumPreview && currentGrade === 'Kindergarten' && curriculum
      ? curriculumCalendar(curriculum.datasets, curriculum.candidates)
          .filter((item) => item.startDate <= today)
          .sort((a, b) => b.startDate.localeCompare(a.startDate))
      : available
  const practiceWeek = (calendar.find((item) => item.startDate === week) || calendar[0])?.startDate
  const resumeSlot =
    tab === 'activities' ? slots.find((slot) => slot.id === resumingId && slot.profile.id === child?.id) : undefined
  useAcademyBack(Boolean(resumeSlot), 40, () => setResumingId(null))
  useAcademyBack(tab !== 'activities', 50, () => showTab(previousTabs.current.pop() || 'activities'))
  const workspace = resumeSlot?.workspace || (child ? activityWorkspace(child, practiceWeek || week) : '')
  const selectedSlot = selectedSlots[`${workspace}:${tab}`]
  const pack = slots.find((slot) => slot.id === selectedSlot)?.game?.pack
  const scope = `${auth.user?.uid || ''}:${familyId || ''}`
  const scopeRef = useRef(scope)
  scopeRef.current = scope
  const childRef = useRef(child?.id)
  childRef.current = child?.id
  const profilesRef = useRef(profiles)
  profilesRef.current = profiles
  applyCurriculumRef.current = (loaded) => {
    if (loaded.snapshot.grade !== currentGrade) return
    const date = curriculumDateKey()
    const token = `${currentGrade}:${child?.id}:${loaded.snapshot.contentSha256}:${loaded.snapshot.retrievedAt}:${date}:${week}`
    if (appliedCurriculumToken.current === token || activityClock.paused) return
    const frame = document.querySelector<HTMLIFrameElement>('iframe[data-family-active="true"]')
    const slot = slotsRef.current.find((item) => item.id === frame?.dataset.familySlot)
    if (frame && (!slot || slot.kind !== 'activities' || slot.resumeChannel || !curriculumMenuReady(frame))) return
    const nextWeek =
      preferredReadingReviewWeek(loaded.datasets, date, week) ||
      scheduledCurriculumWeek(curriculumCalendar(loaded.datasets, loaded.candidates), date, week)
    // Replace only a visible idle menu. Hidden/paused games and saved lessons
    // keep their original document, source and temporary work.
    if (slot && (slot.curriculumVersion !== loaded.snapshot.contentSha256 || slot.week !== nextWeek)) {
      setSlots((current) => current.filter((item) => item.id !== slot.id))
      setSelectedSlots((current) => Object.fromEntries(Object.entries(current).filter(([, id]) => id !== slot.id)))
    }
    appliedCurriculumToken.current = token
    setCurriculumDate(date)
    setCurricula((current) => ({ ...current, [currentGrade]: loaded }))
  }
  ;(window as FamilyGameWindow).familyGameOwner = (source) => {
    const frame = [...document.querySelectorAll<HTMLIFrameElement>('iframe[data-family-slot]')].find(
      (item) => item.contentWindow === source,
    )
    const slot = slotsRef.current.find((item) => item.id === frame?.dataset.familySlot)
    if (!slot || !practiceReady || (firebaseConfigReady && (!familyId || !auth.user)))
      throw new Error('The saved game has no active family owner.')
    return {
      familyId: familyId || 'device-preview',
      writerId: deviceWriter(localStorage),
      profile: slot.profile,
      week: slot.week,
      stillOwner: () =>
        scopeRef.current === scope &&
        Boolean(frame?.isConnected) &&
        frame?.getAttribute('data-family-profile') === JSON.stringify(slot.profile) &&
        slotsRef.current.some((item) => item.id === slot.id) &&
        profilesRef.current.some(
          (item) => item.id === slot.profile.id && item.grade === slot.profile.grade && item.active,
        ),
    }
  }

  useEffect(() => subscribeAuth(setAuth), [])
  useEffect(() => {
    const changed = () => setOfflineShell(document.documentElement.dataset.offlineShell || '')
    addEventListener('family-offline-shell', changed)
    changed()
    return () => removeEventListener('family-offline-shell', changed)
  }, [])
  useEffect(() => {
    let cancelled = false
    setReadyChildren(new Set())
    workspaceOwner.retain([])
    setSlots([])
    setSelectedSlots({})
    setResumingId(null)
    if (!firebaseConfigReady) return
    setFamilyId(null)
    setProfiles([])
    setResults([])
    if (!auth.user) return
    const uid = auth.user.uid
    const restoreOffline = () => {
      if (cancelled) return false
      const cached = readOfflineFamily(localStorage, uid)
      if (!cached || !cached.ready.length) return false
      setFamilyId(cached.familyId)
      setProfiles(cached.profiles)
      setReadyChildren(new Set(cached.ready))
      setSelectedId(
        (
          cached.profiles.find((c) => c.grade === initialGrade && cached.ready.includes(c.id)) ||
          cached.profiles.find((c) => cached.ready.includes(c.id))
        )?.id || '',
      )
      setStatus(
        'Offline: using this parent’s previously confirmed device records. Saved lessons can continue; online saving will retry when connected.',
      )
      setAdultUnlocked(false)
      return true
    }
    const connect = () => {
      void ensureParentFamily(auth.user!)
        .then(async ({ family }) => {
          const children = (await listChildren(family.id)).filter((c) =>
            BETA_GRADES.includes(c.grade as BetaGrade),
          ) as BetaProfile[]
          if (cancelled) return
          setFamilyId(family.id)
          setProfiles(children)
          const activeChildren = children.filter((child) => child.active)
          setSelectedId((activeChildren.find((child) => child.grade === initialGrade) || activeChildren[0])?.id || '')
          setStatus('Family account connected.')
          setAdultUnlocked(false)
          try {
            rememberOfflineFamily(localStorage, uid, family.id, children)
          } catch (e) {
            setError(message(e))
          }
        })
        .catch((e) => {
          if (cancelled) return
          if (isConnectionFailure(e) && restoreOffline()) return
          if (isFamilyAccessDenied(e)) {
            localStorage.removeItem(offlineFamilyKey(uid))
            setReadyChildren(new Set())
            setProfiles([])
            setFamilyId(null)
          }
          setError(message(e))
        })
    }
    // A disconnected browser must not try to refresh an expired token first.
    // This is local access only, and requires an existing signed-in owner.
    if (!navigator.onLine) {
      if (!restoreOffline())
        setError('Connect once with this parent account and finish family syncing before reopening offline.')
    } else connect()
    // Revalidate membership on reconnect. Do not replace mounted workspaces.
    const reconnect = () => {
      if (!slotsRef.current.length) connect()
    }
    addEventListener('online', reconnect)
    return () => {
      cancelled = true
      removeEventListener('online', reconnect)
    }
  }, [auth.user?.uid, initialGrade])

  useEffect(() => {
    workspaceOwner.retain(slots.map((slot) => slot.profile.id))
  }, [slots])

  useEffect(() => {
    if (child) sessionStorage.setItem(PROFILE_KEY, JSON.stringify(child))
    if (!firebaseConfigReady) localStorage.setItem(profileStorageKey, JSON.stringify(profiles))
  }, [child, profiles])

  useEffect(() => {
    if (!child || !practiceReady) return
    let cancelled = false
    // Kindergarten follows the current cycle. Its native activity restores progress within that week.
    if (connectedFamilyFixes && child.grade === 'Kindergarten') return
    void listSavedLessons(localStorage, child)
      .then(async (value) => {
        if (connectedFamilyFixes) {
          const completed = new Set(
            previewResults()
              .filter((result) => result.childId === child.id)
              .map((result) => result.id),
          )
          const matches = await Promise.allSettled(
            (['writing', 'reading'] as const).map(async (channel) =>
              (await unfinishedFamilyLesson(localStorage, child, channel, completed, week || undefined))
                ? channel
                : null,
            ),
          )
          const rejected = matches.find((result) => result.status === 'rejected')
          if (!cancelled && rejected?.status === 'rejected') setActivityError(message(rejected.reason))
          if (!cancelled)
            setContinuable({
              owner: child.id,
              channels: matches.flatMap((result) =>
                result.status === 'fulfilled' && result.value ? [result.value] : [],
              ),
            })
        }
        if (!cancelled)
          setSavedLessons({
            owner: child.id,
            ...value,
            lessons: standaloneGamesRetired
              ? value.lessons.filter((lesson) => !retiredStandaloneExperience(lesson.experience))
              : value.lessons,
          })
      })
      .catch((e) => {
        if (!cancelled) setActivityError(message(e))
      })
    return () => {
      cancelled = true
    }
  }, [child?.id, child?.grade, practiceReady, resumeRefresh, week])

  useEffect(() => {
    if (!child || !practiceReady) {
      setSavedGames({ owner: '', checkpoints: [], warning: '' })
      return
    }
    let cancelled = false
    const owner = `${scope}:${child.id}:${child.grade}`
    void import('../ninjaSkills/progressStore.ts')
      .then(({ createGameProgressStore }) => {
        const checkpoints = createGameProgressStore(localStorage, familyId || 'device-preview')
          .checkpoints(child.id)
          .filter((value) => value.scope.grade === child.grade)
        if (!cancelled && scopeRef.current === scope && childRef.current === child.id)
          setSavedGames({ owner, checkpoints, warning: '' })
      })
      .catch((e) => {
        if (!cancelled && scopeRef.current === scope && childRef.current === child.id)
          setSavedGames({
            owner,
            checkpoints: [],
            warning: `Saved games could not be checked. ${message(e)} Existing records were preserved.`,
          })
      })
    return () => {
      cancelled = true
    }
  }, [child?.id, child?.grade, familyId, practiceReady, resumeRefresh, scope])

  useEffect(() => {
    if (automaticCurriculumPreview) {
      appliedCurriculumToken.current = ''
      const watcher = watchCurriculum({
        load: async (signal) => {
          const loaded = await fetchCurriculum(currentGrade, signal)
          signal.throwIfAborted()
          setCurriculumError(
            'offline' in loaded
              ? loaded.warnings[loaded.warnings.length - 1] || ''
              : loaded.warnings.find((warning) => warning.includes('Automatic refresh')) || '',
          )
          return loaded
        },
        apply: (loaded) => {
          applyCurriculumRef.current(loaded)
        },
        error: (e) => setCurriculumError(`${message(e)} Previously validated lessons and saved work are retained.`),
      })
      const refresh = () => void watcher.refresh()
      const visible = () => {
        if (!document.hidden) refresh()
      }
      refresh()
      const polling = window.setInterval(refresh, 5 * 60_000)
      const settling = window.setInterval(() => watcher.settle(), 1000)
      window.addEventListener('online', refresh)
      window.addEventListener('focus', visible)
      document.addEventListener('visibilitychange', visible)
      return () => {
        watcher.dispose()
        clearInterval(polling)
        clearInterval(settling)
        window.removeEventListener('online', refresh)
        window.removeEventListener('focus', visible)
        document.removeEventListener('visibilitychange', visible)
      }
    }
    const controller = new AbortController()
    setCurriculumError('')
    const refresh = () => {
      void fetchCurriculum(currentGrade, controller.signal)
        .then((loaded) => {
          if (!controller.signal.aborted) {
            setCurricula((current) => ({ ...current, [currentGrade]: loaded }))
            setCurriculumError('offline' in loaded ? loaded.warnings[loaded.warnings.length - 1] || '' : '')
          }
        })
        .catch((e) => {
          if (!controller.signal.aborted)
            setCurriculumError(
              `${message(e)} Any previously loaded lesson is retained; no placeholder lesson will be substituted.`,
            )
        })
    }
    refresh()
    const interval = window.setInterval(refresh, 5 * 60_000)
    return () => {
      controller.abort()
      clearInterval(interval)
    }
  }, [currentGrade, curriculumRetry])

  const refreshProgress = useCallback(async () => {
    if (!child) return
    if (syncing.current) {
      syncAgain.current = true
      return
    }
    syncing.current = true
    try {
      if (familyId && auth.user) {
        if (!navigator.onLine) throw new Error('This device is offline. Reviewed progress remains in this browser.')
        const repository = familyResultRepository(familyId)
        const current = () =>
          scopeRef.current === scope &&
          childRef.current === child.id &&
          profilesRef.current.some((p) => p.id === child.id && p.grade === child.grade && p.active)
        const practiceSync: { conflict?: PracticeSyncConflictError } = {}
        const gameSync: { source: 'device' | 'cloud' | 'device-and-cloud' } = { source: 'device' }
        if (
          !(await syncCompletedBeforePractice({
            isCurrent: current,
            pending: pendingResults,
            belongsToFamily: (item) => profiles.some((p) => p.id === item.childId),
            validate: (item) => assertResultCopiesMatch(localStorage, RESULT_KEY, item),
            save: repository.save,
            acknowledge: acknowledgeResult,
            syncPractice: async () => {
              try {
                await familyDeviceSyncRepository(familyId).sync(
                  localStorage,
                  child.id,
                  () => current() && !slotsRef.current.some((slot) => slot.profile.id === child.id),
                )
              } catch (e) {
                if (!(e instanceof PracticeSyncConflictError)) throw e
                // A preserved conflict cannot complete practice reconciliation,
                // but must not prevent the remaining online checks from earning
                // first-time entry. Access/validation errors still fail closed.
                practiceSync.conflict = e
              }
              if (!current()) return
              const [{ reconcileGameHistory }, { createLockedGameProgressStore }, { familyGameHistoryRepository }] =
                await Promise.all([
                  import('../ninjaSkills/gameHistory.ts'),
                  import('../ninjaSkills/progressStore.ts'),
                  import('./gameSync.ts'),
                ])
              const game = await reconcileGameHistory({
                store: createLockedGameProgressStore(localStorage, familyId, current),
                remote: familyGameHistoryRepository(familyId, current),
                childId: child.id,
                stillOwner: current,
                canReplaceCheckpoint: (gameScope) =>
                  current() &&
                  !slotsRef.current.some((slot) => {
                    if (slot.profile.id !== gameScope.childId || slot.profile.grade !== gameScope.grade) return false
                    if (gameScopeIsMounted(slot, gameScope)) return true
                    const frame = [...document.querySelectorAll<HTMLIFrameElement>('iframe[data-family-slot]')].find(
                      (value) => value.dataset.familySlot === slot.id && value.isConnected,
                    )
                    if (!frame) return false
                    if (frame.getAttribute('data-family-profile') !== JSON.stringify(slot.profile)) return true
                    try {
                      const view = frame.contentWindow as FamilyGameWindow | null
                      return gameScopeIsMounted(slot, gameScope, [
                        view?.familyGameSession?.checkpoint?.().scope,
                        view?.familyGameOpeningScope,
                      ])
                    } catch {
                      return true
                    }
                  }),
              })
              gameSync.source = game.source
            },
          }))
        )
          return
        const page = await repository.listPage(child.id)
        const saved = page.results
        if (!current()) return
        assertSavedAttemptsMatch(saved, localStorage, RESULT_KEY)
        for (const result of saved) {
          const key = `${RESULT_KEY}:${result.id}`
          const previous = localStorage.getItem(key)
          if (!previous) localStorage.setItem(key, JSON.stringify(result))
        }
        rememberOfflineFamily(localStorage, auth.user.uid, familyId, profiles, child.id)
        setReadyChildren((current) => new Set([...current, child.id]))
        if (childRef.current !== child.id) return
        // Keep the visible remote page aligned with its cursor. Newly queued
        // results remain in the outbox and appear after their confirmed refresh.
        setResults(saved)
        setHistoryCursor({ owner: `${scope}:${child.id}`, token: page.nextPageToken })
        if (practiceSync.conflict) {
          setError(message(practiceSync.conflict))
          setStatus(
            'Using this device’s saved practice. Your family account and scores are confirmed; online practice syncing is paused by a conflict. Both copies are preserved. You can continue here.',
          )
          return
        }
        setStatus(
          `Scores, saved practice, and game detail confirmed in your private family account${
            gameSync.source === 'cloud'
              ? ' from this family’s online history'
              : gameSync.source === 'device-and-cloud'
                ? ' from this device and the family’s online history'
                : ''
          }. Use the same parent account on your other device.`,
        )
      } else {
        setResults(previewResults())
        setStatus(
          'Saved in this browser on this device. Online syncing is not enabled; use the same grade link and browser next time.',
        )
      }
      setError('')
    } catch (e) {
      if (scopeRef.current !== scope || childRef.current !== child.id) return
      const accessDenied = auth.user && isFamilyAccessDenied(e)
      if (auth.user && accessDenied) {
        localStorage.removeItem(offlineFamilyKey(auth.user.uid))
        setReadyChildren(new Set())
      }
      const restoredOffline = !navigator.onLine && Boolean(familyId)
      const practiceConflict = e instanceof PracticeSyncConflictError
      let continuedLocally = false
      // Entry is separate from successful reconciliation. Only this parent's
      // previously confirmed child/grade may continue from local work. Never
      // turn access denials, malformed records or arbitrary errors into access.
      if (auth.user && (isConnectionFailure(e) || practiceConflict)) {
        const cached = readOfflineFamily(localStorage, auth.user.uid)
        if (
          cached?.familyId === familyId &&
          cached.ready.includes(child.id) &&
          cached.profiles.some((p) => p.id === child.id && p.grade === child.grade)
        ) {
          setReadyChildren((current) => new Set([...current, child.id]))
          continuedLocally = true
        }
      }
      setError(message(e))
      setStatus(
        practiceConflict
          ? continuedLocally
            ? 'Using this device’s saved practice. Online practice syncing is paused by a conflict; both copies are preserved. You can continue here. Keep this browser’s data while saving retries.'
            : 'Practice syncing needs attention before this device can open activities. Both copies are preserved. Keep this browser’s data and retry.'
          : accessDenied
            ? 'Family access needs confirmation. Existing work remains stored and paused. Reconnect or sign in again.'
            : restoredOffline
              ? 'Offline: using this parent’s previously confirmed device records. Saved lessons can continue; online saving will retry when connected.'
              : familyId
                ? 'Online saving is unavailable. Keep practicing here; saved work will retry automatically. Keep this browser’s data.'
                : 'Saving is not confirmed. Keep this browser’s data and retry.',
      )
      setHistoryCursor({ owner: '', token: '' })
      try {
        setResults(previewResults())
      } catch {
        setResults([])
      }
    } finally {
      if (scopeRef.current === scope) setResumeRefresh((value) => value + 1)
      syncing.current = false
      if (syncAgain.current) {
        syncAgain.current = false
        void refreshRef.current()
      }
    }
  }, [child?.id, familyId, auth.user?.uid, profiles, slots, scope])
  refreshRef.current = refreshProgress

  useEffect(() => {
    void refreshProgress()
    const receive = (event: MessageEvent) => {
      if (event.origin !== location.origin) return
      const source = [...document.querySelectorAll<HTMLIFrameElement>('iframe[data-family-slot]')].find(
        (frame) => frame.contentWindow === event.source,
      )
      const slot = slots.find((item) => item.id === source?.dataset.familySlot)
      if (!slot) return
      if (regressionPreview && event.data?.type === 'family-beta-game-exited' && slot.kind === 'game') {
        setSlots((current) => current.filter((item) => item.id !== slot.id))
        setSelectedSlots((current) => ({ ...current, [`${slot.workspace}:games`]: undefined }))
        return
      }
      if (event.data?.type === 'family-beta-activity-paused') {
        const key = `${slot.workspace}:${slot.kind === 'game' ? 'games' : 'activities'}`
        setSelectedSlots((current) => ({ ...current, [key]: undefined }))
      }
      if (event.data?.type === 'family-beta-game-completed' && slot.game?.attemptId === event.data.attemptId) {
        const resultId = event.data.resultId || slot.game?.attemptId
        let confirmed = false
        try {
          confirmed = previewResults().some(
            (result) =>
              result.id === resultId &&
              result.childId === slot.profile.id &&
              result.grade === slot.profile.grade &&
              result.channel === 'game' &&
              result.activity === slot.game?.pack.title,
          )
        } catch {
          /* Keep this game open when its ledger cannot be read. */
        }
        if (!confirmed) {
          setActivityError('The game result is not confirmed. Keep it open and retry.')
          return
        }
        setSlots((current) => current.filter((item) => item.id !== slot.id))
        setSelectedSlots((current) => ({ ...current, [`${slot.workspace}:games`]: undefined }))
        void refreshProgress()
      }
      if (event.data?.type === 'family-beta-result-ready') {
        const lesson = event.data.lesson
        if (
          lesson &&
          /^acq-progress-v1-[a-f0-9]{16}$/.test(lesson.progressionId) &&
          /^[a-f0-9]{16}$/.test(lesson.fingerprint)
        ) {
          setSlots((current) =>
            current.map((item) =>
              item.id === slot.id
                ? { ...item, savedLesson: { progressionId: lesson.progressionId, fingerprint: lesson.fingerprint } }
                : item,
            ),
          )
        }
        setActivityError('')
        void refreshProgress()
      }
      if (event.data?.type === 'family-beta-save-error') {
        setActivityError(
          'The score could not be saved. Keep the activity open and retry its completion after restoring storage access.',
        )
        setStatus('Saving is not confirmed.')
      }
    }
    const online = () => void refreshProgress()
    const storageChanged = (event: StorageEvent) => {
      if (event.key && !event.key.startsWith('family-beta-sync-') && event.key.startsWith('family-beta-'))
        void refreshProgress()
    }
    addEventListener('message', receive)
    addEventListener('online', online)
    addEventListener('storage', storageChanged)
    const interval = setInterval(() => {
      if (familyId) void refreshProgress()
    }, 15000)
    return () => {
      removeEventListener('message', receive)
      removeEventListener('online', online)
      removeEventListener('storage', storageChanged)
      clearInterval(interval)
    }
  }, [refreshProgress, slots])

  async function editProfile(profile: BetaProfile, patch: Partial<BetaProfile>) {
    if (!adultUnlocked) return
    setBusy(true)
    try {
      if (familyId && (patch.grade || patch.active === false)) {
        await refreshProgress()
        if (pendingResults().some((result) => result.childId === profile.id))
          throw new Error('Save this child’s queued results before changing their grade or deactivating them.')
      }
      if (familyId) await updateChild(familyId, profile.id, patch)
      setProfiles((existing) => existing.map((p) => (p.id === profile.id ? { ...p, ...patch } : p)))
      setError('')
    } catch (e) {
      setError(message(e))
    } finally {
      setBusy(false)
    }
  }

  const practiceDatasets = curriculum?.practiceDatasets || []
  const earlierWriting = latestEarlierTargets(practiceDatasets, practiceWeek || today, 'writing')
  const earlierReading = latestEarlierTargets(practiceDatasets, practiceWeek || today, 'reading')
  let completedGames: BetaResult[] | null = null
  try {
    completedGames = previewResults()
  } catch {
    /* Preserve an unreadable history; do not start a replacement round. */
  }
  const savedOwner = child ? `${scope}:${child.id}:${child.grade}` : ''
  // Existing session-only games ignore the legacy resume route. Forge alone
  // can resume its pinned words and original week in the Academy configuration.
  const savedByModule =
    savedGames.owner === savedOwner && !savedGames.warning && completedGames && child
      ? resumableGameCheckpoints(
          savedGames.checkpoints.filter(
            (checkpoint) =>
              !regressionPreview || savedGameRecoveryExample || checkpoint.scope.gameId === 'radical-forge',
          ),
          completedGames,
          child.id,
          child.grade,
        )
      : new Map<string, GameCheckpoint>()
  const capabilities = reinforcementGames(
    practiceDatasets,
    practiceWeek || today,
    currentGrade,
    completedGames || [],
    child?.id,
  ).map((game) => {
    const moduleId = game.capability.status === 'ready' ? game.capability.pack.moduleId : game.capability.moduleId
    if (savedGames.owner === savedOwner && savedGames.warning)
      return { status: 'unavailable' as const, moduleId, reason: savedGames.warning }
    if (!completedGames)
      return {
        status: 'unavailable' as const,
        moduleId,
        reason: 'Stored game history could not be verified. Keep this browser’s data and report the problem.',
      }
    const saved = savedByModule.get(moduleId)
    return saved ? { status: 'ready' as const, pack: saved.pack } : game.capability
  })
  const frameWeek = automaticCurriculumPreview ? practiceWeek || week : week
  const frameUrl = `${routes[currentGrade]}?family-preview=1${frameWeek ? `&week=${encodeURIComponent(frameWeek)}` : ''}`

  function newSlot(kind: FamilyActivitySlot['kind'], gamePack?: LearningModulePack, savedWeek?: string) {
    if (!child || !practiceReady) return
    const savedGame = kind === 'game' && gamePack && savedWeek
    if (!savedGame && (!curriculum || curriculum.snapshot.grade !== currentGrade || !practiceWeek)) return
    if (!savedGame) {
      try {
        cacheLessonSource(localStorage, child.id, curriculum!.snapshot)
      } catch (e) {
        setActivityError(message(e))
        return
      }
    }
    const id = crypto.randomUUID()
    const launchWeek = savedWeek || practiceWeek || week
    const launchWorkspace = activityWorkspace(child, launchWeek)
    const slot: FamilyActivitySlot = {
      id,
      workspace: launchWorkspace,
      profile: { ...child },
      week: launchWeek,
      curriculumVersion: savedGame
        ? gamePack.cohort.provenance.map((item) => item.contentFingerprint).join(':') || gamePack.cohort.id
        : curriculum!.snapshot.contentSha256,
      ...(!savedGame ? { source: curriculum!.snapshot } : {}),
      teachingVersion: import.meta.env.VITE_GIT_REVISION || 'local',
      kind,
      src: kind === 'game' ? 'family-game.html?family-preview=1' : frameUrl,
      ...(gamePack
        ? {
            game: {
              attemptId: id,
              pack: gamePack,
              ...(gameRecoveryPreview
                ? {
                    recoveryCheckpoint:
                      savedGames.checkpoints.find(
                        (value) =>
                          value.scope.childId === child.id &&
                          value.scope.grade === child.grade &&
                          value.scope.week === launchWeek &&
                          value.scope.gameId === gamePack.moduleId,
                      ) || null,
                  }
                : {}),
            },
          }
        : {}),
    }
    setSlots((current) => [...current, slot])
    if (savedWeek) setWeek(savedWeek)
    setSelectedSlots((current) => ({
      ...current,
      [`${launchWorkspace}:${kind === 'game' ? 'games' : 'activities'}`]: id,
    }))
  }

  useEffect(() => {
    if (
      tab === 'activities' &&
      !resumingId &&
      child &&
      curriculum &&
      practiceReady &&
      !slots.some((slot) => slot.workspace === workspace && slot.kind === 'activities')
    )
      newSlot('activities')
  }, [tab, child, curriculum, practiceReady, workspace, slots, resumingId])

  async function resumeSavedLesson(lesson: SavedLessonLaunch, automatic = false, isCurrent = () => true) {
    if (!child || !practiceReady || resumeInFlight.current) {
      if (automatic) throw new Error('Your lesson is still connecting. Please try again.')
      return false
    }
    resumeInFlight.current = true
    try {
      if (standaloneGamesRetired && retiredStandaloneExperience(lesson.experience))
        throw new Error(
          'This standalone game has been removed. Open Writing or Reading in Enter the Dojo. Saved records are retained.',
        )
      const saved = await readSavedLesson(localStorage, child, lesson)
      if (scopeRef.current !== scope || childRef.current !== child.id || !isCurrent())
        throw new Error('The selected child changed. Open the activity again.')
      if (!saved) throw new Error('This lesson has already finished or changed. Refresh the saved lesson list.')
      const existing = slotsRef.current.find(
        (slot) =>
          slot.profile.id === child.id &&
          slot.kind === 'activities' &&
          slot.savedLesson?.progressionId === saved.progressionId &&
          slot.savedLesson.fingerprint === saved.lessonFingerprint &&
          (!automatic || (slot.resumeChannel === saved.channel && slot.curriculumVersion === saved.sourceHash)),
      )
      const id = existing?.id || crypto.randomUUID()
      const savedWorkspace = existing?.workspace || `${activityWorkspace(child, saved.week)}:saved:${id}`
      const existingFrame =
        existing &&
        [...document.querySelectorAll<HTMLIFrameElement>('iframe[data-family-slot]')].find(
          (frame) => frame.dataset.familySlot === existing.id,
        )
      const automaticLaunch =
        automatic && (!existingFrame || curriculumMenuReady(existingFrame, true)) ? crypto.randomUUID() : undefined
      if (existing && automaticLaunch)
        setSlots((current) => current.map((slot) => (slot.id === existing.id ? { ...slot, automaticLaunch } : slot)))
      if (!existing)
        setSlots((current) => [
          ...current,
          {
            id,
            workspace: savedWorkspace,
            profile: { ...child },
            week: saved.week,
            curriculumVersion: saved.sourceHash,
            source: saved.source,
            resumeChannel: saved.channel,
            automaticLaunch,
            resumeExperience: saved.experience,
            savedLesson: { progressionId: saved.progressionId, fingerprint: saved.lessonFingerprint },
            teachingVersion: import.meta.env.VITE_GIT_REVISION || 'local',
            kind: 'activities',
            src: `${routes[child.grade]}?family-preview=1&week=${encodeURIComponent(saved.week)}`,
          },
        ])
      setResumingId(id)
      setSavedLessonsOpen(false)
      setTab('activities')
      setSelectedSlots((current) => ({ ...current, [`${savedWorkspace}:activities`]: id }))
      setActivityError('')
      return true
    } catch (e) {
      setActivityError(message(e))
      if (automatic) throw e
      return false
    } finally {
      resumeInFlight.current = false
    }
  }

  continueLessonRef.current = async (source, channel) => {
    if (
      !connectedFamilyFixes ||
      !child ||
      !practiceReady ||
      activityClock.paused ||
      !['writing', 'reading'].includes(channel)
    )
      throw new Error('Choose a child and wait for the lesson to connect.')
    const frame = [...document.querySelectorAll<HTMLIFrameElement>('iframe[data-family-slot]')].find(
      (item) => item.contentWindow === source && item.dataset.familyActive === 'true',
    )
    const slot = slotsRef.current.find((item) => item.id === frame?.dataset.familySlot)
    if (!frame || !slot || slot.profile.id !== child.id || slot.kind !== 'activities')
      throw new Error('The activity changed. Open it again from this child’s challenges.')
    if (slot.resumeChannel || child.grade === 'Kindergarten') return false
    const saved = await unfinishedFamilyLesson(
      localStorage,
      child,
      channel,
      new Set(
        previewResults()
          .filter((result) => result.childId === child.id)
          .map((result) => result.id),
      ),
      week || undefined,
    )
    const isCurrent = () =>
      scopeRef.current === scope &&
      childRef.current === child.id &&
      frame.isConnected &&
      frame.dataset.familyActive === 'true' &&
      !activityClock.paused
    if (!isCurrent()) throw new Error('The activity changed. Open it again from this child’s challenges.')
    if (!saved) return false
    // The native entry already restores the same cohort. Only retained sources
    // need the existing source-pinned frame route; no save format is changed.
    if (saved.week === slot.week && saved.sourceHash === slot.curriculumVersion) return false
    return resumeSavedLesson(saved, true, isCurrent)
  }

  async function discardSlot(slot: FamilyActivitySlot) {
    if (gameRecoveryPreview && activityClock.paused) return
    document.documentElement.setAttribute(
      'data-report-module',
      slot.game?.pack.moduleId || slot.resumeChannel || 'activities',
    )
    document.documentElement.setAttribute('data-report-phase', 'discard-attempt')
    if (!confirmActivityDiscard()) return
    try {
      const frame = [...document.querySelectorAll<HTMLIFrameElement>('iframe[data-family-slot]')].find(
        (item) => item.dataset.familySlot === slot.id,
      )
      for (const key of ['section', 'module']) {
        const value = frame?.contentDocument?.documentElement.getAttribute(`data-report-${key}`)
        if (value) document.documentElement.setAttribute(`data-report-${key}`, value)
      }
      const gameSession = (frame?.contentWindow as FamilyGameWindow | null)?.familyGameSession
      if (gameRecoveryPreview && (!regressionPreview || savedGameRecoveryExample) && slot.game && !gameSession) {
        const { discardUnopenedGame } = await import('./gameRecovery.ts')
        const gameScope = {
          childId: slot.profile.id,
          grade: slot.profile.grade,
          week: slot.week,
          gameId: slot.game.pack.moduleId,
        }
        const ownerScope = scopeRef.current
        // Never discard a newer run that appeared after this frame was opened.
        const expected = slot.game.recoveryCheckpoint || null
        await discardUnopenedGame({
          storage: localStorage,
          familyId: familyId || 'device-preview',
          scope: gameScope,
          expected,
          stillOwner: () =>
            scopeRef.current === ownerScope &&
            slotsRef.current.some((item) => item.id === slot.id) &&
            profilesRef.current.some(
              (item) => item.id === slot.profile.id && item.grade === slot.profile.grade && item.active,
            ),
          now: () => new Date().toISOString(),
        })
      } else if (
        [
          'memory-flip',
          'sentence-scramble',
          'context-gap-dash',
          'speed-match',
          'target-blast',
          'radical-forge',
        ].includes(slot.game?.pack.moduleId || '') &&
        !gameSession
      )
        throw new Error('Wait for the saved game to open before discarding it.')
      await gameSession?.discard()
      if (slot.savedLesson) discardSavedLesson(localStorage, slot.profile, slot.savedLesson)
      const removed = slots.filter(
        (item) =>
          item.id === slot.id ||
          (slot.savedLesson &&
            item.profile.id === slot.profile.id &&
            item.savedLesson?.progressionId === slot.savedLesson.progressionId),
      )
      if (removed.some((item) => item.id === resumingId)) setResumingId(null)
      setSlots((current) => current.filter((item) => !removed.some((value) => value.id === item.id)))
      setSelectedSlots((current) =>
        Object.fromEntries(
          Object.entries(current).map(([key, id]) => [key, removed.some((item) => item.id === id) ? undefined : id]),
        ),
      )
      setResumeRefresh((current) => current + 1)
      setActivityError('')
    } catch (error) {
      setActivityError(message(error))
    }
  }

  if (auth.status === 'loading') return <p role="status">Loading family access…</p>
  if (firebaseConfigReady && !auth.user)
    return (
      <Suspense fallback={<p>Loading parent sign-in…</p>}>
        <AuthScreen />
      </Suspense>
    )
  return (
    <div
      className={`beta-workspace${compactParentPreview ? ' beta-workspace--compact' : ''}`}
      data-report-grade={currentGrade}
      data-report-screen={tab}
      data-report-section={tab === 'games' ? 'ninja-skills' : undefined}
      data-report-week={practiceWeek || week || 'unavailable'}
      data-report-curriculum={curriculum?.snapshot.contentSha256}
      data-report-game={tab === 'games' ? pack?.title : undefined}
      data-report-mode={familyId ? 'account' : 'device-preview'}
      data-report-revision={import.meta.env.VITE_GIT_REVISION || 'local'}
    >
      <ParentTools {...(compactParentPreview ? { grade: currentGrade, page: tab } : {})}>
        <header className="beta-toolbar">
          <strong>
            {grade5Standalone
              ? '5th grade Dojo'
              : import.meta.env.MODE === 'writing-pilot'
                ? grade5RepairPreview
                  ? 'Grade 5 repair prototype'
                  : 'Grade 2 writing pilot · Unpublished'
                : academyRelease
                  ? 'Mandarin Ninja Academy'
                  : 'Mandarin Ninja Academy · Family beta'}
          </strong>
          <small>
            {academyRelease ? 'Version' : 'Beta build'} {import.meta.env.VITE_GIT_REVISION?.slice(0, 7) || 'local'}
          </small>
          <label>
            Practicing as{' '}
            <select
              aria-label="Child profile"
              value={child?.id || ''}
              onChange={(e) => {
                setSelectedId(e.target.value)
                setWeek('')
                setResumingId(null)
              }}
            >
              {profiles
                .filter((p) => p.active && (!grade5PresentationPreview || p.grade === 'Grade 5'))
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nickname} · {p.grade}
                  </option>
                ))}
            </select>
          </label>
          {(regressionPreview || connectedFamilyFixes) && tab !== 'activities' && (
            <button onClick={() => setTab('activities')}>Back to activities</button>
          )}
          <button disabled={connectedFamilyFixes && firebaseConfigReady && !familyId} onClick={() => setTab('parent')}>
            {compactParentPreview ? 'Manage profiles' : 'Parent controls'}
          </button>
          <AudioCheck />
          {deviceAcceptancePreview && (
            <Suspense fallback={<p>Loading device check…</p>}>
              <DeviceSyncCheck status={status} refresh={() => void refreshProgress()} />
            </Suspense>
          )}
          {academyRelease && (
            <section className="beta-panel" aria-label="Family syncing">
              <p role="status">{status}</p>
              <button type="button" onClick={() => void refreshProgress()}>
                Check syncing
              </button>
            </section>
          )}
          {automaticCurriculumPreview && (
            <section aria-label="Automatic curriculum updates" className="beta-panel">
              <strong>Automatic teacher updates</strong>
              <p>
                {curriculum
                  ? `Teacher source checked: ${new Date(curriculum.snapshot.retrievedAt).toLocaleString()}.`
                  : 'Checking teacher lessons…'}
              </p>
              <p>
                New targets begin on their scheduled date. An open activity keeps its original lesson until you return
                to the menu.
              </p>
              <button type="button" onClick={() => setCurriculumRetry((value) => value + 1)}>
                Check for lesson updates
              </button>
            </section>
          )}
          {import.meta.env.VITE_INTEGRATED_WARMUP_PREVIEW !== 'true' &&
            grade5RepairPreview &&
            !grade5PresentationPreview &&
            child?.grade === 'Grade 5' && (
              <a href="/grade5-oct23-preview.html">October 23 shared-word practice and tests</a>
            )}
        </header>
        {savedGameRecoveryExample && (
          <p role="note">
            W2 saved-game recovery example · test learners only. Ordinary games keep their existing play rules.
          </p>
        )}
        {!academyRelease && gameRecoveryPreview && !savedGameRecoveryExample && (
          <a href={`?grade=${gradeSlugs[currentGrade]}&example=game-recovery`}>Saved-game recovery example</a>
        )}
        {!regressionPreview && (
          <div className="beta-status" role="status">
            {status}
          </div>
        )}
        {!compactParentPreview && error && (
          <div className="error-banner" role="alert">
            {error} <button onClick={() => void refreshProgress()}>Retry saving</button>
          </div>
        )}
        {!compactParentPreview && activityError && (
          <div
            className="error-banner"
            role="alert"
            data-report-activity="Activity could not open or close"
            data-report-phase="activity-error"
          >
            {activityError}
          </div>
        )}
        {!compactParentPreview && curriculumError && (
          <div className="error-banner" role="alert">
            {curriculumError} <button onClick={() => setCurriculumRetry((value) => value + 1)}>Retry lessons</button>
          </div>
        )}
        {!connectedFamilyFixes && (!regressionPreview || savedGameRecoveryExample) && (
          <nav className="beta-tabs" aria-label="Family preview navigation">
            {(['activities', 'games', 'progress'] as const).map((t) => (
              <button
                key={t}
                aria-current={tab === t ? 'page' : undefined}
                onClick={() => {
                  setTab(t)
                  if (t === 'progress') void refreshProgress()
                }}
              >
                {t === 'games' ? 'Ninja Skills' : t === 'activities' ? 'Activities' : 'Progress'}
              </button>
            ))}
          </nav>
        )}
        {familyId && child && !readyChildren.has(child.id) && (
          <section className="beta-panel" role="status">
            <p>
              Checking this child’s saved practice before opening activities. Existing device records are preserved.
            </p>
            <button type="button" onClick={() => void refreshProgress()}>
              Retry family sync
            </button>
          </section>
        )}
        {child && practiceReady && (tab === 'activities' || tab === 'games') && (
          <label className="beta-week">
            Practice week{' '}
            <select
              aria-label="Practice week"
              value={week}
              onChange={(e) => {
                setWeek(e.target.value)
                setResumingId(null)
              }}
            >
              <option value="">
                {grade5ReadingReviewPreview && currentGrade === 'Grade 5' && isGrade5ReadingReview(dataset!)
                  ? 'Cumulative reading review · November 2–6 test'
                  : grade2WetlandReviewPreview
                    ? wetlandReviewLabel(currentGrade, available[0]?.startDate, today)
                    : 'Current teacher lesson'}
              </option>
              {calendar.map((d) => (
                <option key={d.id} value={d.startDate}>
                  {d.dateRange}
                </option>
              ))}
            </select>
          </label>
        )}
        {!connectedFamilyFixes && child && practiceReady && tab === 'activities' && (
          <details
            className="beta-panel"
            open={savedLessonsOpen}
            onToggle={(e) => setSavedLessonsOpen(e.currentTarget.open)}
          >
            <summary>Saved lessons</summary>
            <p>
              Resume the original lesson even when the teacher’s document changes. Only reviewed progress is saved;
              repeat unfinished handwriting or recordings.
            </p>
            {savedLessons.owner === child.id &&
              savedLessons.warnings.map((warning) => (
                <p role="alert" key={warning}>
                  {warning}
                </p>
              ))}
            {savedLessons.owner === child.id &&
              savedLessons.lessons.map((lesson) => (
                <button
                  key={`${lesson.progressionId}:${lesson.lessonFingerprint}`}
                  onClick={() => void resumeSavedLesson(lesson)}
                >
                  Resume saved{' '}
                  {lesson.experience === 'whispering-scrolls'
                    ? 'Whispering Scrolls'
                    : lesson.experience === 'stroke-order-slay'
                      ? 'Stroke Order Slay'
                      : lesson.channel}{' '}
                  · {lesson.week}
                </button>
              ))}
            {savedLessons.owner === child.id && !savedLessons.lessons.length && !savedLessons.warnings.length && (
              <p>No saved lessons are available yet.</p>
            )}
          </details>
        )}
      </ParentTools>
      {compactParentPreview && error && (
        <div className="error-banner" role="alert">
          {error} <button onClick={() => void refreshProgress()}>Retry saving</button>
        </div>
      )}
      {compactParentPreview && activityError && (
        <div
          className="error-banner"
          role="alert"
          data-report-activity="Activity could not open or close"
          data-report-phase="activity-error"
        >
          {activityError}
        </div>
      )}
      {compactParentPreview && curriculumError && (
        <div
          className="error-banner"
          role="alert"
          data-report-activity="Curriculum unavailable"
          data-report-phase="curriculum-error"
        >
          {curriculumError} <button onClick={() => setCurriculumRetry((value) => value + 1)}>Retry lessons</button>
        </div>
      )}
      {resumeSlot && (
        <section className="beta-panel" role="status">
          {!connectedFamilyFixes && (
            <>
              Original saved {resumeSlot.resumeChannel || ''} lesson · {resumeSlot.week}. New activities still use the
              current teacher curriculum.
            </>
          )}
          <button onClick={() => setResumingId(null)}>
            {connectedFamilyFixes ? 'Back to all challenges' : 'Return to current teacher lessons'}
          </button>
        </section>
      )}
      {!child && <p>Add a child in Parent controls to begin.</p>}
      {slots.map((slot) => {
        const active =
          practiceReady &&
          slot.id === selectedSlot &&
          slot.workspace === workspace &&
          (tab === 'activities' || tab === 'games')
        return (
          <ActivityFrame
            key={slot.id}
            className="beta-grade-frame"
            title={slot.game?.pack.title || `${slot.profile.grade} activities`}
            name={slot.id}
            data-family-slot={slot.id}
            data-family-active={String(active)}
            data-family-paused={String(!active)}
            data-family-owner-paused={String(activityClock.paused)}
            data-family-profile={JSON.stringify(slot.profile)}
            data-family-week={slot.week}
            data-family-curriculum={slot.curriculumVersion}
            data-family-revision={slot.teachingVersion}
            data-family-source={slot.source ? JSON.stringify(slot.source) : undefined}
            data-family-resume-channel={slot.resumeChannel}
            data-family-auto-launch={slot.automaticLaunch}
            data-family-continuable={
              connectedFamilyFixes && continuable.owner === slot.profile.id ? continuable.channels.join(',') : ''
            }
            data-family-resume-experience={slot.resumeExperience}
            data-family-resume-lesson={
              slot.resumeChannel && slot.savedLesson ? JSON.stringify(slot.savedLesson) : undefined
            }
            data-family-game={slot.game ? JSON.stringify(slot.game) : undefined}
            hidden={!active}
            src={slot.src}
            allow="microphone 'self'; autoplay 'self'"
          />
        )
      })}
      {practiceReady &&
        (tab === 'activities' || tab === 'games') &&
        !selectedSlot &&
        slots.some(
          (slot) => slot.workspace === workspace && slot.kind === (tab === 'games' ? 'game' : 'activities'),
        ) && (
          <section className="beta-panel" data-report-activity="Paused activities">
            <h2>Your paused work</h2>
            <p>
              Your work stays here during this visit. After a reload, reviewed saved practice resumes; temporary writing
              and recordings must be repeated.
            </p>
            {slots
              .filter((slot) => slot.workspace === workspace && slot.kind === (tab === 'games' ? 'game' : 'activities'))
              .map((slot) => (
                <div key={slot.id}>
                  <button
                    onClick={() => setSelectedSlots((current) => ({ ...current, [`${workspace}:${tab}`]: slot.id }))}
                  >
                    Resume {slot.game?.pack.title || `${slot.profile.grade} activity`}
                  </button>
                  <button onClick={() => discardSlot(slot)}>
                    Discard unfinished {slot.game?.pack.title || 'activity'}
                  </button>
                </div>
              ))}
          </section>
        )}
      {child && practiceReady && tab === 'games' && !pack && (
        <section className="beta-panel">
          <h1>Practice your Ninja Skills</h1>
          {child.grade === 'Kindergarten' && <p>Radical Forge uses the current writing targets.</p>}
          <p>
            Games use the most recent earlier week with relevant targets, separately for writing and reading. Writing:{' '}
            {earlierWriting[0]?.dateRange || 'No earlier targets'}. Reading:{' '}
            {earlierReading[0]?.dateRange || 'No earlier targets'}.
          </p>
          <div className="beta-game-grid">
            {capabilities.map((c) =>
              c.status === 'ready' ? (
                <article key={c.pack.moduleId}>
                  <button
                    className="primary-button"
                    onClick={() => {
                      setActivityError('')
                      const paused = slots.find(
                        (slot) => slot.workspace === workspace && slot.game?.pack.moduleId === c.pack.moduleId,
                      )
                      if (paused) setSelectedSlots((current) => ({ ...current, [`${workspace}:games`]: paused.id }))
                      else newSlot('game', c.pack, savedByModule.get(c.pack.moduleId)?.scope.week)
                    }}
                  >
                    {savedByModule.has(c.pack.moduleId) ? `Resume ${c.pack.title}` : c.pack.title}
                  </button>
                  <p>
                    {savedByModule.has(c.pack.moduleId)
                      ? `Resume the saved ${savedByModule.get(c.pack.moduleId)!.scope.week} round with its pinned targets.`
                      : c.pack.scopeNote}
                  </p>
                </article>
              ) : (
                <article key={c.moduleId}>
                  <h2>{learningModuleCatalogEntry(c.moduleId).title}</h2>
                  <p>{c.reason}</p>
                  <button disabled>Coming soon</button>
                </article>
              ),
            )}
          </div>
          <p>Coming-soon activities unlock when their required content and game rules are ready.</p>
        </section>
      )}
      {child && tab === 'progress' && (
        <ResultHistory
          key={`${scope}:${child.id}`}
          child={child}
          results={results}
          nextPageToken={historyCursor.owner === `${scope}:${child.id}` ? historyCursor.token : ''}
          readLocalResults={previewResults}
          loadPage={
            familyId && historyCursor.owner === `${scope}:${child.id}`
              ? async (token, signal) => {
                  const page = await familyResultRepository(familyId).listPage(child.id, token, signal)
                  signal.throwIfAborted()
                  assertSavedAttemptsMatch(page.results, localStorage, RESULT_KEY)
                  return page
                }
              : undefined
          }
        />
      )}
      {tab === 'parent' && (
        <section className="beta-panel">
          <h1>Parent controls</h1>
          {(regressionPreview || connectedFamilyFixes) && (
            <button
              onClick={() => {
                setTab('progress')
                void refreshProgress()
              }}
            >
              View saved scores
            </button>
          )}
          {!adultUnlocked ? (
            <form
              onSubmit={async (e) => {
                e.preventDefault()
                try {
                  await signIn(auth.user!.email, password)
                  setAdultUnlocked(true)
                  setPassword('')
                } catch (e) {
                  setError(message(e))
                }
              }}
            >
              <label>
                Confirm parent password{' '}
                <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
              </label>
              <button>Unlock profile changes</button>
            </form>
          ) : (
            <>
              {!firebaseConfigReady && (
                <p>These learner profiles are stored only in this browser. They do not sync to another device.</p>
              )}
              <p>
                Download a private copy of this site's saved scores, reviewed acquisition responses, checkpoints, and
                problem reports before changing devices or website addresses. This does not move or erase anything.
              </p>
              {familyId && (
                <p>
                  Older device-only learner records remain on their original website and are not automatically assigned
                  to an online child profile. Keep their export if you want those histories reconciled.
                </p>
              )}
              <button
                type="button"
                onClick={() => {
                  try {
                    const data = deviceExport(localStorage, location.origin)
                    const url = URL.createObjectURL(
                      new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
                    )
                    const link = document.createElement('a')
                    link.href = url
                    link.download = `mandarin-ninja-academy-device-records-${data.createdAt.slice(0, 10)}.json`
                    link.click()
                    setTimeout(() => URL.revokeObjectURL(url), 60_000)
                  } catch (error) {
                    setError(message(error))
                  }
                }}
              >
                Download this device's records
              </button>
              {eligibleProfiles.map((p) => (
                <div key={p.id} className="beta-profile">
                  <strong>
                    {p.nickname} · {p.grade}
                  </strong>
                  <button
                    disabled={busy}
                    onClick={() => {
                      const value = prompt('Child’s name', p.nickname)?.trim()
                      if (value) void editProfile(p, { nickname: value })
                    }}
                  >
                    Edit name
                  </button>
                  <button disabled={busy} onClick={() => void editProfile(p, { active: !p.active })}>
                    {p.active ? 'Deactivate' : 'Reactivate'}
                  </button>
                  <label>
                    Grade{' '}
                    <select
                      aria-label={`Grade for ${p.nickname}`}
                      value={p.grade}
                      disabled={busy}
                      onChange={(e) => {
                        const next = e.target.value as BetaGrade
                        if (
                          confirm(
                            `Move ${p.nickname} from ${p.grade} to ${next}? Existing scores will remain in history. You can return to the previous grade here.`,
                          )
                        )
                          void editProfile(p, { grade: next })
                      }}
                    >
                      {presentationGrades.map((g) => (
                        <option key={g}>{g}</option>
                      ))}
                    </select>
                  </label>
                </div>
              ))}
              <form
                onSubmit={async (e) => {
                  e.preventDefault()
                  if (!name.trim()) return
                  setBusy(true)
                  try {
                    if (connectedFamilyFixes && firebaseConfigReady && !familyId)
                      throw new Error('Wait for the family connection before adding a learner.')
                    const p = familyId
                      ? await createChild(familyId, { nickname: name.trim(), grade, schoolYear: DEFAULT_SCHOOL_YEAR })
                      : { id: crypto.randomUUID(), nickname: name.trim(), grade, active: true }
                    setProfiles((v) => [...v, p as BetaProfile])
                    setSelectedId(p.id)
                    setName('')
                  } catch (e) {
                    setError(message(e))
                  } finally {
                    setBusy(false)
                  }
                }}
              >
                <label>
                  Child’s name <input required value={name} onChange={(e) => setName(e.target.value)} />
                </label>
                <label>
                  Grade{' '}
                  <select value={grade} onChange={(e) => setGrade(e.target.value as BetaGrade)}>
                    {presentationGrades.map((g) => (
                      <option key={g}>{g}</option>
                    ))}
                  </select>
                </label>
                <button disabled={busy}>Add child</button>
              </form>
            </>
          )}
          {curriculum && (
            <details>
              <summary>Curriculum source status</summary>
              <p>
                Source checked: {curriculum.snapshot.retrievedAt}. Teacher file updated:{' '}
                {curriculum.snapshot.sourceModifiedAt}.
              </p>
              <p>
                {import.meta.env.VITE_CURRICULUM_URL
                  ? 'Automatic curriculum endpoint configured.'
                  : 'Verified source snapshot. Automatic server synchronization is prepared but not deployed.'}
              </p>
              {curriculum.warnings.map((w) => (
                <p key={w}>{w}</p>
              ))}
              <ul>
                {capabilities
                  .filter((c) => c.status === 'unavailable')
                  .map(
                    (c) =>
                      c.status === 'unavailable' && (
                        <li key={c.moduleId}>
                          {c.moduleId}: {c.reason}
                        </li>
                      ),
                  )}
              </ul>
            </details>
          )}
          {auth.user && (
            <button
              onClick={() => {
                if (slots.length && !confirmActivityDiscard()) return
                sessionStorage.removeItem(PROFILE_KEY)
                signOut()
                setProfiles([])
                setFamilyId(null)
                setAdultUnlocked(false)
              }}
            >
              Sign out parent
            </button>
          )}
        </section>
      )}
      {offlineShell && (
        <p className="beta-status" data-offline-shell-status role="status">
          {offlineShell}
        </p>
      )}
    </div>
  )
}

async function renderPreview() {
  if (repairExample) {
    try {
      const example = await import('./w1RepairExample.ts')
      await example.prepareRepairExample(localStorage)
      repairProfile = example.repairExampleProfile
    } catch (error) {
      createRoot(document.getElementById('beta-root')!).render(
        <>
          <p role="alert" data-report-activity="Repair example unavailable">
            {message(error)} All existing records were preserved.
          </p>
          <ProblemReporter />
        </>,
      )
      return
    }
  }
  createRoot(document.getElementById('beta-root')!).render(
    <>
      <AppErrorBoundary>
        {deviceAcceptancePreview ? (
          <Suspense fallback={<p>Loading device test…</p>}>
            <DeviceAcceptance>
              <FamilyPreview />
            </DeviceAcceptance>
          </Suspense>
        ) : (
          <FamilyPreview />
        )}
      </AppErrorBoundary>
      <ProblemReporter />
    </>,
  )
}
void renderPreview()
