import { useMemo, useState } from 'react'
import { getAllQuestions } from '../data/questions'
import { loadProgress, saveProgress, upsertQuestionStats } from '../lib/storage'
import type { Question } from '../lib/types'

function shuffle<T>(arr: T[]) {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

function answerText(q: Question) {
  if (!q.answerId) return null
  const c = q.choices.find((x) => x.id === q.answerId)
  return c ? `${c.id}. ${c.text}` : q.answerId
}

export function FlashcardsPage() {
  const questions = useMemo(() => getAllQuestions(), [])
  const progress = loadProgress()

  const tags = useMemo(() => {
    const set = new Set<string>()
    for (const q of questions) set.add(q.tags?.[0] ?? 'untagged')
    return ['all', ...Array.from(set).sort()]
  }, [questions])

  const [tag, setTag] = useState('all')
  const [deckSeed, setDeckSeed] = useState(0)
  const [idx, setIdx] = useState(0)
  const [flipped, setFlipped] = useState(false)

  const deck = useMemo(() => {
    const base = tag === 'all' ? questions : questions.filter((q) => (q.tags?.[0] ?? 'untagged') === tag)
    // Prefer wrong ones first, then shuffle the rest.
    const wrongFirst = [...base].sort((a, b) => {
      const aw = progress.questionStats[a.id]?.wrong ?? 0
      const bw = progress.questionStats[b.id]?.wrong ?? 0
      return bw - aw
    })
    return shuffle(wrongFirst)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [questions, tag, deckSeed])

  const q = deck[idx] ?? null

  const bump = (correct: boolean) => {
    if (!q) return
    const fresh = loadProgress()
    const prev = fresh.questionStats[q.id]
    const next = upsertQuestionStats(fresh, q.id, {
      seen: (prev?.seen ?? 0) + 1,
      correct: (prev?.correct ?? 0) + (correct ? 1 : 0),
      wrong: (prev?.wrong ?? 0) + (correct ? 0 : 1),
      lastSeenAt: Date.now(),
    })
    saveProgress(next)
    setFlipped(false)
    setIdx((i) => Math.min(i + 1, deck.length - 1))
  }

  return (
    <div className="stack">
      <section className="card card-pad stack">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <strong>Flashcards (Study sets)</strong>
          <span className="pill">
            {deck.length ? (
              <>
                <strong>{idx + 1}</strong> / {deck.length}
              </>
            ) : (
              'Empty'
            )}
          </span>
        </div>

        <div className="row">
          <label className="pill" style={{ gap: 8 }}>
            <span className="muted">set</span>
            <select
              value={tag}
              onChange={(e) => {
                setTag(e.target.value)
                setIdx(0)
                setFlipped(false)
                setDeckSeed((s) => s + 1)
              }}
              style={{
                border: '1px solid var(--border)',
                background: 'rgba(255,255,255,0.04)',
                color: 'var(--text)',
                borderRadius: 10,
                padding: '6px 8px',
              }}
            >
              {tags.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </label>

          <button
            className="btn"
            onClick={() => {
              setIdx(0)
              setFlipped(false)
              setDeckSeed((s) => s + 1)
            }}
          >
            Shuffle
          </button>
        </div>
      </section>

      <section
        className="card card-pad"
        role="button"
        tabIndex={0}
        onClick={() => setFlipped((f) => !f)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') setFlipped((f) => !f)
        }}
        style={{
          cursor: 'pointer',
          userSelect: 'none',
          padding: 22,
        }}
      >
        {!q ? (
          <span className="muted">No cards available for this set.</span>
        ) : (
          <div className="stack" style={{ gap: 12 }}>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <span className="pill">
                {q.tags?.[0] ?? 'untagged'} • L{q.difficulty}
              </span>
              <span className="muted" style={{ fontSize: 12 }}>
                tap to flip
              </span>
            </div>

            {!flipped ? (
              <div>
                <div className="muted" style={{ fontSize: 12, marginBottom: 8 }}>
                  Front
                </div>
                <strong style={{ fontSize: 18, letterSpacing: '-0.2px' }}>{q.stem}</strong>
              </div>
            ) : (
              <div>
                <div className="muted" style={{ fontSize: 12, marginBottom: 8 }}>
                  Back
                </div>
                {q.answerId ? (
                  <strong style={{ fontSize: 18, letterSpacing: '-0.2px' }}>{answerText(q)}</strong>
                ) : (
                  <span className="muted">No answer key for this card.</span>
                )}
              </div>
            )}
          </div>
        )}
      </section>

      <section className="card card-pad">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <div className="row">
            <button className="btn" onClick={() => setIdx((i) => Math.max(0, i - 1))} disabled={idx <= 0}>
              Prev
            </button>
            <button
              className="btn"
              onClick={() => {
                setFlipped(false)
                setIdx((i) => Math.min(i + 1, deck.length - 1))
              }}
              disabled={idx >= deck.length - 1}
            >
              Next
            </button>
          </div>

          <div className="row">
            <button className="btn btn-primary" onClick={() => bump(true)} disabled={!q}>
              Got it
            </button>
            <button className="btn" onClick={() => bump(false)} disabled={!q}>
              Missed
            </button>
          </div>
        </div>
      </section>
    </div>
  )
}

