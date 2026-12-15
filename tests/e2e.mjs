import { launch } from './launch.mjs'
import { mkdirSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
mkdirSync('.tools', { recursive: true })
const ff = (...a) => execFileSync('resources/ffmpeg.exe', ['-v', 'error', '-y', ...a], { windowsHide: true })
const file = ext => resolve('.tools', '测试 ' + ext + '.' + ext)
const source = 'resources/lesson.flac'
ff('-i', source, '-ar', '16000', '-ac', '1', '.tools/check.wav')
for (const ext of ['mp3', 'flac', 'm4a', 'wav']) ff('-i', source, '-t', '8', file(ext))
ff(
  '-i',
  source,
  '-f',
  'lavfi',
  '-i',
  'color=size=128x96:rate=5:duration=9',
  '-shortest',
  '-c:v',
  'mpeg4',
  '-c:a',
  'aac',
  file('mp4')
)
writeFileSync(
  file('srt'),
  '1\n00:00:00,000 --> 00:00:03,170\nI used to take the subway to work every morning.\n过去我每天坐地铁上班。\n\n2\n00:00:03,170 --> 00:00:07,030\nOne Monday in April, the station was closed for repairs.\n'
)
const { app, page, shot, size, home } = await launch()
const lc = (name, ...args) => page.evaluate(([n, ...a]) => window.lc.call(n, ...a), [name, ...args])
const btn = title => page.getByTitle(title, { exact: true }).first()
const click = text => page.getByText(text, { exact: true }).first().click()
const wait = n => page.waitForTimeout(n)
const time = async () => +(await page.locator('input.timeline').inputValue())
const errors = []
page.on('pageerror', e => errors.push(e))
console.log('Testing', home)
try {
  await size(1320, 850)
  await page.locator('.line[aria-current="true"]').waitFor()
  assert.equal(await app.evaluate(({ app }) => app.getPath('userData')), home)
  await btn('播放').click()
  await btn('暂停').waitFor()
  await wait(550)
  assert((await time()) > 0)
  await btn('播放').waitFor({ timeout: 6000 })
  assert(Math.abs((await time()) - 3.17) < 0.12)
  await btn('下一句').click()
  await wait(400)
  assert((await page.locator('[aria-current="true"] .en').innerText()).includes('Monday'))
  assert((await time()) > 3.17)
  await btn('暂停').click()
  await btn('设置 A 点').click()
  await btn('快进 5 秒').click()
  await btn('设置 B 点').click()
  await wait(500)
  assert((await time()) < 6)
  await btn('取消 A-B 循环').click()
  await btn('暂停').click()
  await page.locator('.line .stamp').first().click()
  await wait(260)
  await btn('暂停').click()
  await btn('播放速度').click()
  await click('1.5×')
  assert.equal((await lc('init')).prefs.rate, 1.5)
  await page.locator('[aria-current="true"] [data-word=subway]').click({ button: 'right' })
  await page.getByText('离线词典', { exact: true }).waitFor()
  await click('加入生词本')
  assert.equal((await lc('words'))[0].word, 'subway')
  console.log('Playback, sentence stop, AB, seek, rate & dictionary OK')
  await click('听写')
  await page.locator('.exercise textarea').fill('I used to take the train to work every morning.')
  await click('提交答案')
  await page.locator('.wrong del').waitFor()
  await shot('answer')
  await click('错题本')
  await click('重新听写')
  await page.locator('.exercise textarea').fill('I used to take the subway to work every morning.')
  await click('提交答案')
  await wait(200)
  const mistakes = await lc('mistakes')
  console.log('Reviews:', mistakes)
  assert.equal(mistakes[0].errors, 1)
  assert.equal(mistakes[0].accuracy, 95)
  assert.equal((await lc('load', 'intro')).completed, 0)
  await click('返回错题本')
  await click('精听训练')
  await click('填空')
  await page.locator('.cloze input').first().fill('test')
  await click('提交答案')
  await page.locator('.result').waitFor()
  await click('跟读')
  await click('开始录音')
  await page.getByText('停止录音', { exact: true }).waitFor()
  await wait(1200)
  await click('停止录音')
  await page.locator('audio').waitFor({ state: 'attached' })
  await page.locator('audio').evaluate(a => a.play())
  await wait(260)
  assert(await page.locator('audio').evaluate(a => a.currentTime > 0))
  await click('播放原音')
  await btn('暂停').waitFor()
  await btn('暂停').click()
  await click('学习统计')
  await shot('stats')
  console.log('Dictation, cloze, shadowing, stats OK')
  await click('设置')
  await click('AI 服务')
  await shot('settings')
  await lc('save', { autoASR: false }, 'temporary-testing-value')
  assert((await lc('init')).prefs.hasKey)
  assert(!JSON.stringify(await lc('init')).includes('temporary-testing-value'))
  await lc('save', {}, '')
  const formats = ['mp3', 'wav', 'm4a', 'flac', 'mp4']
  let ids = []
  for (const ext of formats) {
    const result = await lc('importFiles', [file(ext), file('srt')], '日常英语', '')
    assert.deepEqual(result.errors, [], ext)
    const data = await lc('load', result.ids[0])
    assert(data.duration >= 7.9 && data.cues.length === 2 && data.peaks.length > 0)
    ids.push(data.id)
    console.log(ext, data.duration, data.peaks.length)
  }
  const broken = resolve('.tools', 'bad.mp3')
  writeFileSync(broken, 'invalid')
  assert((await lc('importFiles', [broken], '', '')).errors.length === 1)
  await lc('folder', '', '练习')
  await lc('change', ids[0], { folder: '练习', title: '自定义标题', favorite: 1 })
  await lc('folder', '练习', '练习二')
  assert.equal((await lc('load', ids[0])).folder, '练习二')
  await lc('remove', ids[0])
  assert(!(await lc('library')).items.some(i => i.id === ids[0]))
  await click('精听训练')
  await btn('听力资料库').click()
  await shot('library')
  await page.locator('.openItem').first().click()
  await btn('播放').click()
  await wait(610)
  assert((await time()) > 0)
  await btn('暂停').click()
  await page.locator('[aria-current="true"] .edit').click()
  await page.locator('dialog textarea').first().fill('Revised first sentence.')
  await click('保存字幕')
  await page.getByText('Revised', { exact: true }).waitFor()
  console.log('Import, saved credentials, edits, folders and delete OK')
  await lc('save', { autoASR: true })
  await page.evaluate(() => {
    window.progress = []
    window.lc.onTask(t => window.progress.push(t))
  })
  const result = await lc('importFiles', [resolve(source)], '', '')
  assert.deepEqual(result.errors, [])
  await page.waitForFunction(() => window.progress.some(t => t.error || t.label.startsWith('转写完成')), null, {
    timeout: 80000,
  })
  console.log('Whisper', await page.evaluate(() => window.progress.map(x => [x.label, x.percent])))
  const data = await lc('load', result.ids[0])
  assert(data.cues.length >= 8 && data.cues[0].text.includes('subway'))
  assert(!errors.length)
  console.log('All desktop checks passed.')
} catch (e) {
  console.log((await page.locator('body').innerText()).slice(-800))
  await shot('failure')
  throw e
} finally {
  await app.close()
}
