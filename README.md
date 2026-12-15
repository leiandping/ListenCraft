# ListenCraft V1.0.0

本地优先的 Windows x64 英语听力训练软件。首次运行可以直接学习原创短课 **A Different Way to Work**。音频由 Kokoro 英文模型合成，10 句双语字幕和随课讲义预先编写。学习时长、练习记录、收藏和错题从用户的实际操作开始累计。

## 运行便携版

从 [GitHub Releases 获取 V1.0.0](https://github.com/leiandping/ListenCraft/releases/tag/v1.0.0)，选择 [Windows x64 便携包](https://github.com/leiandping/ListenCraft/releases/download/v1.0.0/ListenCraft-1.0.0-win-x64-portable.zip)。页面同时提供 [SHA-256 校验文件](https://github.com/leiandping/ListenCraft/releases/download/v1.0.0/ListenCraft-1.0.0-win-x64-portable.zip.sha256)。GitHub 自动生成的 Source code 仅供开发使用。

1. 在 Windows 10 或 11 x64 上完整解压 `ListenCraft-1.0.0-win-x64-portable.zip`。
2. 打开 `ListenCraft-1.0.0-win-x64` 文件夹，双击 `ListenCraft.exe`。请把 EXE、DLL、locales 和 resources 保留在一起。
3. 点击右上角「导入资料」或直接拖入音视频和字幕。首次打开也可按空格播放短课。

便携版免安装，内置 Electron、FFmpeg、Whisper Tiny 英文模型和离线英汉词典。无需注册、Python、Node.js 或云端账号。程序按当前 Windows 账户存储学习数据。压缩包旁有 SHA-256 校验文件。本版没有代码签名。遇到运行库缺失提示时，请安装 Microsoft Visual C++ 2015–2022 x64 可再发行组件。内置 x64 推理程序适合支持 AVX2 的处理器。

## 资料和播放

- 音频支持 MP3、WAV、M4A、FLAC、AAC、OGG、Opus、WMA。视频可导入 MP4、MOV、MKV、WebM、M4V、AVI。实际可用性取决于音轨编码。程序提取首条音轨，以 FLAC 保存应用副本，视频画面不会写入资料库。请为音轨副本和转写时的临时 WAV 预留磁盘空间。
- 批量导入时按文件主名匹配字幕。只选一份媒体和一份字幕时可以不同名。也可以打开资料后在标题旁「…」菜单中导入或替换字幕。SRT、VTT、LRC 直接使用时间轴，TXT 依据分句和词数估算，需人工校正。双语字幕推荐英文、中文各一行。字幕以 UTF-8 为首选，兼容常见 GB18030 和带 BOM 的 UTF-16LE 文件，单文件上限 12 MB。
- 在资料库中按名称或文件夹搜索，点击铅笔更改标题、分类或完成状态。通过文件夹筛选框旁的铅笔重命名或删除文件夹。删除文件夹会将资料移至未分类。删除单份资料会删除应用中的音轨副本及关联错题，源文件保留。
- 点击英文句子即可定位播放。拖动进度条或在真实波形上定位。支持 0.5× 至 2× 变速，播放时开启浏览器的保调功能。单句或整篇循环由循环菜单控制。「A-B」依次标记起点、终点和取消。结束点至少晚于起点 0.15 秒。音量旁的训练选项可设每句播放 1 至 20 次及停顿。
- 鼠标悬停句子后点击铅笔可改原文、译文与起止时间。拆分时先在英文中放置光标，时间可以指定，也可以按字数估算。拆分后的译文保留在前句。可将本句与下一句合并。时间支持秒数及 `00:01:02.345`。相邻句不允许重叠。标题旁「…」可导出 UTF-8 TXT 或 SRT。
- 有字幕的资料再次打开会直接加载结果。主动重新转写成功后会替换已有字幕，建议先导出 SRT 保留手动修改。
- 泛听、精听默认开启「歌词同步」。换句时上一句渐淡，下一句按字幕时间亮起，滚动到中心时逐渐减速。滚动距离较远时留出更多过渡时间，短句和倍速播放时依据可用时长缩短过渡。六级对话稿保留 M/W 分段，同一段内按句切换。双语字幕有译文时同步突出对应译文。暂停后保留当前位置。手动滚动后，点击左下角的句序（如「第 50 / 212 句」）可回到当前句，播放进度不变。
- 点击「歌词同步」可切换为「句首指针」，用句首或时间旁的标记提示位置。选择会保存在本机。同步精度取决于字幕时间戳，偏早或偏晚时可编辑对应句子的起止时间。
- 「设置 → 通用设置 → 歌词同步动画」默认选中「平滑过渡」，即使 Windows 关闭动画，字幕也会渐变和滚动。选择「跟随系统」可响应 Windows 的动画设置。选择「关闭动画」会直接切换并定位当前句。

## 六级对话稿

资料标题或所属文件夹含「六级」或「CET-6」时，泛听和精听默认显示对话稿。标题明确为四级或四六级混合资料时保留逐句显示。已导入的音频可以直接打开，无需重新转写。点击「对话稿」可以切回「逐句」，每份资料单独记住选择。

同一说话人的连续发言合成一段，M 表示男声，W 表示女声。常见考试说明与提问分开显示。逐句时间轴不变，点击段内任一句可定位播放。「歌词同步」只点亮当前句，切换时保持原有换行。双语模式将已有译文放在每段英文下方。

带 M、W 等前缀的字幕优先采用原标注。其余句子由本机在后台提取音高，按时间轴估计声线，并将音高数据缓存在本机数据库。音高接近、语音重叠、短句和字幕切分不准可能导致误判，缺少可用声音时显示问号。点击段首标签或「校正说话人」可修改单句、整段或恢复自动判断。如果一个时间段内含两人发言，可先在编辑器中拆分。手动或导入的标签随字幕导出，自动估计只用于显示。

## 五种训练

| 模式 | 用法 |
| --- | --- |
| 泛听 | 整篇连续播放，默认随换句平滑居中。可显示双语、英文、中文或隐藏字幕。 |
| 精听 | 默认播放到本句末尾暂停。可先隐藏字幕，听完再显示。 |
| 听写 | 隐藏原文和解析，按 Enter 提交，Shift + Enter 换行。显示正确、错误、遗漏和多余词。 |
| 填空 | 选择简单、中等、困难或自定义比例。优先挖去历史高频错词、已有讲义或 AI 标出的重点词及搭配。 |
| 跟读 | 播放原音，授权麦克风后录制并回放。仅保留当前句的本次录音，切换后释放。V1.0.0 无发音打分。 |

听写使用词级 Levenshtein 动态规划进行序列对齐。正确率为正确词数除以对齐总列数，额外词计入分母。默认忽略大小写及外围标点，保留单词内部的撇号和连字符。填空按空位独立对齐。错题本保留出错时的句子和时间边界、最近错答、错词、出错次数和每次听写正确率的平均值。原片段引用保存在资料库中的音轨，可在字幕修改后继续复练。

双击、右击或选中原文中的词可查词。未收录的词可以手填。生词本中可调节掌握程度、返回来源句子和移除词条。统计页按本地日期汇总实际播放时长、已完成资料、练过的不同句子、生词、连续学习天数、近 14 天图表和高频错词。播放到结尾会标记完成，也可手动调整。听写正确率按每次提交的正确率取平均，填空单独记录。

| 默认按键 | 功能 |
| --- | --- |
| Space | 播放 / 暂停 |
| ↑ / ↓ | 上一句 / 下一句 |
| ← / → | 后退 / 前进 5 秒 |
| R / L | 重播本句 / 切换单句循环 |
| V | 切换原文可见性 |
| Ctrl + I | 折叠 / 显示分析栏 |
| F11 | 全屏 / 退出全屏 |

在「设置 → 键盘快捷键」中点选输入框后按新组合键。文本输入时保留空格和普通字符，使用界面按钮或 Ctrl、Alt 组合键控制播放。

## 本地语音识别

「设置 → 语音识别」提供 tiny.en、base.en、small.en、medium.en。内置 Tiny 可直接离线使用。首次用其他模型时从 Hugging Face 的 ggerganov/whisper.cpp 仓库下载，失败时尝试 hf-mirror.com，验证 SHA-256 后写入用户模型目录。也可提前将同名原版 `ggml-base.en.bin`、`ggml-small.en.bin` 或 `ggml-medium.en.bin` 放在用户数据的 `models` 目录。大模型需要更多磁盘、内存和推理时间。

- 自动模式在检测到 NVIDIA 驱动及 CUDA 11 cuBLAS 后优先使用 CUDA，启动或推理失败时回退 CPU。CUDA 模式需可用的 NVIDIA GPU、驱动和 CUDA 11.8 运行环境，`cublas64_11.dll` 及 `cublasLt64_11.dll` 应在 PATH 中。AMD 或 Intel 显卡的机器使用 CPU。
- 转写任务异步排队，可取消。进度由模型下载字节和 whisper-cli 的进度回调提供，短音频可能只更新一两次。句子按 Whisper 时间段、词元时间及标点整理，识别和切句可能有误。没有字幕的资料仍可播放。
- 若提示模型损坏或下载失败，可以切回内置 Tiny。若 CPU 推理启动失败，检查运行库及处理器指令集。受保护媒体或无声轨的视频可能无法导入。

## 兼容 AI 服务与隐私

在「设置 → AI 服务」填写 API Base URL、API Key、模型 ID 和 JSON 请求参数。Base URL 例如 `https://api.openai.com/v1` 或 `http://127.0.0.1:8080/v1`。程序追加 `/chat/completions`。远端只接受 HTTPS，本机回环地址可使用 HTTP。支持免密本地服务。更换服务地址需要重新输入或清除旧密钥。

```json
{"temperature": 0.2, "max_tokens": 1800}
```

「保存并测试连接」会发出一次短请求。支持 JSON Schema 的服务可以在参数中添加 `"strict_json": true`，程序将附加分析所需的结构约束。该选项默认关闭，避免不支持结构化输出的服务拒绝请求。若返回格式错误，检查模型的 JSON 能力及输出长度。无效分析会显示错误。

点击「分析当前句」或下拉菜单里的「批量分析整篇」才会向配置的服务发送所选英文原文及历史听写错词。批量分析按句串行，可在当前请求完成后停止。连接测试与实际分析可能产生服务商费用。AI 缓存键包含服务地址、模型、提示词、参数、原文及错词。命中缓存不会再次调用接口。AI 自然译文会填充空白翻译，已有译文保留。音频、录音和个人资料文件不会作为 AI 请求附件上传。发音分析依据文本推断，可能有误。内置短课的「随课讲义」独立于 AI 缓存。

Windows 上通过 Electron safeStorage 调用系统数据保护机制加密 API Key，渲染进程只读取是否保存。请勿把密钥放入 URL、普通请求参数、日志或源码。教材、错题、缓存和学习数据使用本地普通文件及 SQLite 存储，建议使用受保护的 Windows 账户。点击「设置 → 通用设置 → 打开目录」查看数据位置，默认为 `%APPDATA%\ListenCraft`。退出程序再备份整个目录，主要文件为 `listen.sqlite`、`media`、`models`。换电脑或 Windows 账户后可能需要重新填写密钥。

## 源码与开发

| 目录 | 职责 |
| --- | --- |
| `src/` | React + TypeScript，窗口、教材、五种训练、波形、录音和统计 |
| `shared/` | 类型、字幕解析与导出、时间定位、单词对齐、挖空算法 |
| `desktop/main.ts`、`preload.ts` | Electron 主进程、隔离的 IPC 桥、文件对话框和支持字节范围的音轨协议 |
| `desktop/store.ts` | Node SQLite、学习记录、只读词典和分析缓存 |
| `desktop/media.ts` | FFmpeg 子进程、PCM 峰值、模型管理、Whisper 推理队列 |
| `desktop/voices.ts`、`voiceWorker.ts`、`pitch.ts`、`shared/dialogue.ts` | 本地音高提取、缓存、六级材料判断和对话分段 |
| `desktop/ai.ts`、`notes.ts` | 兼容 API、凭据保护、结构校验和内置讲义 |
| `scripts/` | 资源准备、词典生成、可选的短课合成、esbuild 和 Windows 打包 |
| `tests/` | 算法单测、Electron 桌面集成测试和重启回归 |

采用原生 whisper.cpp，减少终端用户的 Python 依赖。HTML Audio 负责保调播放，FFmpeg 在导入时从 PCM 流提取峰值，直接绘制波形，避免前端为了显示波形解码整篇长音频。SQLite 使用 Electron 内置的 node:sqlite，省去原生扩展的 ABI 重编译。导入、转写和网络请求在渲染线程之外执行。

开发环境为 Windows x64、Node.js 24 和 npm。若从纯源码恢复资源，另需 Python 3.10+ 标准库、curl.exe 和 tar.exe。Python 用于生成只读离线词典。工作目录已包含准备好的资源时可跳过资源下载。网络受限时可通过 npm、curl 的常规代理配置获取依赖。

```powershell
npm ci
node node_modules/electron/install.js
npm run prepare:assets
npm run check
npm test
npm start
```

`scripts/lesson.py` 仅用于重新生成随课音频。仓库保留生成好的 `resources/lesson.flac` 和 `resources/lesson.json`。复现时使用 Python 3.12、numpy、sherpa-onnx 1.12.26 和解压后的 kokoro-en-v0_19 目录。运行 `python scripts/lesson.py <模型目录>`。该步骤不属于正常构建。

```powershell
npm run build
npm run test:desktop
npm run package
```

打包脚本将前端和主进程写入 app.asar，写入版本和图标，复制独立媒体引擎、模型和授权文件，然后压缩并测试 ZIP。`release` 下同时保留可直接启动的文件夹、便携 ZIP 和对应校验文件。仅生成目录可在 build 后使用 `node scripts/package.mjs --dir`。

以下命令将回归测试指向交付 EXE。测试使用独立数据目录和音频文件驱动的虚拟输入设备，不读取真实麦克风或个人资料库。

```powershell
$env:LC_EXE = (Resolve-Path '.\release\ListenCraft-1.0.0-win-x64\ListenCraft.exe').Path
npm run test:desktop
Remove-Item Env:LC_EXE
Get-FileHash .\release\ListenCraft-1.0.0-win-x64-portable.zip -Algorithm SHA256
```

## V1.0.0 验证与边界

开发机为 Windows 10 x64。已实际运行桌面程序测试音频与视频导入、播放定位、转写、听写重练、录音回放、字幕编辑导出和本地记录。另以本机 llama.cpp 的 OpenAI 兼容服务和 Qwen2.5-1.5B-Instruct 测试连接、批量分析及缓存。该测试服务与大语言模型不随应用分发。尚未在独立的 Windows 11 设备、NVIDIA CUDA 环境和物理麦克风上验收。使用其他 API 时，输出质量、参数支持和费用取决于实际服务。

第三方组件包括 [Electron](https://github.com/electron/electron)、[React](https://github.com/facebook/react)、[Lucide](https://github.com/lucide-icons/lucide)、[FFmpeg LGPL 构建](https://github.com/FFmpeg-Builds/FFmpeg-Builds)、[FFmpeg 源码](https://github.com/FFmpeg/FFmpeg/tree/09108af8f4)、[whisper.cpp](https://github.com/ggml-org/whisper.cpp/tree/v1.8.2)、[Whisper](https://github.com/openai/whisper)、[ECDICT](https://github.com/skywind3000/ECDICT)。朗读使用 [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M)。相关授权文件随包保存在程序根目录及 `resources/resources/licenses` 中。
