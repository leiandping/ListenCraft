import { test } from 'node:test'
import assert from 'node:assert/strict'
import { isCet6, dialogueTurns, predictVoices, withSpeaker } from '../shared/dialogue.ts'
import { parseSubs, exportSubs, validate } from '../shared/subtitles.ts'

const cue = (text, i) => ({ id: String(i), text, zh: '', start: i * 0.32, end: (i + 1) * 0.32 })
test('only CET-6 titles or folders enable the dialogue view', () => {
  for (const [title, folder] of [
    ['示例六级听力练习', ''],
    ['2024', '大学英语六级'],
    ['cet 6', '英语'],
    ['CET-6', ''],
    ['ＣＥＴ６', ''],
  ]) {
    assert.ok(isCet6({ title, folder }), title)
  }
  for (const [title, folder] of [
    ['普通听力', ''],
    ['CET-4', '六级'],
    ['四级试卷', '大学英语六级'],
    ['英语', '四六级'],
    ['四六级真题', ''],
    ['cet60', ''],
    ['CET4 / CET6', ''],
    ['BBC', '日常英语'],
  ]) {
    assert.equal(isCet6({ title, folder }), false, title)
  }
})
test('CET-6 speaker tags stay outside the exercise text and survive export', () => {
  const source =
    'M: Good morning. Welcome to the office.\nW：Thank you.\n谢谢。\n[Male] Have a seat.\n[Female] Fine.'
  const lines = parseSubs(source, 'txt', 10, true)
  assert.deepEqual(
    lines.map(c => c.speaker),
    ['M', 'M', 'W', 'M', 'W']
  )
  assert.equal(lines[0].text, 'Good morning.')
  assert.equal(lines[2].zh, '谢谢。')
  const out = exportSubs(validate(lines, 10), true)
  const back = parseSubs(out, 'srt', 10, true)
  assert.deepEqual(
    back.map(c => [c.text, c.zh, c.speaker]),
    lines.map(c => [c.text, c.zh, c.speaker])
  )
  assert.equal(parseSubs(out, 'srt', 10)[0].text, 'M: Good morning.')
  assert.equal(parseSubs(source, 'txt', 10)[0].speaker, undefined)
  assert.equal(withSpeaker(cue('Man, that was a long day.', 0)).speaker, undefined)
})
test('audio pitch groups consecutive cues, preserves silence and gives manual tags priority', () => {
  const freq = [114, 121, 211, 219, 0, 117]
  const track = Uint16Array.from(freq.flatMap(v => Array(10).fill(v)))
  const lines = freq.map((_, i) => cue('Example.', i))
  const predicted = predictVoices(lines, track)
  assert.deepEqual(predicted, ['M', 'M', 'W', 'W', '?', 'M'])
  assert.deepEqual(
    dialogueTurns(lines, predicted).map(t => t.indices),
    [[0, 1], [2, 3], [4], [5]]
  )
  lines[1].speaker = 'W'
  assert.deepEqual(dialogueTurns(lines, predicted)[1], { role: 'W', indices: [1, 2, 3] })
})
test('directions and exam questions are separate and do not swallow dialogue', () => {
  const lines = [
    'Section A.',
    'In this section, you will hear two long conversations.',
    'At the end of each conversation, you will hear four questions.',
    'Welcome!',
    'Good morning.',
    'Question 1.',
    'What is the topic?',
    'Question two.',
    'Welcome back.',
    'Section B.',
    'Good evening.',
    'Question 9. What did Dr.',
    'Evans say?',
  ].map(cue)
  const turns = dialogueTurns(
    lines,
    lines.map(() => 'M')
  )
  assert.deepEqual(
    turns.map(t => [t.role, t.indices]),
    [
      ['N', [0, 1, 2]],
      ['M', [3, 4]],
      ['Q', [5, 6]],
      ['Q', [7]],
      ['M', [8]],
      ['N', [9]],
      ['M', [10]],
      ['Q', [11, 12]],
    ]
  )
})
