import { useEffect, useState } from 'react'
import {
  Trash2,
  FolderPlus,
  Search,
  BookOpen,
  Star,
  LibraryBig,
  NotebookPen,
  Headphones,
  PenLine,
  AudioLines,
  ArrowRight,
  Folder,
  Plus,
} from 'lucide-react'
import { call, message } from './api'
import { IconBtn, Blank, Cover, Modal } from './ui'
import { format, dayKey } from '../shared/training'
import type { Summary, Library, Entry, Mistake, Stats } from '../shared/types'
export type FolderOp = (old?: string) => void
function Filter({ change }: { change: (query: string) => void }) {
  return (
    <label className="filter">
      <Search size={16} />
      <input type="search" placeholder="搜索" onChange={e => change(e.target.value.trim().toLowerCase())} />
    </label>
  )
}
export function LibraryPage({
  library,
  folder,
  select,
  open,
  refresh,
  editFolder,
  importData,
  current,
}: {
  library: Library
  folder: string
  select: (v: string) => void
  open: (id: string) => void
  refresh: () => void
  editFolder: FolderOp
  importData: () => void
  current?: string
}) {
  const [q, query] = useState(''),
    [fav, favorite] = useState(false),
    [item, set] = useState<Summary>(),
    [deleting, remove] = useState(false),
    [error, fail] = useState('')
  const rows = library.items.filter(
    x =>
      (!folder || x.folder === folder) &&
      (!fav || x.favorite) &&
      (x.title + ' ' + x.folder).toLowerCase().includes(q)
  )
  async function commit() {
    if (!item) return
    try {
      if (deleting) await call('remove', item.id)
      else await call('change', item.id, { title: item.title, folder: item.folder, completed: item.completed })
      set(undefined)
      refresh()
      message(deleting ? '已删除资料' : '资料已更新')
    } catch (e) {
      fail((e as Error).message)
    }
  }
  return (
    <main className="page scroll">
      <div className="pageHeading row">
        <h1>{folder || '听力资料库'}</h1>
        <span>{rows.length} 份资料</span>
        <div className="spacer" />
        <Filter change={query} />
        <button className="outline" onClick={() => editFolder()}>
          <FolderPlus />
          新建文件夹
        </button>
      </div>
      <div className="row toolbar">
        <button
          className={!fav ? 'active' : ''}
          onClick={() => {
            favorite(false)
            select('')
          }}
        >
          <LibraryBig />
          全部资料
        </button>
        <button className={fav ? 'active' : ''} onClick={() => favorite(!fav)}>
          <Star />
          收藏
        </button>
        <span className="spacer" />
        <Folder size={16} />
        <select value={folder} aria-label="资料文件夹" onChange={e => select(e.target.value)}>
          <option value="">所有文件夹</option>
          {library.folders.map(x => (
            <option key={x}>{x}</option>
          ))}
        </select>
        {folder && <IconBtn icon={PenLine} title="管理文件夹" onClick={() => editFolder(folder)} />}
      </div>
      {!rows.length ? (
        <Blank icon={Headphones} title={q || fav ? '未找到匹配资料' : '将音频、视频与字幕拖到窗口中'}>
          <button className="primary" onClick={importData}>
            <Plus />
            导入资料
          </button>
        </Blank>
      ) : (
        rows.map(r => (
          <div key={r.id} className="libraryRow row">
            <button className="row flex openItem" onClick={() => open(r.id)}>
              <Cover intro={r.id === 'intro'} />
              <div className="flex">
                <h3>{r.title}</h3>
                <small>
                  {r.folder || '未分类'}　{r.format}　{format(r.duration)}　
                  {r.count ? r.count + ' 句' : '暂无字幕'}
                  {current === r.id ? '　·　上次打开' : ''}
                </small>
              </div>
              <div className="progressInfo">
                <small>
                  {r.completed
                    ? '已完成'
                    : r.position
                      ? format(r.position) + ' / ' + format(r.duration)
                      : '未开始'}
                </small>
                <progress max="1" value={r.completed ? 1 : r.position / r.duration} />
              </div>
            </button>
            <IconBtn
              title="收藏"
              icon={Star}
              className={r.favorite ? 'gold' : ''}
              onClick={async () => {
                await call('change', r.id, { favorite: +!r.favorite })
                refresh()
              }}
            />
            <IconBtn
              title="重命名与分类"
              icon={PenLine}
              onClick={() => {
                set(r)
                remove(false)
                fail('')
              }}
            />
            <IconBtn
              title="删除资料"
              icon={Trash2}
              onClick={() => {
                set(r)
                remove(true)
                fail('')
              }}
            />
          </div>
        ))
      )}
      <p className="footnote">支持拖入音频或视频。一起导入的同名 TXT、SRT、VTT 或 LRC 将自动配对。</p>
      {item && (
        <Modal title={deleting ? '删除资料？' : '资料信息'} close={() => set(undefined)}>
          <div className="form">
            {deleting ? (
              <p className="notice">
                将永久删除「{item.title}」在资料库中的音轨、字幕和相关错题。电脑上的原始文件会保留。
              </p>
            ) : (
              <>
                <label>
                  名称
                  <input
                    autoFocus
                    value={item.title}
                    maxLength={180}
                    onChange={e => set({ ...item, title: e.target.value })}
                  />
                </label>
                <label>
                  文件夹
                  <select value={item.folder} onChange={e => set({ ...item, folder: e.target.value })}>
                    <option value="">未分类</option>
                    {library.folders.map(f => (
                      <option key={f}>{f}</option>
                    ))}
                  </select>
                </label>
                <label className="inline">
                  <input
                    type="checkbox"
                    checked={!!item.completed}
                    onChange={() => set({ ...item, completed: +!item.completed })}
                  />
                  标为已完成
                </label>
              </>
            )}
            {error && <p className="error">{error}</p>}
            <div className="actions">
              <button className="outline" onClick={() => set(undefined)}>
                取消
              </button>
              <button className={deleting ? 'danger' : 'primary'} onClick={commit}>
                {deleting ? '确认删除' : '保存'}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </main>
  )
}
export function Notebook({
  words,
  open,
}: {
  words: boolean
  open: (id: string, cue: string, review?: Mistake) => void
}) {
  const [list, set] = useState<Entry[]>([]),
    [misses, load] = useState<Mistake[]>([]),
    [q, query] = useState(''),
    [del, remove] = useState<Entry>()
  const reload = () => (words ? call('words').then(set) : call('mistakes').then(load))
  useEffect(() => {
    query('')
    void reload()
  }, [words])
  async function change(word: string, level: number) {
    await call('reviseWord', word, level)
    remove(undefined)
    void reload()
  }
  const filtered = list.filter(w => (w.word + w.meaning + w.text).toLowerCase().includes(q))
  const wrong = misses.filter(m => (m.title + m.text + m.answer).toLowerCase().includes(q))
  return (
    <main className="page scroll">
      <div className="row pageHeading">
        <h1>{words ? '生词本' : '错题本'}</h1>
        <span>{words ? filtered.length + ' 个单词' : wrong.length + ' 道错题'}</span>
        <div className="spacer" />
        <Filter change={query} />
      </div>
      {words ? (
        filtered.length ? (
          filtered.map(w => (
            <section key={w.word} className="entry">
              <div className="row">
                <h2>{w.word}</h2>
                <span>{w.ipa && '/' + w.ipa + '/'}</span>
                <span className="spacer" />
                <select value={w.level} aria-label="掌握程度" onChange={e => change(w.word, +e.target.value)}>
                  {['新词', '学习中', '熟悉', '已掌握'].map((l, i) => (
                    <option value={i} key={l}>
                      {l}
                    </option>
                  ))}
                </select>
                <IconBtn title="移除单词" icon={Trash2} onClick={() => remove(w)} />
              </div>
              <p className="definition">
                <b>{w.pos}</b>　{w.meaning}
              </p>
              <p className="quote">{w.text}</p>
              <div className="row between">
                <button className="link" onClick={() => open(w.lesson, w.cue)}>
                  <AudioLines />
                  {w.title}
                </button>
                <small>{new Date(w.added).toLocaleDateString()}</small>
              </div>
            </section>
          ))
        ) : (
          <Blank icon={BookOpen} title={q ? '没有匹配的单词' : '还没有生词'}>
            <p>双击字幕中的英文单词，查词后可加入生词本。</p>
          </Blank>
        )
      ) : wrong.length ? (
        wrong.map((m, i) => (
          <section key={i} className="entry">
            <div className="row between">
              <small>
                {m.title}　{format(m.start)} – {format(m.end)}
              </small>
              <small>
                错误 {m.errors} 次　历史正确率 {m.accuracy}%
              </small>
            </div>
            <h3>{m.text}</h3>
            <p className="sub">上次错答　{m.answer || '未填写'}</p>
            <div className="row between">
              <p className="error">{m.wrong.join(' · ')}</p>
              <button className="outline" onClick={() => open(m.lesson, m.cue, m)}>
                重新听写
                <ArrowRight />
              </button>
            </div>
          </section>
        ))
      ) : (
        <Blank icon={NotebookPen} title={q ? '没有匹配的错题' : '暂无错题'}>
          <p>听写中答错的句子会自动收集到这里。</p>
        </Blank>
      )}
      {del && (
        <Modal title="移除生词" close={() => remove(undefined)}>
          <p className="notice">从生词本移除 {del.word}？</p>
          <div className="actions">
            <button className="danger" onClick={() => change(del.word, -1)}>
              移除
            </button>
          </div>
        </Modal>
      )}
    </main>
  )
}
export function durationText(n: number) {
  return n >= 3600
    ? Math.floor(n / 3600) + ' 小时 ' + Math.floor((n / 60) % 60) + ' 分钟'
    : n >= 60
      ? Math.floor(n / 60) + ' 分 ' + Math.floor(n % 60) + ' 秒'
      : Math.floor(n) + ' 秒'
}
export function Statistics({ stats: s }: { stats: Stats }) {
  const days = Array.from({ length: 14 }, (_, i) => {
    const date = new Date()
    date.setDate(date.getDate() + i - 13)
    const day = dayKey(date)
    return s.days.find(d => d.day === day) ?? { day, seconds: 0, accuracy: null }
  })
  const max = Math.max(1, ...days.map(d => d.seconds))
  const [acc, toggle] = useState(false)
  const metrics = [
    ['今日听力', durationText(days[13].seconds)],
    ['累计学习', durationText(s.days.reduce((n, d) => n + d.seconds, 0))],
    ['连续学习', s.streak + ' 天'],
    ['听写正确率', s.accuracy === null ? '—' : s.accuracy + '%'],
    ['完成资料', s.completed + ' 份'],
    ['练习句子', s.practiced + ' 句'],
    ['生词本', s.words + ' 词'],
    ['学习天数', s.days.length + ' 天'],
  ]
  return (
    <main className="page scroll">
      <div className="pageHeading row">
        <h1>学习统计</h1>
      </div>
      <div className="metrics">
        {metrics.map(([title, num]) => (
          <div key={title}>
            <small>{title}</small>
            <strong>{num}</strong>
          </div>
        ))}
      </div>
      <div className="row toolbar">
        <h2>近 14 天</h2>
        <span className="spacer" />
        <button className={!acc ? 'active' : ''} onClick={() => toggle(false)}>
          听力时长
        </button>
        <button className={acc ? 'active' : ''} onClick={() => toggle(true)}>
          听写正确率
        </button>
      </div>
      <div className="bars">
        {days.map(d => (
          <div key={d.day} title={d.day + '　' + (acc ? (d.accuracy ?? '—') + '%' : durationText(d.seconds))}>
            <small>
              {acc ? (d.accuracy === null ? '' : d.accuracy + '%') : d.seconds ? format(d.seconds) : ''}
            </small>
            <i style={{ height: (acc ? d.accuracy || 0 : (d.seconds / max) * 100) * 0.75 + '%' }} />
            <small>{d.day.slice(5).replace('-', '/')}</small>
          </div>
        ))}
      </div>
      <h2>高频听写错词</h2>
      <div className="errors">
        {s.high.length ? (
          s.high.map(([w, n]) => (
            <span key={w}>
              {w} <b>{n}</b>
            </span>
          ))
        ) : (
          <p className="sub">完成听写后，这里将汇总出现错误的单词。</p>
        )}
      </div>
    </main>
  )
}
