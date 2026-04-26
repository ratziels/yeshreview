export type Difficulty = 1 | 2 | 3

export type Choice = {
  id: string
  text: string
}

export type Question = {
  id: string
  source: string
  page: number
  stem: string
  choices: Choice[]
  answerId: string | null
  difficulty: Difficulty
  tags: string[]
}

export type SessionAnswer = {
  questionId: string
  chosenId: string | null
  isCorrect: boolean | null
  difficulty: Difficulty
  tags: string[]
  timestamp: number
}

export type SessionMode = 'practice' | 'wrong-only' | 'exam'

export type QuizSession = {
  id: string
  startedAt: number
  finishedAt: number | null
  mode?: SessionMode
  exam?: {
    durationMs: number
    endsAt: number
    pausedAt: number | null
    pauseAccumMs: number
  }
  currentDifficulty: Difficulty
  correctStreak: number
  wrongStreak: number
  answered: SessionAnswer[]
  queue: string[]
}

export type QuestionStats = {
  seen: number
  correct: number
  wrong: number
  lastSeenAt: number | null
}

export type ProgressState = {
  version: 1
  createdAt: number
  updatedAt: number
  questionStats: Record<string, QuestionStats>
  sessions: QuizSession[]
  activeSessionId: string | null
}

