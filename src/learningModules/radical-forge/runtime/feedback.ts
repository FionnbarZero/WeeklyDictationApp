import { activityClock } from '../../../activity/activityLifecycle.ts'

let audioContext: AudioContext | undefined
activityClock.subscribe((paused) => {
  if (audioContext) void (paused ? audioContext.suspend() : audioContext.resume()).catch(() => {})
})

export function playCreationSound(kind: 'forge' | 'place' | 'launch' | 'win') {
  if (activityClock.paused) return
  try {
    audioContext ??= new AudioContext()
    const context = audioContext
    void context.resume().catch(() => {})
    const notes =
      kind === 'place'
        ? [392, 523]
        : kind === 'launch'
          ? [330, 494, 740]
          : kind === 'forge'
            ? [440, 554, 659]
            : [523, 659, 784, 1047]
    notes.forEach((frequency, index) => {
      const start = context.currentTime + index * 0.09
      const tone = context.createOscillator(),
        volume = context.createGain()
      tone.type = 'sine'
      tone.frequency.setValueAtTime(frequency, start)
      volume.gain.setValueAtTime(0, start)
      volume.gain.linearRampToValueAtTime(0.06, start + 0.012)
      volume.gain.exponentialRampToValueAtTime(0.001, start + 0.25)
      tone.connect(volume)
      volume.connect(context.destination)
      tone.onended = () => {
        tone.disconnect()
        volume.disconnect()
      }
      tone.start(start)
      tone.stop(start + 0.26)
    })
  } catch {
    // The challenge also works with the browser muted or sound unavailable.
  }
}

export function playRetrySound() {
  if (activityClock.paused) return
  try {
    audioContext ??= new AudioContext()
    const context = audioContext
    void context.resume().catch(() => {})
    const tone = context.createOscillator()
    const volume = context.createGain()
    tone.type = 'triangle'
    tone.frequency.setValueAtTime(175, context.currentTime)
    tone.frequency.exponentialRampToValueAtTime(110, context.currentTime + 0.16)
    volume.gain.setValueAtTime(0.055, context.currentTime)
    volume.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.18)
    tone.connect(volume)
    volume.connect(context.destination)
    tone.onended = () => {
      tone.disconnect()
      volume.disconnect()
    }
    tone.start()
    tone.stop(context.currentTime + 0.19)
  } catch {
    // Visual feedback remains usable if browser sound is unavailable.
  }
}
