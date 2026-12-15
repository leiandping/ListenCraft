import { useEffect, useRef, useState, type ReactNode, type ButtonHTMLAttributes } from 'react'
import { X, Check, ChevronDown, type LucideIcon } from 'lucide-react'
export function IconBtn({
  icon: Icon,
  title,
  className = '',
  size = 18,
  ...props
}: { icon: LucideIcon; title: string; size?: number } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" aria-label={title} title={title} className={'ib ' + className} {...props}>
      <Icon size={size} />
    </button>
  )
}
export function Modal({
  title,
  close,
  children,
  wide = false,
}: {
  title: string
  close: () => void
  children: ReactNode
  wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    ref.current?.showModal()
    return () => ref.current?.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className={wide ? 'wide' : ''}
      onCancel={close}
      onClick={e => {
        if (e.target === ref.current) close()
      }}
    >
      <section>
        <div className="row between">
          <h2>{title}</h2>
          <IconBtn icon={X} title="关闭" onClick={close} />
        </div>
        {children}
      </section>
    </dialog>
  )
}
export function Pop({
  button,
  children,
  align = 'right',
  title,
  up = false,
  active = false,
}: {
  button: ReactNode
  children: ReactNode
  align?: 'right' | 'left'
  title: string
  up?: boolean
  active?: boolean
}) {
  const [open, setOpen] = useState(false)
  const el = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const away = (e: MouseEvent) => {
      if (!el.current?.contains(e.target as Node)) setOpen(false)
    }
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('mousedown', away)
    window.addEventListener('keydown', key)
    return () => {
      window.removeEventListener('mousedown', away)
      window.removeEventListener('keydown', key)
    }
  }, [open])
  return (
    <div ref={el} className="pop">
      <button
        aria-label={title}
        title={title}
        aria-expanded={open}
        className={'popToggle ' + (open || active ? 'active' : '')}
        onClick={() => setOpen(!open)}
      >
        {button}
      </button>
      {open && (
        <div
          className={'menu ' + align + (up ? ' up' : '')}
          onClick={e => {
            if ((e.target as Element).closest('button')) setOpen(false)
          }}
        >
          {children}
        </div>
      )}
    </div>
  )
}
export function Options<T extends string>({
  list,
  value,
  change,
  title,
  align,
  icon: Icon,
}: {
  list: readonly T[]
  value: T
  change: (t: T) => void
  title: string
  align?: 'right' | 'left'
  icon?: LucideIcon
}) {
  return (
    <Pop
      title={title}
      align={align}
      button={
        <>
          {Icon && <Icon size={16} />}
          {value}
          <ChevronDown size={14} />
        </>
      }
    >
      {list.map(v => (
        <button key={v} onClick={() => change(v)}>
          {v}
          {v === value && <Check size={15} />}
        </button>
      ))}
    </Pop>
  )
}
export function Blank({
  icon: Icon,
  title,
  children,
}: {
  icon: LucideIcon
  title: string
  children?: ReactNode
}) {
  return (
    <div className="blank">
      <Icon size={34} />
      <h3>{title}</h3>
      {children}
    </div>
  )
}
export function Logo() {
  return (
    <svg width="32" height="32" viewBox="0 0 36 36" fill="none">
      <rect width="36" height="36" rx="10" fill="#6055de" />
      <path
        d="M7 16v4m5.5-9v14M18 7v22m5.5-17v12m5.5-8v4"
        stroke="white"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </svg>
  )
}
export function Cover({ intro = false }: { intro?: boolean }) {
  return (
    <svg className="cover" viewBox="0 0 80 80" fill="none" aria-hidden="true">
      <rect width="80" height="80" fill={intro ? '#b4c7f6' : '#d9d5ff'} />
      <circle cx="53" cy="24" r="13" fill={intro ? '#ffecd1' : '#fffcf0'} />
      <path d="M0 38l15-10 16 8 7-3 12 8 14-8 16 2v45H0" fill="#899cdb" />
      <path d="M0 48l16-4 8 3 23-6 33 9v30H0" fill="#6260b0" />
      <path d="M0 56c30 1 36-6 53-5l27 4v25H0" fill="#393b79" />
      {intro ? (
        <>
          <path d="M0 71l80-11M0 76l80-13" stroke="#aaa3e5" strokeWidth="1.6" />
          <path d="M0 49l53 1q8 0 12 4l7 5q2 2-1 2L0 69Z" fill="#f7f4fb" />
          <path d="M0 63l71-4 1 1-72 7" fill="#ed8853" />
          <path d="M0 53h49l3 4-52 2M55 53l7 .4 5 3.2-9 .3" fill="#282b58" />
          <path d="M9 51v9m11-9v9m11-9v9m11-9v9" stroke="#f7f4fb" strokeWidth="2" />
          <path d="M7 16h19m-14 3h21M63 12h15" stroke="#eff4ff" strokeWidth="1.3" strokeLinecap="round" />
        </>
      ) : (
        <path
          d="M22 34v10m9-18v25m9-31v38m9-30v22m9-15v8"
          stroke="white"
          strokeLinecap="round"
          strokeWidth="5"
        />
      )}
    </svg>
  )
}
