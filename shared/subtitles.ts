import { format, words } from './training.ts'
import { speakerNames, withSpeaker } from './dialogue.ts'
import type { Cue } from './types.ts'
const clean = (s: string) =>
  s
    .replace(/<[^>]*>|\{\\[^}]*\}/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
const uid = () => crypto.randomUUID()
const cn = /[\u3400-\u9fff]/
export function seconds(s: string) {
  const a = s.trim().replace(',', '.').split(':')
  if (!a.length || a.length > 3 || a.some(p => !/^\d+(\.\d+)?$/.test(p))) return NaN
  return a.map(Number).reduce((t, p) => 60 * t + p, 0)
}
function bilingual(lines: string[]) {
  const en: string[] = [],
    zh: string[] = []
  for (const line of lines.map(clean).filter(Boolean)) {
    const at = line.search(cn)
    if (at > 0 && /[a-z]/i.test(line.slice(0, at))) {
      en.push(line.slice(0, at).trim())
      zh.push(line.slice(at))
    } else (at === -1 ? en : zh).push(line)
  }
  return { text: en.join(' '), zh: zh.join(' ') }
}
export function validate(cues: Cue[], duration: number) {
  if (!cues.length) throw Error('没有读到有效的英文句子，请检查文件格式')
  const ids = new Set<string>()
  return cues.map((c, i) => {
    if (
      !c.text?.trim() ||
      !Number.isFinite(c.start) ||
      !Number.isFinite(c.end) ||
      c.start < 0 ||
      c.end > duration + 0.001 ||
      c.end - c.start < 0.01 ||
      (i && c.start < cues[i - 1].end - 0.001)
    )
      throw Error(`第 ${i + 1} 句无效，请检查原文、音频长度和相邻时间是否重叠`)
    if (!c.id || ids.has(c.id)) throw Error('句子编号重复')
    ids.add(c.id)
    return {
      id: c.id,
      start: c.start,
      end: Math.min(duration, c.end),
      text: c.text.trim(),
      zh: c.zh?.trim() || '',
      ...(c.speaker && Object.hasOwn(speakerNames, c.speaker) ? { speaker: c.speaker } : {}),
    }
  })
}
export function finish(input: Cue[], duration: number) {
  const sorted = input.filter(c => c.start >= 0 && c.start < duration).sort((a, b) => a.start - b.start)
  const grouped: Cue[] = []
  for (const cue of sorted) {
    const prev = grouped.at(-1)
    if (prev && Math.abs(prev.start - cue.start) < 0.01) {
      for (const k of ['text', 'zh'] as const)
        if (cue[k] && cue[k] !== prev[k]) prev[k] = (prev[k] + ' ' + cue[k]).trim()
      prev.end = Math.max(prev.end, cue.end)
    } else grouped.push({ ...cue })
  }
  const en = grouped.filter(c => c.text)
  for (let i = 0; i < en.length; i++)
    en[i].end = Math.min(en[i].end || duration, duration, en[i + 1]?.start ?? duration)
  return validate(
    en.filter(c => c.end - c.start >= 0.01),
    duration
  )
}
const sentences = (s: string) =>
  Array.from(new Intl.Segmenter('en', { granularity: 'sentence' }).segment(s), x => x.segment.trim()).filter(
    Boolean
  )
