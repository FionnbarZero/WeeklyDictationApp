// Prototype-only exports stay separate so the Academy's Kindergarten entry
// never imports the Grade 2 demonstration deck or recordings.
import { RadicalForge } from './Game'
import { GRADE_2_DEC_7_TARGETS } from './data/grade2Dec7'
import { WORD_TEST_TEMPLATE } from './data/wordTest'
import type { RadicalForgeProps } from './runtime/contracts'

export function RadicalForgeGrade2(props: Omit<RadicalForgeProps, 'profileId'>) {
  if (
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('lesson') === WORD_TEST_TEMPLATE.id
  )
    return <RadicalForgeWordTest {...props} />
  return <RadicalForge {...props} profileId="grade-2" targets={props.targets ?? GRADE_2_DEC_7_TARGETS} />
}

export function RadicalForgeWordTest(
  props: Omit<RadicalForgeProps, 'profileId' | 'targets' | 'lessonLabel' | 'lessonMode'>,
) {
  function clearTestLink() {
    if (typeof window === 'undefined') return
    const url = new URL(window.location.href)
    if (url.searchParams.get('lesson') !== WORD_TEST_TEMPLATE.id) return
    url.searchParams.delete('lesson')
    window.history.replaceState(window.history.state, '', url)
  }
  return (
    <RadicalForge
      {...props}
      profileId="grade-2"
      targets={WORD_TEST_TEMPLATE.targets}
      lessonLabel={WORD_TEST_TEMPLATE.label}
      lessonMode="word"
      onExit={() => {
        clearTestLink()
        props.onExit()
      }}
      onComplete={(summary) => {
        clearTestLink()
        props.onComplete(summary)
      }}
    />
  )
}
