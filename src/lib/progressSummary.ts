import type { ProgressState, Question } from './types'

export function computeSummary(questions: Question[], progress: ProgressState) {
  const total = questions.length
  let seen = 0
  let correct = 0
  let wrong = 0

  for (const q of questions) {
    const s = progress.questionStats[q.id]
    if (!s) continue
    if (s.seen > 0) seen += 1
    correct += s.correct
    wrong += s.wrong
  }

  const answered = correct + wrong
  const accuracy = answered > 0 ? correct / answered : 0

  return { total, seen, answered, correct, wrong, accuracy }
}

export function groupByTag(questions: Question[], progress: ProgressState) {
  const map: Record<string, { total: number; answered: number; correct: number; wrong: number }> = {}
  for (const q of questions) {
    const tag = q.tags?.[0] ?? 'untagged'
    map[tag] ??= { total: 0, answered: 0, correct: 0, wrong: 0 }
    map[tag].total += 1
    const s = progress.questionStats[q.id]
    if (s) {
      map[tag].correct += s.correct
      map[tag].wrong += s.wrong
      map[tag].answered += s.correct + s.wrong
    }
  }
  return map
}

