import { useState, useEffect, useRef, useMemo } from 'react'
import {
  Mic,
  Square,
  RotateCcw,
  ArrowRight,
  Eye,
  EyeOff,
  Shuffle,
  AudioLines,
  SendHorizontal,
} from 'lucide-react'
import type { Lesson, Mode, Note, Prefs, Score } from '../shared/types'
import { compare, words, pattern, blanks } from '../shared/training'
import { call, message } from './api'
import type { Player } from './usePlayer'
import { IconBtn } from './ui'

function Record({ p }: { p: Player }) {
  const [busy, setBusy] = useState(false),
    [recording, setRecording] = useState(false),
    [url, setUrl] = useState('')
  const rec = useRef<MediaRecorder | null>(null),
    alive = useRef(true),
    audio = useRef<HTMLAudioElement>(null)
  useEffect(
    () => () => {
      alive.current = false
      rec.current?.stream.getTracks().forEach(t => t.stop())
    },
    []
  )
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url)
    },
    [url]
  )
  useEffect(() => {
    if (p.playing) {
      audio.current?.pause()
      if (rec.current?.state === 'recording') rec.current.stop()
    }
  }, [p.playing])
  async function toggle() {
    if (recording) {
      rec.current?.stop()
      return
    }
    p.pause()
    audio.current?.pause()
    setBusy(true)
    let stream: MediaStream | undefined
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (!alive.current) {
        stream.getTracks().forEach(t => t.stop())
        return
      }
      const recorder = new MediaRecorder(stream)
      rec.current = recorder
      const frames: Blob[] = []
      recorder.ondataavailable = e => {
        if (e.data.size) frames.push(e.data)
      }
      recorder.onstop = () => {
        recorder.stream.getTracks().forEach(t => t.stop())
        if (!alive.current) return
        setRecording(false)
        if (frames.length) setUrl(URL.createObjectURL(new Blob(frames, { type: recorder.mimeType })))
        else message('没有收到录音数据')
      }
      recorder.onerror = () => {
        recorder.stream.getTracks().forEach(t => t.stop())
        setRecording(false)
        message('录音中断，请重新连接麦克风')
      }
      recorder.start()
      setRecording(true)
    } catch {
      stream?.getTracks().forEach(t => t.stop())
      message('无法使用麦克风，请检查设备和 Windows 麦克风访问权限')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="record">
      <div className="row">
        <button
          className="outline"
          onClick={() => {
            audio.current?.pause()
            p.replay()
          }}
          disabled={recording}
        >
          <AudioLines />
          播放原音
        </button>
        <button className={recording ? 'danger' : 'primary'} onClick={toggle} disabled={busy}>
          {recording ? <Square /> : <Mic />}
          {recording ? '停止录音' : busy ? '正在连接' : url ? '重新录音' : '开始录音'}
        </button>
      </div>
      {url && <audio controls ref={audio} src={url} onPlay={p.pause} />}
      <small>录音仅保留在当前句，切换后自动释放。</small>
    </div>
  )
}
function Result({ score }: { score: Score }) {
  return (
    <div className="result">
      <div className="row between">
        <b>单词正确率　{score.accuracy}%</b>
        <div className="legend row">
          <span className="correct">正确</span>
          <span className="wrong">错误</span>
          <span className="missing">遗漏</span>
          <span className="extra">多余</span>
        </div>
      </div>
      <div className="diff">
        {score.diff.map((t, i) => (
          <span key={i} className={t.kind}>
            {t.kind === 'wrong' ? (
              <>
                <del>{t.given}</del> {t.expected}
              </>
            ) : (
              t.expected || <del>{t.given}</del>
            )}
          </span>
        ))}
      </div>
    </div>
  )
}
type ExerciseProps = {
  p: Player
  lesson: Lesson
  mode: Mode
  prefs: Prefs
  note?: Note
  shown: boolean
  reveal: (v: boolean) => void
  missed: string[]
  save: (v: Partial<Prefs>) => void
  after: () => void
}
export function Exercise({ p, lesson, mode, prefs, note, shown, reveal, missed, save, after }: ExerciseProps) {
  const c = p.cue
  const [value, setValue] = useState(''),
    [answers, setAnswers] = useState<string[]>([])
  const [score, setScore] = useState<Score>(),
    [seed, setSeed] = useState(() => Math.floor(Math.random() * 10000))
  const [level, setLevel] = useState('中等'),
    [ratio, setRatio] = useState(0.35)
  const fill = mode === '填空',
    shadow = mode === '跟读'
  const terms = words(c.text)
  const indices = useMemo(
    () =>
      blanks(
        c.text,
        ratio,
        [...(note?.data.words.map(w => w.word) ?? []), ...(note?.data.phrases.map(x => x.en) ?? [])],
        missed,
        seed
      ),
    [ratio, seed, c.text, note, missed]
  )
  const first = useRef<HTMLTextAreaElement>(null)
  function reset() {
    setScore(undefined)
    setValue('')
    setAnswers([])
    reveal(false)
    setTimeout(() => first.current?.focus())
  }
  function submit() {
    const original = fill ? indices.map(i => terms[i]).join(' ') : c.text
    const input = fill ? indices.map((_, j) => answers[j] ?? '').join(' ') : value.trim()
    try {
      let result = compare(original, input, prefs.ignoreCase, fill || prefs.ignorePunct)
      if (fill) {
        const parts = indices.map((ix, j) => compare(terms[ix], answers[j] || '', prefs.ignoreCase, true))
        const total = parts.reduce((s, x) => s + x.total, 0),
          correct = parts.reduce((s, x) => s + x.correct, 0)
        result = {
          total,
          correct,
          diff: parts.flatMap(x => x.diff),
          wrong: parts.flatMap(x => x.wrong),
          accuracy: Math.round((100 * correct) / Math.max(total, 1)),
        }
      }
      setScore(result)
      reveal(true)
      void call('submit', lesson.id, c, input, result, mode).then(after)
    } catch (e) {
      message(e)
    }
  }
  let ix = -1
  const pieces = c.text.split(new RegExp('(' + pattern.source + ')', 'g'))
  return (
    <section className="exercise">
      <div className="row between">
        <span className="counter">
          第 {p.index + 1} / {lesson.cues.length} 句
        </span>
        <div className="row">
          <button className="link" onClick={p.replay}>
            <RotateCcw />
            重播本句
          </button>
          {!shadow && (
            <button className="link" onClick={() => reveal(!shown)}>
              {shown ? <EyeOff /> : <Eye />}
              {shown ? '隐藏原文' : '显示原文'}
            </button>
          )}
        </div>
      </div>
      {fill ? (
        <>
          <div className="row levels">
            {['简单', '中等', '困难', '自定义'].map((l, i) => (
              <button
                className={level === l ? 'active' : ''}
                key={l}
                onClick={() => {
                  setLevel(l)
                  setRatio([0.2, 0.35, 0.55, 0.4][i])
                  reset()
                }}
              >
                {l}
              </button>
            ))}
            {level === '自定义' && (
              <>
                <input
                  type="range"
                  min={10}
                  max={100}
                  step={5}
                  value={ratio * 100}
                  onChange={e => {
                    reset()
                    setRatio(+e.target.value / 100)
                  }}
                />
                {Math.round(ratio * 100)}%
              </>
            )}
            <IconBtn
              icon={Shuffle}
              title="重新挖空"
              onClick={() => {
                reset()
                setSeed(seed + 1)
              }}
            />
          </div>
          <div className="cloze">
            {pieces.map((piece, k) => {
              if (k % 2 === 0) return piece
              const j = indices.indexOf(++ix)
              return j < 0 ? (
                piece
              ) : (
                <input
                  key={k}
                  autoComplete="off"
                  aria-label={'填空 ' + (j + 1)}
                  spellCheck={false}
                  readOnly={!!score}
                  style={{ width: Math.max(60, Math.min(200, piece.length * 13 + 12)) }}
                  value={answers[j] || ''}
                  onKeyDown={e => {
                    if (e.key === 'Enter' && !score && !e.nativeEvent.isComposing) submit()
                  }}
                  onChange={e => {
                    const values = answers.slice()
                    values[j] = e.target.value
                    setAnswers(values)
                  }}
                />
              )
            })}
          </div>
        </>
      ) : (
        !shadow && (
          <>
            <textarea
              ref={first}
              autoFocus
              spellCheck={false}
              readOnly={!!score}
              autoComplete="off"
              value={value}
              onChange={e => setValue(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault()
                  if (!score) submit()
                }
              }}
              placeholder="听完后，在这里输入英文句子…"
            />
            <div className="row checks">
              <label>
                <input
                  type="checkbox"
                  checked={prefs.ignoreCase}
                  onChange={() => save({ ignoreCase: !prefs.ignoreCase })}
                />
                忽略大小写
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={prefs.ignorePunct}
                  onChange={() => save({ ignorePunct: !prefs.ignorePunct })}
                />
                忽略标点
              </label>
            </div>
          </>
        )
      )}
      {score && <Result score={score} />}
      {(shadow || shown) && (
        <div className="answer">
          <strong>{c.text}</strong>
          <p>{c.zh}</p>
        </div>
      )}
      {shadow && <Record p={p} />}
      <div className="row exerciseActions">
        {!shadow &&
          (score ? (
            <button className="outline" onClick={reset}>
              <RotateCcw />
              再练一次
            </button>
          ) : (
            <button className="primary" onClick={submit}>
              <SendHorizontal />
              提交答案
            </button>
          ))}
        {p.index < lesson.cues.length - 1 && (
          <button className="outline" onClick={p.next}>
            下一句
            <ArrowRight />
          </button>
        )}
      </div>
    </section>
  )
}
