import test from 'node:test'
import assert from 'node:assert/strict'
import { compare, blanks, indexAt, format } from '../shared/training.ts'
import { parseSubs, exportSubs, recognized, seconds, validate } from '../shared/subtitles.ts'
test('alignment handles duplicates, omissions, insertions, substitutions and order', () => {
  assert.equal(compare('I used to take the subway.', 'i used to take the train').accuracy, 83)
  assert.deepEqual(
    compare('it is true', 'it really is true').diff.map(x => x.kind),
    ['correct', 'extra', 'correct', 'correct']
  )
  assert.deepEqual(compare('go go now', 'go now').wrong, ['go'])
  assert.equal(compare('we are here', 'here are we').accuracy, 33)
  assert.equal(compare('go now', 'go now now').accuracy, 67)
  assert.equal(compare('a b', '').diff[1].kind, 'missing')
})
test('case and punctuation switches', () => {
  assert.equal(compare('It’s good!', "it's good").accuracy, 100)
  assert.equal(compare('It’s good!', "it's good", false).accuracy, 50)
  assert.equal(compare('It’s good!', "it's good", true, false).accuracy, 50)
})
test('cloze prioritizes historical errors then focus words', () => {
  assert.deepEqual(blanks('A bus is early today', 0.4, ['bus'], ['is'], 20), [1, 2])
  assert.equal(blanks('one', 0.1, [], [], 21).length, 1)
})
test('bilingual SRT roundtrip and chronology', () => {
  const lines = parseSubs(
    '1\r\n00:00:00,250 --> 00:00:02,000\r\nHi!\r\n你好！\r\n\r\n2\r\n00:00:02,100 --> 00:00:05,120\r\nBye.',
    'srt',
    6
  )
  assert.equal(lines[0].zh, '你好！')
  assert.equal(lines[1].start, 2.1)
  assert.equal(indexAt(lines, 2.099), 0)
  assert.equal(indexAt(lines, 2.1), 1)
  assert.equal(exportSubs(parseSubs(exportSubs(lines, true), 'srt', 6), true), exportSubs(lines, true))
  assert.match(exportSubs(lines, false), /Hi!\r\n你好/)
  assert.throws(() => validate([{ ...lines[0], end: 3 }, lines[1]], 6))
})
test('VTT cue settings and tags, LRC repetitions and bilingual pairs', () => {
  assert.equal(
    parseSubs('WEBVTT\n\n00:01.000 --> 00:04.200 align:start\n<v Mary>Hello!</v>', 'vtt', 5)[0].text,
    'Hello!'
  )
  const cues = parseSubs('[00:01.50][00:05.00]Hello\n[00:01.50]你好', 'lrc', 8)
  assert.deepEqual(
    cues.map(x => [x.start, x.end, x.zh]),
    [
      [1.5, 5, '你好'],
      [5, 8, ''],
    ]
  )
  assert.throws(() => parseSubs('Not a subtitle', 'srt', 5))
})
test('plain text weighted estimates and timestamps', () => {
  const c = parseSubs('Here we go. Wait!', 'txt', 10)
  assert.equal(c[0].end, 7.5)
  assert.equal(c[1].end, 10)
  assert.equal(seconds('00:08:01.003'), 481.003)
  assert.equal(format(3725.132, true), '01:02:05.132')
  assert.ok(Number.isNaN(seconds('hello')))
})
test('recognition splits at punctuation and rejects silence', () => {
  const items = recognized([{ text: 'I went home. She stayed.', offsets: { from: 100, to: 3990 } }], 4)
  assert.equal(items.length, 2)
  assert.equal(items[0].end, items[1].start)
  assert.throws(() => recognized([{ text: '[BLANK_AUDIO]', offsets: { from: 0, to: 40 } }], 1))
})
