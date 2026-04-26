import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { getAllQuestions } from '../data/questions'
import { applyAnswerToSession, pickNextQuestionId } from '../lib/adaptive'
import {
  loadProgress,
  saveProgress,
  setActiveSession,
  updateSession,
  upsertQuestionStats,
} from '../lib/storage'
import type { Question, SessionAnswer } from '../lib/types'

function byId(list: Question[]) {
  const m = new Map<string, Question>()
  for (const q of list) m.set(q.id, q)
  return m
}

export function QuizPage() {
  const nav = useNavigate()
  const questions = useMemo(() => getAllQuestions(), [])
  const map = useMemo(() => byId(questions), [questions])

  const [tick, setTick] = useState(0) // local trigger after storage updates
  const progress = loadProgress()
  const session =
    progress.activeSessionId &&
    progress.sessions.find((s) => s.id === progress.activeSessionId && s.finishedAt === null)
      ? progress.sessions.find((s) => s.id === progress.activeSessionId)!
      : null

  const [selected, setSelected] = useState<string | null>(null)
  const [submitted, setSubmitted] = useState(false)
  const [feedback, setFeedback] = useState<
    | { state: 'idle' }
    | { state: 'correct'; chosenId: string; correctId: string }
    | { state: 'wrong'; chosenId: string; correctId: string }
  >({ state: 'idle' })
  const [now, setNow] = useState(() => Date.now())

  const onlyWrong = session?.mode === 'wrong-only'
  const currentQuestionId = session
    ? session.queue[0] ??
      pickNextQuestionId(questions, progress, session, { onlyWrong }) ??
      (questions.find((q) => {
        if (session.answered.some((a) => a.questionId === q.id)) return false
        if (!onlyWrong) return true
        const s = progress.questionStats[q.id]
        return (s?.wrong ?? 0) > 0
      })?.id ?? null)
    : null

  const q = currentQuestionId ? map.get(currentQuestionId) ?? null : null

  useEffect(() => {
    // Reset per-question UI state
    setSelected(null)
    setSubmitted(false)
    setFeedback({ state: 'idle' })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentQuestionId])

  useEffect(() => {
    if (!session?.exam || session.finishedAt) return
    const t = window.setInterval(() => setNow(Date.now()), 250)
    return () => window.clearInterval(t)
  }, [session?.exam, session?.finishedAt])

  const ensureQueued = () => {
    if (!session || !currentQuestionId) return
    if (session.queue[0] === currentQuestionId) return
    const next = updateSession(progress, session.id, (s) => ({ ...s, queue: [currentQuestionId, ...s.queue] }))
    saveProgress(next)
  }

  if (!session) {
    return (
      <section className="card card-pad stack">
        <strong>No active session</strong>
        <p className="muted" style={{ margin: 0 }}>
          Start a session from the dashboard.
        </p>
        <Link className="btn btn-primary" to="/" style={{ textDecoration: 'none', width: 'fit-content' }}>
          Back to Dashboard
        </Link>
      </section>
    )
  }

  ensureQueued()

  const finish = () => {
    const next = updateSession(loadProgress(), session.id, (s) => ({
      ...s,
      finishedAt: Date.now(),
      queue: [],
    }))
    const cleared = setActiveSession(next, null)
    saveProgress(cleared)
    nav('/results')
  }

  const examRemainingMs =
    session.exam && session.finishedAt === null ? Math.max(0, session.exam.endsAt - now) : null

  useEffect(() => {
    if (examRemainingMs === null) return
    if (examRemainingMs > 0) return
    finish()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [examRemainingMs])

  const goNext = () => {
    const fresh = loadProgress()
    const s = fresh.sessions.find((x) => x.id === session.id)!
    const nextQ = pickNextQuestionId(questions, fresh, s, { onlyWrong })
    const next = updateSession(fresh, session.id, (ss) => ({
      ...ss,
      // Advance only when user clicks Next.
      queue: nextQ ? [nextQ] : [],
    }))
    saveProgress(next)
    setTick((t) => t + 1)
  }

  const selfGrade = (correct: boolean) => {
    if (!q || !selected) return
    const ans: SessionAnswer = {
      questionId: q.id,
      chosenId: selected,
      isCorrect: correct,
      difficulty: q.difficulty,
      tags: q.tags,
      timestamp: Date.now(),
    }

    let next = loadProgress()
    next = updateSession(next, session.id, (s) => ({
      ...applyAnswerToSession(s, ans),
      // Stay on this question until the user presses Next.
      queue: s.queue,
    }))
    const prev = next.questionStats[q.id]
    next = upsertQuestionStats(next, q.id, {
      seen: (prev?.seen ?? 0) + 1,
      correct: (prev?.correct ?? 0) + (correct ? 1 : 0),
      wrong: (prev?.wrong ?? 0) + (correct ? 0 : 1),
      lastSeenAt: Date.now(),
    })
    saveProgress(next)
    setSubmitted(true)
    setFeedback(
      correct
        ? { state: 'correct', chosenId: selected, correctId: selected }
        : { state: 'wrong', chosenId: selected, correctId: selected },
    )
    setTick((t) => t + 1)
  }

  if (!q) {
    return (
      <section className="card card-pad stack">
        <strong>Done!</strong>
        <p className="muted" style={{ margin: 0 }}>
          No more questions left in this session.
        </p>
        <div className="row">
          <button className="btn btn-primary" onClick={finish}>
            View Results
          </button>
          <Link className="btn" to="/" style={{ textDecoration: 'none' }}>
            Dashboard
          </Link>
        </div>
      </section>
    )
  }

  const answeredCount = session.answered.length
  const total = questions.length

  return (
    <div className="stack" key={tick}>
      <section className="card card-pad stack">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <div className="row">
            {session.mode === 'exam' && examRemainingMs !== null && (
              <span className="pill">
                Time{' '}
                <strong>
                  {Math.floor(examRemainingMs / 60000)
                    .toString()
                    .padStart(2, '0')}
                  :
                  {Math.floor((examRemainingMs % 60000) / 1000)
                    .toString()
                    .padStart(2, '0')}
                </strong>
              </span>
            )}
            {session.mode === 'wrong-only' && <span className="pill">Wrong-only</span>}
            <span className="pill">
              Difficulty <strong>{session.currentDifficulty}</strong>
            </span>
            <span className="pill">
              Answered <strong>{answeredCount}</strong> / {total}
            </span>
            <span className="pill">
              Tag <strong>{q.tags?.[0] ?? 'untagged'}</strong>
            </span>
          </div>
          <div className="row">
            <button className="btn btn-danger" onClick={finish}>
              Finish
            </button>
          </div>
        </div>

        <div className="stack" style={{ marginTop: 6 }}>
          <strong style={{ fontSize: 18, letterSpacing: '-0.2px' }}>{q.stem}</strong>
          <div className="choices">
            {q.choices.map((c) => (
              <button
                key={c.id}
                type="button"
                className={[
                  'btn',
                  'choice',
                  submitted && q.answerId && feedback.state !== 'idle' && c.id === feedback.correctId
                    ? 'is-correct'
                    : '',
                  submitted && q.answerId && feedback.state === 'wrong' && c.id === feedback.chosenId
                    ? 'is-wrong'
                    : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                aria-pressed={selected === c.id}
                onClick={() => {
                  if (submitted) return
                  setSelected(c.id)

                  // Quizlet-style: one-tap answer with instant feedback + auto-advance.
                  if (q.answerId) {
                    const isCorrect = c.id === q.answerId
                    setSubmitted(true)
                    setFeedback(
                      isCorrect
                        ? { state: 'correct', chosenId: c.id, correctId: q.answerId }
                        : { state: 'wrong', chosenId: c.id, correctId: q.answerId },
                    )

                    const ans: SessionAnswer = {
                      questionId: q.id,
                      chosenId: c.id,
                      isCorrect,
                      difficulty: q.difficulty,
                      tags: q.tags,
                      timestamp: Date.now(),
                    }

                    let next = loadProgress()
                    next = updateSession(next, session.id, (s) => ({
                      ...applyAnswerToSession(s, ans),
                      // Stay on this question until the user presses Next.
                      queue: s.queue,
                    }))
                    const prev = next.questionStats[q.id]
                    next = upsertQuestionStats(next, q.id, {
                      seen: (prev?.seen ?? 0) + 1,
                      correct: (prev?.correct ?? 0) + (isCorrect ? 1 : 0),
                      wrong: (prev?.wrong ?? 0) + (isCorrect ? 0 : 1),
                      lastSeenAt: Date.now(),
                    })
                    saveProgress(next)
                    setTick((t) => t + 1)
                  }
                }}
              >
                <span className="choice-badge">{c.id}</span>
                <span>{c.text}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="row" style={{ marginTop: 10, justifyContent: 'space-between' }}>
          <div className="row">
            {q.answerId ? (
              <span className="muted" style={{ fontSize: 12 }}>
                Tap an answer for feedback, then press Next.
              </span>
            ) : (
              <>
                <span className="muted" style={{ fontSize: 12 }}>
                  No answer key in PDF — self-check:
                </span>
                <button className="btn btn-primary" onClick={() => selfGrade(true)} disabled={!selected}>
                  I was correct
                </button>
                <button className="btn" onClick={() => selfGrade(false)} disabled={!selected}>
                  I was wrong
                </button>
              </>
            )}
            <button className="btn" onClick={goNext} disabled={!!q.answerId && !submitted}>
              Next?
            </button>
          </div>

          <Link className="btn" to="/progress" style={{ textDecoration: 'none' }}>
            Progress
          </Link>
        </div>

        {submitted && q.answerId && feedback.state !== 'idle' && (
          <div className="card card-pad" style={{ marginTop: 10 }}>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <strong>
                {feedback.state === 'correct'
                  ? 'Correct'
                  : feedback.state === 'wrong'
                    ? 'Incorrect'
                    : 'Answer'}
              </strong>
              <span className="pill">
                Correct: <strong>{q.answerId}</strong>
              </span>
            </div>
            {feedback.state === 'wrong' && (
              <div className="muted" style={{ marginTop: 8, fontSize: 12 }}>
                You chose <strong>{feedback.chosenId}</strong>.
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  )
}

