import { Worker } from 'node:worker_threads'
import { join } from 'node:path'
import { isCet6 } from '../shared/dialogue'
import type { Media } from './media'

// Cache the time series separately from the cues. A timestamp correction can
// be re-evaluated without decoding the recording again or replacing any edits.
export class VoiceTracks {
  private pending = new Map<string, Promise<Uint16Array>>()
  constructor(private media: Media) {}
  async get(id: string) {
    const { db, ff } = this.media
    if (!isCet6(db.load(id))) throw Error('对话稿仅用于六级听力')
    const cached = db.one<{ pitch: Uint8Array }>('SELECT pitch FROM voice_tracks WHERE lesson=?', id)
    if (cached) return new Uint16Array(Uint8Array.from(cached.pitch).buffer)
    const existing = this.pending.get(id)
    if (existing) return existing
    const task = new Promise<Uint16Array>((resolve, reject) => {
      const worker = new Worker(join(__dirname, 'voiceWorker.cjs'), {
        workerData: { ff, path: this.media.path(id) },
      })
      worker.once('message', resolve)
      worker.once('error', reject)
      worker.once('exit', () => reject(Error('声线分析意外中断')))
    })
      .then(track => {
        if (db.exists(id))
          db.run('INSERT OR REPLACE INTO voice_tracks VALUES (?,?)', id, Buffer.from(track.buffer))
        return track
      })
      .finally(() => this.pending.delete(id))
    this.pending.set(id, task)
    return task
  }
}
