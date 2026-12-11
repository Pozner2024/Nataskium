export function formatGradeLabel(label: string, t: (key: string) => string): string {
  if (label === 'pass') return t('play.gradeLabels.pass')
  if (label === 'fail') return t('play.gradeLabels.fail')
  return label
}
