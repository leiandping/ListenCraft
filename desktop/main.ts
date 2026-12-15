import { app, BrowserWindow, dialog, ipcMain, protocol, screen, session, shell } from 'electron'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { mkdir, rm, writeFile, stat } from 'node:fs/promises'
import { createReadStream, existsSync } from 'node:fs'
import { Readable } from 'node:stream'
import { Store } from './store'
import { Media, mediaExt, subtitleExt, errText } from './media'
import { Tutor } from './ai'
import { VoiceTracks } from './voices'
import { exportSubs } from '../shared/subtitles'
import type { Cue, Prefs, Score, Summary, Word } from '../shared/types'

app.setName('ListenCraft')
app.setAppUserModelId('com.listencraft.desktop')
if (!app.isPackaged && process.env.LISTENCRAFT_HOME) app.setPath('userData', process.env.LISTENCRAFT_HOME)
const home = app.getPath('userData')
const assets = join(app.isPackaged ? process.resourcesPath : app.getAppPath(), 'resources')
const html = join(__dirname, 'index.html')
let win: BrowserWindow
protocol.registerSchemesAsPrivileged([
  { scheme: 'lesson', privileges: { standard: true, secure: true, stream: true, supportFetchAPI: true } },
])
function services(db: Store, ai: Tutor, media: Media) {
  const voices = new VoiceTracks(media)
  return {
    voices: (id: string) => voices.get(id),
    init: () => ({
      prefs: ai.prefs,
      library: db.library(),
      gpu: media.gpu(),
      last: db.get('last'),
      models: (['tiny.en', 'base.en', 'small.en', 'medium.en'] as const).filter(m =>
        existsSync(media.locate(m))
      ),
    }),
    library: () => db.library(),
    load: (id: string) => {
      const data = db.load(id)
      db.set('last', id)
      return data
    },
    save: (patch: Partial<Prefs>, secret?: string) => ai.save(patch, secret),
    test: async () => {
      await ai.request([{ role: 'user', content: 'Reply OK.' }])
      return true
    },
    dataDir: async () => {
      const problem = await shell.openPath(home)
      if (problem) throw Error(problem)
    },
    choose: async (subtitlesOnly: boolean) => {
      const files = await dialog.showOpenDialog(win, {
        title: subtitlesOnly ? '选择配套字幕' : '导入音视频及配套字幕',
        properties: subtitlesOnly ? ['openFile'] : ['openFile', 'multiSelections'],
        filters: [
          {
            name: subtitlesOnly ? '字幕' : '听力资料',
            extensions: subtitlesOnly ? subtitleExt : [...mediaExt, ...subtitleExt],
          },
        ],
      })
      return files.filePaths
    },
    importFiles: (files: string[], folder: string, target: string) => media.import(files, folder, target),
    change: (id: string, patch: Partial<Pick<Summary, 'title' | 'favorite' | 'folder' | 'completed'>>) =>
      db.update(id, patch),
    remove: async (id: string) => {
      if (media.jobs.has(id)) throw Error('请先取消处理中的任务')
      if (!db.exists(id)) return
      db.run('DELETE FROM lessons WHERE id=?', id)
      if (id !== 'intro') await rm(media.path(id), { force: true })
    },
    folder: (before: string, after: string) => db.folder(before, after),
    listen: (id: string, pos: number | null, elapsed: number, cue: string, done: boolean) =>
      db.listen(id, pos, elapsed, cue, done),
    edit: (id: string, cues: Cue[]) => {
      if (media.jobs.has(id)) throw Error('请等待转写完成或先取消任务')
      return db.saveCues(id, cues, '手动编辑')
    },
    export: async (id: string, srt: boolean) => {
      const { title, cues } = db.load(id),
        ext = srt ? 'srt' : 'txt'
      const save = await dialog.showSaveDialog(win, {
        defaultPath: title.replace(/[<>:"/\\|?*]/g, '_') + '.' + ext,
        filters: [{ name: ext.toUpperCase(), extensions: [ext] }],
      })
      if (save.canceled || !save.filePath) return false
      await writeFile(save.filePath, exportSubs(cues, srt), 'utf8')
      return true
    },
    recognize: (id: string) => media.transcribe(id),
    cancel: (id: string) => media.jobs.get(id)?.abort(),
    note: (id: string, c: Cue) => ai.note(id, c),
    analyze: (id: string, c: Cue) => ai.analyze(id, c),
    lookup: (word: string) => db.lookup(word),
    words: () => db.entries(),
    addWord: (word: Word, id: string, c: Cue) => db.addWord(word, id, c),
    reviseWord: (word: string, level: number) => {
      if (level < 0) db.run('DELETE FROM words WHERE word=?', word)
      else db.run('UPDATE words SET level=? WHERE word=?', level, word)
    },
    submit: (id: string, c: Cue, input: string, score: Score, mode: string) =>
      db.attempt(id, c, input, score, mode),
    mistakes: () => db.mistakes(),
    stats: () => db.stats(),
    control: (op: 'min' | 'max' | 'close' | 'fullscreen') => {
      if (op === 'min') win.minimize()
      if (op === 'max') win.isMaximized() ? win.unmaximize() : win.maximize()
      if (op === 'fullscreen') win.setFullScreen(!win.isFullScreen())
      if (op === 'close') win.close()
    },
  }
}
export type Commands = ReturnType<typeof services>
async function start() {
  for (const dir of ['media', 'temp', 'models']) await mkdir(join(home, dir), { recursive: true })
  const db = new Store(home, assets)
  const ai = new Tutor(db)
  const media = new Media(
    db,
    () => ai.prefs,
    task => {
      if (!win.isDestroyed()) win.webContents.send('task', task)
    }
  )
  const api = services(db, ai, media)
  ipcMain.handle('invoke', async (event, op: keyof Commands, args: unknown[]) => {
    if (
      event.sender !== win.webContents ||
      event.senderFrame?.url !== pathToFileURL(html).href ||
      !Object.hasOwn(api, op)
    )
      throw Error('无效的请求')
    try {
      return { value: await (api[op] as Function)(...args) }
    } catch (e) {
      return { error: errText(e) }
    }
  })
  protocol.handle('lesson', async req => {
    const url = new URL(req.url)
    if (url.host !== 'audio' || !db.exists(url.pathname.slice(1))) return new Response(null, { status: 404 })
    // Chromium needs explicit byte ranges to seek in FLAC over a custom protocol.
    const file = media.path(url.pathname.slice(1))
    const info = await stat(file).catch(() => null)
    if (!info) return new Response(null, { status: 404 })
    const size = info.size,
      range = req.headers.get('Range')?.match(/^bytes=(\d*)-(\d*)$/i)
    const start = range && !range[1] ? Math.max(0, size - Number(range[2])) : Number(range?.[1] || 0)
    const end = range?.[1] && range[2] ? Math.min(size - 1, Number(range[2])) : size - 1
    if (start > end || !size)
      return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + size } })
    const headers = new Headers({
      'Accept-Ranges': 'bytes',
      'Content-Type': 'audio/flac',
      'Content-Length': String(end - start + 1),
    })
    if (range) headers.set('Content-Range', `bytes ${start}-${end}/${size}`)
    const body =
      req.method === 'HEAD' ? null : (Readable.toWeb(createReadStream(file, { start, end })) as ReadableStream)
    return new Response(body, { headers, status: range ? 206 : 200 })
  })
  session.defaultSession.setPermissionRequestHandler((contents, permission, respond, details) => {
    respond(
      contents === win.webContents &&
        permission === 'media' &&
        'mediaTypes' in details &&
        details.mediaTypes?.includes('audio') === true &&
        !details.mediaTypes.includes('video')
    )
  })
  session.defaultSession.setPermissionCheckHandler(
    (contents, permission) => contents === win.webContents && permission === 'media'
  )
  const work = screen.getPrimaryDisplay().workAreaSize
  win = new BrowserWindow({
    width: Math.min(1420, work.width),
    height: Math.min(906, work.height),
    minWidth: Math.min(960, work.width),
    minHeight: Math.min(640, work.height),
    frame: false,
    show: false,
    backgroundColor: ai.prefs.dark ? '#171921' : '#ffffff',
    icon: join(assets, 'icon.ico'),
    title: 'ListenCraft',
    webPreferences: {
      preload: join(__dirname, 'preload.cjs'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      backgroundThrottling: false,
    },
  })
  win.setMenu(null)
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', e => e.preventDefault())
  win.on('ready-to-show', () => {
    if (work.width < 1150 || work.height < 800) win.maximize()
    win.show()
  })
  win.on('closed', () => {
    for (const c of media.jobs.values()) c.abort()
  })
  await win.loadFile(html)
}
if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance', () => {
    if (win) {
      if (win.isMinimized()) win.restore()
      win.focus()
    }
  })
  app
    .whenReady()
    .then(start)
    .catch(e => {
      dialog.showErrorBox('ListenCraft 启动失败', errText(e))
      app.quit()
    })
  app.on('window-all-closed', () => app.quit())
}
