/** Exact instruction lists produced by the older importer from the teacher's
 * English tier key. Keep all other saved lessons eligible for continuation. */
export function isGrade2TierLegend(grade: string, targets?: readonly { text: string }[]) {
  if (
    grade !== 'Grade 2' ||
    !Array.isArray(targets) ||
    !targets.length ||
    targets.some((target) => typeof target?.text !== 'string')
  )
    return false
  const words = targets
    .map((target) => target.text)
    .join('|')
    .toLowerCase()
  return (
    words === 'icansay|read|listen|andwrite' ||
    words === 'icansay|read|andlisten|tire3|icansayandlisten' ||
    words === 'icansay|read|andlisten'
  )
}
