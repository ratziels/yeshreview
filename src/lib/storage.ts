import type { ProgressState, QuestionStats, QuizSession } from './types'

const KEY = 'reviewer.progress.v1'

export function loadProgress(): ProgressState {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return freshProgress()
    const parsed = JSON.parse(raw) as ProgressState
    if (!parsed || parsed.version !== 1) return freshProgress()
    return parsed
  } catch {
    return freshProgress()
  }
}

export function saveProgress(next: ProgressState) {
  localStorage.setItem(KEY, JSON.stringify(next))
}

export function freshProgress(): ProgressState {
  const now = Date.now()
  return {
    version: 1,
    createdAt: now,
    updatedAt: now,
    questionStats: {},
    sessions: [],
    activeSessionId: null,
  }
}

export function upsertQuestionStats(
  state: ProgressState,
  questionId: string,
  patch: Partial<QuestionStats>,
): ProgressState {
  const prev = state.questionStats[questionId] ?? {
    seen: 0,
    correct: 0,
    wrong: 0,
    lastSeenAt: null,
  }
  return {
    ...state,
    updatedAt: Date.now(),
    questionStats: {
      ...state.questionStats,
      [questionId]: { ...prev, ...patch },
    },
  }
}

export function addSession(state: ProgressState, session: QuizSession): ProgressState {
  return {
    ...state,
    updatedAt: Date.now(),
    sessions: [session, ...state.sessions].slice(0, 100),
    activeSessionId: session.id,
  }
}

export function updateSession(
  state: ProgressState,
  sessionId: string,
  updater: (s: QuizSession) => QuizSession,
): ProgressState {
  const nextSessions = state.sessions.map((s) => (s.id === sessionId ? updater(s) : s))
  return { ...state, updatedAt: Date.now(), sessions: nextSessions }
}

export function setActiveSession(state: ProgressState, sessionId: string | null): ProgressState {
  return { ...state, updatedAt: Date.now(), activeSessionId: sessionId }
}

