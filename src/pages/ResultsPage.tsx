import { Link } from 'react-router-dom'
import { getAllQuestions } from '../data/questions'
import { loadProgress } from '../lib/storage'

export function ResultsPage() {
  const progress = loadProgress()
  const last = progress.sessions[0] ?? null
  const questions = getAllQuestions()
  const qMap = new Map(questions.map((q) => [q.id, q]))

  if (!last) {
    return (
      <section className="card card-pad stack">
        <strong>No results yet</strong>
        <Link className="btn btn-primary" to="/" style={{ textDecoration: 'none', width: 'fit-content' }}>
          Go to Dashboard
        </Link>
      </section>
    )
  }

  const answered = last.answered.filter((a) => a.isCorrect !== null)
  const correct = answered.filter((a) => a.isCorrect === true).length
  const wrong = answered.filter((a) => a.isCorrect === false).length
  const accuracy = answered.length ? correct / answered.length : 0

  const byDiff = (d: number) => answered.filter((a) => a.difficulty === d).length

  const recentWrong = answered
    .filter((a) => a.isCorrect === false)
    .slice(-8)
    .reverse()
    .map((a) => ({ a, q: qMap.get(a.questionId) }))
    .filter((x) => x.q)

  return (
    <div className="stack">
      <section className="card card-pad">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <strong>Session results</strong>
          <span className="pill">
            {new Date(last.startedAt).toLocaleString()}
          </span>
        </div>

        <div className="grid-3" style={{ marginTop: 12 }}>
          <div className="card card-pad">
            <div className="kpi">{Math.round(accuracy * 100)}%</div>
            <div className="kpi-sub">accuracy</div>
          </div>
          <div className="card card-pad">
            <div className="kpi">{correct}</div>
            <div className="kpi-sub">correct</div>
          </div>
          <div className="card card-pad">
            <div className="kpi">{wrong}</div>
            <div className="kpi-sub">wrong</div>
          </div>
        </div>

        <div className="row" style={{ marginTop: 10 }}>
          <span className="pill">
            Level 1: <strong>{byDiff(1)}</strong>
          </span>
          <span className="pill">
            Level 2: <strong>{byDiff(2)}</strong>
          </span>
          <span className="pill">
            Level 3: <strong>{byDiff(3)}</strong>
          </span>
        </div>

        <div className="row" style={{ marginTop: 12 }}>
          <Link className="btn btn-primary" to="/" style={{ textDecoration: 'none' }}>
            Back to Dashboard
          </Link>
          <Link className="btn" to="/progress" style={{ textDecoration: 'none' }}>
            Progress
          </Link>
        </div>
      </section>

      <section className="card card-pad">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <strong>Recent misses (review list)</strong>
          <span className="muted" style={{ fontSize: 12 }}>
            last {Math.min(8, recentWrong.length)}
          </span>
        </div>
        <div className="stack" style={{ marginTop: 12 }}>
          {recentWrong.length === 0 ? (
            <span className="muted">No wrong answers recorded for this session.</span>
          ) : (
            recentWrong.map(({ a, q }) => (
              <div key={a.questionId} className="card card-pad" style={{ background: 'rgba(255,255,255,0.03)' }}>
                <div className="row" style={{ justifyContent: 'space-between' }}>
                  <span className="pill">
                    {q!.tags?.[0] ?? 'untagged'} • L{q!.difficulty}
                  </span>
                  <span className="muted" style={{ fontSize: 12 }}>
                    picked {a.chosenId ?? '—'}
                  </span>
                </div>
                <div style={{ marginTop: 8 }}>
                  <strong>{q!.stem}</strong>
                </div>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  )
}