export function parseSubs(raw: string, ext: string, duration: number, cet6 = false) {
  const s = raw
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .trim()
  const list: Cue[] = []
  if (ext === 'lrc') {
    const offset = Number(s.match(/\[offset:([+-]?\d+)\]/i)?.[1] || 0) / 1000
    for (const line of s.split('\n')) {
      const re = /\[(\d+(?::\d+){1,2}(?:[.,]\d+)?)\]/g
      const content = bilingual([line.replace(re, '')])
      for (const match of line.matchAll(re))
        list.push({ id: uid(), start: Math.max(0, seconds(match[1]) + offset), end: 0, ...content })
    }
  } else if (ext === 'srt' || ext === 'vtt' || s.includes('-->')) {
    const time = /((?:\d+:)?\d+:\d+(?:[.,]\d+)?)\s*-->\s*((?:\d+:)?\d+:\d+(?:[.,]\d+)?)/
    const lines = s.split('\n')
    for (let i = 0; i < lines.length; i++) {
      const m = lines[i].match(time)
      if (!m) continue
      const contents = []
      for (let j = i + 1; j < lines.length && lines[j].trim() && !time.test(lines[j]); j++) {
        if (/^\d+$/.test(lines[j].trim()) && time.test(lines[j + 1] || '')) break
        contents.push(lines[j])
      }
      list.push({ id: uid(), start: seconds(m[1]), end: seconds(m[2]), ...bilingual(contents) })
    }
  } else if (ext === 'txt') {
    for (const line of s.split('\n')) {
      const { text, zh } = bilingual([line])
      const lineInfo = cet6 ? withSpeaker({ id: '', text, zh, start: 0, end: 0 }) : undefined
      const parts = sentences(lineInfo?.text ?? text)
      for (const part of parts)
        list.push({
          id: uid(),
          text: part,
          start: 0,
          end: Math.max(1, words(part).length),
          zh: '',
          speaker: lineInfo?.speaker,
        })
      if (zh && list.length) list[list.length - 1].zh += zh
    }
    const n = list.reduce((t, c) => t + c.end, 0)
    let position = 0
    for (const c of list) {
      c.start = position
      position += (c.end * duration) / n
      c.end = position
    }
  } else throw Error('不支持的字幕格式')
  return finish(cet6 ? list.map(withSpeaker) : list, duration)
}
export function exportSubs(cues: Cue[], srt: boolean) {
  const stamp = (n: number) => format(n, true).replace('.', ',')
  return (
    cues
      .map(
        (c, i) =>
          (srt ? `${i + 1}\r\n${stamp(c.start)} --> ${stamp(c.end)}\r\n` : '') +
          (c.speaker ? c.speaker + ': ' : '') +
          c.text +
          (c.zh ? '\r\n' + c.zh : '')
      )
      .join('\r\n\r\n') + '\r\n'
  )
}
type Segment = {
  text: string
  offsets: { from: number; to: number }
  tokens?: { text: string; offsets: { from: number; to: number } }[]
}
// Prefer word timestamps from Whisper. Without them, split a segment in proportion to its text.
export function recognized(segments: Segment[], duration: number) {
  const result: Cue[] = []
  for (const seg of segments) {
    const text = seg.text
      .trim()
      .replace(/\[(?:BLANK_AUDIO|Music|Silence)\]/gi, '')
      .trim()
    if (!text) continue
    const start = seg.offsets.from / 1000,
      end = seg.offsets.to / 1000
    const parts = sentences(text)
    let pos = start,
      used = 0
    const tokens = (seg.tokens ?? []).filter(t => !t.text.startsWith('[_'))
    for (const [i, part] of parts.entries()) {
      used = text.indexOf(part, used) + part.length
      let stop = end
      if (i < parts.length - 1) {
        let n = 0
        const token = tokens.find(
          t => (n += t.text.trim().length) >= text.slice(0, used).replace(/\s/g, '').length
        )
        const t = (token?.offsets.to || 0) / 1000
        stop = t > pos + 0.08 && t < end - 0.08 ? t : start + ((end - start) * used) / text.length
      }
      const last = result.at(-1)
      if (
        last &&
        !/[.!?]["')]*$/.test(last.text) &&
        pos - last.end < 0.65 &&
        stop - last.start < 13 &&
        words(last.text).length < 22
      ) {
        last.text += ' ' + part
        last.end = stop
      } else result.push({ id: uid(), start: pos, end: stop, text: part, zh: '' })
      pos = stop
    }
  }
  if (!result.length) throw Error('未检测到英文语音，请检查音轨或更换模型')
  return finish(result, duration)
}
