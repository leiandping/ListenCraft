export type Speaker = 'M' | 'W' | 'N' | 'Q'
export type Cue = { id: string; start: number; end: number; text: string; zh: string; speaker?: Speaker }
export type Summary = {
  id: string
  title: string
  folder: string
  favorite: number
  duration: number
  position: number
  completed: number
  source: string
  updated: number
  count: number
  format: string
}
export type Lesson = Summary & { cues: Cue[]; peaks: number[] }
export type Mode = '泛听' | '精听' | '听写' | '填空' | '跟读'
export const modes: Mode[] = ['泛听', '精听', '听写', '填空', '跟读']
export type Model = 'tiny.en' | 'base.en' | 'small.en' | 'medium.en'
export const models: Model[] = ['tiny.en', 'base.en', 'small.en', 'medium.en']
export type Device = 'auto' | 'cpu' | 'gpu'
export type Analysis = {
  literal: string
  natural: string
  difference: string
  grammar: { part: string; en: string; zh: string }[]
  words: { word: string; ipa: string; pos: string; meaning: string; usage: string; example: string }[]
  phrases: { en: string; zh: string }[]
  listening: string[]
}
export type Note = { data: Analysis; origin: '讲义' | 'AI'; outdated?: boolean }
export type Word = { word: string; ipa: string; pos: string; meaning: string }
export type Entry = Word & {
  text: string
  lesson: string
  title: string
  cue: string
  added: number
  level: number
}
export type Mistake = {
  lesson: string
  title: string
  cue: string
  text: string
  answer: string
  wrong: string[]
  errors: number
  accuracy: number
  start: number
  end: number
  at: number
}
export type Mark = 'correct' | 'wrong' | 'missing' | 'extra'
export type Diff = { kind: Mark; expected: string; given: string }
export type Score = { accuracy: number; correct: number; total: number; diff: Diff[]; wrong: string[] }
export type Task = {
  id: string
  name: string
  label: string
  percent?: number
  error?: boolean
  done?: boolean
}
export const hotkeys = {
  play: 'Space',
  prev: 'ArrowUp',
  next: 'ArrowDown',
  back: 'ArrowLeft',
  forward: 'ArrowRight',
  replay: 'R',
  loop: 'L',
  reveal: 'V',
  panel: 'Ctrl+I',
  fullscreen: 'F11',
}
export type Action = keyof typeof hotkeys
export const actions: Record<Action, string> = {
  play: '播放 / 暂停',
  prev: '上一句',
  next: '下一句',
  back: '快退 5 秒',
  forward: '快进 5 秒',
  replay: '重播本句',
  loop: '循环本句',
  reveal: '显示 / 隐藏原文',
  panel: '切换分析栏',
  fullscreen: '全屏',
}
export type Prefs = {
  dark: boolean
  panel: boolean
  lyricMotion: 'smooth' | 'system' | 'off'
  autoASR: boolean
  model: Model
  device: Device
  url: string
  modelName: string
  params: string
  hasKey: boolean
  keys: typeof hotkeys
  ignoreCase: boolean
  ignorePunct: boolean
  rate: number
  volume: number
  repeat: number
  gap: number
}
export const defaults: Prefs = {
  dark: false,
  panel: true,
  lyricMotion: 'smooth',
  autoASR: true,
  model: 'tiny.en',
  device: 'auto',
  url: 'https://api.openai.com/v1',
  modelName: '',
  params: '{}',
  hasKey: false,
  keys: hotkeys,
  ignoreCase: true,
  ignorePunct: true,
  rate: 1,
  volume: 0.8,
  repeat: 1,
  gap: 0,
}
export type Stats = {
  days: { day: string; seconds: number; accuracy: number | null }[]
  high: [string, number][]
  completed: number
  practiced: number
  words: number
  accuracy: number | null
  streak: number
}
export type Library = { items: Summary[]; folders: string[] }
