import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { join } from 'node:path'
import { launch } from './launch.mjs'

// All edits below are in the temporary profile. The bundled FLAC exercises the packaged worker.
const { app, page, home, size, shot } = await launch()
const text = label => page.getByText(label, { exact: true }).first()
const title = label => page.getByTitle(label, { exact: true }).first()
const load = () => page.evaluate(() => window.lc.call('load', 'intro'))
const active = page.locator('.utterance[aria-current="true"]')
const currentTurn = page.locator('.turn').filter({ has: active })
const checkMarker = async () => {
  assert.equal(await page.locator('.transcript .cueMarker').count(), 1)
  const marker = await active.evaluate(el => {
    const pointer = el.querySelector('.cueMarker').getBoundingClientRect()
    const first = el.querySelector('[data-word]').getClientRects()[0]
    return { gap: first.left - pointer.right, dy: pointer.top - first.top, width: pointer.width }
  })
  assert(
    marker.width > 0 && marker.gap >= 0 && marker.gap < 9 && Math.abs(marker.dy) < 6,
    JSON.stringify(marker)
  )
}
const wordPositions = () =>
  page.locator('.turnEnglish [data-word]').evaluateAll(words => {
    const origin = words[0].getBoundingClientRect().top
    return words.map(word => [
      word.getBoundingClientRect().left,
      Math.round(word.getBoundingClientRect().top - origin),
    ])
  })
// In pointer mode, moving the cursor must leave the transcript and speaker styles intact.
const transcriptStyles = () =>
  page
    .locator('.transcript :is(.line,.en,.stamp,.zh,.turnLabel,.utterance,.turnTranslation span,[data-word])')
    .evaluateAll(nodes =>
      nodes.map(node => {
        const style = getComputedStyle(node)
        return [
          style.color,
          style.backgroundColor,
          style.fontWeight,
          style.textDecorationLine,
          getComputedStyle(node, '::before').content,
        ]
      })
    )
