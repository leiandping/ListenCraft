/** Fetch fixed build inputs only when missing. Neither Python nor a package manager is needed to run the app. */
import { mkdirSync, existsSync, createReadStream, renameSync, copyFileSync } from 'node:fs'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import './icon.mjs'

const shell = (cmd, args) => execFileSync(cmd, args, { windowsHide: true, stdio: 'inherit' })
const dirs = ['.tools', 'resources/licenses', 'resources/models', 'resources/engine', 'resources/engine-cuda']
for (const dir of dirs) mkdirSync(dir, { recursive: true })
async function digest(path) {
  const h = createHash('sha256')
  for await (const chunk of createReadStream(path)) h.update(chunk)
  return h.digest('hex')
}
async function download(sources, path, sha) {
  if (existsSync(path) && (!sha || (await digest(path)) === sha)) return
  for (const url of [sources].flat()) {
    try {
      console.log('Downloading ' + url)
      shell('curl.exe', [
        '-fsSL',
        '--retry',
        '2',
        '--connect-timeout',
        '18',
        '--max-time',
        '1200',
        url,
        '-o',
        path + '.partial',
      ])
      if (sha && (await digest(path + '.partial')) !== sha) throw Error('SHA-256 mismatch for ' + path)
      renameSync(path + '.partial', path)
      return
    } catch (e) {
      console.warn(e.message)
    }
  }
  throw Error('Download failed: ' + path)
}
const whisper = 'https://github.com/ggml-org/whisper.cpp/releases/download/v1.8.2/whisper-'
for (const cuda of [false, true]) {
  const dir = 'resources/engine' + (cuda ? '-cuda' : '')
  const archive = cuda ? '.tools/cuda.zip' : '.tools/engine.zip'
  const needed = [
    'whisper-cli.exe',
    'whisper.dll',
    'ggml-base.dll',
    'ggml.dll',
    'ggml-cpu.dll',
    ...(cuda ? ['ggml-cuda.dll', 'cudart64_110.dll'] : []),
  ]
  if (needed.every(file => existsSync(join(dir, file)))) continue
  await download(
    whisper + (cuda ? 'cublas-11.8.0-' : '') + 'bin-x64.zip',
    archive,
    cuda
      ? '7def83d3a7c656f0a6d280dae1ca229719cfe665c2565e88aeff81a16c935d2c'
      : 'b1514ebc099765e39fa37eb780b92a140a94c86bb0b3b3d98226b38825979732'
  )
  shell('tar.exe', ['-xf', archive, '-C', dir, '--strip-components', '1', ...needed.map(f => 'Release/' + f)])
}
await download(
  ['huggingface.co', 'hf-mirror.com'].map(
    host => 'https://' + host + '/ggerganov/whisper.cpp/resolve/main/ggml-tiny.en.bin'
  ),
  'resources/models/ggml-tiny.en.bin',
  '921e4cf8686fdd993dcd081a5da5b6c365bfde1162e72b08d75ac75289920b1f'
)
if (!existsSync('resources/ffmpeg.exe') || !existsSync('resources/licenses/ffmpeg.txt')) {
  const zip = '.tools/ffmpeg-build.zip'
  await download(
    'https://github.com/FFmpeg-Builds/FFmpeg-Builds/releases/download/autobuild-2026-12-12-12-49/ffmpeg-N-129927-g09108af8f4-win64-lgpl.zip',
    zip,
    '707bfc77a5cd7d2cf315b4955fdf39764d6d9cc85e66fdcda7be97b6dff7ece7'
  )
  shell('tar.exe', ['-xf', zip, '-C', 'resources', '--strip-components', '2', '*/bin/ffmpeg.exe'])
  shell('tar.exe', ['-xf', zip, '-C', '.tools', '--strip-components', '1', '*/LICENSE.txt'])
  copyFileSync('.tools/LICENSE.txt', 'resources/licenses/ffmpeg.txt')
}
const dict = 'skywind3000/ECDICT/39cfb9672c0906b63569e0453c2e6abfb9ab182a'
if (!existsSync('resources/dictionary.sqlite')) {
  await download(
    'https://raw.githubusercontent.com/' + dict + '/ecdict.csv',
    '.tools/dict.csv',
    'd1ecbdf9ee2b920afb6f430ca6b6bb9f559588cf0dff86e04bd255f9390843cc'
  )
  shell(process.env.PYTHON || 'python', ['scripts/dictionary.py', '.tools/dict.csv'])
}
for (const [name, repo] of Object.entries({
  'whisper.cpp': 'ggml-org/whisper.cpp/v1.8.2',
  whisper: 'openai/whisper/main',
  ECDICT: dict,
}))
  await download(
    'https://raw.githubusercontent.com/' + repo + '/LICENSE',
    'resources/licenses/' + name + '.txt'
  )
console.log('Assets ready')
