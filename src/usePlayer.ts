import { useState, useEffect, useRef } from 'react'
import type { Lesson, Prefs, Mode } from '../shared/types'
import { indexAt } from '../shared/training'
import { call, message } from './api'

export type Loop = '默认' | '单句循环' | '整篇循环' | 'A-B 循环'
export type Player = ReturnType<typeof usePlayer>
type AB = { a: number; b?: number }

// Study mounts one transport per open lesson. Keep the high-frequency audio clock out of React renders.
export function usePlayer(lesson: Lesson, prefs: Prefs, mode: Mode, review: boolean, onComplete: () => void) {
  const [audio] = useState(() => new Audio())
  const { cues, duration } = lesson
  const [index, setIndex] = useState(() => indexAt(cues, lesson.position))
  const [time, setTime] = useState(lesson.position)
  const [playing, setPlaying] = useState(false)
  const [loop, setLoop] = useState<Loop>('默认')
  const [ab, setAB] = useState<AB>()
  const [left, setLeft] = useState(1)
  const [waiting, setWaiting] = useState(false)
  const state = useRef({
    index,
    loop,
    ab,
    mode,
    cues,
    prefs,
    start: 0,
    elapsed: 0,
    repeats: 0,
    wait: 0,
    stop: false,
    lastUI: 0,
    lastMedia: 0,
    locked: false,
    finished: false,
  })
  const s = state.current
  Object.assign(s, { mode, cues, prefs })
  const cue = cues[index]
  function update(i: number) {
    s.index = i
    setIndex(i)
  }
  function clearWait() {
    if (s.wait) {
      window.clearTimeout(s.wait)
      s.wait = 0
      setWaiting(false)
    }
  }
  function flush(done = false) {
    const c = s.cues[s.index]
    if (!s.elapsed && !audio.readyState) return
    if (done) s.finished = true
    const resume = s.finished ? 0 : s.stop && c ? c.start : audio.currentTime
    void call('listen', lesson.id, review ? null : resume, s.elapsed, c?.id || '', done && !review)
    s.elapsed = 0
    if (done && !review) onComplete()
  }
  function count() {
    const now = performance.now(),
      t = audio.currentTime
    // Count elapsed listening time, excluding pauses, buffering, seeks and loop gaps.
    if (s.start && !audio.seeking && t > s.lastMedia)
      s.elapsed += Math.min((now - s.start) / 1000, (t - s.lastMedia) / audio.playbackRate + 0.025)
    s.start = now
    s.lastMedia = t
  }
  function pause() {
    clearWait()
    if (!audio.paused) count()
    audio.pause()
    s.start = 0
    setPlaying(false)
  }
  function start() {
    clearWait()
    s.stop = false
    s.finished = false
    s.start = performance.now()
    s.lastMedia = audio.currentTime
    audio.play().catch(e => {
      if (e.name !== 'AbortError') message('播放失败，请检查音频文件或输出设备')
    })
  }
  function position(t: number) {
    s.stop = false
    s.finished = false
    s.lastMedia = Math.max(0, Math.min(duration, t))
    audio.currentTime = s.lastMedia
    setTime(s.lastMedia)
  }
  function resetRepeat() {
    s.repeats = 0
    setLeft(1)
  }
  function jump(i: number, play = true, once = false) {
    const c = s.cues[i]
    if (!c) return
    pause()
    flush()
    resetRepeat()
    if (s.loop === 'A-B 循环' || s.ab) chooseLoop('默认')
    s.locked = once
    update(i)
    position(c.start)
    if (play) start()
  }
  function toggle() {
    if (!audio.paused || s.wait) {
      pause()
      setTime(audio.currentTime)
      flush()
      return
    }
    const c = s.cues[s.index]
    if (s.loop === 'A-B 循环' && s.ab?.b && (audio.currentTime >= s.ab.b || audio.currentTime < s.ab.a)) {
      position(s.ab.a)
      update(indexAt(s.cues, s.ab.a))
    } else if (s.stop || audio.ended || audio.currentTime >= duration - 0.005) {
      const single = s.loop === '单句循环' || (s.mode !== '泛听' && s.loop === '默认')
      if (c && single) {
        jump(s.index)
        return
      }
      if (audio.ended || audio.currentTime >= duration - 0.005) {
        position(0)
        update(0)
      }
    }
    s.locked = false
    start()
  }
  function seek(target: number) {
    const wasPlaying = !audio.paused || !!s.wait
    pause()
    flush()
    resetRepeat()
    const t = Math.max(0, Math.min(duration - 0.001, target))
    if (s.loop === 'A-B 循环' && s.ab && (t < s.ab.a || t >= (s.ab.b ?? duration))) chooseLoop('默认')
    s.locked = false
    position(t)
    update(indexAt(s.cues, t))
    if (wasPlaying) start()
  }
  function chooseLoop(l: Loop) {
    s.loop = l
    setLoop(l)
    resetRepeat()
    s.locked = false
    if (l !== 'A-B 循环') {
      s.ab = undefined
      setAB(undefined)
    }
  }
  function mark() {
    if (s.ab?.b) {
      chooseLoop('默认')
      return
    }
    if (!s.ab) {
      chooseLoop('默认')
      s.ab = { a: audio.currentTime }
      setAB(s.ab)
    } else {
      if (audio.currentTime - s.ab.a < 0.15) {
        message('请在 A 点之后至少 0.15 秒设置 B 点')
        return
      }
      s.ab = { ...s.ab, b: audio.currentTime }
      setAB(s.ab)
      chooseLoop('A-B 循环')
      seek(s.ab.a)
      start()
    }
  }
  function later(fn: () => void) {
    pause()
    if (!s.prefs.gap) {
      fn()
      return
    }
    setWaiting(true)
    s.wait = window.setTimeout(() => {
      s.wait = 0
      setWaiting(false)
      fn()
    }, s.prefs.gap * 1000)
  }
  function tick() {
    if (s.wait || audio.seeking || (audio.paused && !audio.ended) || s.stop) return
    count()
    const t = audio.currentTime,
      now = performance.now()
    if (now - s.lastUI > 65) {
      setTime(t)
      s.lastUI = now
    }
    if (s.elapsed >= 3) flush()
    const c = s.cues[s.index],
      last = s.index === s.cues.length - 1
    const single = s.locked || s.loop === '单句循环' || (s.mode !== '泛听' && s.loop === '默认')
    const segment = single || s.prefs.repeat > 1 || s.prefs.gap > 0
    if (s.loop === 'A-B 循环' && s.ab?.b) {
      if (t >= s.ab.b || audio.ended) {
        position(s.ab.a)
        update(indexAt(s.cues, s.ab.a))
        start()
        return
      }
    } else if (c && segment && (t >= c.end - 0.009 || audio.ended)) {
      if (s.loop === '单句循环' || s.repeats + 1 < s.prefs.repeat) {
        s.repeats++
        setLeft(s.repeats + 1)
        later(() => {
          position(c.start)
          start()
        })
        return
      }
      resetRepeat()
      if (single) {
        pause()
        s.stop = true
        s.locked = false
        setTime(c.end)
        flush(last && c.end >= duration - 0.5)
        return
      }
      if (!last) {
        flush()
        later(() => {
          update(s.index + 1)
          position(s.cues[s.index].start)
          start()
        })
        return
      }
      if (s.loop === '整篇循环') {
        flush(true)
        later(() => {
          position(0)
          update(0)
          start()
        })
        return
      }
    }
    if (audio.ended || t >= duration) {
      pause()
      s.stop = true
      flush(true)
      if (s.loop === '整篇循环') {
        position(0)
        update(0)
        start()
      } else setTime(duration)
      return
    }
    if (!segment || s.loop === 'A-B 循环') {
      const i = indexAt(s.cues, t)
      if (i !== s.index) {
        flush()
        // Keep the timeline on the same side of the sentence boundary as the transcript.
        setTime(t)
        update(i)
      }
    }
  }
  useEffect(() => {
    audio.preload = 'auto'
    audio.src = 'lesson://audio/' + lesson.id
    audio.onloadedmetadata = () => {
      if (lesson.position > 0 && audio.currentTime === 0) position(lesson.position)
    }
    audio.onplaying = () => setPlaying(true)
    audio.onpause = () => setPlaying(false)
    audio.onerror = () => message('无法载入音轨，请检查资料库文件')
    audio.onended = tick
    const timer = window.setInterval(tick, 16)
    const close = () => {
      pause()
      flush()
    }
    window.addEventListener('beforeunload', close)
    return () => {
      close()
      window.clearInterval(timer)
      window.removeEventListener('beforeunload', close)
      audio.onerror = null
      audio.removeAttribute('src')
      audio.load()
    }
  }, [audio])
  useEffect(() => {
    audio.playbackRate = audio.defaultPlaybackRate = prefs.rate
    audio.preservesPitch = true
    audio.volume = prefs.volume
  }, [prefs.rate, prefs.volume])
  useEffect(() => {
    pause()
    chooseLoop('默认')
    s.locked = false
  }, [mode])
  useEffect(() => {
    if (!s.stop || !cues[s.index]) update(indexAt(cues, audio.currentTime || time))
  }, [cues])
  return {
    index,
    time,
    playing,
    loop,
    ab,
    waiting,
    left,
    cue,
    audio,
    toggle,
    pause,
    jump,
    mark,
    seek,
    chooseLoop,
    replay: () => jump(s.index, true, true),
    next: () => jump(s.index + 1),
    prev: () => jump(s.index - 1),
  }
}
