import { useCallback, useLayoutEffect, useRef, useSyncExternalStore } from 'react'
import type { Cue, Mode, Prefs } from '../shared/types'

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
function subscribeMotion(onChange: () => void) {
  reducedMotion.addEventListener('change', onChange)
  return () => reducedMotion.removeEventListener('change', onChange)
}

export function useSubtitleFollow(
  mode: Mode,
  view: string,
  cue: Cue | undefined,
  rate: number,
  lyrics: boolean,
  lyricMotion: Prefs['lyricMotion'],
  layout?: unknown
) {
  // Use one decision for both the CSS crossfade and the scroll animation.
  const reduce = useSyncExternalStore(subscribeMotion, () => reducedMotion.matches)
  const motion = lyrics ? lyricMotion : 'system'
  const animate = motion === 'smooth' || (motion === 'system' && !reduce)
  const list = useRef<HTMLDivElement>(null)
  const current = useRef<HTMLElement | null>(null)
  const recenter = useRef<(() => void) | null>(null)
  const lastView = useRef('')
  const item = useCallback((node: HTMLElement | null) => {
    current.current = node
  }, [])

  useLayoutEffect(() => {
    const box = list.current
    const row = current.current
    if (!box || !row || !cue) {
      lastView.current = ''
      return
    }

    const position = () => row.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop
    const viewKey = [mode, view, lyrics, !!layout].join('-')
    const changedView = lastView.current !== viewKey
    lastView.current = viewKey
    const cueMs = ((cue.end - cue.start) / rate) * 1000
    // Let short cues at high playback speeds settle before the next handoff.
    if (lyrics) box.style.setProperty('--lyric-fade', Math.round(Math.min(360, cueMs * 0.42)) + 'ms')
    let frame = 0
    let lastTarget = -1
    const cancel = () => cancelAnimationFrame(frame)
    const follow = (instant = false) => {
      // For a wrapped dialogue sentence, centre its own fragments, never the entire speaker turn.
      const room = box.clientHeight - row.getBoundingClientRect().height
      const inset = lyrics ? Math.max(16, room / 2) : Math.max(0, room * 0.44)
      const target = Math.max(0, Math.min(position() - inset, box.scrollHeight - box.clientHeight))
      // ResizeObserver also reports the initial size. Don't restart a scroll already in flight.
      if (Math.abs(target - lastTarget) < 0.8) return
      lastTarget = target
      cancel()
      const start = box.scrollTop
      const distance = target - start
      if (Math.abs(distance) < 0.8) return
      if (instant || Math.abs(distance) > box.clientHeight || !animate) {
        box.scrollTop = target
        return
      }
      const duration = lyrics
        ? Math.min(760, 420 + 28 * Math.sqrt(Math.abs(distance)), cueMs * 0.72)
        : Math.min(440, Math.max(130, cueMs * 0.56))
      let started: number | undefined
      const step = (now: number) => {
        started ??= now
        const t = Math.min(1, (now - started) / duration)
        // Ease into the move and leave more time for braking. The final speed and acceleration are zero.
        const progress = lyrics ? 1 - (1 - t) ** 3 * (1 + 3 * t) : 0.5 - Math.cos(Math.PI * t) / 2
        box.scrollTop = start + distance * progress
        if (t < 1) frame = requestAnimationFrame(step)
      }
      frame = requestAnimationFrame(step)
    }
    // A manual return must also work after scrolling away while paused on the same cue.
    recenter.current = () => {
      lastTarget = -1
      follow()
    }
    const keepVisible = () => {
      const top = position()
      if (top < box.scrollTop + 8 || top + row.offsetHeight > box.scrollTop + box.clientHeight) follow()
    }
    const sync = lyrics || mode === '泛听' ? () => follow() : keepVisible
    if (changedView) follow(true)
    else sync()
    const sizes = new ResizeObserver(sync)
    sizes.observe(box)
    // Inline spans do not report size changes to ResizeObserver.
    sizes.observe(row.classList.contains('utterance') ? row.parentElement! : row)
    box.addEventListener('wheel', cancel, { passive: true })
    box.addEventListener('pointerdown', cancel)
    return () => {
      recenter.current = null
      cancel()
      sizes.disconnect()
      box.removeEventListener('wheel', cancel)
      box.removeEventListener('pointerdown', cancel)
    }
  }, [mode, view, cue?.id, cue?.start, cue?.end, rate, lyrics, layout, animate])

  return { list, item, animate, locate: () => recenter.current?.() }
}
