import { useState } from 'react'
import { FolderOpen, RefreshCw, Plug, Check } from 'lucide-react'
import { models, actions, hotkeys, type Action, type Prefs, type Model, type Device } from '../shared/types'
import { keyName } from './Study'
import { call, message } from './api'
type Props = {
  prefs: Prefs
  save: (patch: Partial<Prefs>, secret?: string) => Promise<void>
  gpu: boolean
  installed: string[]
  focusAI: boolean
}
export function Settings({ prefs, save, gpu, installed, focusAI }: Props) {
  const [url, setUrl] = useState(prefs.url),
    [modelName, setModel] = useState(prefs.modelName),
    [params, setParams] = useState(prefs.params)
  const [secret, key] = useState(''),
    [clear, wipe] = useState(false),
    [testing, test] = useState(false)
  const [status, setStatus] = useState(''),
    [error, fail] = useState('')
  const [tab, select] = useState(focusAI ? 'AI 服务' : '通用设置')
  async function commit(connect: boolean) {
    test(true)
    setStatus('')
    fail('')
    try {
      await save({ url, modelName, params }, clear ? '' : secret.trim() || undefined)
      key('')
      wipe(false)
      if (connect) {
        setStatus('配置已保存，正在连接…')
        await call('test')
      }
      setStatus(connect ? '连接成功，模型已返回消息' : '已保存到本机')
    } catch (e) {
      fail((e as Error).message)
      setStatus('')
    } finally {
      test(false)
    }
  }
  return (
    <main className="page scroll settings">
      <div className="pageHeading">
        <h1>设置</h1>
      </div>
      <div className="tabs row">
        {['通用设置', '语音识别', 'AI 服务', '键盘快捷键'].map(t => (
          <button key={t} className={tab === t ? 'selected' : ''} onClick={() => select(t)}>
            {t}
          </button>
        ))}
      </div>
      {tab === '通用设置' ? (
        <>
          <div className="setting">
            <h3>界面主题</h3>
            <select value={+prefs.dark} onChange={e => save({ dark: e.target.value === '1' })}>
              <option value={0}>浅色</option>
              <option value={1}>深色</option>
            </select>
          </div>
          <div className="setting">
            <div>
              <h3>歌词同步动画</h3>
              <p>平滑过渡让字幕逐句渐变并滚动到中央。跟随系统时，动画取决于 Windows 设置。</p>
            </div>
            <select
              aria-label="歌词同步动画"
              value={prefs.lyricMotion}
              onChange={e => save({ lyricMotion: e.target.value as Prefs['lyricMotion'] })}
            >
              <option value="smooth">平滑过渡</option>
              <option value="system">跟随系统</option>
              <option value="off">关闭动画</option>
            </select>
          </div>
          <div className="setting">
            <h3>显示 AI 分析栏</h3>
            <input type="checkbox" checked={prefs.panel} onChange={() => save({ panel: !prefs.panel })} />
          </div>
          <div className="setting">
            <div>
              <h3>本地数据</h3>
              <p>学习记录、导入音频与下载的语音模型保存在本机。</p>
            </div>
            <button className="outline" onClick={() => call('dataDir')}>
              <FolderOpen />
              打开目录
            </button>
          </div>
          <div className="setting">
            <div>
              <h3>ListenCraft　V1.0.0</h3>
              <p>内置课程使用 Kokoro 合成朗读，随课讲义为预编内容。离线词典来自 ECDICT。</p>
            </div>
          </div>
        </>
      ) : tab === '语音识别' ? (
        <>
          <div className="setting">
            <div>
              <h3>导入后自动转写</h3>
              <p>已配对字幕的材料会直接使用字幕。</p>
            </div>
            <input type="checkbox" checked={prefs.autoASR} onChange={() => save({ autoASR: !prefs.autoASR })} />
          </div>
          <div className="setting">
            <div>
              <h3>Whisper 英文模型</h3>
              <p>较大的模型通常识别更准，初次使用会下载并校验。</p>
            </div>
            <select value={prefs.model} onChange={e => save({ model: e.target.value as Model })}>
              {models.map((m, i) => (
                <option key={m} value={m}>
                  {m} · {['74 MB', '141 MB', '465 MB', '1.43 GB'][i]}
                  {installed.includes(m) ? '　已安装' : ''}
                </option>
              ))}
            </select>
          </div>
          <div className="setting">
            <div>
              <h3>推理设备</h3>
              <p>
                {gpu
                  ? '已检测到 CUDA 运行环境，自动模式优先使用 GPU。'
                  : '未检测到 CUDA 11 cuBLAS，自动模式使用 CPU。'}
              </p>
            </div>
            <select value={prefs.device} onChange={e => save({ device: e.target.value as Device })}>
              <option value="auto">自动</option>
              <option value="cpu">CPU</option>
              <option value="gpu">GPU · NVIDIA CUDA</option>
            </select>
          </div>
          <p className="footnote">
            GPU 模式需要 NVIDIA 驱动和 CUDA 11.8 的 cuBLAS。自动模式会在 GPU 初始化失败时改用
            CPU。切换模型不会覆盖已保存的字幕。
          </p>
        </>
      ) : tab === 'AI 服务' ? (
        <div className="form">
          <p className="sub">
            使用兼容 OpenAI Chat Completions
            的服务。仅主动分析时发送英文文本和错词，不上传音频。连接测试会发送简短请求。
          </p>
          <label>
            API Base URL
            <input value={url} onChange={e => setUrl(e.target.value)} placeholder="https://api.openai.com/v1" />
          </label>
          <label>
            API Key
            <input
              type="password"
              autoComplete="new-password"
              value={secret}
              disabled={clear}
              onChange={e => key(e.target.value)}
              placeholder={prefs.hasKey ? '密钥已加密保存，留空保留现有密钥' : '本机免密服务可留空'}
            />
          </label>
          {prefs.hasKey && (
            <label className="inline">
              <input type="checkbox" checked={clear} onChange={() => wipe(!clear)} />
              清除已保存的密钥
            </label>
          )}
          <label>
            模型名称
            <input
              value={modelName}
              onChange={e => setModel(e.target.value)}
              placeholder="填写服务商提供的模型 ID"
            />
          </label>
          <label>
            请求参数（JSON）
            <textarea value={params} onChange={e => setParams(e.target.value)} spellCheck={false} />
          </label>
          <small>
            可设置 temperature、max_tokens 等。支持 JSON Schema 的服务可设置 {'{"strict_json":true}'}{' '}
            约束输出。密钥仅填写在 API Key 栏。
          </small>
          <div className="row">
            <button className="primary" disabled={testing} onClick={() => commit(false)}>
              <Check />
              保存设置
            </button>
            <button className="outline" disabled={testing} onClick={() => commit(true)}>
              <Plug />
              保存并测试连接
            </button>
            <span>{status}</span>
          </div>
          {error && <div className="error">{error}</div>}
        </div>
      ) : (
        <>
          <div className="row between toolbar">
            <span>选中输入框，按下新的快捷键即可保存。</span>
            <button className="outline" onClick={() => save({ keys: hotkeys })}>
              <RefreshCw />
              恢复默认
            </button>
          </div>
          {(Object.keys(actions) as Action[]).map(k => (
            <div className="setting" key={k}>
              <span>{actions[k]}</span>
              <input
                className="key"
                readOnly
                value={prefs.keys[k]}
                onKeyDown={e => {
                  if (e.key === 'Tab') return
                  e.preventDefault()
                  const combo = keyName(e)
                  if (!combo) return
                  if (Object.keys(prefs.keys).some(key => key !== k && prefs.keys[key as Action] === combo)) {
                    message('该快捷键已被使用')
                    return
                  }
                  void save({ keys: { ...prefs.keys, [k]: combo } })
                }}
              />
            </div>
          ))}
        </>
      )}
    </main>
  )
}
