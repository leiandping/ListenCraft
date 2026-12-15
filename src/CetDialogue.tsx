import { Fragment, useEffect, useMemo, useState } from 'react'
import type { Cue, Lesson } from '../shared/types'
import { dialogueTurns, isCet6, predictVoices, speakerNames, type Turn } from '../shared/dialogue'
import { format } from '../shared/training'
import { call, message } from './api'

export const layouts = ['对话稿', '逐句'] as const
export function useCetDialogue(lesson: Lesson, visible: boolean, view: string) {
  const key = 'cet6-layout-' + lesson.id
  const [layout, setLayout] = useState<(typeof layouts)[number]>(() =>
    localStorage.getItem(key) === '逐句' ? '逐句' : '对话稿'
  )
  const [track, storeTrack] = useState<Uint16Array>()
  const eligible = isCet6(lesson)
  const enabled = eligible && visible && layout === '对话稿' && view !== '隐藏字幕' && lesson.cues.length > 0
  const needsAudio = enabled && lesson.cues.some(c => !c.speaker)
  useEffect(() => {
    if (!needsAudio || track) return
    let live = true
    call('voices', lesson.id)
      .then(pitch => {
        if (live) storeTrack(new Uint16Array(pitch))
      })
      .catch(() => {
        if (live) {
          storeTrack(new Uint16Array())
          message('声线分析失败，可点击段首手动标注说话人')
        }
      })
    return () => {
      live = false
    }
  }, [needsAudio, lesson.id, track])
  const pending = needsAudio && !track
  const turns = useMemo(() => {
    if (!enabled || pending) return
    return dialogueTurns(lesson.cues, track ? predictVoices(lesson.cues, track) : [])
  }, [enabled, pending, lesson.cues, track])
  function change(v: (typeof layouts)[number]) {
    setLayout(v)
    localStorage.setItem(key, v)
  }
  return { eligible, layout, change, turns, pending }
}

type Props = {
  turns: Turn[]
  lines: Cue[]
  index: number
  view: string
  lyrics: boolean
  item: (el: HTMLElement | null) => void
  choose: (line: Cue, index: number, e: React.MouseEvent) => void
  edit?: (i: number) => void
  lookup: (line: Cue, word: string) => void
  words: React.ComponentType<{ text: string }>
}
export function CetDialogue({
  turns,
  lines,
  index,
  view,
  lyrics,
  item,
  choose,
  edit,
  lookup,
  words: Words,
}: Props) {
  const english = view !== '中文翻译'
  return (
    <article className="dialogue" aria-label="六级对话稿">
      {turns.map(({ role, indices }) => {
        const first = indices[0]
        const current = indices.includes(index)
        const label = role === '?' ? '待确认' : speakerNames[role]
        const estimated = (role === 'M' || role === 'W') && indices.some(i => !lines[i].speaker)
        const tag = role === 'N' ? '旁白' : role === 'Q' ? '题目' : role + ':'
        const hasZh = indices.some(i => lines[i].zh)
        return (
          <div className="turn" key={lines[first].id} data-current={current || undefined}>
            <button
              className={'turnLabel ' + (role === 'N' || role === 'Q' ? 'narrator' : '')}
              disabled={!edit}
              onClick={() => edit?.(current ? index : first)}
              title={label + (estimated ? '（声线估计）' : '') + ' · 点击校正说话人'}
            >
              {tag}
            </button>
            <div className="turnBody">
              <p className={english ? 'turnEnglish' : 'turnChinese'}>
                {indices.map(i => {
                  const c = lines[i]
                  return (
                    <Fragment key={c.id}>
                      {i !== first && ' '}
                      <span
                        ref={i === index ? item : null}
                        className="utterance"
                        aria-current={i === index ? 'true' : undefined}
                        data-index={i}
                        title={format(c.start) + ' · 点击播放'}
                        onClick={e => choose(c, i, e)}
                        onContextMenu={e => {
                          e.preventDefault()
                          const w = (e.target as HTMLElement).dataset.word
                          if (w) lookup(c, w)
                          else edit?.(i)
                        }}
                      >
                        {i === index && !lyrics && <span className="cueMarker" aria-hidden="true" />}
                        {english ? <Words text={c.text} /> : c.zh || '暂无译文'}
                      </span>
                    </Fragment>
                  )
                })}
              </p>
              {view === '双语字幕' && hasZh && (
                <p className="turnTranslation">
                  {indices.map(
                    i =>
                      lines[i].zh && (
                        <span
                          key={lines[i].id}
                          data-current={i === index || undefined}
                          onClick={e => choose(lines[i], i, e)}
                        >
                          {lines[i].zh}{' '}
                        </span>
                      )
                  )}
                </p>
              )}
            </div>
          </div>
        )
      })}
    </article>
  )
}
