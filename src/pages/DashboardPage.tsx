import { Link, useNavigate } from 'react-router-dom'
import { useMemo, useState } from 'react'
import { getAllQuestions } from '../data/questions'
import { computeSummary } from '../lib/progressSummary'
import { addSession, loadProgress, saveProgress, setActiveSession } from '../lib/storage'
import type { Difficulty, QuizSession, SessionMode } from '../lib/types'

function newSession(): QuizSession {
  const now = Date.now()
  const id = `s_${now.toString(36)}_${Math.random().toString(16).slice(2)}`
  return {
    id,
    startedAt: now,
    finishedAt: null,
    mode: 'practice',
    currentDifficulty: 1,
    correctStreak: 0,
    wrongStreak: 0,
    answered: [],
    queue: [],
  }
}

export function DashboardPage() {
  const nav = useNavigate()
  const questions = getAllQuestions()
  const progress = loadProgress()
  const summary = computeSummary(questions, progress)
  const wrongCount = useMemo(
    () => Object.values(progress.questionStats).reduce((acc, s) => acc + (s.wrong > 0 ? 1 : 0), 0),
    [progress.questionStats],
  )
  const [examMinutes, setExamMinutes] = useState(30)

  const active = progress.activeSessionId
    ? progress.sessions.find((s) => s.id === progress.activeSessionId) ?? null
    : null

  const start = (startDifficulty: Difficulty, mode: SessionMode = 'practice') => {
    let next = loadProgress()
    const s: QuizSession = { ...newSession(), currentDifficulty: startDifficulty, mode }
    next = addSession(next, s)
    saveProgress(next)
    nav('/quiz')
  }

  const startExam = () => {
    const mins = Math.max(1, Math.min(240, Math.floor(examMinutes || 30)))
    const now = Date.now()
    const durationMs = mins * 60_000
    const s: QuizSession = {
      ...newSession(),
      mode: 'exam',
      currentDifficulty: 2,
      exam: { durationMs, endsAt: now + durationMs, pausedAt: null, pauseAccumMs: 0 },
    }
    let next = loadProgress()
    next = addSession(next, s)
    saveProgress(next)
    nav('/quiz')
  }

  const clearActive = () => {
    const next = setActiveSession(loadProgress(), null)
    saveProgress(next)
    nav('/')
  }

  return (
    <div className="stack">
      <section className="card card-pad">
        <div className="grid-2">
          <div className="stack">
            <div className="pill">
              <span>Question bank</span>
              <strong>{summary.total}</strong>
              <span>items</span>
            </div>

            <h1 style={{ margin: 0, letterSpacing: '-0.6px' }}>
              Hello, Yesh! Review well ♡
            </h1>
            <p className="muted" style={{ margin: 0 }}>
              Goodluck on your exam! Since the PDFs don’t include answer keys, the
              quiz supports <strong>self-check</strong> (“I was correct / incorrect”) and still adapts
              difficulty.
            </p>

            <div className="row" style={{ marginTop: 8 }}>
              <button className="btn btn-primary" onClick={() => start(1, 'practice')}>
                Start (Easy)
              </button>
              <button className="btn" onClick={() => start(2, 'practice')}>
                Start (Medium)
              </button>
              <button className="btn" onClick={() => start(3, 'practice')}>
                Start (Hard)
              </button>
              <button className="btn" onClick={() => start(2, 'wrong-only')} disabled={wrongCount === 0}>
                Review wrong only ({wrongCount})
              </button>
              <Link className="btn" to="/flashcards" style={{ textDecoration: 'none' }}>
                Flashcards
              </Link>
              <Link className="btn" to="/progress" style={{ textDecoration: 'none' }}>
                View Progress
              </Link>
            </div>

            <div className="card card-pad" style={{ marginTop: 10 }}>
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <div className="stack" style={{ gap: 2 }}>
                  <strong>Exam mode</strong>
                  <span className="muted">Countdown timer • auto-finish when time runs out</span>
                </div>
                <div className="row">
                  <label className="pill" style={{ gap: 6 }}>
                    <span className="muted">minutes</span>
                    <input
                      value={examMinutes}
                      onChange={(e) => setExamMinutes(Number(e.target.value))}
                      inputMode="numeric"
                      style={{
                        width: 70,
                        border: '1px solid var(--border)',
                        background: 'rgba(255,255,255,0.04)',
                        color: 'var(--text)',
                        borderRadius: 10,
                        padding: '6px 8px',
                      }}
                    />
                  </label>
                  <button className="btn btn-primary" onClick={startExam}>
                    Start exam
                  </button>
                </div>
              </div>
            </div>

            {active && (
              <div className="card card-pad" style={{ marginTop: 10 }}>
                <div className="row" style={{ justifyContent: 'space-between' }}>
                  <div className="stack" style={{ gap: 2 }}>
                    <strong>Resume session</strong>
                    <span className="muted">
                      {active.answered.length} answered • current difficulty {active.currentDifficulty}
                    </span>
                  </div>
                  <div className="row">
                    <Link className="btn btn-primary" to="/quiz" style={{ textDecoration: 'none' }}>
                      Resume
                    </Link>
                    <button className="btn btn-danger" onClick={clearActive}>
                      End session
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="stack">
            <div className="card card-pad">
              <div className="kpi">{Math.round(summary.accuracy * 100)}%</div>
              <div className="kpi-sub">overall accuracy (answered items)</div>
            </div>

            <div className="grid-3">
              <div className="card card-pad">
                <div className="kpi">{summary.answered}</div>
                <div className="kpi-sub">answered</div>
              </div>
              <div className="card card-pad">
                <div className="kpi">{summary.correct}</div>
                <div className="kpi-sub">marked correct</div>
              </div>
              <div className="card card-pad">
                <div className="kpi">{summary.wrong}</div>
                <div className="kpi-sub">marked wrong</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="card card-pad">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <strong>How adaptive difficulty works</strong>
          <span className="pill">levels 1–3</span>
        </div>
        <div className="stack" style={{ marginTop: 10 }}>
          <div className="muted">
            - **Correct**: after a small streak, difficulty nudges up (more level 2/3 items).<br />
            - **Wrong**: difficulty nudges down quickly to rebuild confidence.<br />- The picker
            prefers unseen questions and questions you’ve struggled with.
          </div>
        </div>
      </section>
    </div>
  )
}

