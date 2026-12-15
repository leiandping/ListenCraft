import type { Diff, Score } from './types.ts'
export const pattern = /[a-zA-Z0-9]+(?:[’'-][a-zA-Z0-9]+)*/g
export function words(s: string) {
  return s.match(pattern) ?? []
}
export function norm(s: string) {
  return s.toLowerCase().replaceAll('’', "'")
}
function tokens(s: string, ignore: boolean) {
  return ignore ? words(s) : (s.match(/\S+/g) ?? [])
}
// Levenshtein alignment. Prefer a diagonal move on ties so a substitution stays one error.
export function compare(original: string, input: string, ignoreCase = true, ignorePunct = true): Score {
  const a = tokens(original, ignorePunct),
    b = tokens(input, ignorePunct)
  if (a.length > 1200 || b.length > 1200) throw Error('单次听写过长，请拆分句子后再试')
  const key = (s: string) => (ignoreCase ? norm(s) : s.replaceAll('’', "'"))
  const x = a.map(key),
    y = b.map(key)
  const d = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1))
  for (let i = 0; i <= a.length; i++)
    for (let j = 0; j <= b.length; j++) {
      d[i][j] = !i
        ? j
        : !j
          ? i
          : Math.min(d[i - 1][j - 1] + Number(x[i - 1] !== y[j - 1]), d[i - 1][j] + 1, d[i][j - 1] + 1)
    }
  let i = a.length,
    j = b.length
  const diff: Diff[] = []
  while (i || j) {
    const same = x[i - 1] === y[j - 1]
    if (i && j && d[i][j] === d[i - 1][j - 1] + Number(!same)) {
      diff.push({ kind: same ? 'correct' : 'wrong', expected: a[--i], given: b[--j] })
    } else if (i && d[i][j] === d[i - 1][j] + 1) diff.push({ kind: 'missing', expected: a[--i], given: '' })
    else diff.push({ kind: 'extra', expected: '', given: b[--j] })
  }
  diff.reverse()
  const correct = diff.filter(p => p.kind === 'correct').length
  return {
    diff,
    correct,
    total: diff.length,
    accuracy: Math.round((100 * correct) / Math.max(1, diff.length)),
    wrong: diff.filter(p => p.kind !== 'correct').map(p => norm(p.expected || p.given)),
  }
}
export function blanks(text: string, ratio: number, focus: string[], mistakes: string[], seed: number) {
  const list = words(text)
  const priority = new Set(focus.flatMap(t => words(norm(t))))
  const missed = new Set(mistakes.map(norm))
  const rank = list
    .map((w, i) => {
      seed = (1664525 * seed + 1013904223) >>> 0
      const score =
        Number(missed.has(norm(w))) * 6 +
        Number(priority.has(norm(w))) * 3 +
        Math.min(w.length, 9) / 12 +
        seed / 4294967296
      return { i, score }
    })
    .sort((a, b) => b.score - a.score)
  return rank
    .slice(0, Math.max(1, Math.round(list.length * ratio)))
    .map(r => r.i)
    .sort((a, b) => a - b)
}
export function format(t: number, ms = false) {
  const all = Math.max(0, Math.round((t || 0) * 1000)),
    s = Math.floor(all / 1000)
  const pad = (x: number) => String(x).padStart(2, '0')
  return (
    (s >= 3600 || ms ? pad(Math.floor(s / 3600)) + ':' : '') +
    pad(Math.floor(s / 60) % 60) +
    ':' +
    pad(s % 60) +
    (ms ? '.' + String(all % 1000).padStart(3, '0') : '')
  )
}
export function indexAt(cues: { start: number }[], time: number) {
  let lo = 0,
    hi = cues.length
  while (lo < hi) {
    const m = (lo + hi) >> 1
    if (cues[m].start <= time + 0.0005) lo = m + 1
    else hi = m
  }
  return Math.max(0, lo - 1)
}
export function dayKey(d = new Date()) {
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-')
}
