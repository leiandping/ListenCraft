import { DatabaseSync, type SQLInputValue } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type {
  Analysis,
  Cue,
  Entry,
  Lesson,
  Library,
  Mistake,
  Score,
  Stats,
  Summary,
  Word,
} from '../shared/types'
import { dayKey, norm } from '../shared/training'
import { validate } from '../shared/subtitles'
import { isCet6, withSpeaker } from '../shared/dialogue'

const fields = 'id,title,folder,favorite,duration,position,completed,source,updated,count,format'
export class Store {
  db: DatabaseSync
  dict: DatabaseSync
  intro: { cues: Cue[]; peaks: number[]; duration: number }
  constructor(
    public home: string,
    public assets: string
  ) {
    this.dict = new DatabaseSync(join(assets, 'dictionary.sqlite'), { readOnly: true })
    this.db = new DatabaseSync(join(home, 'listen.sqlite'))
    this.db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=4000;
    CREATE TABLE IF NOT EXISTS config (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS folders (name TEXT PRIMARY KEY);
    CREATE TABLE IF NOT EXISTS lessons (
      id TEXT PRIMARY KEY,title TEXT NOT NULL,folder TEXT NOT NULL,favorite INTEGER DEFAULT 0,duration REAL NOT NULL,
      position REAL DEFAULT 0, completed INTEGER DEFAULT 0,source TEXT,updated INTEGER,count INTEGER,format TEXT,cues TEXT,peaks TEXT);
    CREATE TABLE IF NOT EXISTS daily (day TEXT PRIMARY KEY,seconds REAL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS voice_tracks (lesson TEXT PRIMARY KEY REFERENCES lessons(id) ON DELETE CASCADE,pitch BLOB NOT NULL);
    CREATE TABLE IF NOT EXISTS practiced (lesson TEXT,cue TEXT,PRIMARY KEY(lesson,cue));
    CREATE TABLE IF NOT EXISTS attempts (
      id INTEGER PRIMARY KEY, lesson TEXT REFERENCES lessons(id) ON DELETE CASCADE,cue TEXT,text TEXT,answer TEXT,wrong TEXT,accuracy INTEGER,
      start REAL,end REAL,at INTEGER,day TEXT,mode TEXT);
    CREATE INDEX IF NOT EXISTS review ON attempts(lesson,cue,text);
    CREATE TABLE IF NOT EXISTS words (word TEXT PRIMARY KEY,ipa TEXT,pos TEXT,meaning TEXT,text TEXT,lesson TEXT,title TEXT,cue TEXT,added INTEGER,level INTEGER);
    CREATE TABLE IF NOT EXISTS analysis (key TEXT PRIMARY KEY, data TEXT);
    CREATE TABLE IF NOT EXISTS notes (lesson TEXT REFERENCES lessons(id) ON DELETE CASCADE,cue TEXT,text TEXT,key TEXT REFERENCES analysis(key),PRIMARY KEY(lesson,cue));
    `)
    this.intro = JSON.parse(readFileSync(join(assets, 'lesson.json'), 'utf8'))
    if (!this.get('initialized')) {
      this.transaction(() => {
        this.run("INSERT OR IGNORE INTO folders VALUES ('日常英语'),('大学英语四级'),('大学英语六级')")
        this.create('intro', 'A Different Way to Work', '日常英语', this.intro, '随课字幕', 'FLAC')
        this.set('initialized', '1')
      })
    }
  }
  run(sql: string, ...args: SQLInputValue[]) {
    return this.db.prepare(sql).run(...args)
  }
  one<T>(sql: string, ...args: SQLInputValue[]) {
    return this.db.prepare(sql).get(...args) as T | undefined
  }
  all<T>(sql: string, ...args: SQLInputValue[]) {
    return this.db.prepare(sql).all(...args) as T[]
  }
  transaction(fn: () => void) {
    this.db.exec('BEGIN')
    try {
      fn()
      this.db.exec('COMMIT')
    } catch (e) {
      this.db.exec('ROLLBACK')
      throw e
    }
  }
  get(key: string) {
    return this.one<{ value: string }>('SELECT value FROM config WHERE key=?', key)?.value
  }
  set(key: string, value: string) {
    this.run('INSERT OR REPLACE INTO config VALUES (?,?)', key, value)
  }
  create(
    id: string,
    title: string,
    folder: string,
    data: Pick<Lesson, 'duration' | 'cues' | 'peaks'>,
    source: string,
    format: string
  ) {
    this.run(
      'INSERT INTO lessons (id,title,folder,duration,cues,peaks,count,source,updated,format) VALUES(?,?,?,?,?,?,?,?,?,?)',
      id,
      title,
      folder,
      data.duration,
      JSON.stringify(data.cues),
      JSON.stringify(data.peaks),
      data.cues.length,
      source,
      Date.now(),
      format
    )
  }
  library(): Library {
    return {
      items: this.all<Summary>(`SELECT ${fields} FROM lessons ORDER BY updated DESC`),
      folders: this.all<{ name: string }>('SELECT name FROM folders ORDER BY rowid').map(r => r.name),
    }
  }
  exists(id: string) {
    return !!this.one('SELECT 1 FROM lessons WHERE id=?', id)
  }
  load(id: string): Lesson {
    const row = this.one<Summary & { cues: string; peaks: string }>('SELECT * FROM lessons WHERE id=?', id)
    if (!row) throw Error('未找到这份资料')
    const cues: Cue[] = JSON.parse(row.cues)
    return { ...row, cues: isCet6(row) ? cues.map(withSpeaker) : cues, peaks: JSON.parse(row.peaks) }
  }
  saveCues(id: string, input: Cue[], source: string) {
    const cues = validate(input, this.load(id).duration)
    this.run(
      'UPDATE lessons SET cues=?,count=?,source=?,updated=? WHERE id=?',
      JSON.stringify(cues),
      cues.length,
      source,
      Date.now(),
      id
    )
    return this.load(id)
  }
  update(id: string, patch: Partial<Pick<Summary, 'title' | 'folder' | 'favorite' | 'completed'>>) {
    const row = this.load(id)
    const title = (patch.title ?? row.title).trim()
    if (!title) throw Error('资料名称不能为空')
    this.run(
      'UPDATE lessons SET title=?,folder=?,favorite=?,completed=? WHERE id=?',
      title,
      patch.folder ?? row.folder,
      patch.favorite ?? row.favorite,
      patch.completed ?? row.completed,
      id
    )
  }
  folder(before: string, after: string) {
    const name = after.trim()
    if (name && this.one('SELECT 1 FROM folders WHERE name=?', name)) throw Error('该文件夹已存在')
    this.transaction(() => {
      if (name) this.run('INSERT INTO folders VALUES (?)', name)
      if (before) {
        this.run('UPDATE lessons SET folder=? WHERE folder=?', name, before)
        this.run('DELETE FROM folders WHERE name=?', before)
      }
    })
  }
  listen(id: string, pos: number | null, seconds: number, cue: string, done: boolean) {
    if (!Number.isFinite(seconds) || !this.exists(id)) return
    // Reviewing a saved clip must not move the main lesson or complete it.
    if (pos !== null && Number.isFinite(pos))
      this.run(
        'UPDATE lessons SET position=MIN(duration,MAX(0,?)),updated=?,completed=MAX(completed,?) WHERE id=?',
        pos,
        Date.now(),
        Number(done),
        id
      )
    if (seconds > 0) {
      this.run(
        'INSERT INTO daily VALUES (?,?) ON CONFLICT(day) DO UPDATE SET seconds=seconds+excluded.seconds',
        dayKey(),
        seconds
      )
      if (cue) this.run('INSERT OR IGNORE INTO practiced VALUES (?,?)', id, cue)
    }
  }
  attempt(id: string, c: Cue, answer: string, score: Score, mode: string) {
    this.transaction(() => {
      this.run(
        'INSERT INTO attempts (lesson,cue,text,answer,wrong,accuracy,start,end,at,day,mode) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
        id,
        c.id,
        c.text,
        answer,
        JSON.stringify(score.wrong),
        score.accuracy,
        c.start,
        c.end,
        Date.now(),
        dayKey(),
        mode
      )
      this.run('INSERT OR IGNORE INTO practiced VALUES (?,?)', id, c.id)
      this.run('INSERT OR IGNORE INTO daily VALUES (?,0)', dayKey())
    })
  }
  mistakes(): Mistake[] {
    // Keep the last failed answer and its original clip bounds, including after a subtitle edit.
    return this.all<Omit<Mistake, 'wrong'> & { wrong: string }>(
      `WITH history AS
      (SELECT max(CASE WHEN accuracy<100 THEN id END) AS lastId,sum(accuracy<100) AS errors,round(avg(accuracy)) AS avgScore
      FROM attempts WHERE mode='听写' GROUP BY lesson,cue,text)
      SELECT lesson,title,cue,text,answer,wrong,errors,avgScore AS accuracy,start,end,at FROM history
      JOIN attempts a ON lastId=a.id JOIN lessons l ON lesson=l.id ORDER BY at DESC`
    ).map(m => ({ ...m, wrong: JSON.parse(m.wrong) }))
  }
  errors(id: string, c: Cue) {
    const rows = this.all<{ wrong: string }>(
      "SELECT wrong FROM attempts WHERE lesson=? AND cue=? AND text=? AND mode='听写' AND accuracy<100 ORDER BY id DESC LIMIT 5",
      id,
      c.id,
      c.text
    )
    return Array.from(new Set(rows.flatMap(r => JSON.parse(r.wrong) as string[]))).sort()
  }
  cached(key: string): Analysis | undefined {
    const data = this.one<{ data: string }>('SELECT data FROM analysis WHERE key=?', key)
    if (data) return JSON.parse(data.data)
  }
  saveNote(id: string, c: Cue, key: string, result: Analysis) {
    this.run('INSERT OR IGNORE INTO analysis VALUES (?,?)', key, JSON.stringify(result))
    const current = this.load(id)
    const line = current.cues.find(x => x.id === c.id && x.text === c.text)
    if (!line) return
    this.run('INSERT OR REPLACE INTO notes VALUES (?,?,?,?)', id, c.id, c.text, key)
    if (!line.zh) {
      line.zh = result.natural
      this.run('UPDATE lessons SET cues=? WHERE id=?', JSON.stringify(current.cues), id)
    }
  }
  lookup(query: string): Word | undefined {
    const w = norm(query.trim())
    const forms = [
      w,
      w.replace(/'s$/, ''),
      w.replace(/ies$/, 'y'),
      w.replace(/(s|d)$/, ''),
      w.replace(/(es|ed|ing)$/, ''),
      w.replace(/ing$/, 'e'),
      w.replace(/(.)\1(ing|ed)$/, '$1'),
    ]
    for (const form of new Set(forms)) {
      const row = this.dict.prepare('SELECT * FROM dictionary WHERE word=?').get(form) as Word | undefined
      if (row) return row
    }
  }
  entries() {
    return this.all<Entry>('SELECT * FROM words ORDER BY added DESC')
  }
  addWord(w: Word, id: string, c: Cue) {
    const title = this.load(id).title
    if (!w.word.trim()) throw Error('请输入单词')
    this.run(
      'INSERT INTO words VALUES (?,?,?,?,?,?,?,?,?,0) ON CONFLICT(word) DO UPDATE SET ipa=excluded.ipa,pos=excluded.pos,meaning=excluded.meaning',
      norm(w.word.trim()),
      w.ipa,
      w.pos,
      w.meaning,
      c.text,
      id,
      title,
      c.id,
      Date.now()
    )
  }
  stats(): Stats {
    const days = this.all<Stats['days'][0]>(`SELECT day,seconds,accuracy FROM daily LEFT JOIN
      (SELECT day,round(avg(accuracy)) accuracy FROM attempts WHERE mode='听写' GROUP BY day) USING(day) ORDER BY day`)
    const active = new Set(days.map(d => d.day))
    let streak = 0
    const date = new Date()
    if (!active.has(dayKey(date))) date.setDate(date.getDate() - 1)
    while (active.has(dayKey(date))) {
      streak++
      date.setDate(date.getDate() - 1)
    }
    const high = this.all<{ word: string; num: number }>(
      `SELECT value word,count(*) num FROM attempts,json_each(wrong) WHERE mode='听写' GROUP BY value ORDER BY num DESC LIMIT 30`
    ).map(r => [r.word, r.num] as [string, number])
    const totals = this.one<Pick<Stats, 'completed' | 'practiced' | 'words' | 'accuracy'>>(`SELECT
      (SELECT count(*) FROM lessons WHERE completed=1) completed,
      (SELECT count(*) FROM practiced) practiced,(SELECT count(*) FROM words) words,
      (SELECT round(avg(accuracy)) FROM attempts WHERE mode='听写') accuracy`)!
    return { ...totals, days, high, streak }
  }
}
