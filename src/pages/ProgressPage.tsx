import { useMemo } from 'react'
import { getAllQuestions } from '../data/questions'
import { groupByTag } from '../lib/progressSummary'
import { loadProgress } from '../lib/storage'

function pct(n: number) {
  return `${Math.round(n * 100)}%`
}

export function ProgressPage() {
  const questions = useMemo(() => getAllQuestions(), [])
  const progress = loadProgress()
  const byTag = groupByTag(questions, progress)

  const rows = Object.entries(byTag)
    .map(([tag, v]) => {
      const acc = v.answered ? v.correct / v.answered : 0
      return { tag, ...v, acc }
    })
    .sort((a, b) => b.answered - a.answered)

  return (
    <div className="stack">
      <section className="card card-pad stack">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <strong>Progress tracking</strong>
          <span className="pill">saved locally</span>
        </div>
        <p className="muted" style={{ margin: 0 }}>
          This page summarizes performance by chapter tag. The adaptive picker prioritizes “needs work” areas automatically.
        </p>
      </section>

      <section className="card card-pad stack">
        <strong>By chapter</strong>
        <div className="stack" style={{ marginTop: 10 }}>
          {rows.map((r) => (
            <div key={r.tag} className="card card-pad" style={{ background: 'rgba(255,255,255,0.03)' }}>
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <span className="pill">
                  <strong>{r.tag}</strong>
                </span>
                <span className="pill">
                  accuracy <strong>{pct(r.acc)}</strong>
                </span>
              </div>
              <div className="grid-3" style={{ marginTop: 10 }}>
                <div className="card card-pad">
                  <div className="kpi">{r.total}</div>
                  <div className="kpi-sub">total</div>
                </div>
                <div className="card card-pad">
                  <div className="kpi">{r.answered}</div>
                  <div className="kpi-sub">answered</div>
                </div>
                <div className="card card-pad">
                  <div className="kpi">{r.correct}</div>
                  <div className="kpi-sub">correct</div>
                </div>
              </div>
            </div>
          ))}
          {rows.length === 0 && <span className="muted">No data yet. Start a quiz session.</span>}
        </div>
      </section>
    </div>
  )
}

