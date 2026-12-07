import type { Dataset } from '../domain/contracts.ts'
import type { LearningHubActivity, LearningHubSection } from '../learningHub/contracts.ts'
import { channelWords } from './gamePools.ts'
import type { ExtraLaunch } from './PreviewLearningHub.tsx'

/** Use the cards the child is actually reviewing. Reading and writing may
 * represent different weeks, or a grade may have a reading-only assessment. */
export function withNinjaReentry<L>(
  section: LearningHubSection<L | ExtraLaunch>,
  datasets: readonly Dataset[],
): LearningHubSection<L | ExtraLaunch> {
  if (!section.available || !['ninja-skills', 'test-review-1'].includes(section.id)) return section
  const lessons: LearningHubActivity<ExtraLaunch>[] = []
  for (const cohort of section.cohorts) {
    for (const channel of ['writing', 'reading'] as const) {
      const dataset = datasets.find((d) => cohort.id === d.id || cohort.id === `${d.id}:${channel}`)
      if (!dataset || !channelWords(dataset, channel).length) continue
      const writing = channel === 'writing'
      const title = writing ? 'Learn to Write' : 'Read the Words'
      lessons.push({
        id: `ninja-reentry-${dataset.id}-${channel}`,
        title,
        eyebrow: dataset.dateRange,
        icon: writing ? '✍️' : '📖',
        description: writing ? 'Practice these characters stroke by stroke.' : 'Hear and read the words in this set.',
        action: {
          kind: 'launch',
          label: title,
          launch: { previewAction: 'ninja-reentry', channel, datasets: [dataset] },
        },
      })
    }
  }
  if (!lessons.length) return section
  const activities = section.activities.filter(
    (a) => !a.id.startsWith('reenter-') && !a.title.startsWith('Return to Dojo'),
  )
  const remaining = new Set(activities.map((a) => a.id))
  return {
    ...section,
    activities: [...activities, ...lessons],
    activityGroupLabel: 'Ninja Skills',
    showUngroupedActivities: true,
    activityGroups: [
      {
        id: 'ninja-reentry',
        title: 'Reenter the Dojo',
        description: 'Learn these words again. Your place saves as you go.',
        icon: '🥋',
        activityIds: lessons.map((a) => a.id),
      },
      ...(section.activityGroups || [])
        .map((group) => ({
          ...group,
          ...(group.id === 'ninja-more-activities' ? { description: 'Take a test for this word set.' } : {}),
          activityIds: group.activityIds.filter((id) => remaining.has(id)),
        }))
        .filter((g) => g.activityIds.length),
    ],
  }
}