const layout = async label => {
  await title('六级字幕排版').click()
  await page.locator('.menu').getByText(label, { exact: true }).click()
}
const view = async label => {
  await title('字幕显示').click()
  await page.locator('.menu').getByText(label, { exact: true }).click()
}
const sync = async label => {
  await title('字幕跟随方式').click()
  await page.locator('.menu').getByText(label, { exact: true }).click()
}
const checkLyrics = async index => {
  await page.waitForTimeout(680)
  assert.equal(await active.getAttribute('data-index'), String(index))
  assert.equal(await page.locator('.transcript .cueMarker').count(), 0)
  const metrics = await active.evaluate(el => {
    const box = el.closest('.transcript').getBoundingClientRect()
    const row = el.getBoundingClientRect()
    const rest = el.parentElement.querySelector('.utterance:not([aria-current])')
    return {
      center: (row.top + row.height / 2 - box.top) / box.height,
      current: getComputedStyle(el).color,
      adjacent: getComputedStyle(rest).color,
      turns: document.querySelectorAll('.turn[data-current]').length,
    }
  })
  assert(Math.abs(metrics.center - 0.5) < 0.025)
  assert.notEqual(metrics.current, metrics.adjacent)
  assert.equal(metrics.turns, 1)
  assert.equal(await page.locator('.turnTranslation [data-current]').count(), 1)
  assert.equal(await page.locator('.turnTranslation span').nth(index).getAttribute('data-current'), 'true')
  return metrics
}
// Sample the rendered words, not just the time when React moves aria-current.
const checkCrossfade = async (first, second) => {
  await page.waitForFunction(
    i => document.querySelector('.utterance[aria-current]')?.dataset.index === String(i),
    second,
    { polling: 'raf' }
  )
  const frames = await page.evaluate(
    async indices => {
      const words = indices.map(i => document.querySelector('.utterance[data-index="' + i + '"] [data-word]'))
      const frames = []
      const start = performance.now()
      do {
        frames.push(
          words.map(word => {
            const style = getComputedStyle(word)
            return {
              color: style.color,
              stroke: style.webkitTextStrokeColor,
              width: style.webkitTextStrokeWidth,
            }
          })
        )
        await new Promise(requestAnimationFrame)
      } while (performance.now() - start < 400)
      return frames
    },
    [first, second]
  )
  const widths = new Set(frames.flat().map(word => word.width))
  assert.equal(widths.size, 1, 'The simulated bold stroke must never jump in width')
  for (const key of ['color', 'stroke']) {
    const changingTogether = frames.filter(
      (pair, n) => n > 0 && pair.every((word, i) => word[key] !== frames[n - 1][i][key])
    )
    assert(changingTogether.length >= 4, key + ' should fade on both sentences across multiple frames')
  }
}
const change = async (role, whole = false) => {
  await page.getByLabel('说话人', { exact: true }).selectOption(role)
  if (whole) await page.locator('.speakerField input').check()
  await text('保存字幕').click()
  await page.locator('dialog').waitFor({ state: 'detached' })
  await active.waitFor()
}
try {
  assert.equal(await app.evaluate(({ app }) => app.getPath('userData')), home)
  await page.locator('.line[aria-current="true"]').waitFor()
  await sync('句首指针')
  await page.locator('.cueMarker').waitFor()
  const plain = await transcriptStyles()
  await title('下一句').click()
  await title('暂停').click()
  assert.deepEqual(await transcriptStyles(), plain)
  assert.equal(await title('六级字幕排版').count(), 0)
  await assert.rejects(() => page.evaluate(() => window.lc.call('voices', 'intro')), /仅用于六级/)
  const before = await load()
  await page.evaluate(() => window.lc.call('change', 'intro', { folder: '大学英语六级' }))
  await page.evaluate(() => window.lc.call('save', { rate: 2, volume: 0 }))
  await page.reload()
  await active.waitFor({ timeout: 15000 })
  assert.match(await currentTurn.locator('.turnLabel').innerText(), /^[MW]:$/)
  const db = new DatabaseSync(join(home, 'listen.sqlite'), { readOnly: true })
  assert(db.prepare("SELECT length(pitch) AS n FROM voice_tracks WHERE lesson='intro'").get().n > 1000)
  db.close()
  assert.equal(await page.locator('.utterance').count(), before.cues.length)
  assert.equal(await page.locator('.turnTranslation span').count(), before.cues.length)
  assert.deepEqual((await load()).cues, before.cues)
  await text('泛听').click()
  const dialogue = await transcriptStyles()
  await checkMarker()
  const beforeMove = await wordPositions()
  await page.locator('.utterance[data-index="2"] [data-word]').first().click()
  await title('暂停').waitFor()
  assert.deepEqual(await transcriptStyles(), dialogue)
  await title('暂停').click()
  await checkMarker()
  assert.deepEqual(await wordPositions(), beforeMove)
  assert.equal(await active.getAttribute('data-index'), '2')
  await page.locator('.roleEdit').click()
  await change('N')
  assert.equal((await load()).cues[2].speaker, 'N')
  assert.equal(await currentTurn.locator('.turnLabel').innerText(), '旁白')
  await currentTurn.locator('.turnLabel').click()
  await change('')
  assert.equal((await load()).cues[2].speaker, undefined)
  const indices = await currentTurn
    .locator('.utterance')
    .evaluateAll(els => els.map(e => Number(e.dataset.index)))
  assert(indices.length > 1)
  // Cross a real cue boundary inside one speaker turn, then check both languages and line wrapping.
  const [first, second] = indices
  await sync('歌词同步')
  await page
    .locator('.utterance[data-index="' + first + '"] [data-word]')
    .first()
    .click()
  const start = await checkLyrics(first)
  const wrap = await wordPositions()
  await checkCrossfade(first, second)
  await title('暂停').click()
  const end = await checkLyrics(second)
  assert.equal(start.current, end.current)
  assert.equal(start.adjacent, end.adjacent)
  assert.deepEqual(await wordPositions(), wrap)
  const time = +(await page.locator('input.timeline').inputValue())
  assert(time >= before.cues[second].start - 0.01 && time < before.cues[second].end)
  await sync('句首指针')
  await page.locator('.utterance[data-index="2"] [data-word]').first().click()
  await title('暂停').click()
  await checkMarker()
  await currentTurn.locator('.turnLabel').click()
  await change('M', true)
  for (const [i, c] of (await load()).cues.entries()) {
    assert.equal(c.speaker, indices.includes(i) ? 'M' : undefined)
    assert.equal(c.end, before.cues[i].end)
    assert.equal(c.start, before.cues[i].start)
  }
  await page.locator('.roleEdit').click()
  await change('W')
  const saved = await load()
  assert.equal(saved.cues[2].speaker, 'W')
  await page.reload()
  await active.waitFor()
  assert.equal(await page.locator('.turn:has([data-index="2"]) .turnLabel').innerText(), 'W:')
  await size(960, 670)
  assert(await page.locator('.syncTabs').evaluate(el => el.scrollWidth <= el.clientWidth + 1))
  await view('英文原文')
  await checkMarker()
  assert.equal(await page.locator('.turnTranslation').count(), 0)
  await view('中文翻译')
  assert.equal(await page.locator('.turnChinese .cueMarker').count(), 1)
  assert.equal(await page.locator('.turnEnglish').count(), 0)
  assert.equal(await page.locator('[data-index="2"]').innerText(), saved.cues[2].zh)
  await view('隐藏字幕')
  assert.equal(await page.locator('.dialogue').count(), 0)
  assert.equal(await page.locator('.cueMarker, .locateCue').count(), 0)
  await text('显示原文与翻译').click()
  await active.waitFor()
  await layout('逐句')
  await page.locator('.line[aria-current="true"]').waitFor()
  assert.equal(await page.locator('.line[aria-current="true"] .stamp .cueMarker').count(), 1)
  await page.reload()
  await page.locator('.line[aria-current="true"]').waitFor()
  await layout('对话稿')
  await active.waitFor()
  await text('听写').click()
  assert.equal(await page.locator('.dialogue').count(), 0)
  await text('精听').click()
  await active.waitFor()
  await page.evaluate(() => window.lc.call('change', 'intro', { title: '四级真题' }))
  await page.reload()
  await page.locator('.line[aria-current="true"]').waitFor()
  assert.equal(await title('六级字幕排版').count(), 0)
  assert.equal(await page.locator('.dialogue').count(), 0)
  console.log(
    'CET-6 local audio, grouping, playback, speaker corrections, translations, cache and isolation OK'
  )
} catch (e) {
  await shot('dialogue-failure')
  throw e
} finally {
  await app.close()
}
