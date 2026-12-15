import { useState, useRef, useEffect } from 'react'
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Repeat,
  Repeat1,
  ChevronDown,
  Volume2,
  VolumeX,
  Check,
  RotateCcw,
  RotateCw,
  SlidersHorizontal,
} from 'lucide-react'
import type { Lesson, Prefs } from '../shared/types'
import { format } from '../shared/training'
import { IconBtn, Pop } from './ui'
import type { Player } from './usePlayer'

function Wave({ peaks, p, duration }: { peaks: number[]; p: Player; duration: number }) {
  const ref = useRef<HTMLDivElement>(null)
  const [bars, setBars] = useState<number[]>([]),
    [hover, setHover] = useState<number>()
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const n = Math.max(1, Math.floor(entry.contentRect.width / 4))
      const values = Array.from({ length: n }, (_, i) => {
        const part = peaks.slice(Math.floor((i * peaks.length) / n), Math.ceil(((i + 1) * peaks.length) / n))
        return part.reduce((a, b) => a + b, 0) / Math.max(part.length, 1)
      })
      const peak = Math.max(0.01, ...values)
      setBars(values.map(value => Math.max(3, 100 * Math.pow(value / peak, 1.08))))
    })
    observer.observe(ref.current!)
    return () => observer.disconnect()
  }, [peaks])
  function ratio(e: React.PointerEvent<HTMLDivElement>) {
    const r = e.currentTarget.getBoundingClientRect()
    return Math.min(1, Math.max(0, (e.clientX - r.left) / r.width))
  }
  const pct = p.time / duration
  return (
    <div
      className="wave"
      ref={ref}
      role="slider"
      aria-label="音频波形"
      aria-valuemin={0}
      aria-valuemax={duration}
      aria-valuenow={p.time}
      onPointerDown={e => {
        e.currentTarget.setPointerCapture(e.pointerId)
        setHover(ratio(e))
      }}
      onPointerMove={e => setHover(ratio(e))}
      onPointerLeave={() => setHover(undefined)}
      onPointerUp={e => {
        p.seek(duration * ratio(e))
        setHover(undefined)
      }}
    >
      {bars.map((height, i) => {
        const t = (i * duration) / bars.length,
          active = p.cue && t >= p.cue.start && t < p.cue.end
        return (
          <i
            key={i}
            style={{ height: height + '%' }}
            className={i / bars.length < pct ? 'played' : active ? 'current' : ''}
          />
        )
      })}
      <b className="cursor" style={{ left: pct * 100 + '%' }} />
      {p.ab && (
        <b className="marker" style={{ left: (p.ab.a / duration) * 100 + '%' }}>
          A
        </b>
      )}
      {p.ab?.b && (
        <b className="marker" style={{ left: (p.ab.b / duration) * 100 + '%' }}>
          B
        </b>
      )}
      {hover !== undefined && (
        <span className="hover" style={{ left: hover * 100 + '%' }}>
          {format(hover * duration)}
        </span>
      )}
    </div>
  )
}
export function PlayerBar({
  lesson,
  p,
  prefs,
  save,
}: {
  lesson: Lesson
  p: Player
  prefs: Prefs
  save: (v: Partial<Prefs>) => void
}) {
  const { duration, cues, peaks } = lesson
  const mute = useRef(0.8)
  return (
    <section className="player">
      <Wave peaks={peaks} p={p} duration={duration} />
      <input
        type="range"
        aria-label="播放进度"
        className="timeline"
        min="0"
        max={duration}
        step=".01"
        value={p.time}
        onChange={e => p.seek(+e.target.value)}
        style={{ '--value': (p.time / duration) * 100 + '%' } as React.CSSProperties}
      />
      <div className="times row between">
        <strong>{format(p.time)}</strong>
        <span>
          {p.waiting
            ? '句间停顿'
            : p.ab
              ? `A  ${format(p.ab.a)}   ${p.ab.b ? 'B  ' + format(p.ab.b) : '等待 B 点'}`
              : p.loop !== '默认'
                ? p.loop
                : prefs.repeat > 1
                  ? `第 ${p.left} / ${prefs.repeat} 遍`
                  : ''}
        </span>
        <span>{format(duration)}</span>
      </div>
      <div className="transport">
        <div className="row">
          <Pop
            title="播放速度"
            button={
              <>
                <b>{prefs.rate.toFixed(2).replace(/0$/, '')}×</b>
                <ChevronDown size={13} />
              </>
            }
            align="left"
          >
            {[0.5, 0.75, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2].map(v => (
              <button key={v} onClick={() => save({ rate: v })}>
                {v}×{prefs.rate === v && <Check size={14} />}
              </button>
            ))}
          </Pop>
          <Pop
            title="循环方式"
            align="left"
            active={p.loop !== '默认'}
            button={p.loop === '单句循环' ? <Repeat1 size={19} /> : <Repeat size={19} />}
          >
            {(['默认', '单句循环', '整篇循环'] as const).map(l => (
              <button key={l} disabled={!cues.length && l === '单句循环'} onClick={() => p.chooseLoop(l)}>
                {l}
                {l === p.loop && <Check size={14} />}
              </button>
            ))}
          </Pop>
          <button
            title={p.ab?.b ? '取消 A-B 循环' : p.ab ? '设置 B 点' : '设置 A 点'}
            className={'ab ' + (p.ab ? 'active' : '')}
            onClick={p.mark}
          >
            {p.ab && !p.ab.b ? '设 B' : 'A-B'}
          </button>
        </div>
        <div className="row playGroup">
          <IconBtn icon={SkipBack} title="上一句" disabled={!p.index} onClick={p.prev} />
          <button className="skip" title="快退 5 秒" onClick={() => p.seek(p.time - 5)}>
            <RotateCcw size={21} />
            <b>5</b>
          </button>
          <button title={p.playing || p.waiting ? '暂停' : '播放'} className="play" onClick={p.toggle}>
            {p.playing || p.waiting ? (
              <Pause size={22} fill="currentColor" />
            ) : (
              <Play size={22} fill="currentColor" />
            )}
          </button>
          <button className="skip" title="快进 5 秒" onClick={() => p.seek(p.time + 5)}>
            <RotateCw size={21} />
            <b>5</b>
          </button>
          <IconBtn icon={SkipForward} title="下一句" disabled={p.index >= cues.length - 1} onClick={p.next} />
        </div>
        <div className="row volume">
          <IconBtn
            icon={prefs.volume ? Volume2 : VolumeX}
            title="静音 / 恢复"
            onClick={() => {
              if (prefs.volume) mute.current = prefs.volume
              save({ volume: prefs.volume ? 0 : mute.current })
            }}
          />
          <input
            type="range"
            min="0"
            max="1"
            step=".01"
            aria-label="音量"
            value={prefs.volume}
            onChange={e => save({ volume: +e.target.value })}
            style={{ '--value': prefs.volume * 100 + '%' } as React.CSSProperties}
          />
          <Pop
            title="训练选项"
            active={prefs.repeat > 1 || prefs.gap > 0}
            button={<SlidersHorizontal size={17} />}
          >
            <label>
              每句播放
              <select value={prefs.repeat} onChange={e => save({ repeat: +e.target.value })}>
                {Array.from({ length: 20 }, (_, i) => (
                  <option key={i} value={i + 1}>
                    {i + 1} 次
                  </option>
                ))}
              </select>
            </label>
            <label>
              句间停顿
              <select value={prefs.gap} onChange={e => save({ gap: +e.target.value })}>
                {[0, 0.5, 1, 1.5, 2, 3, 4, 5, 6, 8, 10, 15, 20, 30].map(v => (
                  <option key={v} value={v}>
                    {v} 秒
                  </option>
                ))}
              </select>
            </label>
          </Pop>
        </div>
      </div>
    </section>
  )
}
