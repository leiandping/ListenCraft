import { spawn } from 'node:child_process'
import { randomUUID, createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { readFile, rm, open, rename, mkdir, stat } from 'node:fs/promises'
import { join, parse, extname, basename, delimiter } from 'node:path'
import { availableParallelism } from 'node:os'
import { net } from 'electron'
import type { Cue, Task, Model, Prefs } from '../shared/types'
import { models } from '../shared/types'
import { parseSubs, recognized } from '../shared/subtitles'
import { isCet6 } from '../shared/dialogue'
import type { Store } from './store'

export const mediaExt = [
  'mp3',
  'm4a',
  'wav',
  'flac',
  'aac',
  'ogg',
  'opus',
  'wma',
  'mp4',
  'mov',
  'mkv',
  'webm',
  'm4v',
  'avi',
]
export const subtitleExt = ['txt', 'srt', 'vtt', 'lrc']
const ext = (file: string) => extname(file).slice(1).toLowerCase()
const modelHashes: Record<Model, string> = {
  'tiny.en': '921e4cf8686fdd993dcd081a5da5b6c365bfde1162e72b08d75ac75289920b1f',
  'base.en': 'a03779c86df3323075f5e796cb2ce5029f00ec8869eee3fdfb897afe36c6d002',
  'small.en': 'c6138d6d58ecc8322097e0f987c32f1be8bb0a18532a3f88f734d1bbf9c41e5d',
  'medium.en': 'cc37e93478338ec7700281a7ac30a10128929eb8f427dda2e865faa8f6da4356',
}
export const errText = (e: unknown) => (e instanceof Error ? e.message : String(e))
function run(
  bin: string,
  args: string[],
  signal: AbortSignal,
  stdout?: (buf: Buffer) => void,
  stderr?: (line: string) => void
) {
  return new Promise<void>((resolve, reject) => {
    signal.throwIfAborted()
    const child = spawn(bin, args, { windowsHide: true, signal, stdio: ['ignore', 'pipe', 'pipe'] })
    let tail = ''
    child.stdout.on('data', buf => stdout?.(buf))
    child.stderr.setEncoding('utf8')
    child.stderr.on('data', s => {
      tail = (tail + s).slice(-900)
      stderr?.(s)
    })
    child.on('error', reject)
    child.on('close', code =>
      code === 0 ? resolve() : reject(Error(`${basename(bin)} 退出 (${code}) ${tail.trim().slice(-320)}`))
    )
  })
}
async function subs(file: string, duration: number, cet6: boolean) {
  if (!subtitleExt.includes(ext(file)) || (await stat(file)).size > 12 * 1024 * 1024)
    throw Error('请选择 12 MB 以内的 TXT / SRT / VTT / LRC 字幕')
  const bytes = await readFile(file)
  let text = bytes.toString('utf8')
  if (bytes[0] === 255 && bytes[1] === 254) text = bytes.toString('utf16le')
  else if (text.includes('\uFFFD')) text = new TextDecoder('gb18030').decode(bytes)
  return parseSubs(text, ext(file), duration, cet6)
}
const source = (file: string) => (ext(file) === 'txt' ? 'TXT · 估算时间' : ext(file).toUpperCase())
const flags = [
  '-nostdin',
  '-loglevel',
  'error',
  '-y',
  '-protocol_whitelist',
  'file,pipe',
  '-format_whitelist',
  'mov,mp4,m4a,3gp,3g2,mj2,mp3,wav,flac,aac,ogg,asf,matroska,webm,avi',
]
export class Media {
  jobs = new Map<string, AbortController>()
  queue: Promise<void> = Promise.resolve()
  ff: string
  constructor(
    public db: Store,
    public prefs: () => Prefs,
    public send: (task: Task) => void
  ) {
    this.ff = join(db.assets, 'ffmpeg.exe')
  }
  path(id: string) {
    if (!/^[0-9a-f-]{36}$/.test(id) && id !== 'intro') throw Error('资料编号无效')
    return id === 'intro' ? join(this.db.assets, 'lesson.flac') : join(this.db.home, 'media', id + '.flac')
  }
  async attach(id: string, file: string) {
    if (this.jobs.has(id)) throw Error('请先取消当前转写')
    const material = this.db.load(id)
    const lines = await subs(file, material.duration, isCet6(material))
    return this.db.saveCues(id, lines, source(file))
  }
  async import(paths: string[], folder: string, target: string) {
    const files = paths.filter(p => mediaExt.includes(ext(p)))
    const captions = paths.filter(p => subtitleExt.includes(ext(p)))
    if (!files.length) {
      if (!target || captions.length !== 1) throw Error('请先选择音频，再导入一份配套字幕')
      return { ids: [(await this.attach(target, captions[0])).id], errors: [] as string[] }
    }
    const ids: string[] = [],
      errors: string[] = []
    const used = new Set<string>()
    for (const path of files) {
      const id = randomUUID(),
        name = parse(path).name,
        output = this.path(id)
      const controller = new AbortController()
      this.jobs.set(id, controller)
      this.send({ id, name, label: '提取音轨与波形' })
      try {
        const caption =
          captions.find(f => parse(f).name.toLowerCase() === name.toLowerCase()) ??
          (captions.length === 1 && files.length === 1 ? captions[0] : undefined)
        const wave: number[] = []
        let total = 0,
          peak = 0
        // Stream a low-rate PCM output in parallel with FLAC encoding. No full audio buffer in JS.
        await run(
          this.ff,
          [
            ...flags,
            '-i',
            path,
            '-map',
            '0:a:0',
            '-ar',
            '44100',
            '-ac',
            '2',
            '-c:a',
            'flac',
            '-sample_fmt',
            's16',
            output,
            '-map',
            '0:a:0',
            '-ar',
            '8000',
            '-ac',
            '1',
            '-f',
            's16le',
            'pipe:1',
          ],
          controller.signal,
          chunk => {
            for (let j = 0; j + 1 < chunk.length; j += 2) {
              peak = Math.max(peak, Math.abs(chunk.readInt16LE(j)))
              if (++total % 320 === 0) {
                wave.push(peak)
                peak = 0
              }
            }
          }
        )
        if (total < 800) throw Error('没有可用音轨')
        if (peak) wave.push(peak)
        const duration = total / 8000,
          n = Math.ceil(wave.length / 2500),
          peaks: number[] = []
        for (let i = 0; i < wave.length; i += n) peaks.push(Math.max(...wave.slice(i, i + n)) / 32768)
        let cues: Cue[] = []
        if (caption) {
          used.add(caption)
          try {
            cues = await subs(caption, duration, isCet6({ title: name, folder }))
          } catch (e) {
            errors.push(basename(caption) + ' · ' + errText(e))
          }
        }
        this.db.create(
          id,
          name,
          folder,
          { peaks, cues, duration },
          caption && cues.length ? source(caption) : '',
          ext(path).toUpperCase()
        )
        ids.push(id)
        this.jobs.delete(id)
        this.send({ id, name, label: '导入完成', done: true })
        if (!caption && this.prefs().autoASR) this.transcribe(id)
      } catch (e) {
        this.jobs.delete(id)
        await rm(output, { force: true }).catch(() => {})
        errors.push(
          name + ' · ' + (controller.signal.aborted ? '已取消' : '无法导入，请检查音轨及格式。' + errText(e))
        )
        this.send({ id, name, label: '导入结束', done: true })
      }
    }
    for (const file of captions) if (!used.has(file)) errors.push(basename(file) + ' 未匹配到同名音频')
    return { ids, errors }
  }
  gpu() {
    const paths = [
      join(this.db.assets, 'engine-cuda'),
      join(process.env.CUDA_PATH || '', 'bin'),
      ...(process.env.PATH || '').split(delimiter),
    ]
    return (
      existsSync(join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'nvcuda.dll')) &&
      paths.some(dir => existsSync(join(dir, 'cublas64_11.dll')) && existsSync(join(dir, 'cublasLt64_11.dll')))
    )
  }
  locate(model: Model) {
    if (!models.includes(model)) throw Error('不支持的模型')
    const file = 'ggml-' + model + '.bin'
    const built = join(this.db.assets, 'models', file)
    return existsSync(built) ? built : join(this.db.home, 'models', file)
  }
  async fetchModel(model: Model, signal: AbortSignal, report: (s: string, n?: number) => void) {
    const file = this.locate(model)
    if (existsSync(file)) return file
    await mkdir(join(this.db.home, 'models'), { recursive: true })
    const temp = file + '.part'
    let problem = ''
    for (const host of ['huggingface.co', 'hf-mirror.com']) {
      signal.throwIfAborted()
      report('正在连接 ' + host)
      const fd = await open(temp, 'w')
      try {
        const abort = AbortSignal.any([signal, AbortSignal.timeout(1800000)])
        const res = await net.fetch(
          'https://' + host + '/ggerganov/whisper.cpp/resolve/main/' + basename(file),
          { signal: abort }
        )
        if (!res.ok || !res.body) throw Error('HTTP ' + res.status)
        const reader = res.body.getReader(),
          total = Number(res.headers.get('content-length'))
        const h = createHash('sha256')
        let received = 0,
          time = 0
        for (;;) {
          const { done, value } = await reader.read()
          if (done) break
          received += value.length
          h.update(value)
          await fd.writeFile(value)
          if (Date.now() - time > 300) {
            report(
              `下载 ${model} · ${(received / 1048576).toFixed(1)} MB`,
              total ? Math.floor((100 * received) / total) : undefined
            )
            time = Date.now()
          }
        }
        if (h.digest('hex') !== modelHashes[model]) throw Error('下载文件校验失败')
        await fd.close()
        await rename(temp, file)
        return file
      } catch (e) {
        problem = errText(e)
      } finally {
        await fd.close()
        await rm(temp, { force: true }).catch(() => {})
      }
    }
    throw Error('模型下载失败，可切回内置 Tiny 模型。' + problem)
  }
  transcribe(id: string) {
    if (this.jobs.has(id)) throw Error('该资料已在处理队列中')
    const lesson = this.db.load(id)
    const { device, model } = this.prefs(),
      name = lesson.title
    const controller = new AbortController(),
      signal = controller.signal
    this.jobs.set(id, controller)
    const report = (label: string, percent?: number) => this.send({ id, name, label, percent })
    report('等待转写')
    this.queue = this.queue.then(async () => {
      const base = join(this.db.home, 'temp', id),
        wav = base + '.wav'
      try {
        signal.throwIfAborted()
        const gpu = device !== 'cpu' && this.gpu()
        if (device === 'gpu' && !gpu)
          throw Error('未找到 NVIDIA 驱动与 CUDA 11 cuBLAS，请在设置中改为自动或 CPU')
        const modelPath = await this.fetchModel(model, signal, report)
        report('准备 16 kHz 音轨')
        await run(
          this.ff,
          [
            '-v',
            'error',
            '-nostdin',
            '-y',
            '-i',
            this.path(id),
            '-ar',
            '16000',
            '-ac',
            '1',
            '-c:a',
            'pcm_s16le',
            wav,
          ],
          signal
        )
        const infer = async (accel: boolean) => {
          const kind = accel ? 'CUDA' : 'CPU'
          report(`加载 ${model} · ${kind}`)
          const bin = join(this.db.assets, accel ? 'engine-cuda' : 'engine', 'whisper-cli.exe')
          await run(
            bin,
            [
              '-m',
              modelPath,
              '-f',
              wav,
              '-l',
              'en',
              '-pp',
              '-ojf',
              '-of',
              base,
              '-ml',
              '120',
              '-sow',
              '-t',
              String(Math.max(1, Math.min(8, availableParallelism() - 1))),
              '-bs',
              '3',
              ...(accel ? [] : ['-ng']),
            ],
            signal,
            undefined,
            s => {
              for (const m of s.matchAll(/progress\s*=\s*(\d+)%/g)) report(`Whisper · ${kind}`, Number(m[1]))
            }
          )
        }
        try {
          await infer(gpu)
        } catch (e) {
          if (!gpu || device !== 'auto' || signal.aborted) throw e
          report('GPU 启动失败，改用 CPU')
          await infer(false)
        }
        const raw = JSON.parse(await readFile(base + '.json', 'utf8'))
        signal.throwIfAborted()
        const cues = recognized(raw.transcription, lesson.duration)
        this.db.saveCues(id, cues, 'Whisper · ' + model)
        this.send({ id, name, label: `转写完成 · ${cues.length} 句`, done: true })
      } catch (e) {
        this.send({
          id,
          name,
          label: signal.aborted ? '已取消转写' : '转写失败 · ' + errText(e),
          done: true,
          error: !signal.aborted,
        })
      } finally {
        this.jobs.delete(id)
        await Promise.allSettled([wav, base + '.json'].map(path => rm(path, { force: true })))
      }
    })
  }
}
