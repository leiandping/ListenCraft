import { launch } from './launch.mjs'
import { mkdtempSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import assert from 'node:assert/strict'
const home = mkdtempSync(resolve('.tools', '本地资料-'))
let context = await launch(home),
  page = context.page
const lc = (name, ...args) => page.evaluate(([n, ...a]) => window.lc.call(n, ...a), [name, ...args])
const click = text => page.getByText(text, { exact: true }).first().click()
const btn = name => page.getByTitle(name, { exact: true }).first()
const time = async () => +(await page.locator('input.timeline').inputValue())
const wait = n => page.waitForTimeout(n)
try {
  await context.size(1200, 790)
  await page.locator('.line[aria-current="true"]').waitFor()
  await btn('深色模式').click()
  await btn('收起分析栏').click()
  await page.locator('[aria-current="true"] .edit').click()
  const text = page.locator('dialog textarea').first()
  await text.evaluate(t => {
    t.focus()
    t.setSelectionRange(14, 14)
  })
  await click('从光标拆分')
  await page.locator('dialog').waitFor({ state: 'hidden' })
  assert.equal((await lc('load', 'intro')).cues.length, 11)
  await page.locator('.line .edit').first().click()
  await click('合并下一句')
  await page.locator('dialog').waitFor({ state: 'hidden' })
  const saved = (await lc('load', 'intro')).cues
  assert.equal(saved.length, 10)
  assert.equal(saved[0].text, 'I used to take the subway to work every morning.')
  for (const srt of [true, false]) {
    const out = join(home, '输出.' + (srt ? 'srt' : 'txt'))
    // Supply the test destination rather than operating a real user save dialog.
    await context.app.evaluate(({ dialog }, filePath) => {
      dialog.showSaveDialog = async () => ({ canceled: false, filePath })
    }, out)
    await lc('export', 'intro', srt)
    const raw = readFileSync(out, 'utf8')
    assert.equal(raw.includes('-->'), srt)
    assert(raw.includes('以前我每天早上'))
  }
  console.log('Subtitle split/merge and SRT/TXT export OK')
  await click('泛听')
  await page.keyboard.press('ArrowRight')
  await wait(500)
  assert(Math.abs((await time()) - 5) < 0.15)
  await page.keyboard.press('Space')
  await wait(2850)
  await page.keyboard.press('Space')
  assert.match(await page.locator('[aria-current="true"] .en').innerText(), /Instead/)
  const before = await time()
  console.log('Position before closing:', before)
  await context.app.close()
  context = await launch(home)
  page = context.page
  await page.locator('.line[aria-current="true"]').waitFor()
  await wait(650)
  assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark')
  assert.equal(await page.locator('.analysis').count(), 0)
  assert(Math.abs((await time()) - before) < 0.2, 'failed to restore progress')
  assert.match(await page.locator('[aria-current="true"] .en').innerText(), /Instead/)
  console.log('Position restored:', await time())
  await btn('展开分析栏').click()
  await btn('循环方式').click()
  await click('单句循环')
  await page.keyboard.press('Space')
  await wait(3400)
  assert((await time()) < 9.9)
  await btn('暂停').click()
  await btn('循环方式').click()
  await click('整篇循环')
  await page.locator('.line .stamp').last().click()
  await wait(4800)
  console.log('After whole loop', await time())
  assert((await time()) < 2)
  await btn('暂停').click()
  await btn('循环方式').click()
  await click('默认')
  await btn('播放速度').click()
  await click('2×')
  await btn('训练选项').click()
  await page.locator('.volume select').first().selectOption('2')
  await page.locator('.volume select').last().selectOption('0.5')
  await btn('训练选项').click()
  await page.locator('.line .stamp').first().click()
  await page.getByText('句间停顿', { exact: true }).waitFor()
  await page.getByText('第 2 / 2 遍', { exact: true }).waitFor()
  await btn('播放').waitFor()
  assert(Math.abs((await time()) - 3.17) < 0.15)
  console.log('Bounded repetition and pause OK')
  const file = resolve('.tools/check.wav')
  await page.evaluate(() => {
    window.jobs = []
    window.lc.onTask(t => window.jobs.push(t))
  })
  const r = await lc('importFiles', [file], '', '')
  await page.waitForFunction(() => window.jobs.some(t => t.error || t.label.startsWith('转写完成')), null, {
    timeout: 80000,
  })
  console.log('Chinese directory:', await page.evaluate(() => window.jobs.at(-1)))
  assert((await lc('load', r.ids[0])).cues.length > 3)
  console.log('Looping, restart, unicode ASR and automatic positioning OK')
} catch (e) {
  await context.shot('failed-persistence')
  throw e
} finally {
  await context.app.close()
}
