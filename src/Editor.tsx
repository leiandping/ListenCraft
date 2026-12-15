import { useState, useRef } from 'react'
import { Scissors, Combine, Play } from 'lucide-react'
import { Modal } from './ui'
import { call, message } from './api'
import type { Lesson, Speaker } from '../shared/types'
import { isCet6, speakerNames, type Turn } from '../shared/dialogue'
import { format } from '../shared/training'
import { seconds } from '../shared/subtitles'
import type { Player } from './usePlayer'
export function Editor({
  lesson,
  i,
  turn,
  p,
  close,
  apply,
}: {
  lesson: Lesson
  i: number
  turn?: Turn
  p: Player
  close: () => void
  apply: (v: Lesson, index: number) => void
}) {
  const c = lesson.cues[i] ?? { id: crypto.randomUUID(), start: 0, end: lesson.duration, text: '', zh: '' }
  const [text, set] = useState(c.text),
    [zh, translate] = useState(c.zh)
  const [a, setA] = useState(format(c.start, true)),
    [b, setB] = useState(format(c.end, true))
  const [err, fail] = useState('')
  const orig = useRef<HTMLTextAreaElement>(null)
  const [split, setSplit] = useState('')
  const [speaker, setSpeaker] = useState<Speaker | ''>(c.speaker ?? '')
  const [applyTurn, setApplyTurn] = useState(false)
  async function commit(op: 'save' | 'merge' | 'split') {
    try {
      const lines = lesson.cues.slice(),
        start = a === format(c.start, true) ? c.start : seconds(a),
        end = b === format(c.end, true) ? c.end : seconds(b)
      const line = { ...c, start, end, text, zh, speaker: speaker || undefined }
      if (applyTurn && turn) {
        for (const j of turn.indices) lines[j] = { ...lines[j], speaker: speaker || undefined }
      }
      if (op === 'merge') {
        const next = lines[i + 1]
        lines.splice(i, 2, { ...line, text: text + ' ' + next.text, zh: zh + next.zh, end: next.end })
      } else if (op === 'split') {
        const pos = orig.current!.selectionStart
        if (!text.slice(0, pos).trim() || !text.slice(pos).trim()) throw Error('请在英文原文中点选拆分位置')
        const t = split ? seconds(split) : start + ((end - start) * pos) / text.length
        lines.splice(
          i,
          1,
          { ...line, text: text.slice(0, pos), end: t },
          { ...line, id: crypto.randomUUID(), text: text.slice(pos), start: t, zh: '' }
        )
      } else lines.splice(i, 1, line)
      const updated = await call('edit', lesson.id, lines)
      p.pause()
      apply(updated, i)
      close()
      message('字幕已保存')
    } catch (e) {
      fail((e as Error).message)
    }
  }
  return (
    <Modal title={'编辑字幕 · 第 ' + (i + 1) + ' 句'} close={close} wide>
      <div className="form">
        <div className="row fields">
          <label>
            开始时间
            <input value={a} onChange={e => setA(e.target.value)} />
          </label>
          <label>
            结束时间
            <input value={b} onChange={e => setB(e.target.value)} />
          </label>
          {lesson.cues.length > 0 && (
            <button className="outline" onClick={() => p.jump(i, true, true)}>
              <Play />
              试听原句
            </button>
          )}
        </div>
        {isCet6(lesson) && (
          <div className="row speakerField">
            <label className="inline">
              说话人
              <select
                aria-label="说话人"
                value={speaker}
                onChange={e => setSpeaker(e.target.value as Speaker | '')}
              >
                <option value="">
                  自动判断{!c.speaker && turn && turn.role !== '?' ? ' · ' + speakerNames[turn.role] : ''}
                </option>
                {Object.entries(speakerNames).map(([tag, name]) => (
                  <option key={tag} value={tag}>
                    {tag} · {name}
                  </option>
                ))}
              </select>
            </label>
            {turn && turn.indices.length > 1 && (
              <label className="inline">
                <input type="checkbox" checked={applyTurn} onChange={e => setApplyTurn(e.target.checked)} />
                应用到本段全部 {turn.indices.length} 句
              </label>
            )}
          </div>
        )}
        <label>
          英文原文
          <textarea value={text} onChange={e => set(e.target.value)} ref={orig} />
        </label>
        <label>
          中文翻译
          <textarea value={zh} onChange={e => translate(e.target.value)} />
        </label>
        <div className="row">
          <input
            placeholder="拆分时间（留空按字数估算）"
            value={split}
            onChange={e => setSplit(e.target.value)}
          />
          <button className="outline" onClick={() => commit('split')}>
            <Scissors />
            从光标拆分
          </button>
          <button className="outline" disabled={i >= lesson.cues.length - 1} onClick={() => commit('merge')}>
            <Combine />
            合并下一句
          </button>
        </div>
        <small>时间可输入秒数或时分秒。拆分时译文保留在前一句。</small>
        {err && <p className="error">{err}</p>}
        <div className="actions">
          <button className="outline" onClick={close}>
            取消
          </button>
          <button className="primary" onClick={() => commit('save')}>
            保存字幕
          </button>
        </div>
      </div>
    </Modal>
  )
}
