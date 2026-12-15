import { contextBridge, ipcRenderer, webUtils } from 'electron'
import type { Commands } from './main'
import type { Task } from '../shared/types'
const bridge = {
  async call<K extends keyof Commands>(
    op: K,
    ...args: Parameters<Commands[K]>
  ): Promise<Awaited<ReturnType<Commands[K]>>> {
    const result = await ipcRenderer.invoke('invoke', op, args)
    if (result.error) throw Error(result.error)
    return result.value
  },
  onTask(cb: (t: Task) => void) {
    const listener = (_: Electron.IpcRendererEvent, t: Task) => cb(t)
    ipcRenderer.on('task', listener)
    return () => {
      ipcRenderer.removeListener('task', listener)
    }
  },
  file: (f: File) => webUtils.getPathForFile(f),
}
export type Bridge = typeof bridge
contextBridge.exposeInMainWorld('lc', bridge)
