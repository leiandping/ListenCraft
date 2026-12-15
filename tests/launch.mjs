import { _electron as electron } from 'playwright-core'
import { mkdirSync, mkdtempSync } from 'node:fs'
import { resolve } from 'node:path'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
mkdirSync('.tools', { recursive: true })
export async function launch(home = mkdtempSync(resolve('.tools', 'run-'))) {
  const packaged = process.env.LC_EXE
  const exe = packaged ? resolve(packaged) : require('electron')
  const app = await electron.launch({
    executablePath: exe,
    args: [
      ...(packaged ? [] : ['.']),
      '--user-data-dir=' + home,
      '--use-fake-device-for-media-stream',
      '--use-file-for-fake-audio-capture=' + resolve('.tools', 'check.wav'),
    ],
    env: { ...process.env, LISTENCRAFT_HOME: home },
    timeout: 30000,
  })
  app.process().stderr.on('data', d => {
    if (/error|exception/i.test(d.toString())) console.log(d.toString().slice(0, 400))
  })
  const page = await app.firstWindow({ timeout: 14000 })
  // Playwright normally overrides the actual OS motion preference with "no-preference".
  await page.emulateMedia({ reducedMotion: null })
  page.setDefaultTimeout(6300)
  page.on('pageerror', e => console.error('UI ERROR', e))
  page.on('console', e => {
    if (e.type() === 'error') console.error('BROWSER', e.text())
  })
  const size = async (w, h) =>
    app.evaluate(({ BrowserWindow }, wh) => BrowserWindow.getAllWindows()[0].setSize(...wh), [w, h])
  const shot = async name => {
    await page.waitForTimeout(350)
    await page.screenshot({ path: '.tools/' + name + '.png' })
  }
  return { app, page, shot, size, home }
}
