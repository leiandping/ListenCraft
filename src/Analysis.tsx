import { useEffect, useState, useRef } from 'react'
import {
  Sparkles,
  PanelRightClose,
  BookOpen,
  Languages,
  Network,
  AudioLines,
  BookmarkPlus,
  Link2,
  EyeOff,
  LoaderCircle,
  ChevronDown,
  Settings2,
  ScanText,
} from 'lucide-react'
import type { Cue, Lesson, Note, Word } from '../shared/types'
import { call, message } from './api'
import { Modal, IconBtn, Pop, Blank } from './ui'
export type SearchWord = { word: string; line: Cue; info?: Word }
export function WordDialog({ id, search, close }: { id: string; search: SearchWord; close: () => void }) {
  const [entry, edit] = useState<Word>(search.info ?? { word: search.word, ipa: '', meaning: '', pos: '' })
  const [source, setSource] = useState(search.info ? '句子笔记' : '正在查词')
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    void (async () => {
      const found = search.info || (await call('lookup', search.word))
      const known = (await call('words')).find(w => w.word === (found?.word || search.word).toLowerCase())
      if (known) {
        edit(known)
        setSaved(true)
        setSource('生词本')
      } else if (found) {
        edit(found)
        if (!search.info) setSource('离线词典')
      } else setSource('词典未收录，可手动填写')
    })()
  }, [search])
  async function add() {
    try {
      await call('addWord', entry, id, search.line)
      close()
      message(saved ? '词条已更新' : '已添加到生词本')
    } catch (e) {
      setError((e as Error).message)
    }
  }
  return (
    <Modal title="查词" close={close}>
      <div className="form">
        <div className="row between">
          <h1>{entry.word}</h1>
          <small>{source}</small>
        </div>
        <div className="row fields">
          <label>
            音标
            <input value={entry.ipa} onChange={e => edit({ ...entry, ipa: e.target.value })} />
          </label>
          <label>
            词性
            <input value={entry.pos} onChange={e => edit({ ...entry, pos: e.target.value })} />
          </label>
        </div>
        <label>
          中文释义
          <textarea value={entry.meaning} onChange={e => edit({ ...entry, meaning: e.target.value })} />
        </label>
        <p className="quote">{search.line.text}</p>
        {error && <div className="error">{error}</div>}
        <div className="actions">
          <button className="primary" onClick={add}>
            <BookmarkPlus />
            {saved ? '更新词条' : '加入生词本'}
          </button>
        </div>
      </div>
    </Modal>
  )
}
type Props = {
  lesson: Lesson
  c?: Cue
  note?: Note
  hidden: boolean
  reveal: () => void
  toggle: () => void
  configured: boolean
  settings: () => void
  word: (w: SearchWord) => void
  update: (result: Note, c: Cue) => void
}
export function AnalysisPanel({
  lesson,
  c,
  note,
  hidden,
  reveal,
  toggle,
  configured,
  settings,
  word,
  update,
}: Props) {
  const [progress, setProgress] = useState(''),
    [error, setError] = useState(''),
    [batch, setBatch] = useState(false)
  const stop = useRef(false)
  const scroller = useRef<HTMLDivElement>(null)
  useEffect(
    () => () => {
      stop.current = true
    },
    []
  )
  useEffect(() => {
    scroller.current?.scrollTo(0, 0)
    setError('')
  }, [c?.id])
  async function run(all = false) {
    if (!c) return
    if (!configured) {
      settings()
      return
    }
    stop.current = false
    setBatch(false)
    setError('')
    try {
      const lines = all ? lesson.cues : [c]
      for (let i = 0; i < lines.length && !stop.current; i++) {
        setProgress(all ? `分析中  ${i + 1} / ${lines.length}` : '分析中…')
        const data = await call('analyze', lesson.id, lines[i])
        update(data, lines[i])
      }
      if (all && !stop.current) message('整篇分析已缓存')
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setProgress('')
    }
  }
  const data = note?.data
  return (
    <aside className="analysis">
      <div className="row between panelTitle">
        <h2>
          <Sparkles />
          AI 分析
        </h2>
        <IconBtn icon={PanelRightClose} title="收起分析栏" onClick={toggle} />
      </div>
      <div ref={scroller} className="scroll noteBody">
        {!c ? (
          <Blank icon={ScanText} title="等待英文字幕">
            <p>导入字幕或转写后可逐句分析。</p>
          </Blank>
        ) : hidden ? (
          <Blank icon={EyeOff} title="答案已隐藏">
            <button className="outline" onClick={reveal}>
              显示本句解析
            </button>
          </Blank>
        ) : data ? (
          <div className="notes">
            <section>
              <div className="row between">
                <h3>
                  <Languages />
                  句子翻译
                </h3>
                <span className="source">
                  {note?.origin === '讲义' ? '随课讲义' : note?.outdated ? '历史分析' : 'AI 已缓存'}
                </span>
              </div>
              <div className="translation">
                <small>直译</small>
                <p>{data.literal}</p>
                <small>意译</small>
                <p>{data.natural}</p>
              </div>
              <p className="explain">{data.difference}</p>
            </section>
            <section>
              <h3>
                <Network />
                句子结构
              </h3>
              {data.grammar.map((g, i) => (
                <div className="grammar" key={i}>
                  <span>{g.part}</span>
                  <div>
                    <b>{g.en}</b> <em>{g.zh}</em>
                  </div>
                </div>
              ))}
            </section>
            <section>
              <h3>
                <BookOpen />
                重点词汇
              </h3>
              {data.words.map((w, i) => (
                <div className="term" key={i}>
                  <div className="row">
                    <strong>{w.word}</strong>
                    <small>{w.ipa ? '/' + w.ipa.replaceAll('/', '') + '/' : ''}</small>
                    <IconBtn
                      title="查看并收藏"
                      icon={BookmarkPlus}
                      size={17}
                      onClick={() => word({ word: w.word, line: c, info: w })}
                    />
                  </div>
                  <p>
                    <i>{w.pos}</i> {w.meaning}
                  </p>
                  <p className="sub">{w.usage}</p>
                  <p className="sample">{w.example}</p>
                </div>
              ))}
            </section>
            <section>
              <h3>
                <Link2 />
                固定搭配
              </h3>
              {data.phrases.map((v, i) => (
                <p className="phrase" key={i}>
                  <b>{v.en}</b>　{v.zh}
                </p>
              ))}
            </section>
            <section>
              <h3>
                <AudioLines />
                听力难点
              </h3>
              <small>基于文本推测，未分析原始音频</small>
              {data.listening.map((s, i) => (
                <p key={i}>{s}</p>
              ))}
            </section>
            <section>
              <h3>英文原句</h3>
              <p className="quote">{c.text}</p>
            </section>
          </div>
        ) : (
          <div className="noteEmpty">
            <span className="source">第 {lesson.cues.indexOf(c) + 1} 句</span>
            <h3>{c.text}</h3>
            {c.zh && <p>{c.zh}</p>}
            <h3>
              <Sparkles />
              逐句精读
            </h3>
            <p>分析译文、语法成分、重点词汇和固定搭配，结合听写错词推测听力难点。</p>
            <small>仅向已配置的服务发送本句文本和错词，分析结果缓存在本机。</small>
          </div>
        )}
      </div>
      {!hidden && c && (
        <div className="panelFoot">
          {error && <p className="error">{error}</p>}
          {progress ? (
            <button
              className="outline full"
              onClick={() => {
                stop.current = true
                setProgress('本句完成后停止')
              }}
            >
              <LoaderCircle className="spin" />
              {progress}
            </button>
          ) : (
            <div className="split">
              <button onClick={() => run()}>
                {configured ? <Sparkles /> : <Settings2 />}
                {configured ? '分析当前句' : '配置 AI 服务'}
              </button>
              <Pop up title="更多分析选项" button={<ChevronDown size={17} />}>
                <button onClick={() => (configured ? setBatch(true) : settings())}>批量分析整篇</button>
                <button onClick={settings}>AI 服务设置</button>
              </Pop>
            </div>
          )}
        </div>
      )}
      {batch && (
        <Modal title="批量分析整篇" close={() => setBatch(false)}>
          <p className="notice">
            将逐句向配置的服务发送英文原文和听写错词，最多请求 {lesson.cues.length}{' '}
            次。已有缓存会自动跳过，服务商可能收取费用。
          </p>
          <div className="actions">
            <button className="outline" onClick={() => setBatch(false)}>
              取消
            </button>
            <button className="primary" onClick={() => run(true)}>
              开始分析
            </button>
          </div>
        </Modal>
      )}
    </aside>
  )
}
