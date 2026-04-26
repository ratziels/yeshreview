import chapter2 from './chapter2.questions.json'
import chapter3 from './chapter3.questions.json'
import chapter4 from './chapter4.questions.json'
import answerKeys from './answerKeys.json'
import type { Question } from '../lib/types'

const ALL = [...(chapter2 as Question[]), ...(chapter3 as Question[]), ...(chapter4 as Question[])]

function cleanStem(raw: string) {
  let s = raw.trim()
  // If OCR merged multiple questions, cut at the next "N." marker.
  const rest = s.slice(6)
  const m = rest.match(/(?:^|\s)(\d{1,3})[.)]\s+/)
  if (m && m.index !== undefined) {
    s = s.slice(0, 6 + m.index).trim()
  }
  return s
}

function cleanChoiceText(raw: string) {
  let t = raw.trim()
  // Drop trailing fragments that look like the next choice label.
  // Example: "Both statements are true. B." -> "Both statements are true."
  t = t.replace(/\s+[A-E][.)]\s*$/, '').trim()
  // If OCR merged multiple choices into one line, keep only the first segment.
  t = t.split(/\s+[A-E][.)]\s+/)[0]?.trim() ?? t
  return t
}

export function getAllQuestions(): Question[] {
  const keyMap = answerKeys as Record<string, string>
  // Normalize a few OCR oddities so the quiz UI doesn't break.
  const out = ALL.map((q) => {
    const stem = cleanStem(q.stem ?? '')
    const choices = (q.choices ?? [])
      .filter(Boolean)
      .map((c) => ({
        id: String(c.id).trim(),
        text: cleanChoiceText(String(c.text ?? '')),
      }))
      .filter((c) => c.id.length > 0 && c.text.length > 0)

    const choiceIds = new Set(choices.map((c) => c.id))
    const rawAnswer = (q.answerId ?? keyMap[q.id] ?? null) as string | null
    const answerId = rawAnswer && choiceIds.has(rawAnswer) ? rawAnswer : null

    return {
      ...q,
      stem,
      choices,
      tags: q.tags?.length ? q.tags : ['untagged'],
      difficulty: (q.difficulty ?? 1) as 1 | 2 | 3,
      answerId,
    }
  })

  // De-dup by id (OCR can produce rare duplicates); keep the first.
  const seen = new Set<string>()
  return out.filter((q) => {
    if (q.stem.length === 0 || q.choices.length < 2) return false
    if (seen.has(q.id)) return false
    seen.add(q.id)
    return true
  })
}

