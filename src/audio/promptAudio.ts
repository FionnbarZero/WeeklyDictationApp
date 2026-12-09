import type { Word } from '../domain/contracts.ts'
import { activityClock } from '../activity/activityLifecycle.ts'
import { gesturePlaybackElement } from './gesturePlayback.ts'
import { prepareRecordingSource, type RecordingSource } from './recordingSource.ts'
import { koreAudioSegments } from './koreVoice.ts'

export const DICTATION_AUDIO_GAP_MS = 750

export type PromptAudioHandle = {
  stop: () => void
  started: Promise<void>
  completed: Promise<void>
}

export type PromptAudioAttempt = void | (() => void) | PromptAudioHandle

export type AudioPlanSegment = {
  readonly text: string
  readonly language: 'zh-CN' | 'en-GB' | 'en-IE' | 'en-US'
  readonly rate: number
  readonly speechRate?: number
  readonly storagePath?: string
  readonly pauseAfterMs?: number
}

type AudioElementLike = Pick<
  HTMLAudioElement,
  | 'addEventListener'
  | 'load'
  | 'pause'
  | 'play'
  | 'playbackRate'
  | 'preload'
  | 'removeAttribute'
  | 'removeEventListener'
  | 'src'
>

export type AudioPlanOptions = {
  grade?: string
  createAudio?: () => AudioElementLike
  createUtterance?: (text: string) => SpeechSynthesisUtterance | undefined
  pauseMs?: number
  resolveUrl?: (storagePath: string) => string
  setTimer?: (callback: () => void, delay: number) => ReturnType<typeof setTimeout>
  clearTimer?: (timer: ReturnType<typeof setTimeout>) => void
  speech?: SpeechSynthesis
  voiceLoadTimeoutMs?: number
}

export type CachedAudioOptions = AudioPlanOptions & {
  playbackRate?: number
  sentenceRate?: number
  instructionRate?: number
  speechRate?: number
  newTargetAnnouncement?: string
  newTargetAnnouncementStoragePath?: string
}

const MANDARIN_FALLBACK_VOICE_NAMES = [
  'Tingting',
  'Google 普通话（中国大陆）',
  'Microsoft Xiaoxiao Online (Natural) - Chinese (Mainland)',
  'Microsoft Huihui Desktop - Chinese (Simplified)',
] as const

const ENGLISH_FALLBACK_VOICE_NAMES = [
  'Niamh',
  'Google UK English Female',
  'Microsoft Sonia Online (Natural) - English (United Kingdom)',
] as const

// A slow contextual sentence can legitimately take far longer than 15 seconds.
// Keep a separate, short start deadline; only started playback gets this bounded
// completion allowance. Paused activity time is excluded by activityClock.
export function audioCompletionTimeoutMs(text: string, rate: number) {
  const safeRate = Number.isFinite(rate) && rate > 0 ? rate : 1
  return Math.min(180_000, Math.max(15_000, 5_000 + ([...text].length * 1_000) / safeRate))
}

let activePromptAudio: PromptAudioHandle | null = null
let activeMediaStop: (() => void) | null = null

