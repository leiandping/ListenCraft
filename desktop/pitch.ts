import { spawn } from 'node:child_process'

// FFmpeg supplies 4 kHz band-limited mono PCM. Sample voiced periods every 32 ms.
const hop = 128
const frame = 192
const lags = new Float64Array(58)
function fundamental(x: Int16Array, start: number) {
  let energy = 0
  for (let j = 0; j < hop; j++) energy += x[start + j] ** 2
  if (energy < hop * 50 ** 2) return 0
  let other = energy
  for (let k = 1; k < lags.length; k++) {
    other += x[start + k + hop - 1] ** 2 - x[start + k - 1] ** 2
    if (k < 9) continue
    let sum = 0
    for (let j = start; j < start + hop; j++) sum += x[j] * x[j + k]
    lags[k] = sum / Math.sqrt(energy * other)
  }
  let best = 0,
    score = 0.62
  for (let k = 10; k < lags.length - 1; k++) {
    if (lags[k] < lags[k - 1] || lags[k] < lags[k + 1]) continue
    // Among comparable peaks, prefer the fundamental period to a multiple.
    const value = lags[k] - k * 0.002
    if (value > score) {
      score = value
      best = k
    }
  }
  return best ? Math.round(4000 / best) : 0
}

export async function extractPitch(ff: string, path: string) {
  const child = spawn(
    ff,
    [
      '-nostdin',
      '-v',
      'error',
      '-i',
      path,
      '-map',
      '0:a:0',
      '-ac',
      '1',
      '-af',
      'highpass=f=72,lowpass=f=1050',
      '-ar',
      '4000',
      '-f',
      's16le',
      'pipe:1',
    ],
    { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] }
  )
  const done = new Promise<number | null>((resolve, reject) => {
    child.on('error', reject)
    child.on('close', resolve)
  })
  const series: number[] = []
  const read = async () => {
    let tail: Buffer = Buffer.alloc(0)
    for await (const chunk of child.stdout) {
      const pcm = Buffer.concat([tail, chunk])
      const x = new Int16Array(pcm.buffer, pcm.byteOffset, Math.floor(pcm.byteLength / 2))
      let i = 0
      for (; i + frame <= x.length; i += hop) series.push(fundamental(x, i))
      tail = pcm.subarray(i * 2)
    }
  }
  const [code] = await Promise.all([done, read()])
  if (code !== 0 || !series.length) throw Error('无法读取六级音轨')
  return Uint16Array.from(series)
}
