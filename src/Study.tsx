import { memo, useEffect, useRef, useState, useMemo } from 'react'
import {
  Star,
  Ellipsis,
  PanelRightOpen,
  Headphones,
  Mic,
  PenLine,
  TextCursorInput,
  Radio,
  Eye,
  AudioLines,
  FileUp,
  FileDown,
  Captions,
  Pencil,
  CheckCircle2,
  ScanText,
  RotateCcw,
  BookOpen,
  LocateFixed,
  ListMusic,
} from 'lucide-react'
import {
  modes,
  type Cue,
  type Lesson,
  type Mode,
  type Note,
  type Prefs,
  type Task,
  type Action,
} from '../shared/types'
import { format, pattern } from '../shared/training'
import { usePlayer } from './usePlayer'
import { useSubtitleFollow } from './useSubtitleFollow'
import { CetDialogue, layouts, useCetDialogue } from './CetDialogue'
import { PlayerBar } from './Player'
import { Exercise } from './Exercises'
import { Editor } from './Editor'
import { AnalysisPanel, WordDialog, type SearchWord } from './Analysis'
import { Blank, IconBtn, Modal, Pop, Cover, Options } from './ui'
import { message, call } from './api'
const views = ['双语字幕', '英文原文', '中文翻译', '隐藏字幕'] as const
const syncStyles = ['歌词同步', '句首指针'] as const
type SyncStyle = (typeof syncStyles)[number]
const icons = [Radio, Headphones, PenLine, TextCursorInput, Mic]
// Reuse word spans as the audio advances through a long transcript.
const wordBoundary = new RegExp('(' + pattern.source + ')', 'g')
const EnglishWords = memo(function EnglishWords({ text }: { text: string }) {
  return text.split(wordBoundary).map((w, k) =>
    k % 2 ? (
      <span data-word={w} key={k} title="双击或右击查词">
        {w}
      </span>
    ) : (
      w
    )
  )
})
export function keyName(e: KeyboardEvent | React.KeyboardEvent) {
  const key = e.key === ' ' ? 'Space' : e.key.length === 1 ? e.key.toUpperCase() : e.key
  if (['Shift', 'Control', 'Meta', 'Alt'].includes(key)) return ''
  return [e.ctrlKey ? 'Ctrl' : '', e.altKey ? 'Alt' : '', e.shiftKey ? 'Shift' : '', key]
    .filter(Boolean)
    .join('+')
}
type Props = {
  lesson: Lesson
  setLesson: (l: Lesson) => void
  mode: Mode
  switchMode: (m: Mode) => void
  prefs: Prefs
  save: (v: Partial<Prefs>) => void
  refresh: () => void
  settings: () => void
  attach: () => void
  job?: Task
  review: boolean
  exitReview: () => void
}
export function Study({
  lesson,
  setLesson,
  mode,
  switchMode,
  prefs,
  save,
  refresh,
  settings,
  attach,
  job,
  review,
  exitReview,
}: Props) {
  const latest = useRef(lesson)
  latest.current = lesson
  const p = usePlayer(lesson, prefs, mode, review, () => {
    if (!latest.current.completed) {
      setLesson({ ...latest.current, completed: 1 })
      refresh()
    }
  })
  const c = p.cue
  const [view, viewAs] = useState<(typeof views)[number]>('双语字幕')
  const [syncStyle, setSyncStyle] = useState<SyncStyle>(() =>
    localStorage.getItem('subtitle-sync') === '句首指针' ? '句首指针' : '歌词同步'
  )
  function changeSyncStyle(value: SyncStyle) {
    setSyncStyle(value)
    localStorage.setItem('subtitle-sync', value)
  }
  const [shown, reveal] = useState(false)
  const [edit, setEdit] = useState<number>(),
    [search, setSearch] = useState<SearchWord>()
  const [note, setNote] = useState<Note>(),
    [missed, setMissed] = useState<string[]>([])
  const [ask, confirm] = useState(false)
  const visible = mode === '精听' || mode === '泛听'
  const dialogue = useCetDialogue(lesson, visible && !review, view)
  const showTranscript = visible && !!c && view !== '隐藏字幕'
  const lyrics = showTranscript && syncStyle === '歌词同步'
  const { item, list, locate, animate } = useSubtitleFollow(
    mode,
    view,
    c,
    prefs.rate,
    lyrics,
    prefs.lyricMotion,
    dialogue.turns
  )
  const hidden = visible ? view === '隐藏字幕' || view === '中文翻译' : mode !== '跟读' && !shown
  const current = useRef(c)
  current.current = c
  function loadNote() {
    if (!c) {
      setNote(undefined)
      return
    }
    call('note', lesson.id, c).then(n => {
      if (current.current?.id === c.id && current.current?.text === c.text) setNote(n)
    })
  }
  useEffect(() => {
    setNote(undefined)
    loadNote()
    reveal(false)
  }, [c?.id, c?.text, mode])
  useEffect(() => {
    call('stats').then(s => setMissed(s.high.map(([word]) => word)))
  }, [mode])
  function toggleReveal() {
    if (visible) viewAs(view === '隐藏字幕' ? '双语字幕' : '隐藏字幕')
    else reveal(!shown)
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.defaultPrevented || e.isComposing || document.querySelector('dialog[open]')) return
      const tag = (e.target as HTMLElement).tagName
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(tag) && !e.ctrlKey && !e.altKey && e.key !== 'F11') return
      const action = (Object.keys(prefs.keys) as Action[]).find(k => prefs.keys[k] === keyName(e))
      if (!action) return
      e.preventDefault()
      const commands: Record<Action, () => void> = {
        play: p.toggle,
        prev: p.prev,
        next: p.next,
        back: () => p.seek(p.time - 5),
        forward: () => p.seek(p.time + 5),
        replay: p.replay,
        loop: () => {
          if (c) p.chooseLoop(p.loop === '单句循环' ? '默认' : '单句循环')
        },
        reveal: toggleReveal,
        panel: () => save({ panel: !prefs.panel }),
        fullscreen: () => call('control', 'fullscreen'),
      }
      commands[action]()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  async function update(patch: Partial<Pick<Lesson, 'favorite' | 'completed'>>) {
    await call('change', lesson.id, patch)
    setLesson({ ...lesson, ...patch })
    refresh()
  }
  function recognize() {
    confirm(false)
    p.pause()
    void call('recognize', lesson.id)
  }
  function openEdit(i: number) {
    p.pause()
    setEdit(i)
  }
  function define(w: SearchWord) {
    p.pause()
    setSearch(w)
  }
  function choose(line: Cue, i: number, e: React.MouseEvent) {
    const selection = window.getSelection()?.toString().trim()
    if (selection && selection.length < 70) {
      define({ line, word: selection })
      window.getSelection()?.removeAllRanges()
      return
    }
    const target = e.target as HTMLElement
    if (target.dataset.word && (e.detail > 1 || e.ctrlKey || (i === p.index && p.playing))) {
      define({ line, word: target.dataset.word })
      return
    }
    p.jump(i)
  }
  // Keep word spans stable while the playback clock advances.
  const rows = useMemo(() => {
    if (!visible || view === '隐藏字幕') return null
    if (dialogue.turns)
      return (
        <CetDialogue
          turns={dialogue.turns}
          lines={lesson.cues}
          index={p.index}
          view={view}
          lyrics={lyrics}
          item={item}
          choose={choose}
          edit={job ? undefined : openEdit}
          words={EnglishWords}
          lookup={(line, word) => define({ line, word })}
        />
      )
    return lesson.cues.map((line, i) => {
      const active = i === p.index
      return (
        <div
          key={line.id}
          ref={active ? item : null}
          className="line"
          aria-current={active ? 'true' : undefined}
          onClick={e => choose(line, i, e)}
        >
          <div className="stamp">
            {active && !lyrics && <span className="cueMarker" aria-hidden="true" />}
            {format(line.start)}
          </div>
          <div className="flex">
            {view !== '中文翻译' && (
              <div
                className="en"
                onContextMenu={e => {
                  e.preventDefault()
                  const w = (e.target as HTMLElement).dataset.word
                  if (w) define({ line, word: w })
                }}
              >
                <EnglishWords text={line.text} />
              </div>
            )}
            {view !== '英文原文' && (line.zh || view === '中文翻译') && (
              <p className="zh">{line.zh || '暂无译文，可编辑字幕或使用 AI 分析'}</p>
            )}
          </div>
          {!review && (
            <IconBtn
              icon={Pencil}
              title="编辑字幕"
              size={15}
              className="edit"
              disabled={!!job}
              onClick={e => {
                e.stopPropagation()
                openEdit(i)
              }}
            />
          )}
        </div>
      )
    })
  }, [visible, view, lesson.cues, p.index, p.playing, review, job, dialogue.turns, lyrics])
  return (
    <div className={'study ' + (prefs.panel ? '' : 'solo')}>
      <main>
        <div className="lessonHead row">
          <Cover intro={lesson.id === 'intro'} />
          <div className="flex">
            <h1 title={lesson.title}>{lesson.title}</h1>
            <div className="meta row">
              <span className="tag">{review ? '错题重练' : lesson.folder || lesson.format}</span>
              <span>{format(lesson.duration)}</span>
              <i />共 {lesson.cues.length} 句
              {lesson.source && (
                <>
                  <i />
                  <span>{lesson.source}</span>
                </>
              )}
              {!!lesson.completed && <CheckCircle2 size={15} />}
            </div>
          </div>
          {review ? (
            <button className="outline" onClick={exitReview}>
              返回错题本
            </button>
          ) : (
            <>
              <IconBtn
                title={lesson.favorite ? '取消收藏' : '收藏资料'}
                icon={Star}
                className={lesson.favorite ? 'gold' : ''}
                onClick={() => update({ favorite: +!lesson.favorite })}
              />
              <Pop title="资料选项" button={<Ellipsis size={21} />}>
                <button disabled={!!job} onClick={attach}>
                  <FileUp />
                  导入字幕
                </button>
                <button disabled={!!job} onClick={() => (c ? confirm(true) : recognize())}>
                  <AudioLines />
                  {c ? '重新转写' : 'Whisper 转写'}
                </button>
                <button disabled={!!job} onClick={() => openEdit(p.index)}>
                  <Pencil />
                  编辑当前句
                </button>
                {[true, false].map(srt => (
                  <button
                    key={String(srt)}
                    disabled={!c}
                    onClick={async () => {
                      if (await call('export', lesson.id, srt)) message('字幕已导出')
                    }}
                  >
                    <FileDown />
                    导出 {srt ? 'SRT' : 'TXT'}
                  </button>
                ))}
                <hr />
                <button onClick={() => update({ completed: +!lesson.completed })}>
                  <CheckCircle2 />
                  {lesson.completed ? '标为未完成' : '标为已完成'}
                </button>
              </Pop>
            </>
          )}
          {!prefs.panel && (
            <IconBtn icon={PanelRightOpen} title="展开分析栏" onClick={() => save({ panel: true })} />
          )}
        </div>
        <PlayerBar lesson={lesson} p={p} prefs={prefs} save={save} />
        <div className={'tabs row' + (visible && c ? ' syncTabs' : '')}>
          {modes.map((m, i) => {
            const I = icons[i]
            return (
              <button
                key={m}
                disabled={!c && i > 1}
                onClick={() => switchMode(m)}
                className={mode === m ? 'selected' : ''}
              >
                <I />
                {m}
              </button>
            )
          })}
          {showTranscript && (
            <Options
              title="字幕跟随方式"
              list={syncStyles}
              value={syncStyle}
              change={changeSyncStyle}
              icon={ListMusic}
            />
          )}
          {dialogue.eligible && visible && !review && c && (
            <Options title="六级字幕排版" list={layouts} value={dialogue.layout} change={dialogue.change} />
          )}
          {visible && c && (
            <Options title="字幕显示" list={views} value={view} change={viewAs} icon={Captions} />
          )}
        </div>
        <div
          className={'scroll transcript' + (lyrics ? ' lyrics' : mode === '泛听' ? ' following' : '')}
          data-animate={(lyrics && animate) || undefined}
          ref={list}
        >
          {!c ? (
            <Blank icon={AudioLines} title={job ? job.label : '还没有英文字幕'}>
              {job ? (
                <p>可以先播放音频，识别完成后会自动载入字幕。</p>
              ) : (
                <>
                  <p>添加时间轴字幕，或使用本地 Whisper 识别。</p>
                  <div className="row">
                    <button className="outline" onClick={attach}>
                      <FileUp />
                      导入字幕
                    </button>
                    <button className="primary" onClick={recognize}>
                      <ScanText />
                      开始转写
                    </button>
                  </div>
                </>
              )}
            </Blank>
          ) : visible ? (
            view === '隐藏字幕' ? (
              <Blank icon={Headphones} title={`第 ${p.index + 1} / ${lesson.cues.length} 句`}>
                <div className="row">
                  <button className="outline" onClick={p.replay}>
                    <RotateCcw />
                    重播本句
                  </button>
                  <button className="primary" onClick={toggleReveal}>
                    <Eye />
                    显示原文与翻译
                  </button>
                </div>
              </Blank>
            ) : (
              rows
            )
          ) : (
            <Exercise
              key={c.id + mode}
              p={p}
              mode={mode}
              lesson={lesson}
              shown={shown}
              reveal={reveal}
              note={note}
              missed={missed}
              prefs={prefs}
              save={save}
              after={() => {
                loadNote()
                refresh()
              }}
            />
          )}
        </div>
        {c && visible && (
          <div className="hint row">
            {view === '隐藏字幕' ? (
              <span>
                第 {p.index + 1} / {lesson.cues.length} 句
              </span>
            ) : (
              <button className="locateCue" title="定位当前句" onClick={locate}>
                <LocateFixed size={15} />第 {p.index + 1} / {lesson.cues.length} 句
              </button>
            )}
            {dialogue.pending && <span>正在本机分析声线…</span>}
            {dialogue.turns && (
              <button
                className="link roleEdit"
                disabled={!!job}
                title="声线为本地估计，点击校正当前句"
                onClick={() => openEdit(p.index)}
              >
                <Pencil />
                校正说话人
              </button>
            )}
            <span className="spacer" />
            <BookOpen size={14} />
            双击或选词查词 <kbd>{prefs.keys.play}</kbd> 播放 / 暂停
          </div>
        )}
      </main>
      {prefs.panel && (
        <AnalysisPanel
          lesson={lesson}
          c={c}
          hidden={hidden}
          reveal={() => {
            if (visible) viewAs('双语字幕')
            else reveal(true)
          }}
          toggle={() => save({ panel: false })}
          configured={!!prefs.modelName}
          settings={settings}
          word={define}
          note={note}
          update={(n, line) => {
            if (current.current?.id === line.id) setNote(n)
            if (!line.zh) {
              const next = {
                ...latest.current,
                cues: latest.current.cues.map(x =>
                  x.id === line.id && !x.zh ? { ...x, zh: n.data.natural } : x
                ),
              }
              latest.current = next
              setLesson(next)
            }
          }}
        />
      )}
      {edit !== undefined && (
        <Editor
          lesson={lesson}
          i={edit}
          turn={dialogue.turns?.find(t => t.indices.includes(edit))}
          p={p}
          close={() => {
            p.pause()
            setEdit(undefined)
          }}
          apply={(l, i) => {
            setLesson(l)
            refresh()
            p.seek(l.cues[i].start)
          }}
        />
      )}
      {search && <WordDialog id={lesson.id} search={search} close={() => setSearch(undefined)} />}
      {ask && (
        <Modal title="重新转写这份资料？" close={() => confirm(false)}>
          <p className="notice">成功后将替换当前字幕、译文和时间轴。需要保留修改时，请先导出 SRT。</p>
          <div className="actions">
            <button className="outline" onClick={() => confirm(false)}>
              取消
            </button>
            <button className="primary" onClick={recognize}>
              重新转写
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}
