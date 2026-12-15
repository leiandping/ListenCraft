import { build } from 'esbuild'
import { mkdir, copyFile, writeFile, readFile } from 'node:fs/promises'
await mkdir('dist', { recursive: true })
const common = { bundle: true, logLevel: 'info', charset: 'utf8', legalComments: 'linked' }
await Promise.all([
  ...['main', 'preload', 'voiceWorker'].map(file =>
    build({
      ...common,
      entryPoints: ['desktop/' + file + '.ts'],
      outfile: 'dist/' + file + '.cjs',
      platform: 'node',
      external: ['electron'],
      target: 'node24',
    })
  ),
  build({
    ...common,
    entryPoints: ['src/main.tsx'],
    outfile: 'dist/app.js',
    minify: true,
    target: 'chrome142',
    jsx: 'automatic',
    define: { 'process.env.NODE_ENV': '"production"' },
  }),
  copyFile('src/index.html', 'dist/index.html'),
])
const { name, productName, version } = JSON.parse(await readFile('package.json', 'utf8'))
await writeFile('dist/package.json', JSON.stringify({ name, productName, version, main: 'main.cjs' }))
