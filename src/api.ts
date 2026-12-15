import type { Bridge } from '../desktop/preload'
declare global {
  interface Window {
    lc: Bridge
  }
}
export const call = window.lc.call
export function message(value: unknown) {
  window.dispatchEvent(
    new CustomEvent('toast', { detail: value instanceof Error ? value.message : String(value) })
  )
}
window.onunhandledrejection = e => {
  e.preventDefault()
  message(e.reason)
}
