import { createRoot } from 'react-dom/client'
import { useState, useEffect, useRef } from 'react'
import {
  LibraryBig,
  Headphones,
  NotebookPen,
  BookOpen,
  ChartNoAxesColumn,
  Settings,
  PenLine,
  ChevronRight,
  Folder,
  Plus,
  Moon,
  Sun,
  Maximize,
  Minus,
  Square,
  X,
  Clock3,
  Upload,
  LoaderCircle,
  PanelLeft,
  Trash2,
} from 'lucide-react'
import { Logo, IconBtn, Modal } from './ui'
import { call, message } from './api'
import type { Library, Lesson, Prefs, Task, Mode, Mistake, Stats } from '../shared/types'
import { defaults } from '../shared/types'
import { dayKey } from '../shared/training'
import { Study } from './Study'
import { LibraryPage, Notebook, Statistics, durationText } from './Pages'
import { Settings as SettingsPage } from './Settings'
import './style.css'
type Page = '学习' | '听力资料库' | '生词本' | '错题本' | '学习统计' | '设置'
const navigation = [
  { page: '听力资料库', icon: LibraryBig },
  { page: '精听训练', icon: Headphones },
  { page: '听写训练', icon: PenLine },
  { page: '生词本', icon: BookOpen },
  { page: '错题本', icon: NotebookPen },
  { page: '学习统计', icon: ChartNoAxesColumn },
] as const
function App() {
  const [page, go] = useState<Page>('学习'),
    [mode, changeMode] = useState<Mode>('精听')
  const [prefs, setPrefs] = useState<Prefs>(defaults),
    [gpu, setGPU] = useState(false),
    [installed, setInstalled] = useState<string[]>([])
  const [focus, setFocus] = useState(false),
    [compact, fold] = useState(false)
  const [library, setLibrary] = useState<Library>({ items: [], folders: [] }),
    [folder, select] = useState('')
  const [lesson, setLesson] = useState<Lesson>(),
    [review, setReview] = useState<Mistake>()
  const [stats, setStats] = useState<Stats>()
  const [tasks, update] = useState<Record<string, Task>>({}),
    [drag, setDrag] = useState(false)
  const [notice, show] = useState(''),
    [warning, warn] = useState(''),
    [pending, setPending] = useState<string[]>()
  const [before, folderDialog] = useState<string>(),
    [name, rename] = useState(''),
    [err, fail] = useState(''),
    [del, removeFolder] = useState(false)
  const [ready, loaded] = useState(false)
  const timer = useRef(0)
  const actual = useRef(lesson)
  actual.current = lesson
  const inReview = useRef(false)
  inReview.current = !!review
  const selected = page === '学习' ? (mode === '听写' ? '听写训练' : '精听训练') : page
  function refresh() {
    call('library').then(lib => {
      setLibrary(lib)
      if (actual.current && !lib.items.some(r => r.id === actual.current!.id)) setLesson(undefined)
    })
    call('stats').then(setStats)
  }
  async function save(v: Partial<Prefs>, secret?: string) {
    const p = await call('save', v, secret)
    setPrefs(p)
  }
  async function open(id: string, m: Mode = '精听', cue?: string, wrong?: Mistake) {
    const next = await call('load', id)
    if (wrong) {
      next.cues = [
        {
          id: wrong.cue,
          text: wrong.text,
          start: wrong.start,
          end: wrong.end,
          zh: next.cues.find(x => x.text === wrong.text)?.zh || '',
        },
      ]
      next.position = wrong.start
    } else if (cue) next.position = next.cues.find(x => x.id === cue)?.start ?? next.position
    setReview(wrong)
    setLesson(next)
    changeMode(m)
    go('学习')
  }
  function navigate(dest: Page, ai = false) {
    setFocus(ai)
    go(dest)
    if (dest === '设置') call('init').then(x => setInstalled(x.models))
    setTimeout(refresh, 75)
  }
  function train(m: Mode) {
    const id = lesson?.id || library.items[0]?.id
    if (page === '学习' && !review && lesson) changeMode(m)
    else if (id) void open(id, m)
    else {
      navigate('听力资料库')
      message('请先导入听力资料')
    }
  }
  useEffect(() => {
    const toast = (e: Event) => {
      show((e as CustomEvent).detail)
      clearTimeout(timer.current)
      timer.current = window.setTimeout(() => show(''), 4800)
    }
    window.addEventListener('toast', toast)
    const off = window.lc.onTask(t => {
      update(old => {
        const next = { ...old }
        if (t.done) delete next[t.id]
        else next[t.id] = t
        return next
      })
      if (t.done) {
        if (t.error) warn(t.name + ' · ' + t.label)
        if (t.label.startsWith('转写完成')) {
          if (t.id === actual.current?.id && !inReview.current)
            void call('load', t.id).then(l => {
              if (t.id === actual.current?.id) setLesson(l)
            })
          message(t.name + ' · ' + t.label)
          refresh()
        }
      }
    })
    void call('init')
      .then(async state => {
        setPrefs(state.prefs)
        setLibrary(state.library)
        setGPU(state.gpu)
        setInstalled(state.models)
        const id = state.library.items.find(x => x.id === state.last)?.id || state.library.items[0]?.id
        if (id) await open(id)
        else go('听力资料库')
        loaded(true)
        refresh()
      })
      .catch(e => {
        warn(e.message)
        loaded(true)
      })
    const clock = window.setInterval(() => {
      call('stats').then(setStats)
    }, 15000)
    return () => {
      off()
      window.removeEventListener('toast', toast)
      clearInterval(clock)
    }
  }, [])
  useEffect(() => {
    document.documentElement.dataset.theme = prefs.dark ? 'dark' : 'light'
  }, [prefs.dark])
  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if (page !== '学习' && e.key === 'F11' && (e.target as Element).tagName !== 'INPUT') {
        e.preventDefault()
        call('control', 'fullscreen')
      }
      if (e.key === 'Escape') setDrag(false)
    }
    window.addEventListener('keydown', keys)
    return () => window.removeEventListener('keydown', keys)
  }, [page])
  async function importItems(files: string[], confirmed = false) {
    if (!files.length) return
    const only = files.every(x => /\.(txt|srt|vtt|lrc)$/i.test(x))
    if (only && lesson?.cues.length && !confirmed) {
      setPending(files)
      return
    }
    setPending(undefined)
    try {
      const result = await call('importFiles', files, page === '听力资料库' ? folder : '', lesson?.id ?? '')
      if (result.ids.length) {
        refresh()
        await open(result.ids[0])
        if (result.ids.length > 1) message(`已导入 ${result.ids.length} 份资料`)
      }
      if (result.errors.length) warn(result.errors.join('\n'))
    } catch (e) {
      warn((e as Error).message)
    }
  }
  async function choose(only = false) {
    await importItems(await call('choose', only))
  }
  function editFolder(old = '') {
    folderDialog(old)
    rename(old)
    removeFolder(false)
    fail('')
  }
  async function commitFolder() {
    if (!name.trim() && !del) {
      fail('请输入文件夹名称')
      return
    }
    try {
      if (del || name.trim() !== before) await call('folder', before!, del ? '' : name.trim())
      select(del ? '' : name.trim())
      folderDialog(undefined)
      navigate('听力资料库')
    } catch (e) {
      fail((e as Error).message)
    }
  }
  const task = Object.values(tasks)[0]
  const today = stats?.days.find(d => d.day === dayKey())?.seconds || 0
  const full = page === '学习' && lesson
  return (
    <div
      className={'app ' + (compact ? 'compact' : '')}
      onDragOver={e => {
        e.preventDefault()
        if (e.dataTransfer.types.includes('Files')) setDrag(true)
      }}
      onDragLeave={e => {
        if (!e.relatedTarget) setDrag(false)
      }}
      onDrop={e => {
        e.preventDefault()
        setDrag(false)
        void importItems(Array.from(e.dataTransfer.files, f => window.lc.file(f)).filter(Boolean))
      }}
    >
      <header
        onDoubleClick={e => {
          if (!(e.target as Element).closest('button')) call('control', 'max')
        }}
      >
        <div className="brand">
          <Logo />
          <strong>ListenCraft</strong>
        </div>
        <IconBtn icon={PanelLeft} title="折叠导航栏" onClick={() => fold(!compact)} />
        <div className="crumb row">
          {full ? (
            <>
              <button onClick={() => navigate('听力资料库')}>听力资料库</button>
              <ChevronRight size={14} />
              <span>{lesson.folder || '未分类'}</span>
            </>
          ) : (
            <span>{page}</span>
          )}
        </div>
        <div className="spacer" />
        <button className="primary import" onClick={() => choose()}>
          <Plus size={16} />
          导入资料
        </button>
        <IconBtn
          icon={prefs.dark ? Sun : Moon}
          title={prefs.dark ? '浅色模式' : '深色模式'}
          onClick={() => save({ dark: !prefs.dark })}
        />
        <IconBtn icon={Maximize} title="全屏" size={16} onClick={() => call('control', 'fullscreen')} />
        <div className="windowButtons">
          {(['min', 'max', 'close'] as const).map((op, i) => (
            <IconBtn
              key={op}
              title={['最小化', '最大化 / 还原', '关闭'][i]}
              icon={[Minus, Square, X][i]}
              size={[15, 12, 16][i]}
              onClick={() => call('control', op)}
            />
          ))}
        </div>
      </header>
      <aside className="sidebar">
        <div className="scroll">
          <small className="sectionTitle">学习空间</small>
          {navigation.map(({ page: dest, icon: I }) => (
            <button
              key={dest}
              title={dest}
              className={'nav ' + (selected === dest ? 'active' : '')}
              onClick={() => {
                if (dest === '精听训练') train('精听')
                else if (dest === '听写训练') train('听写')
                else {
                  if (dest === '听力资料库') select('')
                  navigate(dest)
                }
              }}
            >
              <I />
              <span>{dest}</span>
            </button>
          ))}
          <hr />
          <div className="row between sectionTitle">
            <small>我的文件夹</small>
            <IconBtn title="新建文件夹" icon={Plus} size={16} onClick={() => editFolder()} />
          </div>
          {library.folders.map(f => (
            <button
              className={'nav folder ' + (page === '听力资料库' && folder === f ? 'active' : '')}
              key={f}
              title={f}
              onClick={() => {
                select(f)
                navigate('听力资料库')
              }}
            >
              <Folder />
              <span>{f}</span>
            </button>
          ))}
        </div>
        <div className="spacer" />
        <div className="today" title="实际播放时长">
          <span>
            <Clock3 size={15} />
            今日听力
          </span>
          <b>{durationText(today)}</b>
        </div>
        <button
          title="设置"
          className={'nav ' + (page === '设置' ? 'active' : '')}
          onClick={() => navigate('设置')}
        >
          <Settings />
          <span>设置</span>
        </button>
      </aside>
      <div className="workspace">
        {task && (
          <div className="task row">
            <LoaderCircle size={15} className="spin" />
            <span>
              {task.name}　{task.label} {task.percent !== undefined ? task.percent + '%' : ''}
            </span>
            {Object.keys(tasks).length > 1 && <b>共 {Object.keys(tasks).length} 项</b>}
            <div className="spacer" />
            <button className="link" onClick={() => call('cancel', task.id)}>
              取消
            </button>
          </div>
        )}
        {ready &&
          (page === '学习' && lesson ? (
            <Study
              key={lesson.id + (review?.at || '')}
              lesson={lesson}
              setLesson={setLesson}
              prefs={prefs}
              save={save}
              mode={mode}
              switchMode={changeMode}
              refresh={refresh}
              settings={() => navigate('设置', true)}
              job={tasks[lesson.id]}
              attach={() => choose(true)}
              review={!!review}
              exitReview={() => navigate('错题本')}
            />
          ) : page === '设置' ? (
            <SettingsPage prefs={prefs} save={save} gpu={gpu} installed={installed} focusAI={focus} />
          ) : page === '生词本' || page === '错题本' ? (
            <Notebook
              key={page}
              words={page === '生词本'}
              open={(id, c, m) => open(id, m ? '听写' : '精听', c, m)}
            />
          ) : page === '学习统计' && stats ? (
            <Statistics stats={stats} />
          ) : (
            <LibraryPage
              library={library}
              folder={folder}
              select={select}
              editFolder={editFolder}
              refresh={refresh}
              open={id => open(id)}
              importData={() => choose()}
              current={lesson?.id}
            />
          ))}
      </div>
      {before !== undefined && (
        <Modal
          title={del ? '删除文件夹' : before ? '管理文件夹' : '新建文件夹'}
          close={() => folderDialog(undefined)}
        >
          <div className="form">
            {del ? (
              <p>删除「{before}」后，其中的资料将移至未分类。</p>
            ) : (
              <label>
                名称
                <input
                  autoFocus
                  maxLength={40}
                  value={name}
                  onChange={e => rename(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter' && !e.nativeEvent.isComposing) commitFolder()
                  }}
                />
              </label>
            )}
            {err && <p className="error">{err}</p>}
            <div className="actions">
              {before && !del && (
                <button className="link error" onClick={() => removeFolder(true)}>
                  <Trash2 />
                  删除文件夹
                </button>
              )}
              <div className="spacer" />
              <button className="outline" onClick={() => folderDialog(undefined)}>
                取消
              </button>
              <button className={del ? 'danger' : 'primary'} onClick={commitFolder}>
                {del ? '确认删除' : '保存'}
              </button>
            </div>
          </div>
        </Modal>
      )}
      {pending && (
        <Modal title="替换当前字幕？" close={() => setPending(undefined)}>
          <p className="notice">将替换「{lesson?.title}」的原文、翻译和时间轴。</p>
          <div className="actions">
            <button className="outline" onClick={() => setPending(undefined)}>
              取消
            </button>
            <button className="primary" onClick={() => importItems(pending, true)}>
              替换字幕
            </button>
          </div>
        </Modal>
      )}
      {warning && (
        <Modal title="操作提示" close={() => warn('')}>
          <p className="notice pre">{warning}</p>
          <div className="actions">
            <button className="primary" onClick={() => warn('')}>
              知道了
            </button>
          </div>
        </Modal>
      )}
      {notice && (
        <button className="toast" onClick={() => show('')}>
          {notice}
        </button>
      )}
      {drag && (
        <div className="drop">
          <Upload size={36} />
          松开以导入音视频和字幕
        </div>
      )}
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