function defaultAudioUrl(storagePath: string) {
  if (/^https?:\/\//i.test(storagePath)) return storagePath
  return new URL(storagePath.replace(/^\/+/, ''), document.baseURI).href
}

function browserSpeech() {
  return typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : undefined
}

function browserUtterance(text: string) {
  return typeof SpeechSynthesisUtterance === 'undefined' ? undefined : new SpeechSynthesisUtterance(text)
}

function availableVoices(speech: SpeechSynthesis) {
  try {
    return speech.getVoices()
  } catch {
    return []
  }
}

function preferredVoiceFor(speech: SpeechSynthesis, language: string) {
  const names = language.startsWith('zh') ? MANDARIN_FALLBACK_VOICE_NAMES : ENGLISH_FALLBACK_VOICE_NAMES
  const voices = availableVoices(speech)
  return names.map((name) => voices.find((voice) => voice.name.toLowerCase() === name.toLowerCase())).find(Boolean)
}

function voiceFor(speech: SpeechSynthesis, language: string) {
  const voices = availableVoices(speech)
  return (
    preferredVoiceFor(speech, language) ||
    voices.find((voice) => voice.lang.toLowerCase() === language.toLowerCase()) ||
    voices.find((voice) => voice.lang.toLowerCase().startsWith(language.slice(0, 2).toLowerCase()))
  )
}

export function stopActiveAudio() {
  const stopMedia = activeMediaStop
  activeMediaStop = null
  stopMedia?.()
  activePromptAudio?.stop()
  activePromptAudio = null
  browserSpeech()?.cancel()
}

/**
 * Give a child recording or other existing media element the same global audio
 * focus as prompt audio. This prevents recordings, instructions, and model
 * pronunciations from overlapping across question and navigation boundaries.
 */
export function playManagedMediaElement(element: HTMLMediaElement): Promise<void> {
  stopActiveAudio()
  const activated = gesturePlaybackElement()
  if (activated && activated !== element) {
    activated.src = element.currentSrc || element.src
    activated.playbackRate = 1
    activated.load()
    element = activated
  }
  const ownedSource = element.src
  return new Promise((resolve, reject) => {
    let settled = false
    let endedWhilePaused = false
    // Active time only: reporting pauses the deadline, just like prompt audio.
    const duration = Number.isFinite(element.duration) ? element.duration * 1000 : 0
    const watchdog = activityClock.setTimeout(() => cancel(), Math.min(30_000, Math.max(15_000, duration + 5000)))
    const cleanup = () => {
      activityClock.clearTimeout(watchdog)
      unsubscribe()
      element.removeEventListener('ended', finish)
      element.removeEventListener('error', fail)
      if (activeMediaStop === cancel) activeMediaStop = null
      // Revoking the clip URL alone does not release a loaded media buffer.
      // Only unload our singleton's current source, never a later owner's cue.
      if (element === activated && element.src === ownedSource) {
        element.pause()
        element.removeAttribute('src')
        element.load()
      }
    }
    const finish = () => {
      if (settled) return
      if (activityClock.paused) {
        endedWhilePaused = true
        return
      }
      settled = true
      cleanup()
      resolve()
    }
    const fail = () => {
      if (settled) return
      settled = true
      cleanup()
      reject(new Error('The recording could not be played.'))
    }
    const cancel = () => {
      element.pause()
      fail()
    }
    const unsubscribe = activityClock.subscribe((paused) => {
      if (paused) element.pause()
      else if (endedWhilePaused) finish()
      else if (!settled) void element.play().catch(fail)
    })
    activeMediaStop = cancel
    element.addEventListener('ended', finish, { once: true })
    element.addEventListener('error', fail, { once: true })
    element.currentTime = 0
    try {
      if (!activityClock.paused) void element.play().catch(fail)
    } catch {
      fail()
    }
  })
}

export function stopPromptAudio(attempt: PromptAudioAttempt) {
  if (typeof attempt === 'function') attempt()
  else attempt?.stop()
}

export function promptAudioStarted(attempt: PromptAudioAttempt) {
  if (!attempt) return Promise.reject(new Error('Audio is unavailable. Try again or ask a teacher for help.'))
  return typeof attempt === 'function' ? Promise.resolve() : attempt.started
}

export function promptAudioCompleted(attempt: PromptAudioAttempt) {
  if (!attempt) return Promise.reject(new Error('Audio is unavailable. Try again or ask a teacher for help.'))
  return typeof attempt === 'function' ? Promise.resolve() : attempt.completed
}

/**
 * Play one serialized, cancellable audio plan. A supplied recording is always
 * attempted first. If it fails, the same segment immediately falls back to
 * browser speech. Starting any plan stops every prior managed plan.
 */
export function playAudioPlan(
  rawSegments: readonly AudioPlanSegment[],
  options: AudioPlanOptions = {},
): PromptAudioAttempt {
  const segments = rawSegments
    .filter((segment) => segment.text.trim())
    .flatMap((segment) =>
      import.meta.env?.VITE_KORE_VOICE_PREVIEW === 'true' ? koreAudioSegments(segment, options.grade) : [segment],
    )
  if (segments.length === 0) return

  stopActiveAudio()

  const resolveUrl = options.resolveUrl || defaultAudioUrl
  const setTimer =
    options.setTimer ||
    ((callback, delay) => activityClock.setTimeout(callback, delay) as unknown as ReturnType<typeof setTimeout>)
  const clearTimer = options.clearTimer || ((timer) => activityClock.clearTimeout(timer as unknown as number))
  const speech = options.speech || browserSpeech()
  const createUtterance = options.createUtterance || browserUtterance
  let activeAudio: AudioElementLike | null = null
  let activeUtterance: SpeechSynthesisUtterance | null = null
  let cancelActiveSegment: (() => void) | undefined
  let pauseTimer: ReturnType<typeof setTimeout> | undefined
  let releasePause: (() => void) | undefined
  let cancelled = false
  let interruption = 0
  const abort = new AbortController()
  let firstSegmentStarted = false
  let startedSettled = false
  let completedSettled = false
  let settleStarted!: () => void
  let failStarted!: (error: Error) => void
  let settleCompleted!: () => void
  let failCompleted!: (error: Error) => void
  const started = new Promise<void>((resolve, reject) => {
    settleStarted = () => {
      if (!startedSettled) {
        startedSettled = true
        resolve()
      }
    }
    failStarted = (error) => {
      if (!startedSettled) {
        startedSettled = true
        reject(error)
      }
    }
  })
  const completed = new Promise<void>((resolve, reject) => {
    settleCompleted = () => {
      if (!completedSettled) {
        completedSettled = true
        resolve()
      }
    }
    failCompleted = (error) => {
      if (!completedSettled) {
        completedSettled = true
        reject(error)
      }
    }
  })

  function markStarted() {
    if (firstSegmentStarted || cancelled) return
    firstSegmentStarted = true
    settleStarted()
  }

  function playbackError() {
    return new Error('Audio could not play. Try again or ask a teacher for help.')
  }

  function stopCurrentSource() {
    const shouldCancelSpeech = Boolean(activeUtterance)
    cancelActiveSegment?.()
    cancelActiveSegment = undefined
    if (activeAudio) {
      activeAudio.pause()
      activeAudio.removeAttribute('src')
      activeAudio.load()
      activeAudio = null
    }
    if (speech && shouldCancelSpeech) {
      speech.cancel()
    }
    activeUtterance = null
  }

  const recoverRecordedMedia =
    import.meta.env?.VITE_W2_RECOVERY_PREVIEW === 'true' || import.meta.env?.VITE_KORE_VOICE_PREVIEW === 'true'

  function cachedSegment(segment: AudioPlanSegment): Promise<void> {
    return new Promise((resolve, reject) => {
      if (!segment.storagePath || (!options.createAudio && typeof Audio === 'undefined')) {
        reject(playbackError())
        return
      }
      const audio = options.createAudio ? options.createAudio() : gesturePlaybackElement() || new Audio()
      activeAudio = audio
      let settled = false
      const loading = recoverRecordedMedia ? new AbortController() : undefined
      let recording: RecordingSource | undefined
      let watchdog = activityClock.setTimeout(() => fail(), 15_000)
      let playing = false
      const cleanup = () => {
        loading?.abort()
        activityClock.clearTimeout(watchdog)
        audio.removeEventListener('playing', handlePlaying)
        audio.removeEventListener('ended', finish)
        audio.removeEventListener('error', fail)
        if (activeAudio === audio) activeAudio = null
        if (cancelActiveSegment === fail) cancelActiveSegment = undefined
        if (recording) {
          if (audio.src === recording.url) {
            audio.pause()
            audio.removeAttribute('src')
            audio.load()
          }
          recording.release()
          recording = undefined
        }
      }
      const handlePlaying = () => {
        if (settled || playing) return
        playing = true
        activityClock.clearTimeout(watchdog)
        watchdog = activityClock.setTimeout(() => fail(), audioCompletionTimeoutMs(segment.text, segment.rate))
        markStarted()
      }
      const finish = () => {
        if (settled) return
        if (recoverRecordedMedia && recording && !playing) return
        settled = true
        cleanup()
        resolve()
      }
      const fail = () => {
        if (settled) return
        settled = true
        cleanup()
        audio.pause()
        audio.removeAttribute('src')
        audio.load()
        reject(playbackError())
      }
      cancelActiveSegment = fail
      const begin = (url: string) => {
        if (settled || cancelled) return
        audio.src = url
        audio.preload = 'auto'
        audio.load()
        // load() resets playbackRate to defaultPlaybackRate in real browsers.
        // Apply the requested pace after loading so Hear slowly stays slower.
        audio.playbackRate = segment.rate
        // The shared element may finish its silent gesture primer while the
        // recording downloads. Observe only after this source owns the player;
        // load() first cancels the prior resource's queued media events.
        audio.addEventListener('playing', handlePlaying)
        audio.addEventListener('ended', finish)
        audio.addEventListener('error', fail)
        try {
          void audio.play().then(handlePlaying).catch(fail)
        } catch {
          fail()
        }
      }
      const url = resolveUrl(segment.storagePath)
      if (recoverRecordedMedia && !options.createAudio) {
        void prepareRecordingSource(url, loading!.signal)
          .then((source) => {
            if (settled || cancelled) {
              source.release()
              return
            }
            recording = source
            begin(source.url)
          })
          .catch(fail)
      } else begin(url)
    })
  }

  function speechSegment(segment: AudioPlanSegment): Promise<void> {
    return new Promise((resolve, reject) => {
      const utterance = createUtterance(segment.text)
      if (!speech || !utterance) {
        reject(playbackError())
        return
      }
      const activeSpeech = speech
      const spokenUtterance = utterance
      activeUtterance = spokenUtterance
      spokenUtterance.lang = segment.language
      spokenUtterance.rate = segment.speechRate ?? segment.rate
      spokenUtterance.pitch = 1
      let settled = false
      let voiceTimer: number | undefined
      let waitingForVoices = false
      let segmentStarted = false
      let watchdog = activityClock.setTimeout(() => finish(playbackError()), 15_000)
      const stopWaitingForVoices = () => {
        if (voiceTimer !== undefined) activityClock.clearTimeout(voiceTimer)
        voiceTimer = undefined
        if (waitingForVoices) activeSpeech.removeEventListener?.('voiceschanged', beginWithPreferredVoice)
        waitingForVoices = false
      }
      const finish = (error?: Error) => {
        if (settled) return
        settled = true
        activityClock.clearTimeout(watchdog)
        stopWaitingForVoices()
        if (activeUtterance === spokenUtterance) activeUtterance = null
        if (cancelActiveSegment === cancel) cancelActiveSegment = undefined
        // A timed-out utterance must not continue over a later retry or cue.
        if (error) activeSpeech.cancel()
        if (error) reject(error)
        else resolve()
      }
      const cancel = () => finish(new Error('Audio playback was cancelled.'))
      spokenUtterance.onstart = () => {
        if (settled || segmentStarted) return
        segmentStarted = true
        activityClock.clearTimeout(watchdog)
        watchdog = activityClock.setTimeout(
          () => finish(playbackError()),
          audioCompletionTimeoutMs(segment.text, spokenUtterance.rate),
        )
        markStarted()
      }
      spokenUtterance.onend = () => finish(segmentStarted ? undefined : playbackError())
      spokenUtterance.onerror = () => finish(playbackError())
      cancelActiveSegment = cancel

      function begin(voice = voiceFor(activeSpeech, segment.language)) {
        if (settled || cancelled) return
        stopWaitingForVoices()
        spokenUtterance.voice = voice || null
        activeSpeech.resume()
        try {
          activeSpeech.speak(spokenUtterance)
        } catch {
          finish(playbackError())
        }
      }

      function beginWithPreferredVoice() {
        const preferred = preferredVoiceFor(activeSpeech, segment.language)
        if (preferred) begin(preferred)
      }

      const preferred = voiceFor(activeSpeech, segment.language)
      const waitMs = options.voiceLoadTimeoutMs ?? 350
      if (preferred || waitMs <= 0) begin(preferred)
      else {
        waitingForVoices = true
        activeSpeech.addEventListener?.('voiceschanged', beginWithPreferredVoice)
        voiceTimer = activityClock.setTimeout(() => begin(), waitMs)
      }
    })
  }

  function wait(delay: number) {
    if (delay <= 0) return Promise.resolve()
    return new Promise<void>((resolve) => {
      releasePause = resolve
      pauseTimer = setTimer(() => {
        pauseTimer = undefined
        releasePause = undefined
        resolve()
      }, delay)
    })
  }

  async function run() {
    try {
      for (let index = 0; index < segments.length; index += 1) {
        if (activityClock.paused) await activityClock.waitUntilRunning(abort.signal)
        if (cancelled) return
        const segment = segments[index]
        const generation = interruption
        try {
          try {
            await cachedSegment(segment)
          } catch {
            if (cancelled) return
            if (generation !== interruption) {
              index -= 1
              continue
            }
            await speechSegment(segment)
          }
        } catch {
          if (cancelled) return
          if (generation !== interruption) {
            index -= 1
            continue
          }
          throw playbackError()
        }
        if (activityClock.paused) await activityClock.waitUntilRunning(abort.signal)
        if (generation !== interruption) {
          index -= 1
          continue
        }
        if (cancelled) return
        if (index < segments.length - 1) await wait(segment.pauseAfterMs ?? options.pauseMs ?? DICTATION_AUDIO_GAP_MS)
      }
      if (!cancelled) {
        settleCompleted()
        if (activePromptAudio === handle) activePromptAudio = null
      }
    } catch {
      if (cancelled) return
      const error = playbackError()
      if (!firstSegmentStarted) failStarted(error)
      failCompleted(error)
      if (activePromptAudio === handle) activePromptAudio = null
    } finally {
      unsubscribe()
    }
  }

  const unsubscribe = activityClock.subscribe((paused) => {
    if (!paused || cancelled) return
    interruption += 1
    // Repeating the interrupted cue keeps speech engines consistent without
    // resolving a teaching/comparison promise while its activity is paused.
    stopCurrentSource()
  })

  const handle: PromptAudioHandle = {
    started,
    completed,
    stop: () => {
      if (cancelled) return
      cancelled = true
      abort.abort()
      unsubscribe()
      if (pauseTimer !== undefined) clearTimer(pauseTimer)
      releasePause?.()
      releasePause = undefined
      stopCurrentSource()
      const cancellation = new Error('Audio playback was cancelled.')
      if (!firstSegmentStarted) failStarted(cancellation)
      failCompleted(cancellation)
      if (activePromptAudio === handle) activePromptAudio = null
    },
  }
  activePromptAudio = handle
  void started.catch(() => undefined)
  void completed.catch(() => undefined)
  void run()
  return handle
}

function dictationSegments(word: Word, playbackRate: number, sentenceRate: number): AudioPlanSegment[] {
  const storagePath = word.audio?.storagePath
  const contextStoragePath = word.audio?.contextStoragePath
  return [
    { text: word.text, language: 'zh-CN', rate: playbackRate, storagePath },
    ...(word.sentence.trim()
      ? [{ text: word.sentence, language: 'zh-CN' as const, rate: sentenceRate, storagePath: contextStoragePath }]
      : []),
    { text: word.text, language: 'zh-CN', rate: playbackRate, storagePath },
    { text: word.text, language: 'zh-CN', rate: playbackRate, storagePath },
  ]
}

export function playCachedWordAudio(word: Word, _warmup = false, options: CachedAudioOptions = {}): PromptAudioAttempt {
  const playbackRate = options.playbackRate ?? 1
  const sentenceRate = options.sentenceRate ?? playbackRate
  return playAudioPlan(
    dictationSegments(word, playbackRate, sentenceRate).map((segment) => ({
      ...segment,
      speechRate: options.speechRate,
    })),
    options,
  )
}

export function playCachedWordAudioOnce(word: Word, options: CachedAudioOptions = {}): Promise<void> {
  const playback = playAudioPlan(
    [
      {
        text: word.text,
        language: 'zh-CN',
        rate: options.playbackRate ?? 1,
        storagePath: word.audio?.storagePath,
      },
    ],
    options,
  )
  return promptAudioCompleted(playback)
}

export function playReadingTeachingSequence(word: Word, options: CachedAudioOptions = {}): Promise<void> {
  const playbackRate = options.playbackRate ?? 1
  const playback = playAudioPlan(
    [
      ...(import.meta.env?.VITE_OCT26_REPORTS_PREVIEW === 'true' ? [] : [{
        text: options.newTargetAnnouncement || 'Read and record',
        language: 'en-GB',
        rate: options.instructionRate ?? 0.9,
        storagePath: options.newTargetAnnouncementStoragePath,
        pauseAfterMs: 0,
      }] as const),
      ...dictationSegments(word, playbackRate, options.sentenceRate ?? playbackRate),
    ],
    options,
  )
  return promptAudioCompleted(playback)
}
