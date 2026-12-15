import './icon.mjs'
import { createPackage } from '@electron/asar'
import { resolve, join, basename } from 'node:path'
import { mkdir, readFile, writeFile, copyFile, cp, access } from 'node:fs/promises'
import { existsSync, createReadStream } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import * as PE from 'pe-library'
import * as Edit from 'resedit'

if (process.platform !== 'win32' || process.arch !== 'x64') throw Error('Please build on Windows x64')
const { version } = JSON.parse(await readFile('package.json', 'utf8'))
const runtime = resolve('node_modules/electron/dist')
const name = `ListenCraft-${version}-win-x64`
const root = resolve('release', name)
const res = join(root, 'resources')
const assets = join(res, 'resources')
const winExe = join(root, 'ListenCraft.exe')
for (const file of [
  'lesson.json',
  'lesson.flac',
  'ffmpeg.exe',
  'dictionary.sqlite',
  'engine/whisper-cli.exe',
  'engine-cuda/whisper-cli.exe',
  'models/ggml-tiny.en.bin',
]) {
  await access('resources/' + file).catch(() => {
    throw Error('Missing ' + file + ' — run npm run prepare:assets')
  })
}
if (!existsSync(join(runtime, 'electron.exe')))
  execFileSync(process.execPath, ['node_modules/electron/install.js'], { stdio: 'inherit' })
await mkdir(assets, { recursive: true })
await cp(runtime, root, {
  recursive: true,
  filter: path => !['electron.exe', 'default_app.asar'].includes(basename(path)),
})
await cp('resources', assets, { recursive: true })
await createPackage('dist', join(res, 'app.asar'))
for (const pkg of ['react', 'react-dom', 'lucide-react', 'scheduler']) {
  await copyFile('node_modules/' + pkg + '/LICENSE', join(assets, 'licenses', pkg + '.txt'))
}
if (existsSync('README.md')) await copyFile('README.md', join(root, 'README.md'))
if (existsSync('使用说明.txt')) await copyFile('使用说明.txt', join(root, '使用说明.txt'))
function makeExe() {
  const exe = PE.NtExecutable.from(exeFile, { ignoreCert: true })
  const resources = PE.NtExecutableResource.from(exe)
  const icon = Edit.Data.IconFile.from(icoFile)
  const groups = Edit.Resource.IconGroupEntry.fromEntries(resources.entries)
  for (const group of groups) {
    Edit.Resource.IconGroupEntry.replaceIconsForResource(
      resources.entries,
      group.id,
      group.lang,
      icon.icons.map(x => x.data)
    )
  }
  const vi = Edit.Resource.VersionInfo.fromEntries(resources.entries)[0]
  const vals = version.split('.').map(Number)
  vi.setFileVersion(...vals, 0, 1033)
  vi.setProductVersion(...vals, 0, 1033)
  vi.setStringValues(
    { lang: 1033, codepage: 1200 },
    {
      FileDescription: 'ListenCraft',
      ProductName: 'ListenCraft',
      OriginalFilename: 'ListenCraft.exe',
      InternalName: 'ListenCraft',
      CompanyName: 'ListenCraft',
      LegalCopyright: 'ListenCraft',
    }
  )
  vi.outputToResourceEntries(resources.entries)
  resources.outputResource(exe)
  return Buffer.from(exe.generate())
}
const icoFile = await readFile('resources/icon.ico'),
  exeFile = await readFile(join(runtime, 'electron.exe'))
await writeFile(winExe, makeExe())
console.log('Created ' + winExe)
if (!process.argv.includes('--dir')) {
  const zip = name + '-portable.zip'
  const tool = resolve('node_modules/7zip-bin/win/x64/7za.exe')
  execFileSync(tool, ['a', '-tzip', '-mcu=on', '-mx=5', '-mmt=4', '-sccUTF-8', zip, name], {
    cwd: resolve('release'),
    stdio: 'inherit',
    windowsHide: true,
  })
  execFileSync(tool, ['t', zip], { cwd: resolve('release'), stdio: 'inherit', windowsHide: true })
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(join('release', zip))) hash.update(chunk)
  await writeFile(join('release', zip + '.sha256'), hash.digest('hex') + '  ' + zip + '\n')
}
