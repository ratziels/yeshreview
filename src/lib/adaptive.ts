import type { Difficulty, ProgressState, Question, QuizSession, SessionAnswer } from './types'

function clampDifficulty(d: number): Difficulty {
  if (d <= 1) return 1
  if (d >= 3) return 3
  return d as Difficulty
}

export function pickNextQuestionId(
  questions: Question[],
  progress: ProgressState,
  session: QuizSession,
  opts?: { onlyWrong?: boolean },
): string | null {
  const already = new Set(session.answered.map((a) => a.questionId))
  const target = session.currentDifficulty

  // Weighted pick: prefer unseen + target difficulty; otherwise fallback any difficulty.
  const candidates = questions.filter((q) => {
    if (already.has(q.id)) return false
    if (opts?.onlyWrong) {
      const s = progress.questionStats[q.id]
      return (s?.wrong ?? 0) > 0
    }
    return true
  })

  if (candidates.length === 0) return null

  const stats = progress.questionStats
  const scored = candidates.map((q) => {
    const s = stats[q.id]
    const seen = s?.seen ?? 0
    const acc = s ? (s.correct / Math.max(1, s.seen)) : 0

    const difficultyMatch = q.difficulty === target ? 1 : 0
    const unseenBoost = seen === 0 ? 1 : 0
    const needsWorkBoost = seen > 0 && acc < 0.7 ? 0.6 : 0

    // Add tiny randomness so it doesn't feel repetitive.
    const noise = Math.random() * 0.15
    const score = 1 + difficultyMatch * 1.25 + unseenBoost * 0.8 + needsWorkBoost + noise - seen * 0.02
    return { id: q.id, score }
  })

  scored.sort((a, b) => b.score - a.score)
  return scored[0]?.id ?? null
}

export function applyAnswerToSession(session: QuizSession, answer: SessionAnswer): QuizSession {
  const nextAnswered = [...session.answered, answer]

  // Adaptive rule:
  // - correct => nudge up difficulty (faster if streaking)
  // - wrong => nudge down difficulty (faster if streaking)
  const isCorrect = answer.isCorrect
  let correctStreak = session.correctStreak
  let wrongStreak = session.wrongStreak
  let current = session.currentDifficulty

  if (isCorrect === true) {
    correctStreak += 1
    wrongStreak = 0
    const bump = correctStreak >= 2 ? 1 : 0
    current = clampDifficulty(current + bump)
  } else if (isCorrect === false) {
    wrongStreak += 1
    correctStreak = 0
    const drop = wrongStreak >= 1 ? 1 : 0
    current = clampDifficulty(current - drop)
  }

  return {
    ...session,
    answered: nextAnswered,
    correctStreak,
    wrongStreak,
    currentDifficulty: current,
  }
}

