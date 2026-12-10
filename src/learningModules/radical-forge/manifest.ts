export const gameManifest = {
  id: 'radical-forge-kinder',
  title: 'Radical Forge - Kinder',
  description:
    'Build and write 木 and 车, then help a ninja cross your wooden bridge and launch your own car over the river.',
  activityLabel: 'Build, remember, write',
  channels: ['tier-1-writing'],
  skills: ['writing'],
  inputKind: 'production',
  estimatedSeconds: [120, 240],
} as const

export const grade2GameManifest = {
  ...gameManifest,
  id: 'radical-forge-grade-2',
  title: 'Radical Forge - 2nd',
  description:
    'Build this week’s Tier 1 writing characters from stroke groups, then write from memory: 年、月、日、开始、吃、走路、去.',
  estimatedSeconds: [360, 720],
} as const

export const gradeGameManifests = [gameManifest, grade2GameManifest] as const
