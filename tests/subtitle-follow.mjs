import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { join, resolve } from 'node:path'
import { readFileSync, writeFileSync, mkdtempSync, mkdirSync } from 'node:fs'
import { exportSubs } from '../shared/subtitles.ts'
import { launch } from './launch.mjs'

// Repeat the built-in audio with its real cue boundaries. No personal library is used.
mkdirSync('.tools', { recursive: true })
const home = mkdtempSync(resolve('.tools', 'follow-'))
const audio = join(home, 'long.flac')
const subs = join(home, 'long.srt')
const { duration, cues } = JSON.parse(readFileSync('resources/lesson.json', 'utf8'))
const lines = Array.from({ length: 212 }, (_, i) => {
  const c = cues[i % cues.length]
  const offset = Math.floor(i / cues.length) * duration
  return { ...c, start: c.start + offset, end: c.end + offset, zh: i < 18 ? '' : c.zh }
})
execFileSync(
  'resources/ffmpeg.exe',
  [
    '-v',
    'error',
    '-stream_loop',
    '21',
    '-i',
    'resources/lesson.flac',
    '-t',
    String(lines.at(-1).end),
    '-c',
    'copy',
    audio,
  ],
  { windowsHide: true }
)
writeFileSync(subs, exportSubs(lines, true))
const { app, page, size, shot } = await launch(home)
const text = label => page.getByText(label, { exact: true }).first()
const title = label => page.getByTitle(label, { exact: true }).first()
const measure = () =>
  page.evaluate(() => {
    const box = document.querySelector('.transcript')
    const row = box.querySelector('[aria-current="true"]')
    const { top, height } = row.getBoundingClientRect()
    const offset = top - box.getBoundingClientRect().top
    return {
      index: [...box.children].indexOf(row),
      y: box.scrollTop,
      center: (offset + height / 2) / box.clientHeight,
      below: box.clientHeight - offset - height,
    }
  })
try {
  await size(1540, 906)
  // Even with Windows animations disabled, explicit lyric motion should still play.
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.locator('[aria-current="true"]').waitFor()
  await page.evaluate(
    async ([a, b]) => {
      const { ids } = await window.lc.call('importFiles', [a, b], '', '')
      await window.lc.call('load', ids[0])
      await window.lc.call('save', { rate: 2, volume: 0 })
    },
    [audio, subs]
  )
  await page.reload()
  await page.locator('.line').nth(211).waitFor({ state: 'attached' })
  await text('泛听').click()
  assert.equal((await measure()).index, 0)
  assert(Math.abs((await measure()).center - 0.5) < 0.025)
  await page.locator('.line .stamp').nth(11).click()
  await page.waitForTimeout(600)
  let before = await measure()
  assert.equal(before.index, 11)
  for (const index of [12, 13, 14]) {
    await page.waitForFunction(
      i => document.querySelectorAll('.line')[i]?.matches('[aria-current="true"]'),
      index,
      {
        polling: 'raf',
      }
    )
    const samples = await page.evaluate(
      () =>
        new Promise(resolve => {
          const box = document.querySelector('.transcript')
          const start = performance.now()
          const positions = []
          function step(t) {
            positions.push(box.scrollTop)
            if (t - start > 710) resolve(positions)
            else requestAnimationFrame(step)
          }
          requestAnimationFrame(step)
        })
    )
    const after = await measure()
    assert.equal(await page.locator('.cueMarker').count(), 0)
    const [prev, current, next] = await page
      .locator('.line[aria-current="true"]')
      .evaluate(el =>
        [el.previousElementSibling, el, el.nextElementSibling].map(
          row => getComputedStyle(row.querySelector('.en')).color
        )
      )
    assert.equal(prev, next)
    assert.notEqual(current, next)
    console.log(
      'Cue',
      index + 1,
      'center',
      after.center.toFixed(3),
      'scroll delta',
      (after.y - before.y).toFixed(1),
      'intermediate positions',
      new Set(samples).size
    )
    assert.equal(after.index, index)
    assert(Math.abs(after.center - 0.5) < 0.025)
    assert(after.below > 95)
    assert(after.y - before.y > 40 && after.y - before.y < 160)
    assert(new Set(samples).size >= 4)
    assert(samples.every((v, i) => !i || v >= samples[i - 1] - 1))
    before = after
  }
  await title('暂停').click()
  await shot('follow-212')
  const savedTime = await page.locator('input.timeline').inputValue()
  await page.locator('.transcript').evaluate(box => (box.scrollTop = 0))
  await title('定位当前句').click()
  await page.waitForTimeout(620)
  assert(Math.abs((await measure()).center - 0.5) < 0.025)
  assert.equal(await page.locator('input.timeline').inputValue(), savedTime)
  assert.equal((await measure()).index, 14)
  await size(1030, 705)
  await page.waitForTimeout(650)
  assert(Math.abs((await measure()).center - 0.5) < 0.025)
  await page.locator('.line .stamp').nth(32).click()
  await title('暂停').click()
  await page.waitForTimeout(650)
  assert(Math.abs((await measure()).center - 0.5) < 0.025)
  await title('字幕显示').click()
  await text('隐藏字幕').click()
  await text('显示原文与翻译').click()
  await page.waitForTimeout(600)
  assert(Math.abs((await measure()).center - 0.5) < 0.025)
  await title('下一句').click()
  await page.waitForTimeout(90)
  await page.locator('.transcript').hover({ position: { x: 60, y: 60 } })
  await page.mouse.wheel(0, -155)
  await page.waitForTimeout(520)
  assert((await measure()).center > 0.65)
  await title('下一句').click()
  await page.waitForTimeout(650)
  assert(Math.abs((await measure()).center - 0.5) < 0.025)
  await page.locator('.line .stamp').last().click()
  await title('暂停').click()
  await page.waitForTimeout(650)
  assert.equal((await measure()).index, 211)
  assert(Math.abs((await measure()).center - 0.5) < 0.025)
  const transition = () =>
    page.locator('.line[aria-current] .en').evaluate(el => getComputedStyle(el).transitionDuration)
  assert.notEqual(await transition(), '0s')
  async function setMotion(value) {
    await title('设置').click()
    await page.getByLabel('歌词同步动画').selectOption(value)
    await page.waitForFunction(async v => (await window.lc.call('init')).prefs.lyricMotion === v, value)
    await page.reload()
    await page.locator('.line[aria-current]').waitFor()
    await text('泛听').click()
  }
  await setMotion('system')
  assert.equal(await transition(), '0s')
  await title('上一句').click()
  const direct = await measure()
  assert.equal(direct.index, 210)
  assert(Math.abs(direct.center - 0.5) < 0.025)
  assert.equal(await page.locator('.line[aria-current] .en').evaluate(el => el.getAnimations().length), 0)
  await title('暂停').click()
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.waitForFunction(
    () => getComputedStyle(document.querySelector('.line[aria-current] .en')).transitionDuration !== '0s'
  )
  await setMotion('off')
  assert.equal(await transition(), '0s')
  await setMotion('smooth')
  assert.notEqual(await transition(), '0s')
  console.log('212 cues, automatic 2x playback, resize, bilingual display, manual interruption and last cue OK')
} catch (error) {
  await shot('follow-failure')
  throw error
} finally {
  await app.close()
}
