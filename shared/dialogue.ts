import type { Cue, Speaker, Summary } from './types.ts'

// Do not turn generic listening material or mixed 四六级 collections into a dialogue.
export function isCet6({ title, folder }: Pick<Summary, 'title' | 'folder'>) {
  const six = /六级|cet[\s._–—-]*6(?!\d)/i
  const other = /四[、和与/\s]*(?:六)?级|cet[\s._–—-]*4(?!\d)/i
  const name = title.normalize('NFKC')
  const group = folder.normalize('NFKC')
  if (other.test(name)) return false
  return six.test(name) || (!other.test(group) && six.test(group))
}

export const speakerNames = { M: '男声', W: '女声', N: '旁白', Q: '提问' }
export function withSpeaker(c: Cue): Cue {
  const match = c.text.match(
    /^\s*(?:\[\s*(M|W|Man|Woman|Male|Female|N|Q)\s*\]\s*[:：]?|(M|W|Man|Woman|Male|Female|N|Q)\s*[:：])\s*(.+)$/i
  )
  if (!match) return c
  const tag = (match[1] || match[2]).toUpperCase()
  const speaker = tag === 'FEMALE' ? 'W' : (tag[0] as Speaker)
  return { ...c, text: match[3].trim(), speaker: c.speaker ?? speaker }
}

export type Role = Speaker | '?'
export type Turn = { role: Role; indices: number[] }
const question =
  /^\s*questions?\s+(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty)\b/i
const questionOnly = /^\s*questions?\s+(?:\d+|[a-z]+)\s*[.:?–—-]?\s*$/i
const heading = /^\s*(?:conversation|passage|recording)\s+(?:\d+|one|two|three)\b/i
const instructions =
  /^(?:part\s+(?:2|ii|two)\b.*listen|section\s+[abc]\b|directions\s*[:：.]|in this section,? you will hear)/i
const continuation =
  /^(?:at the end of each|both the (?:conversation|passage)|the recordings will|after you hear a question|then,? mark|each (?:conversation|passage|recording)|you (?:will|must) (?:hear|choose|read)|the questions will)|\b(?:answer sheet|spoken only once|through the cent(?:er|re))\b/i

// Measure pitch in each existing time interval. Never change the text/timeline or
// force speakers to alternate. The lower quartile helps with rising intonation.
export function predictVoices(lines: Cue[], track: Uint16Array): Role[] {
  const scores = lines.map(c => {
    const start = Math.round(c.start / 0.032)
    const end = Math.round(c.end / 0.032)
    const frame = track
      .subarray(start, end)
      .filter(x => x > 0)
      .sort()
    const n = frame.length
    if (n < 3) return 0
    return (
      0.35 * frame[Math.floor(n * 0.25)] + 0.5 * frame[Math.floor(n * 0.5)] + 0.15 * frame[Math.floor(n * 0.7)]
    )
  })
  const low = scores.filter(x => x > 0 && x < 150)
  const high = scores.filter(x => x > 180)
  const mean = (a: number[]) => a.reduce((s, n) => s + n, 0) / a.length
  const threshold =
    low.length >= 2 && high.length >= 2 ? Math.max(150, Math.min(176, (mean(low) + mean(high)) / 2)) : 162
  return scores.map((v, i) => {
    if (!v) return '?'
    const a = scores[i - 1],
      b = scores[i + 1]
    if (heading.test(lines[i].text) && b && lines[i].end - lines[i].start < 6) return b > threshold ? 'W' : 'M'
    if (Math.abs(v - threshold) < 21 && a && b && (a - threshold) * (b - threshold) > 0)
      return a > threshold ? 'W' : 'M'
    return v > threshold ? 'W' : 'M'
  })
}

export function dialogueTurns(lines: Cue[], predicted: Role[]): Turn[] {
  const turns: Turn[] = []
  let directions = false
  let nextIsQuestion = false
  for (const [i, c] of lines.entries()) {
    const text = c.text.trim()
    const title = heading.test(text)
    directions = instructions.test(text) || (directions && continuation.test(text))
    const q =
      question.test(text) ||
      /\bare based on the (?:conversation|passage|recording) you (?:have |’ve )?just heard/i.test(text)
    const role: Role = c.speaker ?? (directions ? 'N' : q || nextIsQuestion ? 'Q' : (predicted[i] ?? '?'))
    // Whisper can mishear a conversation number as "Question two".
    const following = lines[i + 1]?.text || ''
    nextIsQuestion =
      role === 'Q' &&
      q &&
      (questionOnly.test(text) ||
        /\b(?:mr|mrs|ms|dr|prof)\.$/i.test(text) ||
        (!/[.?!]$/.test(text) && following.split(/\s+/).length <= 5)) &&
      (/\?\s*$/.test(following) || /^(what|why|when|where|which|who|how|according to)\b/i.test(following))
    if (/answer sheet|through the cent(?:er|re)/i.test(text)) directions = false
    const prev = turns.at(-1)
    if (prev && prev.role === role && !title && !q && c.start - lines[i - 1].end < 4) prev.indices.push(i)
    else turns.push({ role, indices: [i] })
  }
  return turns
}
