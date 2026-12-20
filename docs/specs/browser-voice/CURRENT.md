# TeamSpeak 6 网页端现状与接手入口

2026-12-18（上海） · 分支 `main` · 整理前提交 `8c3a1fe`

目标是让网页端与仓库指定的 TeamSpeak 6 Windows 客户端在可见界面、交互时序、音频和服务器行为上逐项一致。当前已具备 TS3 访客客户端的主要功能。按[项目规格](spec.md)核对，全客户端验收通过 **0/6**，组件证据 **13/413**，原生接口证据 **0/338**。

## 接手摘要

[网页验收清单](web-scope.md)共 16 项，当前版本 9 项通过、7 项待验。每项按实际测试条件计数。原版的组件、接口和整体验收沿用上方口径。

| 问题 | 本轮核对结果 |
|---|---|
| 能实际用哪些功能 | 已有访客连接、书签、多连接、语音、网页端 WebRTC AEC3 回声消除与 AudioWorklet 内 GMM VAD、频道树、私聊、录音、成员资料、权限操作以及密语错误和删除频道边界的分项记录。可从[续做计划](../../plans/ts6-web-replica-continuation-plan-20261214.md)查验各项范围。 |
| 目前差在哪里 | 首启与详情已有逐项差分。主要缺口是原版同状态整页与动态交互、真实设备双端收听、myTeamSpeak 认证与同步、视频通话和屏幕共享。原版直播入口与传输的区别见[设置和媒体](#2026-年-12-月-14-日设置页与访客回归)。 |
| 代码在哪儿生效 | 正式入口 `https://primaryuan.top:2029/` 使用 `voice-20261218.3-select`。Nginx 代理到 `127.0.0.1:2030`，默认地址 `primaryuan.top` 可编辑。本地开发使用 2027。 |
| 哪份验证最新 | [全量回归](../../../artifacts/voice-deploy-voice-20261218.3-select/full.log) **2,034/2,034**，[类型检查](../../../artifacts/voice-deploy-voice-20261218.3-select/typecheck.log)通过。 |
| 如何恢复 | [当前源码包](../../../artifacts/voice-deploy-voice-20261218.3-select/candidate.bundle) 对应分支 `recovery/voice-20261218.3-select`。[上一版源码包](../../../artifacts/voice-round2-20261218/candidate.bundle) 对应 `recovery/voice-20261218.2-capture`。启动脚本和 Nginx 配置备份见[发布记录](../../../artifacts/voice-deploy-voice-20261218.3-select/deployment-after.json)。 |

## 12 月 18 日 14:59 正式站开放自选服务器

- 正式启动脚本 `D:\Service\ts-voice\START-VOICE.cmd` 设置 `TSWEB_LOCK_SERVER=false` 和 `TSWEB_PUBLIC_SERVER_HOST=primaryuan.top`。默认域名使用 9987 时转到原服并保留连接队列。其他目标须为公网 IPv4 或可解析到公网 IPv4 的域名，可指定 UDP 端口。恢复固定服时将锁定开关设为 `true` 并重启网关。
- [隔离路由验证](../../../artifacts/voice-deploy-voice-20261218.3-select/preflight.json)覆盖自填端口与内网拦截。[正式站浏览器检查](../../../artifacts/voice-deploy-voice-20261218.3-select/https-runtime.json)覆盖访客入口、地址编辑和切服清除密码。[网页双栈](../../../artifacts/voice-deploy-voice-20261218.3-select/dual-stack.json)及[自有服务器域名与公网 IP 入服](../../../artifacts/voice-deploy-voice-20261218.3-select/join.json)从服务主机验证。第三方服务器及独立外网双向通话待验。

## 12 月 18 日 11:39 麦克风超时恢复与构建复验

- **恢复演练**。原仓库为浅克隆，独立基线以 `34c1d0b` 为根提交，保留 1,119 份文件的原始字节。含原工作区的 20 份修改及 1,026 份新增文件。另有 74 项安装包、旧调试脚本、缓存和散文件按路径、大小和 SHA-256 登记。使用独立索引建立恢复分支，日常开发仍在 `main`。恢复到新目录时执行 `git -c core.autocrlf=false clone --branch recovery/voice-20261218.2-capture artifacts/voice-round2-20261218/candidate.bundle <新目录>`。使用锁定依赖构建。核对流程见[恢复脚本](../../../artifacts/voice-round2-20261218/restore.mjs)。演练复用了项目依赖并逐项核对发布依赖的哈希。旧版需要从依赖补齐 63 个 KaTeX 和 Pele 资源，本版构建自动复制。
- **麦克风恢复**。浏览器授权请求或音轨约束挂起后，旧操作会阻塞下一次选择设备。[两个回归用例](../../../artifacts/voice-round2-20261218/red.log)均已复现。暂停时重建采集和音轨设置的等待队列，保留过期请求的音轨清理。启动超时后等待设备变化或主动选择再重试。[Chrome 模拟](../../../artifacts/voice-round2-20261218/voice-20261218.2-capture-timeout2.json)从连接到提示约 10.39 秒，首次只请求一次，设备变化后恢复，迟到音轨已停止。
- **隔离联测**。[四人重连和互听](../../../artifacts/voice-round2-20261218/candidate-light.json)通过。旧联测用过期帧类型计数导致首轮误报，现使用网页协议解析器逐发言人核对。合成按键发话到接收端 AudioWorklet 首响，本地 12 次中位数 74 ms、P95 94 ms，接收侧注入 40 至 100 ms 延迟和每轮丢 3 帧时中位数 170 ms、P95 215 ms。36 帧均触发补偿。另一次[持续发话](../../../artifacts/voice-round2-20261218/voice-20261218.2-capture-sustain.json)90 秒发送 4,501 帧，18 次采样均有声音，模拟失焦后静默。真实硬件、系统后台和 8 小时通话仍待验。
- **发布**。更新 `audio.js` 和 `main.js`，Nginx 热重载，回滚目标为 `voice-20261218.1-p0-p1`。[发布记录](../../../artifacts/voice-deploy-voice-20261218.2-capture/deployment-after.json) · [1,783 份文件及两个网页资源回读](../../../artifacts/voice-deploy-voice-20261218.2-capture/verified.json) · [54 项资源、Accept 与 WSS](../../../artifacts/voice-deploy-voice-20261218.2-capture/https-runtime.json) · [服务器本机双栈](../../../artifacts/voice-deploy-voice-20261218.2-capture/dual-stack.json)

## 12 月 18 日独立复验与修复

上海时间 02:33 发布 `voice-20261218.1-p0-p1`，回滚目标为 `voice-20261217.9-p0-p1`。前版在三浏览器常规语音测试中通过 23 项，独立复验又发现两处缺陷。补充的三个回归用例在[修复前](../../../artifacts/review-fix-20261218/before.log)均失败，[修复后](../../../artifacts/review-fix-20261218/after.log)该组 28 项全部通过。

- **P0 整段丢失**。前版收到精确结束包后又收到普通停话通知，重排器丢失边界。解码器已释放时，下一段的结束包也未推进序号。[前版短句测试](../../../artifacts/review-20261217-9/voice-20261217.9-p0-p1-short.json)中下一句开头误补 4 帧和 2 帧。现保留精确边界，并对已知流按 32 位回绕规则推进序号。[短句](../../../artifacts/review-fix-20261218/voice-20261218.1-p0-p1-short.json)、[整段 27 帧](../../../artifacts/review-fix-20261218/voice-20261218.1-p0-p1-whole.json)、[丢 0、1、3、0 个尾帧](../../../artifacts/review-fix-20261218/voice-20261218.1-p0-p1-tail.json)均通过。
- **网关发送队列**。在隔离 Node 进程模拟 WebSocket 的 bufferedAmount。32,767 字节时正常收音，32,768 和 36,864 字节时音频丢弃、结束包送达。恢复后[前版](../../../artifacts/review-fix-20261218/voice-20261217.9-p0-p1-pressure.json)两轮各误补 3 帧，[新版](../../../artifacts/review-fix-20261218/voice-20261218.1-p0-p1-pressure.json)两轮均无误补。
- **P1 首次进入频道**。[前版第二个浏览器](../../../artifacts/review-20261217-9/dual.json)连接时收到占位频道 0，实际已在频道 1，右侧仍显示服务器资料。现等到本人频道和频道树齐全后选中一次，允许由本人快照补全频道。[两种到达顺序与手选优先](../../../artifacts/review-fix-20261218/voice-20261218.1-p0-p1-selection.json)、[双浏览器切换与断开](../../../artifacts/review-fix-20261218/dual.json)通过。核对当前行、选中行、聊天按钮和可见输入框。[聊天区截图](../../../artifacts/review-fix-20261218/voice-20261218.1-p0-p1-channels-first.png)
- **隔离语音**。[三个 Chrome 上下文](../../../artifacts/review-fix-20261218/same-channel.json)用合成音频通过 23 项，含双向收发、Opus 重启、44.1 kHz 回退、Music 立体声及密语隔离。[连续按键发话](../../../artifacts/review-fix-20261218/voice-20261218.1-p0-p1-bursts.json)正常和抖动场景各 12 轮，后者每轮连续丢 3 帧，共 36 帧均触发恢复或补偿。测试结束后空服、关闭虚拟机与中继并核实测试端口释放。
- **部署**。[配置备份与切换](../../../artifacts/voice-deploy-voice-20261218.1-p0-p1/deployment-after.json)只涉及 3 个网页脚本，Nginx 热重载后工作进程为 86508，网关 PID 71452，正式 TS3 PID 22828。[1,783 个文件校验与三项变更资源回读](../../../artifacts/voice-deploy-voice-20261218.1-p0-p1/verified.json)、[54 项资源、Accept 可点击与浏览器 WSS](../../../artifacts/voice-deploy-voice-20261218.1-p0-p1/https-runtime.json)、[IPv4 和 IPv6](../../../artifacts/voice-deploy-voice-20261218.1-p0-p1/dual-stack.json)通过。域名检查从服务器本机发起，独立外网、真实麦克风与耳机双端听测、原版同状态对照仍待验收。

## 12 月 17 日 P0 精确发话结束与 P1 慢客户端保护

上海时间 22:11 发布 `voice-20261217.9-p0-p1`，上一正式版为 `voice-20261217.8-p0`。本轮更新 9 个文件，包括 3 个服务端构建文件和 6 个网页资源。正式 2028 网关由 node PID `18316` 切换到 `71452`，Nginx 2029 工作进程由 PID `79364` 切换到 `89264`，Nginx 主进程 PID `41740` 与正式 TS3 UDP 9987 PID `22828` 保持不变。切换前 2028 与 2029 已建立连接数为 0，正式网关 stderr 为 0 字节。启动脚本和 Nginx 配置均已指向新版本并保留备份，回滚目标为 `voice-20261217.8-p0`。[发布前状态](../../../artifacts/voice-deploy-voice-20261217.9-p0-p1/deployment-before.json) · [发布后状态](../../../artifacts/voice-deploy-voice-20261217.9-p0-p1/deployment-after.json) · [最终状态](../../../artifacts/voice-deploy-voice-20261217.9-p0-p1/final-state.json)

### P0 发话结束边界

- 服务端新增二进制结束帧 `0x09`，布局为 `[0x09][clid uint16 BE][stream][codec][endSequence uint32 BE]`，仅向协商 `voiceSequenceFrames` 的客户端发送，旧版 `0x04`/`0x08` 路径保留。`endSequence` 对应 TS3 结束包序号，最后音频帧为 `endSequence - 1`，下一段从 `endSequence + 1` 开始。普通语音和密语结束先发 `0x09`，再发派生的 `clientTalking` 停止消息。
- 浏览器 `BrowserOpusCodec.finishSpeech(streamId, endSequence)` 先刷新重排队列，再让 worker 对缺失尾帧做有界丢包补偿，并保留精确序号边界。缺失结束标记时目前仍不推测尾帧 PLC。
- 核对已安装 `@honeybbq/teamspeak-client` 后确认，远端语音包只要长度大于 5 就会触发 `voiceData`，TS3 单字节结束包总长为 6，因此服务端继续将结束包按 FIFO 入队。[回归测试](../../../server/src/session.test.ts)覆盖真实 SDK 行为，避免误删结束包造成流同步偏移。

### P1 慢客户端与重排边界

- 服务端新增 `MAX_SEQUENCED_VOICE_BUFFER_BYTES = 32 * 1024`。仅在 WebSocket `bufferedAmount` 达到 32 KiB 且新帧为带有效音频负载的 `0x08` 有序语音帧时丢弃新帧；`0x09`、旧版 `0x04`、空负载、截断帧和非法流或编码帧不丢弃。
- `opus-reorder-buffer.js` 的 `finish(streamId, endSequence)` 保留 `expected = endSequence + 1`，使用无符号前向差值，迟到或陈旧结束标记不能回退已有边界。回归覆盖旧包丢弃、32 位回绕、陈旧结束标记和迟到旧帧。

### 主界面两项修正

- 连接后默认选中当前频道：频道快照到达且 `cid` 有效时只自动选择一次，桌面布局同步打开 Chat；切换语音频道仍处于初始状态时更新当前频道；客户端快照到达后刷新频道详情。用户显式选择或断开连接会清除初始标记。
- 顶部静音麦克风图标调整为 `1px 1px / 19px 19px`，与原生 22×22 SVG 的视觉尺寸对齐。

### 回归与线上验收

最新源码 `npm run typecheck`、`npm run build` 通过，全量 `npm test` **2,028/2,028** 通过，语音协议、重排、慢客户端、初始频道和工具栏定向回归 **254/254** 通过。候选 `voice-20261217.9-p0-p1` 共 **1,783** 个文件，独立逐项核对 SHA-256，缺失、差异和清单外文件均为 0。[类型检查](../../../artifacts/p0-p1-20261217/typecheck.log) · [构建](../../../artifacts/p0-p1-20261217/build.log) · [全量回归](../../../artifacts/p0-p1-20261217/full-test.log) · [定向回归](../../../artifacts/p0-p1-20261217/targeted.log) · [候选校验](../../../artifacts/p0-p1-20261217/candidate-verify.json)

正式域名本机与公网回读 54 项资源且摘要与发布清单一致，WASM MIME、锁服配置、安全上下文、Accept 可点击、同源浏览器 WSS 和 IPv4/IPv6 `/api/config` 200、同源 WSS 101、跨源 WSS 403 均通过。[公网回读](../../../artifacts/voice-deploy-voice-20261217.9-p0-p1/https-runtime.json) · [双栈验证](../../../artifacts/voice-deploy-voice-20261217.9-p0-p1/dual-stack.json)

本轮未执行真实双设备听感或隔离通话回归，语音行为由服务端协议测试、Opus worker/重排测试和全量回归覆盖。登录账号同步、屏幕共享和视频继续后置；整体客户端验收仍为 **0/6**，严格组件证据仍为 **13/413**，严格原生接口证据仍为 **0/338**，`parity-progress.json` 未修改，SHA-256 仍为 `CFFAD41071350688DE002809633519F2084B5929D45615263BACF569CFF2B2EB`。

## 12 月 17 日 P0 连续发话与主界面

上海时间 14:42 发布 `voice-20261217.8-p0`，上一正式版为 `voice-20261217.5-p0`。本轮更新 10 个前端文件，Nginx 平滑重载，启动入口同步到新目录。正式站只做资源、握手和条款按钮可操作性检查。模拟通话均经过本机 2055 与隔离 TS3 19985，结束后确认空服并关闭测试虚拟机与中继。[发布记录](../../../artifacts/voice-deploy-voice-20261217.8-p0/deployment-after.json) · [端口记录](../../../artifacts/p0-finish-20261217/ports.json)

### 发话与接收

TS3 结束发话标记占用一个序号，网页端从网关收到发话状态变化。过去接收端沿用上段序号，容易把新一段的开头误判成丢帧，额外等待 40 ms 的重排窗口。现在结束发话或切换密语模式时先送出缓冲尾帧，再重置对应流的序号和解码状态。

| 隔离 Chrome 按键发话，每组 12 次 | 首个信号中位数 | P95 | 接收端记录 |
|---|---:|---:|---|
| [旧版 .5](../../../artifacts/p0-finish-20261217/voice-20261217.5-p0-bursts.json) | 96 ms | 113 ms | 无注入，误报 12 帧 |
| [新版 .8](../../../artifacts/p0-finish-20261217/voice-20261217.8-p0-bursts.json) | 73 ms | 74 ms | 无注入，误报 0 帧 |
| .8 接收侧按序添加 40 至 100 ms 延迟，每轮丢第 12 至 14 帧 | 159 ms | 175 ms | 12 轮分别触发 3 帧丢包隐藏（PLC），共 36 帧，前向纠错恢复 0 帧 |

计时从按下发话键到对端 AudioWorklet 检出信号，使用本机合成输入。中段丢包发生在首个信号之后。[另一轮固定间隔丢包](../../../artifacts/p0-finish-20261217/voice-20261217.8-p0-latency.json)共丢 33 帧，其中 18 帧触发 PLC。发话边界缺少相邻序号，余下 15 帧的处理仍待确认。

- [三端语音](../../../artifacts/p0-finish-20261217/same-channel.json) 23 项、[回声消除](../../../artifacts/p0-finish-20261217/live-aec3.json) 6 项、[语音激活与预滚](../../../artifacts/p0-finish-20261217/live-vad-preroll-report.json) 15 项通过。首次冷启动页面计时 75 ms，低于 85 ms 断言。[追加音频计时](../../../artifacts/p0-finish-20261217/vad-clock.json)显示页面 74.5 ms 时已处理 101.3 ms 音频。测试等待输出稳定后重置，页面计时 105.5 ms，音频 101.3 ms，两项均达标。
- [四人通话](../../../artifacts/p0-finish-20261217/group.json) 14 项覆盖断线前后 24 条收听路径、身份恢复、取消排队与递补。受连接限速影响，最后一人从断线到重连用时 33.989 秒。当前主机只有远程音频端点，真实双设备听感和独立外网通话待验。

### 频道树和聊天区

[双端操作](../../../artifacts/p0-finish-20261217/dual.json) 11 项、[明暗主题滚动](../../../artifacts/p0-finish-20261217/voice-20261217.8-p0-ui.json) 3 项和[格式工具栏](../../../artifacts/p0-finish-20261217/voice-20261217.8-p0-format.json) 17 项通过。树区按滚动条实际宽度对齐，修正头像、状态徽标、昵称、静音图标和底部按钮。聊天区补齐列表、标题、引用、剧透等格式操作，调整表情入口、选区和焦点恢复，覆盖窗口缩至 1080×540 后恢复。

[1280×800 局部截图差分](../../../artifacts/p0-finish-20261217/voice-20261217.8-p0-visual.json)按色道平均绝对差统计，范围 0 至 255。原版多一条服务器提示，树区域按 34 px 高差对齐。明暗主题频道行分别从 6.384、6.294 降到 1.194、1.577，头像从 14.938、40.058 降到 1.919、1.316，输入区从 5.750、9.193 降到 2.463、2.324。浅色聊天标题从 1.499 变为 1.509。社区按钮、麦克风、字体渲染仍有差异，整页需统一账号、频道和消息历史后复核。

## 12 月 17 日 P0 语音和频道操作

上海时间 13:36 发布 `voice-20261217.4-p0`，13:46 发布 `voice-20261217.5-p0`。后一版仅修改 `public/css/teamspeak.css` 的频道选中边框。语音验证使用前一版，明暗界面、双端切台和全量回归使用后一版。所有模拟入服均经回环 2055 连接隔离服 19985。测试结束时确认空服，关闭虚拟机及中继，核对测试端口释放。

| P0 项目 | 验收记录 |
|---|---|
| 传输与编解码 | Chrome 三端强制回退 44.1 kHz。Voice 质量 0、2、6、10，Music 双声道，定向密语及切回单声道通过。[三端记录](../../../artifacts/p0-20261217/same-channel.json) |
| 降噪、回声消除、自动增益 | 合成信号下四档降噪约 5.8 至 14.3 dB，弱信号增益 +7.4 dB，强信号增益 −6.7 dB。AEC3 合成回声衰减 22.59 dB。[前处理](../../../artifacts/p0-20261217/voice-20261217.4-p0-muting.json) · [AEC3](../../../artifacts/p0-20261217/live-aec3.json) |
| 发言与静音 | [VAD 与预滚](../../../artifacts/p0-20261217/live-vad-preroll-report.json) 15 项通过。静音按键发言收发零包。失焦、隐藏和离页时结束按键发话。麦克风授权等待期间可收听。 |
| 延迟、丢包、重连 | 本机一次 PTT 至接收端 Worklet 首个信号 123 ms。注入丢帧触发补偿，播放缓冲欠载时保留自适应深度。Opus 重启期间停止发话并丢弃过期解码任务，持续故障延迟 500 ms 上报硬件状态，恢复后核对服务器确认。[四人测试](../../../artifacts/p0-20261217/group.json)覆盖重连前后 24 条收听路径、恢复原身份、排队取消与递补。最后一人受连接限速影响，断线至重连 34.584 秒。 |
| 频道树与成员列表 | [明暗主题](../../../artifacts/p0-20261217/voice-20261217.5-p0-ui.json)滚动 140 px 后首行可点击。折叠预览随成员加入、移动、离开更新。完整同数据像素核对待补。 |
| 频道切换与状态 | [双端记录](../../../artifacts/p0-20261217/dual.json)覆盖三次双击切台、单击详情仅查询一次、查看频道的边框独立于语音位置、离线成员清理。 |
| 主界面 | 调整树区底栏、昵称、频道图标、聊天标题和输入栏。[搜索与文件往返](../../../artifacts/p0-20261217/voice-20261217.5-p0-chat.json)通过。1280×800 下聊天标题栏逐色道平均绝对差为浅色 1.499、深色 0.860（0 至 255）。[截图差分](../../../artifacts/p0-20261217/visual-final.json)仍显示格式工具栏、状态图标和文字渲染差异。两端账号、频道数量和消息历史不同，整树与整页仍需同状态复核。 |

上传回归曾因 Windows 分配 Fetch 禁用端口失败。头像与频道上传测试现共用端口筛选函数。真实双设备听感及独立外网连通性待验。登录和屏幕共享后置。

### 发布和回退

正式站只执行资源与入口检查。[HTTPS 与 Accept](../../../artifacts/voice-deploy-voice-20261217.5-p0/https-runtime.json) · [双栈验证](../../../artifacts/voice-deploy-voice-20261217.5-p0/dual-stack.json)。同源 WSS 101，跨源 403。两次切换均逐文件核验 1,783 项，Nginx 平滑重载，网关 PID 18316 持续运行。

最近一次回退目标为 `voice-20261217.4-p0`。先核对 [第 5 版发布记录](../../../artifacts/voice-deploy-voice-20261217.5-p0/deployment-after.json) 中的当前配置摘要，按其中两份备份恢复启动脚本和 Nginx 配置，从 Nginx 安装目录执行 `nginx.exe -t`，通过后执行 `nginx.exe -s reload`，再运行目标版本的 `dual-stack.mjs` 和 `https-health.mjs`。若需回到 P0 之前的 `voice-20261216.40-recovery`，使用[第 4 版发布记录](../../../artifacts/voice-deploy-voice-20261217.4-p0/deployment-after.json)中的备份。

## 语音线程恢复与舒适噪声

2026 年 12 月 16 日 22:51（上海）上线 `voice-20261216.40-recovery`。Opus 线程启动超时为 12 秒，连接时可重试失败的预热。运行中遇到致命故障会结束当前发话、清空旧解码任务并重建线程。10 秒内再次发生故障会显示提示，可通过重连重试。解码、成员移除和换台重置依次处理。丢包统计使用 libopus 的 `opus_packet_has_lbrr` 检查包内冗余，区分带内纠错和丢包补偿。多人静音时，工作线程和回退混音器都按设置电平生成粉红底噪。

隔离 TS3 上使用三个 Chrome 会话和模拟音源，强制 44.1 kHz 回退。测试终止收发两端的 Opus 线程并注入错误事件，原频道两个方向分别接收、解码并交给播放节点 20 帧和 19 帧。另验收 Voice 四档音质、Music 立体声、密语隔离、切回单声道和底噪设置实时生效。真实设备双端听感、独立外网接入仍待验证。[回归日志](../../../artifacts/voice-recovery-20261216/npm-test.log) · [三端报告](../../../artifacts/voice-recovery-20261216/same-channel.json) · [底噪报告](../../../artifacts/voice-recovery-20261216/live-pink-cng-report.json)

新包共 1,783 个文件，和 `voice-20261216.38-worklet-resample` 相比只涉及 9 个网页资源。Nginx 平滑重载，2028 的网关进程仍从旧目录运行，直接访问其静态页面会得到旧版。服务端代码一致，`START-VOICE.cmd` 下次手动启动使用新目录。保留旧目录供运行和回退。需要回滚时，核对[发布记录](../../../artifacts/voice-deploy-voice-20261216.40-recovery/deployment-after.json)中的配置摘要，若配置随后有修改，只回切 2029 静态根目录和启动脚本版本。否则可恢复记录中的两份备份，在 Nginx 目录执行 `nginx.exe -t` 通过后执行 `nginx.exe -s reload`，复查入口资源摘要和 `/api/config`。12 月 17 日 04:24 复核 9 项资源均为新版本，测试端口已释放。[HTTPS 验收](../../../artifacts/voice-deploy-voice-20261216.40-recovery/https-runtime.json) · [双栈验收](../../../artifacts/voice-deploy-voice-20261216.40-recovery/dual-stack.json)

## 网页端 Worklet 非 48 kHz 重采样与正式部署

2026 年 12 月 16 日上线 `voice-20261216.38-worklet-resample`。正式目录为 `D:\Service\ts-voice\releases\voice-20261216.38-worklet-resample`，发布清单中的 1,782 个文件逐一复核 SHA-256，缺失、差异与清单外文件均为 0，部署目录另保留 `release.json`。`START-VOICE.cmd` 已指向该版本的 `dist\src\index.js`，Nginx 2029 静态根目录已切换到该版本的 `public`，`/ws`、`/api/channel-file/` 与 `/api/config` 继续代理到 `127.0.0.1:2028`。正式网关由 node PID `84292` 切换为 PID `18316`，仅监听 `127.0.0.1:2028`，锁定 `127.0.0.1:9987`，切换前 2028 与 2029 已建立连接数为 0。Nginx 主进程 PID `41740` 保持运行，2029 IPv4/IPv6 工作进程由 PID `81432` 切换为 PID `62568`。TS3 UDP 9987 PID `22828` 未重启。`START-VOICE.cmd.before-voice-20261216.38-worklet-resample` 与 `nginx.conf.before-voice-20261216.38-worklet-resample` 保留旧配置，回滚目标为 `voice-20261216.37-vad-preroll`。正式 stdout 仅输出监听地址与锁服配置，stderr 为空。[部署前状态](../../../artifacts/voice-deploy-voice-20261216.38-worklet-resample/deployment-before.json) · [部署后状态](../../../artifacts/voice-deploy-voice-20261216.38-worklet-resample/deployment-after.json) · [本机回读](../../../artifacts/voice-deploy-voice-20261216.38-worklet-resample/runtime.json) · [公网回读](../../../artifacts/voice-deploy-voice-20261216.38-worklet-resample/https-runtime.json) · [双栈验证](../../../artifacts/voice-deploy-voice-20261216.38-worklet-resample/dual-stack.json) · [最终状态](../../../artifacts/voice-deploy-voice-20261216.38-worklet-resample/final-state.json)

`public/js/aec-worklet.js` 新增 `StreamingCubicResampler`，使用三次 Hermite 插值、2 样本延迟与 8 样本尾部状态，为任意正采样率的 `AudioContext` 提供流式重采样。`TeamSpeakAecProcessor` 在 16 kHz 上下文使用 16 kHz AEC3，其余上下文使用 48 kHz AEC3。非原生采样率下，麦克风参考与远端参考分别重采样到 AEC3 内部采样率，处理后的单声道或双声道音频再重采样回上下文采样率，GMM VAD 的输入单独重采样到 48 kHz。单声道与双声道使用独立的每声道重采样状态，VAD reset、AEC 重启和销毁都会清理内部状态。`public/js/webrtc-aec.js` 新增 `webRtcAecInternalSampleRate` 与 `aecWorkletLatencySamples`，`public/js/audio.js` 接受任意正采样率的上下文并上报含重采样阶段的有效延迟。单元回归确认 16 kHz 延迟 288 样本、32 kHz 为 610 样本、44.1 kHz 为 840 样本、48 kHz 为 910 样本。[Worklet 重采样实现](../../../public/js/aec-worklet.js) · [延迟计算](../../../public/js/webrtc-aec.js) · [音频引擎接线](../../../public/js/audio.js) · [重采样单测](../../../scripts/webrtc-aec.node-test.mjs)

全量回归 `npm test` **1,999/1,999** 通过，失败、取消、跳过和待办均为 0。`npm run typecheck` 与 `npm run build` 通过。候选 `artifacts/releases/voice-20261216.38-worklet-resample` 的 1,782 个清单文件 SHA-256 全部一致。[全量回归](../../../artifacts/voice-worklet-resample-20261216/npm-test.log) · [定向回归](../../../artifacts/voice-worklet-resample-20261216/targeted.log) · [类型检查](../../../artifacts/voice-worklet-resample-20261216/typecheck.log) · [构建](../../../artifacts/voice-worklet-resample-20261216/build.log) · [候选校验](../../../artifacts/voice-worklet-resample-20261216/manifest-verify.json) · [候选清单](../../../artifacts/releases/voice-20261216.38-worklet-resample/release.json)

真实 Chrome 隔离验收经候选 2055 连接隔离 TS3 19985。强制 48 kHz `AudioContext` 构造失败并回退到 44.1 kHz 上下文的专项验收 **7/7** 通过，覆盖真实 44.1 kHz AEC3 与 GMM VAD 共享 Worklet 并发、840 样本延迟、882 帧连续录音时间线、销毁清理与日志清洁。隔离 TS3 三端语音回归 **14/14** 通过，在 44.1 kHz 回退上下文中覆盖 Voice quality 0/2/6/10、Music 双声道、密语隔离与切回 Voice 恢复单声道，播放批次实测为单声道 882 样本与立体声 1764 样本，页面警告、错误、失败请求与候选网关 stderr 均为空。[强制 44.1 kHz 隔离报告](../../../artifacts/voice-worklet-resample-20261216/live-forced-44100-report.json) · [隔离三端语音报告](../../../artifacts/voice-worklet-resample-20261216/live-opus-codecs.json) · [隔离三端日志](../../../artifacts/voice-worklet-resample-20261216/live-stereo.log)

正式公网验收经 `https://primaryuan.top:2029/` 连接正式 TS3 9987。本机 2028 与公网 2029 各回读 **45** 项发布资源且摘要与发布清单一致，WASM MIME 为 `application/wasm`，锁服配置、安全上下文、Accept 可操作、IPv4/IPv6 `/api/config` 200、同源 WSS 101 与跨源 WSS 403 均通过。公网真实 Chrome Worklet VAD **11/11**、公网 VAD/预滚 **15/15**、公网强制 44.1 kHz 回退模拟 **7/7** 与正式 TS3 9987 三端语音 **10/10** 全部通过。公网 VAD/预滚实测首个 Worklet verdict 延迟为 `104.5 ms`，接入真实麦克风后为 `105.4 ms`。公网强制回退模拟验证真实 Chrome 中 48 kHz 构造失败后的 44.1 kHz 引擎、AEC3/GMM 并发、840 样本延迟、录音时间线与日志清洁，真实 44.1 kHz 声卡实测仍列为后续硬件验收项。首次公网 VAD/预滚运行的 `firstDelayMs=84.8 < 85` 源于验收脚本在 `source.start()` 之前发送 `vad-reset`，工作线程先处理静音帧并提前开始计时，已将脚本改为先启动音源、等待 30 ms 后发送 reset 并计时，产品 48 kHz 预热逻辑保持原样。正式三端首次运行在收包序列断言处失败，带帧诊断复跑完整通过且原失败未复现，`.37` 与 `.38` 服务端一致、48 kHz 客户端路径未变且客户端已有 Opus 重排缓冲，记录为原始收包顺序偶发抖动，两处首次失败证据均已保留。[公网回读](../../../artifacts/voice-deploy-voice-20261216.38-worklet-resample/https-runtime.json) · [公网 Worklet VAD 验收](../../../artifacts/voice-deploy-voice-20261216.38-worklet-resample/public-worklet-vad.json) · [公网 VAD/预滚验收](../../../artifacts/voice-deploy-voice-20261216.38-worklet-resample/public-vad-preroll.json) · [公网强制 44.1 kHz 验收](../../../artifacts/voice-deploy-voice-20261216.38-worklet-resample/public-forced-44100.json) · [正式三端语音验收](../../../artifacts/voice-deploy-voice-20261216.38-worklet-resample/live-production.json) · [公网 VAD 首次失败](../../../artifacts/voice-deploy-voice-20261216.38-worklet-resample/public-vad-preroll-attempt1-failure.json) · [正式三端首次失败](../../../artifacts/voice-deploy-voice-20261216.38-worklet-resample/attempt1-live-production.json)

整体客户端验收仍为 **0/6**，严格组件证据仍为 **13/413**，严格原生接口证据仍为 **0/338**，`parity-progress.json` 未修改，SHA-256 仍为 `CFFAD41071350688DE002809633519F2084B5929D45615263BACF569CFF2B2EB`。真实 44.1 kHz 声卡长时听感、真实 TS6 同状态对照、更大规模并发与 `tsclient_internal` 原生内部边界仍是后续严格验收缺口，登录账号、屏幕共享与视频保持后置。隔离测试 QEMU PID `82104` 与 UDP 中继 PID `69192` 已停止，2055、19985、39984–39987 无监听残留，正式 2028、2029 与 UDP 9987 保持运行。[最终状态](../../../artifacts/voice-deploy-voice-20261216.38-worklet-resample/final-state.json)

## 网页端 Worklet VAD 预热、有界预滚与正式部署

2026 年 12 月 16 日上线 `voice-20261216.37-vad-preroll`。正式目录为 `D:\Service\ts-voice\releases\voice-20261216.37-vad-preroll`，发布清单中的 1,782 个文件逐一复核 SHA-256，缺失、差异与清单外文件均为 0，部署目录另保留 `release.json`。`START-VOICE.cmd` 已指向该版本的 `dist\src\index.js`，Nginx 2029 静态根目录已切换到该版本的 `public`，`/ws`、`/api/channel-file/` 与 `/api/config` 继续代理到 `127.0.0.1:2028`。正式网关由 node PID `80408` 切换为 PID `84292`，仅监听 `127.0.0.1:2028`，锁定 `127.0.0.1:9987`。Nginx 主进程 PID `41740` 保持运行，2029 双栈监听工作进程由 PID `45796` 切换为 PID `81432` 并提供 IPv4/IPv6。TS3 UDP 9987 PID `22828` 未重启。`START-VOICE.cmd.before-voice-20261216.37-vad-preroll` 与 `nginx.conf.before-voice-20261216.37-vad-preroll` 保留旧配置，回滚目标为 `voice-20261216.36-worklet-vad`。正式 stdout 仅输出监听地址与锁服配置，stderr 为空。首次以普通权限切换时 Nginx reload 因 `OpenEvent("Global\\ngx_reload_41740")` 返回 Access is denied，自动恢复配置后 `.36` 网关未保持存活并出现 2028 无监听，随后以具备进程控制权限的身份恢复并完成 `.37` 部署，该事件与产品逻辑无关，首次失败记录保留为 `deployment-failure-attempt1.json`。[部署前状态](../../../artifacts/voice-deploy-voice-20261216.37-vad-preroll/deployment-before.json) · [部署后状态](../../../artifacts/voice-deploy-voice-20261216.37-vad-preroll/deployment-after.json) · [首次失败回滚记录](../../../artifacts/voice-deploy-voice-20261216.37-vad-preroll/deployment-failure-attempt1.json) · [本机回读](../../../artifacts/voice-deploy-voice-20261216.37-vad-preroll/runtime.json) · [公网回读](../../../artifacts/voice-deploy-voice-20261216.37-vad-preroll/https-runtime.json) · [双栈验证](../../../artifacts/voice-deploy-voice-20261216.37-vad-preroll/dual-stack.json) · [最终状态](../../../artifacts/voice-deploy-voice-20261216.37-vad-preroll/final-state.json)

`public/js/webrtc-vad.js` 新增 `WEBRTC_VAD_WARMUP_MS = 100`，按实际处理样本累计 `_processedSamples`，预热完成前不发布 verdict，`reset()` 清空累计，单声道与交错立体声均以实际处理帧数计时。`public/js/audio.js` 新增 `VAD_PREROLL_FRAMES = 5`、`VAD_PREROLL_MIN_RMS = 0.0005` 与 `VAD_PREROLL_MAX_RMS = 0.12`，`AudioEngine` 在 GMM VAD 活跃且可发送时缓存最多 5 个按序 20 ms 帧，门打开时按序补发预滚帧再接入当前帧。低 RMS 静音、强瞬态、声道切换、`resetMicCapture()`、PTT 释放、关闭麦克风帧回调及销毁时清空预滚。`getCaptureProcessingStatus()` 增加 `vadPreRollFrames`。GMM 活跃但尚无有效 verdict 时门保持关闭，仅在 GMM 未激活时使用 RMS 回退。[GMM VAD 实现](../../../public/js/webrtc-vad.js) · [音频实现](../../../public/js/audio.js)

全量回归 `npm test` **1,995/1,995** 通过，失败、取消、跳过和待办均为 0。`npm run typecheck` 与 `npm run build` 通过。候选 `artifacts/releases/voice-20261216.37-vad-preroll` 的 1,782 个清单文件 SHA-256 全部一致。[全量回归](../../../artifacts/voice-vad-preroll-20261216/test.log) · [类型检查](../../../artifacts/voice-vad-preroll-20261216/typecheck.log) · [构建](../../../artifacts/voice-vad-preroll-20261216/build.log) · [候选校验](../../../artifacts/voice-vad-preroll-20261216/stage-release.log) · [候选清单](../../../artifacts/releases/voice-20261216.37-vad-preroll/release.json)

真实 Chrome 隔离验收经候选 2055 连接隔离 TS3 19985，VAD 预热/预滚专项 **15/15** 通过，覆盖 100 ms 预热屏障不发布早期 verdict、真实 `ts-aec` Worklet 首 verdict 延迟至预热之后、接入真实麦克风后重置并重新预热、直接 GMM 噪声与语音分类、`AudioEngine` 最多 5 帧按序预滚、静音/强瞬态/reset/PTT 释放清理、`vad-error` 回退主线程以及候选日志清洁。隔离 TS3 三端语音回归 **13/13** 通过，覆盖 Voice quality 0/2/6/10、Music 双声道、密语隔离与切回 Voice 恢复单声道，页面警告、错误、失败请求与候选网关 stderr 均为空。[真实 Chrome VAD/预滚报告](../../../artifacts/voice-vad-preroll-20261216/live-vad-preroll-report.json) · [隔离三端语音报告](../../../artifacts/voice-vad-preroll-20261216/live-opus-codecs.json) · [隔离三端日志](../../../artifacts/voice-vad-preroll-20261216/live-stereo.log)

正式公网验收经 `https://primaryuan.top:2029/` 连接正式 TS3 9987。本机 2028 与公网 2029 各回读 **45** 项发布资源且摘要与发布清单一致，WASM MIME 为 `application/wasm`，锁服配置、安全上下文、IPv4/IPv6 `/api/config` 200、同源 WSS 101、跨源 WSS 403 与 Accept 可操作均通过。公网真实 Chrome Worklet VAD **11/11** 通过，公网真实 Chrome VAD/预滚 **15/15** 通过，覆盖资源摘要、Worklet 共享节点、预热、麦克风重置、预滚顺序与清理、异常回退以及网关 stderr 清洁。正式 TS3 9987 三端语音验收 **10/10** 通过，覆盖独立身份加入、0x08 序列语音布局、双向普通语音、密语定向投递与防旁听、释放后恢复普通语音、密语同步文件清理到基线、QA 成员零残留和网关日志清洁。正式三端首次运行时，正式服并发真实用户客户端 1776（`[MC] Brokeyuan`）正在发言，旧验收脚本把该外部帧计入了 QA 发言者接收断言并报 `1776 !== 1777`，只读网关观察记录确认了 1776 的身份后，验收脚本改为只对 QA 发送者 clid 与 stream 断言，并把并发外部帧发送者记录到报告的 `backgroundFrameSenders` 诊断字段，旁听者仍严格断言收不到 QA 发言者的任何帧与事件。修正后重跑通过，首次失败报告与截图保留为 `attempt1-*`。[公网回读](../../../artifacts/voice-deploy-voice-20261216.37-vad-preroll/https-runtime.json) · [公网 Worklet VAD 验收](../../../artifacts/voice-deploy-voice-20261216.37-vad-preroll/public-worklet-vad.json) · [公网 VAD/预滚验收](../../../artifacts/voice-deploy-voice-20261216.37-vad-preroll/public-vad-preroll.json) · [正式三端语音验收](../../../artifacts/voice-deploy-voice-20261216.37-vad-preroll/live-production.json) · [并发客户端观察](../../../artifacts/voice-deploy-voice-20261216.37-vad-preroll/observe-production.json) · [首次失败报告](../../../artifacts/voice-deploy-voice-20261216.37-vad-preroll/attempt1-live-production.json)

整体客户端验收仍为 **0/6**，严格组件证据仍为 **13/413**，严格原生接口证据仍为 **0/338**，`parity-progress.json` 未修改，SHA-256 仍为 `CFFAD41071350688DE002809633519F2084B5929D45615263BACF569CFF2B2EB`。真实声卡长时听感、真实 TS6 同状态对照、更大规模并发与 `tsclient_internal` 原生内部边界仍是后续严格验收缺口，登录账号、屏幕共享与视频保持后置。隔离测试 QEMU PID `12060` 已停止，UDP 中继 PID `69504` 已先行退出，2055、19985、39984、39985、39986 与 39987 无监听残留，正式 2028、2029 与 UDP 9987 保持运行。[最终状态](../../../artifacts/voice-deploy-voice-20261216.37-vad-preroll/final-state.json)

## 语音会话隔离、播放设备初始化竞态修复与正式部署

2026 年 12 月 16 日上线 `voice-20261216.34-voice-session-isolation`。正式目录为 `D:\Service\ts-voice\releases\voice-20261216.34-voice-session-isolation`，发布清单中的 1,780 个文件逐一复核 SHA-256，缺失、差异与清单外文件均为 0，部署目录另保留 `release.json`。`START-VOICE.cmd` 已指向该版本的 `dist\src\index.js`，Nginx 2029 静态根目录已切换到该版本的 `public`，`/ws`、`/api/channel-file/` 与 `/api/config` 继续代理到 `127.0.0.1:2028`。正式网关由 node PID `82312` 切换为 PID `81952`，仅监听 `127.0.0.1:2028`，锁定 `127.0.0.1:9987`。Nginx 主进程 PID `41740` 保持运行，2029 双栈监听工作进程由 PID `13720` 切换为 PID `81284` 并提供 IPv4/IPv6。TS3 UDP 9987 PID `22828` 未重启。切换前 2028 与 2029 已建立连接数为 0。`START-VOICE.cmd.before-voice-20261216.34-voice-session-isolation` 与 `nginx.conf.before-voice-20261216.34-voice-session-isolation` 保留旧配置，回滚目标为 `voice-20261216.33-webrtc-gmm-vad`。正式 stdout 仅输出监听地址与锁服配置，stderr 为空。[部署前状态](../../../artifacts/voice-deploy-voice-20261216.34-voice-session-isolation/deployment-before.json) · [部署后状态](../../../artifacts/voice-deploy-voice-20261216.34-voice-session-isolation/deployment-after.json) · [本机回读](../../../artifacts/voice-deploy-voice-20261216.34-voice-session-isolation/runtime.json) · [公网回读](../../../artifacts/voice-deploy-voice-20261216.34-voice-session-isolation/https-runtime.json) · [双栈验证](../../../artifacts/voice-deploy-voice-20261216.34-voice-session-isolation/dual-stack.json) · [公网 Accept 实测](../../../artifacts/voice-deploy-voice-20261216.34-voice-session-isolation/public-accept.json) · [正式三端语音验收](../../../artifacts/voice-deploy-voice-20261216.34-voice-session-isolation/live-production.json) · [公网 VAD 实测](../../../artifacts/voice-deploy-voice-20261216.34-voice-session-isolation/production-vad.json) · [公网 FEC 会话隔离](../../../artifacts/voice-deploy-voice-20261216.34-voice-session-isolation/production-fec-isolation.json) · [最终状态](../../../artifacts/voice-deploy-voice-20261216.34-voice-session-isolation/final-state.json)

`public/js/connection-status.js` 为 `setupConnectionStatus()` 增加 `onSample` 回调，并由 `ConnectionStatusPoller` 在 generation、目标 id 与目标 uid 全部匹配后才交付丢包采样。`public/js/main.js` 的 `readSample()` 只读取连接报告，`onSample(report)` 从 `report.stats.packetLossOutSpeech` 更新 `voicePacketLossPercent` 并调用 `syncVoiceResilience()`。断线后的迟到响应，以及同 id、同 uid 重连前发出的旧响应，都不会覆盖当前会话的 FEC 与抖动缓冲参数。[连接状态实现](../../../public/js/connection-status.js) · [主流程接线](../../../public/js/main.js) · [断线错误态测试](../../../scripts/connection-status-error-state.node-test.mjs) · [音频韧性接线门禁](../../../scripts/settings-audio-loss-resilience.node-test.mjs)

`public/js/audio.js` 将 `#initializeOutput()` 的初始 `ctx.setSinkId()` 纳入 `_playbackDeviceTransaction`，与 `setPlaybackDevice()` 串行执行。初始化期间的播放设备 generation 发生变化时，由新的切换请求接管，旧初始化结果不能覆盖新设备状态。[音频实现](../../../public/js/audio.js) · [播放设备竞态回归](../../../scripts/audio-engine.node-test.mjs)

定向回归 `scripts/audio-engine.node-test.mjs`、`scripts/connection-status.node-test.mjs`、`scripts/connection-status-error-state.node-test.mjs`、`scripts/settings-audio-loss-resilience.node-test.mjs` 与 `scripts/voice-core-gates.node-test.mjs` 共 **128/128** 通过。全量回归 `npm test` **1,977/1,977** 通过，失败、取消、跳过和待办均为 0。`npm run typecheck` 与 `npm run build` 通过。候选 `artifacts/releases/voice-20261216.34-voice-session-isolation` 的 1,780 个清单文件 SHA-256 全部一致。[定向测试](../../../artifacts/voice-fec-session-20261216/targeted.log) · [全量回归](../../../artifacts/voice-fec-session-20261216/test.log) · [类型检查](../../../artifacts/voice-fec-session-20261216/typecheck.log) · [构建](../../../artifacts/voice-fec-session-20261216/build.log) · [候选校验](../../../artifacts/voice-fec-session-20261216/stage-release.log) · [候选清单](../../../artifacts/releases/voice-20261216.34-voice-session-isolation/release.json)

真实 Chrome 隔离验收经候选 2055 连接隔离 TS3 19985。三端语音回归 **13/13** 通过，覆盖 Voice quality 0/2/6/10、Music 双声道、密语隔离，以及从 Music 切回 Voice 后恢复单声道。真实 Chrome 音频引擎、WASM MIME、页面错误与候选网关日志检查 **7/7** 通过，页面警告、错误、失败请求与候选网关 stderr 均为空。[隔离三端语音报告](../../../artifacts/voice-fec-session-20261216/live-opus-codecs.json) · [隔离回归日志](../../../artifacts/voice-fec-session-20261216/live-stereo-run.log) · [真实 Chrome VAD 验收](../../../artifacts/voice-fec-session-20261216/live-vad.json)

正式公网验收经 `https://primaryuan.top:2029/` 连接正式 TS3 9987。本机 2028 与公网 2029 各回读 45 项发布资源且摘要一致，WASM MIME 为 `application/wasm`。锁服配置、安全上下文、IPv4/IPv6 `/api/config` 200、同源 WSS 101 与跨源 WSS 403 通过。公网 Accept 滚动前禁用，滚动后启用并可推进主题选择与 Finish Setup，内联图标正常。正式公网三个 Chrome 上下文连接 TS3 9987 的 10 项验收通过，覆盖普通双向语音、密语定向与防旁听、密语释放后恢复普通语音、同步文件清理、QA 成员零残留和网关日志清洁。公网 Chrome 直接验证 GMM VAD，噪声 3/100、语音 99/100，`AudioEngine` 状态为 `webrtc-gmm`。公网页面中的 FEC 会话隔离回归 **4/4** 通过，覆盖断线后迟到采样忽略、同 id/uid 重连前旧采样忽略、新 generation 正常交付，以及无回调错误和残留定时器。[正式三端语音验收](../../../artifacts/voice-deploy-voice-20261216.34-voice-session-isolation/live-production.json) · [公网 VAD 实测](../../../artifacts/voice-deploy-voice-20261216.34-voice-session-isolation/production-vad.json) · [公网 FEC 会话隔离](../../../artifacts/voice-deploy-voice-20261216.34-voice-session-isolation/production-fec-isolation.json)

整体客户端验收仍为 **0/6**，严格组件证据仍为 **13/413**，严格原生接口证据仍为 **0/338**，`parity-progress.json` 未修改，SHA-256 仍为 `CFFAD41071350688DE002809633519F2084B5929D45615263BACF569CFF2B2EB`。真实声卡听感、真实 TS6 同状态对照、更大规模并发与 `tsclient_internal` 原生内部边界仍是后续严格验收缺口，登录账号、屏幕共享与视频保持后置。隔离测试进程 PID `77580` 与 UDP 中继 PID `67660` 已停止，2055、19985、39984、39985、39986 与 39987 无占用，正式 2028、2029 与 UDP 9987 保持运行。[最终状态](../../../artifacts/voice-deploy-voice-20261216.34-voice-session-isolation/final-state.json)

## 网页端 WebRTC GMM VAD 与正式部署

2026 年 12 月 16 日上线 `voice-20261216.33-webrtc-gmm-vad`。正式目录为 `D:\Service\ts-voice\releases\voice-20261216.33-webrtc-gmm-vad`，发布清单中的 1,780 个文件逐一复核 SHA-256，缺失、差异与清单外文件均为 0，部署目录另保留 `release.json`。`START-VOICE.cmd` 已指向该版本的 `dist\src\index.js`，Nginx 2029 静态根目录已切换到该版本的 `public`，`/ws`、`/api/channel-file/` 与 `/api/config` 继续代理到 `127.0.0.1:2028`。正式网关由 node PID `67124` 切换为 PID `82312`，仅监听 `127.0.0.1:2028`，锁定 `127.0.0.1:9987`。Nginx 主进程 PID `41740` 保持运行，2029 双栈监听工作进程由 PID `84628` 切换为 PID `13720` 并提供 IPv4/IPv6。TS3 UDP 9987 PID `22828` 未重启。`START-VOICE.cmd.before-voice-20261216.33-webrtc-gmm-vad` 与 `nginx.conf.before-voice-20261216.33-webrtc-gmm-vad` 保留旧配置，回滚目标为 `voice-20261216.32-webrtc-aec3`。正式 stdout 仅输出监听地址与锁服配置，stderr 为空。[部署前状态](../../../artifacts/voice-deploy-voice-20261216.33-webrtc-gmm-vad/deployment-before.json) · [部署后状态](../../../artifacts/voice-deploy-voice-20261216.33-webrtc-gmm-vad/deployment-after.json) · [本机回读](../../../artifacts/voice-deploy-voice-20261216.33-webrtc-gmm-vad/runtime.json) · [公网回读](../../../artifacts/voice-deploy-voice-20261216.33-webrtc-gmm-vad/https-runtime.json) · [双栈验证](../../../artifacts/voice-deploy-voice-20261216.33-webrtc-gmm-vad/dual-stack.json) · [公网 Accept 实测](../../../artifacts/voice-deploy-voice-20261216.33-webrtc-gmm-vad/public-accept.json) · [正式三端语音验收](../../../artifacts/voice-deploy-voice-20261216.33-webrtc-gmm-vad/live-production.json) · [公网 VAD 实测](../../../artifacts/voice-deploy-voice-20261216.33-webrtc-gmm-vad/production-vad.json) · [最终状态](../../../artifacts/voice-deploy-voice-20261216.33-webrtc-gmm-vad/final-state.json)

`public/js/webrtc-vad.js` 复用已 vendored 的 `@ai-ecoverse/wasm-webrtc-audio-processing@2.1.0-2`，通过 `initializeWebRtcAec()` 的单例 `WebAssembly.Module` 创建 APM，固定 48 kHz 输入、`vad: 2` 并关闭 APM 噪声抑制，仅读取 `stats().voice` 的 GMM VAD 结论。检测器提供 `process(samples, channels)`、`reset()` 与 `dispose()`，支持单声道与交错立体声下混，并用内部样本计数判断是否真正处理了 10 ms 帧，避免重置后的短帧读取旧结论。处理异常会抛出并交由 `AudioEngine` 回退。`public/js/audio.js` 将 `automatic` 改为以 GMM VAD 为主，不再依赖固定 RMS 阈值；`volume_gate` 保持原 RMS/dB 阈值行为且不调用 GMM；`hybrid` 同时要求 GMM 检出语音且音量超过配置门限。500 ms hangover、PTT、静音、音频测试抑制与结束帧行为保持，GMM 不可用、尚未初始化或运行时异常时回退 RMS 阈值。`resetMicCapture()`、模式切换、设备切换、挂起和销毁会重置或释放检测器；`getCaptureProcessingStatus()` 新增 `vadEngine`、`vadMode`、`vadVoice`、`vadStats` 与 `vadError`，并触发 `tsweb:audio-processing-status`。`scripts/stage-voice-release.mjs` 将 `public/js/webrtc-vad.js` 加入发布必需文件。[GMM VAD 实现](../../../public/js/webrtc-vad.js) · [音频实现](../../../public/js/audio.js) · [发布清单脚本](../../../scripts/stage-voice-release.mjs) · [GMM VAD 测试](../../../scripts/webrtc-vad.node-test.mjs)

定向回归 `scripts/webrtc-aec.node-test.mjs`、`scripts/webrtc-vad.node-test.mjs`、`scripts/audio-engine.node-test.mjs`、`scripts/audio-worklet.node-test.mjs`、`scripts/voice-core-gates.node-test.mjs` 与 `scripts/audio-settings-model.node-test.mjs` 共 **153/153** 通过。全量回归 `npm test` **1,974/1,974** 通过，失败、取消、跳过和待办均为 0。`npm run typecheck` 与 `npm run build` 通过。候选 `artifacts/releases/voice-20261216.33-webrtc-gmm-vad` 的 1,780 个清单文件 SHA-256 全部一致。[定向测试](../../../artifacts/voice-vad-20261216/targeted.log) · [全量回归](../../../artifacts/voice-vad-20261216/test.log) · [类型检查](../../../artifacts/voice-vad-20261216/typecheck.log) · [构建](../../../artifacts/voice-vad-20261216/build.log) · [候选校验](../../../artifacts/voice-vad-20261216/stage-release.log) · [候选清单](../../../artifacts/releases/voice-20261216.33-webrtc-gmm-vad/release.json)

真实 Chrome 隔离验收 **7/7** 通过。直接运行 vendored GMM VAD 时，100 帧稳态噪声仅 3 帧误判，语音型信号 99/100，交错立体声语音 99/100，重置、短帧与销毁生命周期正常。`AudioEngine` 在 `automatic` 模式下 60 帧噪声仅 3 帧开门，语音 60/60；hangover、`hybrid` 门限组合、`volume_gate` 隔离、自动模式恢复与销毁释放均通过，状态回报 `vadEngine: "webrtc-gmm"`。页面错误、控制台警告、失败请求与候选网关 stderr 均为空。[真实 Chrome VAD 验收](../../../artifacts/voice-vad-20261216/live-vad.json)

隔离 TS3 三端真实语音回归 **13/13** 通过，覆盖 Voice 质量阶梯、Music 双声道与密语隔离、切回 Voice 恢复单声道，页面警告、错误、失败请求与候选网关 stderr 均为空。[隔离三端语音报告](../../../artifacts/voice-vad-20261216/live-opus-codecs.json) · [隔离回归日志](../../../artifacts/voice-vad-20261216/live-stereo-run.log)

正式公网验收经 `https://primaryuan.top:2029/` 连接正式 TS3 9987。本机 2028 与公网 2029 各回读 45 项发布资源且摘要一致，WASM MIME 为 `application/wasm`。锁服配置、安全上下文、IPv4/IPv6 `/api/config` 200、同源 WSS 101 与跨源 WSS 403 通过。公网 Accept 滚动前禁用，滚动后启用并可推进主题选择与 Finish Setup，内联图标正常。正式公网三个 Chrome 上下文连接 TS3 9987 的 10 项验收通过，覆盖普通双向语音、密语定向与防旁听、密语释放后恢复普通语音、同步文件清理、QA 成员零残留和网关日志清洁。公网 Chrome 直接验证 GMM VAD，噪声 3/100、语音 99/100，`AudioEngine` 状态为 `webrtc-gmm`，页面无错误与警告。[正式三端语音验收](../../../artifacts/voice-deploy-voice-20261216.33-webrtc-gmm-vad/live-production.json) · [公网 VAD 实测](../../../artifacts/voice-deploy-voice-20261216.33-webrtc-gmm-vad/production-vad.json)

整体客户端验收仍为 **0/6**，严格组件证据仍为 **13/413**，严格原生接口证据仍为 **0/338**，`parity-progress.json` 未修改，SHA-256 仍为 `CFFAD41071350688DE002809633519F2084B5929D45615263BACF569CFF2B2EB`。本轮 GMM VAD 在主线程 `AudioEngine` 中处理，不在 AudioWorklet 内，保留了同步回退路径。真实声卡听感、真实 TS6 同状态对照、更大规模并发与 `tsclient_internal` 原生内部边界仍是后续严格验收缺口，登录账号、屏幕共享与视频保持后置。隔离 QEMU PID `40988` 与 UDP 中继 PID `52384` 已停止，2055、19985、39984、39985、39986 与 39987 无监听，正式 2028、2029 与 UDP 9987 保持运行。[最终状态](../../../artifacts/voice-deploy-voice-20261216.33-webrtc-gmm-vad/final-state.json)

## 网页端 AEC3 回声消除与正式部署

2026 年 12 月 16 日上线 `voice-20261216.32-webrtc-aec3`。正式目录为 `D:\Service\ts-voice\releases\voice-20261216.32-webrtc-aec3`，发布清单中的 1,779 个文件逐一复核 SHA-256，缺失、差异与清单外文件均为 0，部署目录另保留 `release.json`。`START-VOICE.cmd` 已指向该版本的 `dist\src\index.js`，Nginx 2029 静态根目录已切换到该版本的 `public`，`/ws`、`/api/channel-file/` 与 `/api/config` 继续代理到 `127.0.0.1:2028`。正式网关由 node PID `81408` 切换为 PID `67124`，仅监听 `127.0.0.1:2028`，锁定 `127.0.0.1:9987`。Nginx 主进程 PID `41740` 保持运行，2029 双栈监听工作进程由 PID `28768` 切换为 PID `84628` 并提供 IPv4/IPv6。TS3 UDP 9987 PID `22828` 未重启。切换前 2028 与 2029 已建立连接数为 0。`START-VOICE.cmd.before-voice-20261216.32-webrtc-aec3` 与 `nginx.conf.before-voice-20261216.32-webrtc-aec3` 保留旧配置，回滚目标为 `voice-20261216.31-stereo-playback`。正式 stdout 仅输出监听地址与锁服配置，stderr 为空。[部署前状态](../../../artifacts/voice-deploy-voice-20261216.32-webrtc-aec3/deployment-before.json) · [部署后状态](../../../artifacts/voice-deploy-voice-20261216.32-webrtc-aec3/deployment-after.json) · [本机回读](../../../artifacts/voice-deploy-voice-20261216.32-webrtc-aec3/runtime.json) · [公网回读](../../../artifacts/voice-deploy-voice-20261216.32-webrtc-aec3/https-runtime.json) · [双栈验证](../../../artifacts/voice-deploy-voice-20261216.32-webrtc-aec3/dual-stack.json) · [公网 Accept 实测](../../../artifacts/voice-deploy-voice-20261216.32-webrtc-aec3/public-accept.json) · [正式三端语音验收](../../../artifacts/voice-deploy-voice-20261216.32-webrtc-aec3/live-production.json) · [最终状态](../../../artifacts/voice-deploy-voice-20261216.32-webrtc-aec3/final-state.json)

`package.json` 与发布清单加入 `@ai-ecoverse/wasm-webrtc-audio-processing@2.1.0-2`，`scripts/copy-browser-codec.mjs` 将浏览器入口、536,773 字节 WASM、许可证与第三方声明复制到 `public/vendor/ai-ecoverse-wasm-webrtc-audio-processing/`，`scripts/stage-voice-release.mjs` 将其列入正式发布必需文件。`public/js/webrtc-aec.js` 负责同源加载 WASM、校验二进制并单例编译为 `WebAssembly.Module`；支持 16 kHz 与 48 kHz，对应固定处理延迟为 288 与 910 样本。`public/js/aec-worklet.js` 注册 `ts-aec`，输入 0 为麦克风、输入 1 为远端播放参考，输出保持双声道；单声道模式混合输入与参考，双声道模式为左右声道维护独立 AEC3 实例，支持 `enabled`、`channels`、`reset`、`dispose` 控制消息、每 64 个渲染量子回报一次统计，异常或不可用时直通并保留双声道/单声道下混。`public/js/audio.js` 将主播放增益与音频测试播放接入参考信号，AEC3 激活时停止向浏览器申请原生回声消除，设备切换、挂起和销毁时同步重置或释放节点；加载失败、运行时异常与 44.1 kHz 等不支持采样率会回退浏览器回声消除。处理状态暴露 `echoCancellationEngine: "webrtc-aec3" | "browser" | null`、`aecLatencySamples` 与 `aecStats`。`public/js/audio-worklet.js` 的采集 Worklet 支持延迟补偿与重置消息，按 910 样本修正输出帧时间戳。[WASM 加载器](../../../public/js/webrtc-aec.js) · [AEC3 Worklet](../../../public/js/aec-worklet.js) · [音频实现](../../../public/js/audio.js) · [采集 Worklet](../../../public/js/audio-worklet.js) · [资源复制脚本](../../../scripts/copy-browser-codec.mjs) · [发布清单脚本](../../../scripts/stage-voice-release.mjs)

定向测试 `scripts/audio-engine.node-test.mjs`、`scripts/audio-worklet.node-test.mjs` 与 `scripts/webrtc-aec.node-test.mjs` 共 **96/96** 通过，覆盖 WASM 单例与延迟、直通下混、合成回声抑制、双声道独立处理、状态字段、开关切换、声道切换、设备切换、挂起、销毁与不支持采样率回退。全量回归 `npm test` **1,964/1,964** 通过，失败、取消、跳过和待办均为 0。`npm run typecheck` 与 `npm run build` 通过。候选 `artifacts/releases/voice-20261216.32-webrtc-aec3` 的 1,779 个清单文件 SHA-256 全部一致。[定向测试](../../../artifacts/voice-aec3-20261216/targeted.log) · [全量回归](../../../artifacts/voice-aec3-20261216/test.log) · [类型检查](../../../artifacts/voice-aec3-20261216/typecheck.log) · [构建](../../../artifacts/voice-aec3-20261216/build.log) · [候选校验](../../../artifacts/voice-aec3-20261216/stage-release.log) · [候选清单](../../../artifacts/releases/voice-20261216.32-webrtc-aec3/release.json)

真实 Chrome 隔离验收 **6/6** 通过。候选 2055 返回 AEC3 模块、Worklet、WASM 与许可证，WASM MIME 为 `application/wasm`。直接运行 vendored AEC3 WASM 时，合成回声输入 RMS `0.05766` 降至输出 RMS `0.00414`，端到端回声抑制 `22.87 dB`，处理统计回报 910 样本固定延迟且 `reset` 后重新开始处理。`AudioEngine` 集成验证了真实 `ts-aec` 节点、双声道输出、WASM 模块传入、采集 Worklet 收到 910 样本延迟、实时统计、开关停用与重置、声道 2→1 切换和销毁释放。页面错误、控制台警告、失败请求与候选网关 stderr 均为空。[真实 Chrome AEC3 验收](../../../artifacts/voice-aec3-20261216/live-aec3.json)

隔离 TS3 三端真实语音回归 **13/13** 通过。三个 Chrome 上下文经候选 2055 加入隔离 TS3 19985，Voice quality 0/2/6/10 分别以 codec 4 单声道发送 19/19/19/20 帧并完成解码播放，平均包长 `10.16/37.84/69.00/97.30 B`，码率 `4096/12288/28672/45056`，quality 0 最大包长 11 字节。Music quality 6 普通语音发送 19 帧 codec 5 立体声，密语发送 14 帧立体声并保持目标隔离，播放输出左右 RMS 分别为 `0.04003/0.02929` 与 `0.03294/0.02855`，左右声道分别保留 450 Hz 与 1800 Hz 信号，相关系数 `-0.000861` 与 `-0.000755`。切回 Voice 后恢复 codec 4 单声道并完成 19 帧播放。页面警告、错误、失败请求与候选网关 stderr 均为空。[隔离三端语音报告](../../../artifacts/voice-aec3-20261216/live-opus-codecs.json) · [隔离回归日志](../../../artifacts/voice-aec3-20261216/live-stereo-run.log)

正式公网验收经 `https://primaryuan.top:2029/` 连接正式 TS3 9987。本机 2028 与公网 2029 各回读 44 项发布资源且摘要一致，WASM MIME 为 `application/wasm`。锁服配置、安全上下文、IPv4/IPv6 `/api/config` 200、同源 WSS 101 与跨源 WSS 403 通过。公网 Accept 滚动前禁用，滚动后启用并可推进主题选择与 Finish Setup，内联图标正常。正式公网三个 Chrome 上下文连接 TS3 9987 的 10 项验收通过，覆盖普通双向语音、密语定向与防旁听、密语释放后恢复普通语音、同步文件清理、QA 成员零残留和网关日志清洁。[正式三端语音验收](../../../artifacts/voice-deploy-voice-20261216.32-webrtc-aec3/live-production.json) · [公网 Accept 实测](../../../artifacts/voice-deploy-voice-20261216.32-webrtc-aec3/public-accept.json)

整体客户端验收仍为 **0/6**，严格组件证据仍为 **13/413**，严格原生接口证据仍为 **0/338**，`parity-progress.json` 未修改，SHA-256 仍为 `CFFAD41071350688DE002809633519F2084B5929D45615263BACF569CFF2B2EB`。下一批继续优先验证语音核心的真实设备听感、真实 TS6 同状态对照与更大规模并发，登录账号、屏幕共享与视频保持后置。隔离 QEMU PID `21700` 与 UDP 中继 PID `72820` 已停止，2055、19985、39984、39985、39986 与 39987 无监听，正式 2028、2029 与 UDP 9987 保持运行。[最终状态](../../../artifacts/voice-deploy-voice-20261216.32-webrtc-aec3/final-state.json)

## 播放侧立体声与正式部署

2026 年 12 月 16 日上线 `voice-20261216.31-stereo-playback`。正式目录为 `D:\Service\ts-voice\releases\voice-20261216.31-stereo-playback`，发布清单中的 1,764 个文件逐一复核 SHA-256，缺失、差异与清单外文件均为 0，部署目录另保留 `release.json`。`START-VOICE.cmd` 已指向该版本的 `dist\src\index.js`，Nginx 2029 静态根目录已切换到该版本的 `public`，`/ws`、`/api/channel-file/` 与 `/api/config` 继续代理到 `127.0.0.1:2028`。正式网关由旧 node PID `65672` 切换为 PID `81408`，仅监听 `127.0.0.1:2028`，锁定 `127.0.0.1:9987`。Nginx 主进程 PID `41740` 保持运行，2029 双栈监听工作进程由 PID `22472` 切换为 PID `28768` 并提供 IPv4/IPv6。TS3 UDP 9987 PID `22828` 未重启。切换前 2028 与 2029 已建立连接数为 0。`START-VOICE.cmd.before-voice-20261216.31-stereo-playback` 与 `nginx.conf.before-voice-20261216.31-stereo-playback` 保留旧配置，回滚目标为 `voice-20261216.30-stereo-capture`。正式 stdout 仅输出监听地址与锁服配置，stderr 为空。[部署前状态](../../../artifacts/voice-deploy-voice-20261216.31-stereo-playback/deployment-before.json) · [部署后状态](../../../artifacts/voice-deploy-voice-20261216.31-stereo-playback/deployment-after.json) · [本机回读](../../../artifacts/voice-deploy-voice-20261216.31-stereo-playback/runtime.json) · [公网回读](../../../artifacts/voice-deploy-voice-20261216.31-stereo-playback/https-runtime.json) · [双栈验证](../../../artifacts/voice-deploy-voice-20261216.31-stereo-playback/dual-stack.json) · [公网 Accept 实测](../../../artifacts/voice-deploy-voice-20261216.31-stereo-playback/public-accept.json) · [正式三端语音验收](../../../artifacts/voice-deploy-voice-20261216.31-stereo-playback/live-production.json) · [最终状态](../../../artifacts/voice-deploy-voice-20261216.31-stereo-playback/final-state.json)

`public/js/opus-settings-model.js` 新增 `opusPacketChannels(packet)`，按 Opus TOC 的 `0x04` 位识别 1 或 2 声道。`public/js/opus-worker.js` 按流与声道数缓存解码器，声道变化时释放并重建；`decode-batch` 从 `item.channels` 或包 TOC 推导声道，解码、FEC 与 PLC 结果均携带 `channels`。`public/js/opus.js` 解码入队时携带 TOC 推导声道，`onDecoded(playbackStreamId, Float32Array, channels)` 兼容旧调用方。`public/js/main.js` 将回调改为 `audio.play(streamId, pcm, channels)`，函数签名保持不变以保留源码门禁。`public/js/audio.js` 的 `StreamBuffer` 改为按帧计数，支持交错立体声缓冲、左右声道独立混音、单声道复制与单输出下混，同一流声道布局变化时清空旧缓冲；录音抽头将立体声下混为单声道并保持时长；Worklet 输出 `outputChannelCount: [2]`，ScriptProcessor 回退为 `createScriptProcessor(1024, 1, 2)`；播放重采样左右声道各自维护 Speex 状态，键为 `${streamId}:0` 与 `${streamId}:1`，布局变化或 `removeStream` 时清理。`public/js/audio-worklet.js` 的播放 Worklet 同步支持双声道输出、独立混音、单声道复制、声道切换清缓冲与立体声录音下混，采集 Worklet 保持上一版的立体声采集逻辑。[Opus 声道模型](../../../public/js/opus-settings-model.js) · [Opus Worker](../../../public/js/opus-worker.js) · [Opus 解码入口](../../../public/js/opus.js) · [音频实现](../../../public/js/audio.js) · [播放 Worklet](../../../public/js/audio-worklet.js)

定向测试 `scripts/audio-worklet.node-test.mjs`、`scripts/audio-engine.node-test.mjs`、`scripts/opus-worker-resilience.node-test.mjs`、`scripts/opus-settings-model.node-test.mjs` 与 `scripts/voice-core-gates.node-test.mjs` 共 **130/130** 通过。全量回归 `npm test` **1,955/1,955** 通过，失败、取消、跳过和待办均为 0。`npm run typecheck` 与 `npm run build` 通过。候选 `artifacts/releases/voice-20261216.31-stereo-playback` 的 1,764 个清单文件 SHA-256 全部一致。[候选校验](../../../artifacts/voice-stereo-playback-20261216/stage-release.log) · [候选清单](../../../artifacts/releases/voice-20261216.31-stereo-playback/release.json)

真实 Chrome 隔离验收 **13/13** 通过。三个上下文经候选 2055 加入隔离 TS3 19985，全部播放 Worklet 请求 `outputChannelCount: [2]`。Voice quality 0/2/6/10 以 codec 4 单声道发送并解码，解码与播放批次为 1 声道、每帧 960 样本。Music quality 6 普通语音与密语均以 codec 5 立体声发送并解码，解码与播放批次为 2 声道、每帧 1,920 样本。注入 `ChannelSplitter` 与左右 `AnalyserNode` 读取实际播放输出后，Music 普通语音左 RMS `0.0389`、右 RMS `0.0304`，左声道 450 Hz `0.000752` 对 1800 Hz `2.75e-9`，右声道 1800 Hz `0.000459` 对 450 Hz `1.17e-9`，左右相关系数 `0.00186`。Music 密语左 RMS `0.0336`、右 RMS `0.0297`，左声道 450 Hz `0.000559` 对 1800 Hz `1.44e-9`，右声道 1800 Hz `0.000440` 对 450 Hz `1.04e-9`，左右相关系数 `0.000021`。Voice quality 0 与从 Music 切回 Voice 后均为单声道 960 样本。页面警告、错误、失败请求与候选网关 stderr 均为空。[隔离立体声播放验收](../../../artifacts/voice-stereo-playback-20261216/live-opus-codecs.json) · [隔离验收日志](../../../artifacts/voice-stereo-playback-20261216/live-stereo-run.log)

正式公网验收经 `https://primaryuan.top:2029/` 连接正式 TS3 9987。本机 2028 与公网 2029 各回读 38 项发布资源且摘要一致，WASM MIME 为 `application/wasm`。锁服配置、安全上下文、IPv4/IPv6 `/api/config` 200、同源 WSS 101 与跨源 WSS 403 通过。公网 Accept 滚动前禁用，滚动后启用并可推进主题选择与 Finish Setup，内联图标正常。正式公网三个 Chrome 上下文连接 TS3 9987 的 10 项验收通过，覆盖普通双向语音、密语定向与防旁听、密语释放后恢复普通语音、同步文件清理、QA 成员零残留和网关日志清洁。[正式三端语音验收](../../../artifacts/voice-deploy-voice-20261216.31-stereo-playback/live-production.json) · [公网 Accept 实测](../../../artifacts/voice-deploy-voice-20261216.31-stereo-playback/public-accept.json)

整体客户端验收仍为 **0/6**，严格组件证据仍为 **13/413**，严格原生接口证据仍为 **0/338**，`parity-progress.json` 未修改。下一批继续优先验证语音核心的真实设备听感、真实 TS6 同状态对照与更大规模并发，登录账号、屏幕共享与视频保持后置。隔离 QEMU PID `81400` 与 UDP 中继 PID `32684` 已停止，2055、19985、39984、39985、39986 与 39987 无监听，正式 2028、2029 与 UDP 9987 保持运行。[最终状态](../../../artifacts/voice-deploy-voice-20261216.31-stereo-playback/final-state.json)

## 双声道采集、立体声 Opus 与正式部署

2026 年 12 月 16 日上线 `voice-20261216.30-stereo-capture`。正式目录为 `D:\Service\ts-voice\releases\voice-20261216.30-stereo-capture`，发布清单中的 1,764 个文件逐一复核 SHA-256，缺失、差异与清单外文件均为 0，部署目录另保留 `release.json`。`START-VOICE.cmd` 已指向该版本的 `dist\src\index.js`，Nginx 2029 静态根目录已切换到该版本的 `public`，`/ws`、`/api/channel-file/` 与 `/api/config` 继续代理到 `127.0.0.1:2028`。正式网关由旧 node PID `39972` 切换为 PID `65672`，仅监听 `127.0.0.1:2028`，锁定 `127.0.0.1:9987`。Nginx 主进程 PID `41740` 保持运行，2029 双栈监听工作进程由 PID `32412` 切换为 PID `22472` 并提供 IPv4/IPv6。TS3 UDP 9987 PID `22828` 未重启。切换前 2028 与 2029 已建立连接数为 0。`START-VOICE.cmd.before-voice-20261216.30-stereo-capture` 与 `nginx.conf.before-voice-20261216.30-stereo-capture` 保留旧配置，回滚目标为 `voice-20261216.29-opus-native-params`。正式 stdout 仅输出监听地址与锁服配置，stderr 为空。[部署前状态](../../../artifacts/voice-deploy-voice-20261216.30-stereo-capture/deployment-before.json) · [部署后状态](../../../artifacts/voice-deploy-voice-20261216.30-stereo-capture/deployment-after.json) · [本机回读](../../../artifacts/voice-deploy-voice-20261216.30-stereo-capture/runtime.json) · [公网回读](../../../artifacts/voice-deploy-voice-20261216.30-stereo-capture/https-runtime.json) · [双栈验证](../../../artifacts/voice-deploy-voice-20261216.30-stereo-capture/dual-stack.json) · [公网 Accept 实测](../../../artifacts/voice-deploy-voice-20261216.30-stereo-capture/public-accept.json) · [正式三端语音验收](../../../artifacts/voice-deploy-voice-20261216.30-stereo-capture/live-production.json) · [最终状态](../../../artifacts/voice-deploy-voice-20261216.30-stereo-capture/final-state.json)

`public/js/audio-worklet.js` 将采集 Worklet 扩展为按模式输出单声道或交错双声道 20 ms 帧，Voice 模式对多声道输入取平均，Music 模式保留左右声道并在切回 Voice 时重建累加缓冲。`public/js/audio.js` 以 `channelCount: { ideal: 2 }` 申请设备采集，为左右声道维护独立的 SpeexDSP 预处理器与流式重采样器，兼容 ScriptProcessor 双声道路径，并在电平表、录音抽头和测试抽头处对双声道做等权混合。`setCaptureChannels()` 负责模式切换时重置采集缓冲、重采样器与预处理器。`public/js/main.js` 在编码 profile 变化时按 `OPUS_MUSIC_CODEC` 切换采集声道数。`public/js/opus-worker.js` 对 Music 直接消费交错双声道帧，并保留单声道调用方的兼容复制路径。Voice 继续使用 codec 4 单声道，Music 使用 codec 5 立体声。[音频 Worklet](../../../public/js/audio-worklet.js) · [音频实现](../../../public/js/audio.js) · [主入口](../../../public/js/main.js) · [Opus Worker](../../../public/js/opus-worker.js)

全量回归 `npm test` **1,949/1,949** 通过，失败、取消、跳过和待办均为 0，`npm run typecheck` 与 `npm run build` 通过。候选 `artifacts/releases/voice-20261216.30-stereo-capture` 的 1,764 个清单文件 SHA-256 全部一致，与上一版相比仅 `audio-worklet.js`、`audio.js`、`main.js` 与 `opus-worker.js` 四个前端语音文件变化。[候选校验](../../../artifacts/voice-stereo-capture-20261216/stage-release.log) · [候选清单](../../../artifacts/releases/voice-20261216.30-stereo-capture/release.json)

真实 Chrome 隔离验收 `12/12` 通过。三个上下文经候选 2055 加入隔离 TS3 19985，Voice quality 0/2/6/10 全部以 codec 4 单声道发送并解码播放，Music quality 6 以 codec 5 发送 20 帧立体声并完成播放。左右声道分别输入 450 Hz 与 1800 Hz 假麦克风信号后，Music 编码前左右声道 RMS 为 `0.0353` 与 `0.0264`、相关系数 `0.0083`，实际 Opus 包解码后 RMS 为 `0.0400` 与 `0.0298`、相关系数 `-1.27e-5`，频谱仍分别保留对应声道信号。Music 密语保持 codec 5 立体声与目标隔离，释放后恢复普通语音，切回 Voice 后恢复 codec 4 单声道。页面警告、错误、失败请求与候选网关 stderr 均为空。[隔离立体声验收](../../../artifacts/voice-stereo-capture-20261216/live-opus-codecs.json) · [验收日志](../../../artifacts/voice-stereo-capture-20261216/live-stereo.log)

正式公网验收经 `https://primaryuan.top:2029/` 连接正式 TS3 9987。本机 2028 与公网 2029 各回读 38 项发布资源且摘要一致，WASM MIME 为 `application/wasm`。锁服配置、安全上下文、IPv4/IPv6 `/api/config` 200、同源 WSS 101 与跨源 WSS 403 通过。公网 Accept 滚动前禁用，滚动后启用并可推进主题选择与 Finish Setup。正式公网三个 Chrome 上下文连接 TS3 9987 的 10 项验收通过，覆盖普通双向语音、密语定向与防旁听、密语释放后恢复普通语音、同步文件清理、QA 成员零残留和网关日志清洁。[正式三端语音验收](../../../artifacts/voice-deploy-voice-20261216.30-stereo-capture/live-production.json) · [公网 Accept 实测](../../../artifacts/voice-deploy-voice-20261216.30-stereo-capture/public-accept.json)

整体客户端验收仍为 **0/6**，严格组件证据仍为 **13/413**，严格原生接口证据仍为 **0/338**，`parity-progress.json` 未修改。下一批继续优先验证语音核心的真实设备听感、真实 TS6 同状态对照与更大规模并发，登录账号、屏幕共享与视频保持后置。隔离 QEMU 与 UDP 中继已停止，2055、19985、39984、39985、39986 与 39987 无监听，正式 2028、2029 与 UDP 9987 保持运行。[最终状态](../../../artifacts/voice-deploy-voice-20261216.30-stereo-capture/final-state.json)
## Opus 原生参数、网关反泛洪与正式部署

2026 年 12 月 16 日上线 `voice-20261216.29-opus-native-params`。正式目录为 `D:\Service\ts-voice\releases\voice-20261216.29-opus-native-params`，发布清单中的 1,764 个文件逐一复核 SHA-256，缺失、差异与清单外文件均为 0，部署目录另保留 `release.json`。`START-VOICE.cmd` 已指向该版本的 `dist\src\index.js`，Nginx 2029 静态根目录已切换到该版本的 `public`，`/ws`、`/api/channel-file/` 与 `/api/config` 继续代理到 `127.0.0.1:2028`。正式网关由旧 node PID `25744` 切换为 PID `39972`，仅监听 `127.0.0.1:2028`，锁定 `127.0.0.1:9987`。Nginx 主进程 PID `41740` 保持运行，2029 双栈监听工作进程由 PID `75244` 切换为 PID `32412` 并提供 IPv4/IPv6。TS3 UDP 9987 PID `22828` 未重启。切换前 2028 与 2029 已建立连接数为 0。`START-VOICE.cmd.before-voice-20261216.29-opus-native-params` 与 `nginx.conf.before-voice-20261216.29-opus-native-params` 保留旧配置，回滚目标为 `voice-20261216.28-audio-defaults`。正式 stdout 仅输出监听地址与锁服配置，stderr 为空。[部署前状态](../../../artifacts/voice-deploy-voice-20261216.29-opus-native-params/deployment-before.json) · [部署后状态](../../../artifacts/voice-deploy-voice-20261216.29-opus-native-params/deployment-after.json) · [本机回读](../../../artifacts/voice-deploy-voice-20261216.29-opus-native-params/runtime.json) · [公网回读](../../../artifacts/voice-deploy-voice-20261216.29-opus-native-params/https-runtime.json) · [双栈验证](../../../artifacts/voice-deploy-voice-20261216.29-opus-native-params/dual-stack.json) · [公网 Accept 实测](../../../artifacts/voice-deploy-voice-20261216.29-opus-native-params/public-accept.json) · [正式三端语音验收](../../../artifacts/voice-deploy-voice-20261216.29-opus-native-params/live-production.json)

`public/js/opus-settings-model.js` 现在按 TS6 原生公式计算编码码率，Voice 为 `4096 * (quality + 1)`，Music 为 `7200 * (quality + 1)`，同时保留频道编辑显示的 `displayBitrate` 20 ms 向上取整值。Voice 使用 `application=voip`、`signal=voice` 与单声道，Music 使用 `application=audio`、`signal=music` 与双声道，并显式下发 `complexity=9`、`vbr=true`、`dtx=false` 和 `packetLossPercent=0`。Voice quality 0 的 `maxPacketBytes` 为 11，其余档位为 3,840。Music 忽略 Voice 的 FEC 与丢包率设置。`public/js/opus-worker.js` 重新规范化编码 profile，将现有单声道采集复制为 interleaved stereo 输入供 Music 编码，并只在 Voice 模式更新 `setFec()` 与 `setPacketLossPercent()`。Music 当前采用单声道采集复制为双声道编码，真实双声道采集仍待实现。[编码模型](../../../public/js/opus-settings-model.js) · [编码 Worker](../../../public/js/opus-worker.js)

`server/src/session.ts` 为 `channelsubscribeall` 补上 TS3 524 反泛洪恢复。首次 524 不再放弃后续频道订阅，网关在 12 秒后重试，持续失败按 24 秒、30 秒封顶退避。等待期间的新频道事件不会重复撞击订阅命令。断开、重连和连接代际变化会清除定时器并隔离旧连接状态。[会话实现](../../../server/src/session.ts) · [会话测试](../../../server/src/session.test.ts)

定向会话回归 `114/114` 通过，新增用例确认首次 524 保持静默并等待反泛洪窗口，等待期间收到新频道事件不会提前重试，12 秒到期后自动恢复 `channelsubscribeall`。全量回归 `npm test` **1,938/1,938** 通过，失败、取消、跳过和待办均为 0。服务端与移动端 `npm run typecheck` 与 `npm run build` 通过，候选 `artifacts/releases/voice-20261216.29-opus-native-params` 的 1,764 个清单文件 SHA-256 全部一致。[会话回归](../../../artifacts/voice-opus-native-params-20261216/session-subscribe-retry.log) · [全量回归](../../../artifacts/voice-opus-native-params-20261216/npm-test-subscribe-retry.log) · [类型检查](../../../artifacts/voice-opus-native-params-20261216/typecheck-subscribe-retry.log) · [构建](../../../artifacts/voice-opus-native-params-20261216/build-subscribe-retry.log) · [候选校验](../../../artifacts/voice-opus-native-params-20261216/stage-release-retry.log)

真实 Chrome 隔离 Opus 验收 `11/11` 通过。Voice quality 0/2/6/10 分别编码 20/19/19/20 帧，实测平均包长为 `9.80/26.05/62.63/101.05 B`，码率为 `4096/12288/28672/45056`，显示码率为 `4400/12400/28800/45200`，全部为 codec 4 单声道并完成解码播放。Music quality 6 普通语音发送 20 帧立体声 codec 5，平均包长 `114.60 B`，Music 密语发送 12 帧立体声 codec 5，平均包长 `121.17 B`，密语 `route 1` 结束标记先于 `route 0`。切回 Voice 后恢复 19 帧单声道 codec 4，平均包长 `63.42 B`。页面警告、错误、失败请求与候选网关 stderr 均为 0。[Opus 实机验收](../../../artifacts/voice-opus-native-params-20261216/live-opus-codecs.json) · [Opus 验收日志](../../../artifacts/voice-opus-native-params-20261216/live-opus-codecs-rerun2.log)

普通三端隔离语音验收 `10/10` 通过，覆盖立即 PTT、300 ms 释放延迟、重按取消、VAD、静音、密语释放顺序、输入设备丢失和换台。韧性实机回归 `13/13` 通过，覆盖 0x08 与 0x04 兼容、FEC 恢复、自适应抖动、普通与密语独立序列流和三个韧性开关。两项验收的页面错误、警告、失败请求与候选网关 stderr 均为 0。[普通隔离语音](../../../artifacts/voice-audio-defaults-20261216/isolated.json) · [韧性实机验收](../../../artifacts/voice-opus-native-params-20261216/live-resilience.json)

正式公网验收经 `https://primaryuan.top:2029/` 连接正式 TS3 9987。本机 2028 与公网 2029 各回读 38 项发布资源且摘要一致，WASM MIME 为 `application/wasm`。锁服配置、安全上下文、IPv4/IPv6 `/api/config` 200、同源 WSS 101 与跨源 WSS 403 通过。公网 Accept 滚动前禁用，滚动后启用并可推进主题选择与 Finish Setup。正式公网三个 Chrome 上下文连接 TS3 9987 的 10 项验收通过，覆盖普通双向语音、密语定向与防旁听、密语释放后恢复普通语音、同步文件清理、QA 成员零残留和网关日志清洁。[正式三端语音验收](../../../artifacts/voice-deploy-voice-20261216.29-opus-native-params/live-production.json) · [公网 Accept 实测](../../../artifacts/voice-deploy-voice-20261216.29-opus-native-params/public-accept.json)

整体客户端验收仍为 **0/6**，严格组件证据仍为 **13/413**，严格原生接口证据仍为 **0/338**，`parity-progress.json` 未修改。登录账号、屏幕共享与视频保持后置。隔离 QEMU 与 UDP 中继已停止，2055、19985、39984、39986 与 39987 无监听，正式 2028、2029 与 UDP 9987 保持运行。

## 音频设置默认值与正式部署

2026 年 12 月 16 日上线 `voice-20261216.28-audio-defaults`。正式目录为 `D:\Service\ts-voice\releases\voice-20261216.28-audio-defaults`，发布清单中的 1,764 个文件逐一复核 SHA-256，差异为 0，无清单外文件，部署目录另保留 `release.json`。`START-VOICE.cmd` 已指向该版本的 `dist\src\index.js`，Nginx 2029 静态根目录已切换到该版本的 `public`，`/ws`、`/api/channel-file/` 与 `/api/config` 继续代理到 `127.0.0.1:2028`。正式网关由旧 node PID `82404` 切换为 PID `25744`，仅监听 `127.0.0.1:2028`，锁定 `127.0.0.1:9987`。Nginx 主进程 PID `41740` 保持运行，2029 双栈监听工作进程由 PID `6100` 切换为 PID `75244` 并提供 IPv4/IPv6。TS3 UDP 9987 PID `22828` 未重启。切换前 2028 与 2029 已建立连接数为 0。`START-VOICE.cmd.before-voice-20261216.28-audio-defaults` 与 `nginx.conf.before-voice-20261216.28-audio-defaults` 保留旧配置，回滚目标为 `voice-20261216.26-speex-preprocess`。正式 stdout 仅输出监听地址与锁服配置，stderr 为空。[部署前状态](../../../artifacts/voice-deploy-voice-20261216.28-audio-defaults/deployment-before.json) · [部署后状态](../../../artifacts/voice-deploy-voice-20261216.28-audio-defaults/deployment-after.json) · [本机回读](../../../artifacts/voice-deploy-voice-20261216.28-audio-defaults/runtime.json) · [公网回读](../../../artifacts/voice-deploy-voice-20261216.28-audio-defaults/https-runtime.json) · [双栈验证](../../../artifacts/voice-deploy-voice-20261216.28-audio-defaults/dual-stack.json) · [公网 Accept 实测](../../../artifacts/voice-deploy-voice-20261216.28-audio-defaults/public-accept.json) · [正式三端语音验收](../../../artifacts/voice-deploy-voice-20261216.28-audio-defaults/live-production.json)

复核仓库指定 TS6 原版 `main.analysis.js` 后确认降噪存在两层默认值。新设置流程的 `audioFlowIn` 默认关闭降噪，即 `Denoise=false`。旧档案反序列化时，已存储的输入配置缺少降噪字段则沿用旧默认值 `Denoise=true`。`public/js/audio-settings-model.js` 将新设置与输入默认值调整为 `denoise:false`，新增 `STORED_INPUT_DEFAULTS` 并保留 `denoise:true`。`normalizeAudioProfile()` 对已有存储对象使用旧档案默认值，`profileFromLegacy()` 对非空旧数据使用旧档案默认值。新用户、空 schema 与显式 `denoise:false` 保持关闭，显式 `denoise:true` 保持开启。`public/js/settings.js` 与 `public/js/main.js` 的初始降噪默认值同步改为 `false`，使设置页初始状态、运行时预处理与存储迁移保持一致。[音频设置模型](../../../public/js/audio-settings-model.js) · [设置页](../../../public/js/settings.js) · [主入口](../../../public/js/main.js)

定向测试 `scripts/audio-settings-model.node-test.mjs`、`scripts/speex-preprocessor.node-test.mjs`、`scripts/audio-engine.node-test.mjs`、`scripts/voice-core-gates.node-test.mjs` 与 `scripts/settings-slider-runtime.node-test.mjs` 共 **123/123** 通过，覆盖旧存储档案缺字段默认开启降噪、显式关闭、全新空档案保持关闭、默认值映射与滑块运行时。全量回归 `npm test` **1,935/1,935** 通过，失败、取消、跳过和待办均为 0。服务端与移动端 `npm run typecheck` 与 `npm run build` 通过，候选 `artifacts/releases/voice-20261216.28-audio-defaults` 的 1,764 个清单文件 SHA-256 全部一致。[定向测试](../../../artifacts/voice-audio-defaults-20261216/targeted.log) · [全量回归](../../../artifacts/voice-audio-defaults-20261216/npm-test.log) · [类型检查](../../../artifacts/voice-audio-defaults-20261216/typecheck.log) · [构建](../../../artifacts/voice-audio-defaults-20261216/build.log) · [候选校验](../../../artifacts/voice-audio-defaults-20261216/stage-release.log) · [候选清单](../../../artifacts/releases/voice-20261216.28-audio-defaults/release.json)

真实 Chrome 音频设置验收通过，初始降噪关闭且等级滑块禁用，点击后开启且滑块可用，设备切换档案、PTT 热键与延迟、VAD 均正常，页面错误为空。[音频设置验收报告](../../../artifacts/voice-audio-defaults-20261216/audio-settings-report.json) · [浏览器日志](../../../artifacts/voice-audio-defaults-20261216/browser-audio-settings.log)

三浏览器隔离语音验收 10/10 通过，候选网关 2055 连接隔离 TS3 19985，覆盖三端入服、立即 PTT、300 ms 释放延迟与重按取消、VAD hangover、按住静音、密语释放顺序、输入设备丢失、换台以及页面与网关日志清洁。页面错误、页面警告、失败请求与候选网关 stderr 均为 0。[隔离三端验收](../../../artifacts/voice-audio-defaults-20261216/isolated.json) · [隔离三端日志](../../../artifacts/voice-audio-defaults-20261216/isolated.log)

正式公网验收经 `https://primaryuan.top:2029/` 连接正式 TS3 9987。本机 2028 与公网 2029 各回读 38 项发布资源且摘要一致，WASM MIME 为 `application/wasm`。锁服配置、安全上下文、IPv4/IPv6 `/api/config` 200、同源 WSS 101 与跨源 WSS 403 通过。公网 Accept 滚动前禁用，滚动后启用并可推进主题选择与 Finish Setup。正式公网三个 Chrome 上下文连接 TS3 9987 的 10 项验收通过，覆盖普通双向语音、密语定向与防旁听、密语释放后恢复普通语音、同步文件清理、QA 成员零残留和网关日志清洁。[正式三端语音验收](../../../artifacts/voice-deploy-voice-20261216.28-audio-defaults/live-production.json) · [公网 Accept 实测](../../../artifacts/voice-deploy-voice-20261216.28-audio-defaults/public-accept.json)

整体客户端验收仍为 **0/6**，严格组件证据仍为 **13/413**，严格原生接口证据仍为 **0/338**，`parity-progress.json` 未修改。下一批继续优先验证语音核心的真实设备听感、真实 TS6 同状态对照与更大规模并发，登录账号、屏幕共享与视频保持后置。隔离 QEMU 与 UDP 中继已停止，2055、19985、39984、39986 与 39987 无监听，正式 2028、2029 与 UDP 9987 保持运行。

## SpeexDSP 采集 AGC 与正式部署

2026 年 12 月 16 日上线 `voice-20261216.27-speex-capture-agc`。正式目录为 `D:\Service\ts-voice\releases\voice-20261216.27-speex-capture-agc`，发布清单中的 1,764 个文件逐一复核 SHA-256，差异为 0，无清单外文件，部署目录另保留 `release.json`。`START-VOICE.cmd` 已指向该版本的 `dist\src\index.js`，Nginx 2029 静态根目录已切换到该版本的 `public`，`/ws`、`/api/channel-file/` 与 `/api/config` 继续代理到 `127.0.0.1:2028`。正式网关由旧 node PID `81624` 切换为 PID `82404`，仅监听 `127.0.0.1:2028`，锁定 `127.0.0.1:9987`。Nginx 主进程 PID `41740` 保持运行，2029 双栈监听工作进程由 PID `50444` 切换为 PID `6100` 并提供 IPv4/IPv6。TS3 UDP 9987 PID `22828` 未重启。切换前 2028 与 2029 已建立连接数为 0。`START-VOICE.cmd.before-voice-20261216.27-speex-capture-agc` 与 `nginx.conf.before-voice-20261216.27-speex-capture-agc` 保留旧配置，回滚目标为 `voice-20261216.26-speex-preprocess`。正式 stdout 仅输出监听地址与锁服配置，stderr 为空。[部署前状态](../../../artifacts/voice-deploy-voice-20261216.27-speex-capture-agc/deployment-before.json) · [部署后状态](../../../artifacts/voice-deploy-voice-20261216.27-speex-capture-agc/deployment-after.json) · [文件校验](../../../artifacts/voice-deploy-voice-20261216.27-speex-capture-agc/copy-verify.json) · [本机回读](../../../artifacts/voice-deploy-voice-20261216.27-speex-capture-agc/runtime.json) · [公网回读](../../../artifacts/voice-deploy-voice-20261216.27-speex-capture-agc/https-runtime.json) · [双栈验证](../../../artifacts/voice-deploy-voice-20261216.27-speex-capture-agc/dual-stack.json) · [公网 Accept 实测](../../../artifacts/voice-deploy-voice-20261216.27-speex-capture-agc/public-accept.json) · [正式三端语音验收](../../../artifacts/voice-deploy-voice-20261216.27-speex-capture-agc/live-production.json) · [最终状态](../../../artifacts/voice-deploy-voice-20261216.27-speex-capture-agc/final-state.json)

`public/js/speex-preprocessor.js` 将采集 AGC 接入现有 SpeexDSP 输入预处理链路。TS6 只向底层转发采集 AGC 布尔值，因此 `AudioEngine` 默认启用独立的 `captureAutomaticGainControl`，它与播放端 `automaticGainControl` 分开保存和配置；`SpeexStreamingPreprocessor` 将 `native.agc` 设为该布尔值，保留 SpeexDSP 默认目标电平 `8000` 与内置增益边界作为有界软件近似。`native.vad` 继续关闭，SpeexDSP `process()` 的 VAD 返回值不接入采集门控，发言检测仍由现有浏览器 RMS VAD 路径负责。SpeexDSP WASM 缺失、校验失败或初始化失败时，预处理回退到现有 RMS 降噪路径，失败后可重试。加载 vendored 模块时临时包装 `console.error`，仅过滤 SpeexDSP 初始化产生的精确 VAD 提示，其他错误按原样转发，并在 `finally` 恢复。采集降噪、WASM 生命周期与设备切换继续沿用上一版接入点。[输入预处理器](../../../public/js/speex-preprocessor.js) · [音频实现](../../../public/js/audio.js) · [音频设置模型](../../../public/js/audio-settings-model.js)

定向测试 `scripts/speex-preprocessor.node-test.mjs`、`scripts/audio-engine.node-test.mjs` 与 `scripts/audio-settings-model.node-test.mjs` 共 90/90 通过，其中 Speex 预处理器单文件 15 项。全量回归 `npm test` **1,934/1,934** 通过，失败、取消、跳过和待办均为 0。服务端与移动端 `npm run typecheck` 与 `npm run build` 通过，候选 `artifacts/releases/voice-20261216.27-speex-capture-agc` 的 1,764 个清单文件 SHA-256 全部一致。[定向测试](../../../artifacts/voice-speex-capture-agc-20261216/targeted-after-warning-fix.log) · [全量回归](../../../artifacts/voice-speex-capture-agc-20261216/npm-test-after-warning-fix.log) · [类型检查](../../../artifacts/voice-speex-capture-agc-20261216/typecheck-after-warning-fix.log) · [构建](../../../artifacts/voice-speex-capture-agc-20261216/build-after-warning-fix.log) · [候选校验](../../../artifacts/voice-speex-capture-agc-20261216/stage-after-warning-fix.log) · [候选清单](../../../artifacts/releases/voice-20261216.27-speex-capture-agc/release.json)

真实 Chrome 候选验收 19/19 通过。48 kHz 与 44.1 kHz 流式输出差异均为 0；安静语音经采集 AGC 后 RMS 从 `0.0035355` 提升到 `0.0080673`，较大语音从 `0.0707107` 衰减到 `0.0326607`；真实假麦克风采集 72,960 个样本，WASM 堆保持稳定，禁用 SpeexDSP 时 RMS 降噪回退正常。页面错误、页面警告与候选网关 stderr 均为 0。[候选采集 AGC 验收](../../../artifacts/voice-deploy-voice-20261216.27-speex-capture-agc/browser-capture-agc.json) · [候选采集 AGC 日志](../../../artifacts/voice-deploy-voice-20261216.27-speex-capture-agc/browser-capture-agc.log)

三浏览器隔离语音验收 10/10 通过，候选网关 2055 连接隔离 TS3 19985，覆盖三端入服、立即 PTT 结束标记、300 ms 释放延迟与重按取消、VAD hangover、静音、密语释放顺序、输入设备丢失、换台以及页面与网关日志清洁。[隔离三端验收](../../../artifacts/voice-deploy-voice-20261216.27-speex-capture-agc/isolated.json) · [隔离三端日志](../../../artifacts/voice-deploy-voice-20261216.27-speex-capture-agc/isolated.log)

正式公网验收经 `https://primaryuan.top:2029/` 连接正式 TS3 9987。本机 2028 与公网 2029 各回读 38 项发布资源且摘要一致，WASM MIME 为 `application/wasm`。锁服配置、安全上下文、IPv4/IPv6 `/api/config` 200、同源 WSS 101 与跨源 WSS 403 通过。公网 Accept 滚动前禁用，滚动后启用并可推进主题选择与 Finish Setup。正式公网三个 Chrome 上下文连接 TS3 9987 的 10 项验收通过，覆盖普通双向语音、密语定向与防旁听、密语释放后恢复普通语音、同步文件清理、QA 成员零残留和网关日志清洁。[正式三端语音验收](../../../artifacts/voice-deploy-voice-20261216.27-speex-capture-agc/live-production.json) · [公网 Accept 实测](../../../artifacts/voice-deploy-voice-20261216.27-speex-capture-agc/public-accept.json)

整体客户端验收仍为 **0/6**，严格组件证据仍为 **13/413**，严格原生接口证据仍为 **0/338**，`parity-progress.json` 未修改。采集 AGC 仍是有界软件近似，真实设备听感与真实 TS6 同状态对照待后续验证；登录账号、屏幕共享与视频保持后置。隔离 QEMU 与 UDP 中继已停止，2055、19985、39986 与 39987 无监听，正式 2028、2029 与 UDP 9987 保持运行。

## SpeexDSP 输入预处理与正式部署

2026 年 12 月 16 日上线 `voice-20261216.26-speex-preprocess`。正式目录为 `D:\Service\ts-voice\releases\voice-20261216.26-speex-preprocess`，发布清单中的 1,764 个文件逐一复核 SHA-256，差异为 0，无清单外文件，部署目录另保留 `release.json`。`START-VOICE.cmd` 已指向该版本的 `dist\src\index.js`，Nginx 2029 静态根目录已切换到该版本的 `public`，`/ws`、`/api/channel-file/` 与 `/api/config` 继续代理到 `127.0.0.1:2028`。正式网关由旧 node PID `81588` 切换为 PID `81624`，仅监听 `127.0.0.1:2028`，锁定 `127.0.0.1:9987`。Nginx 主进程 PID `41740` 保持运行，2029 双栈监听工作进程由 PID `82472` 切换为 PID `50444` 并提供 IPv4/IPv6。TS3 UDP 9987 PID `22828` 未重启。切换前 2028 与 2029 已建立连接数为 0。`START-VOICE.cmd.before-voice-20261216.26-speex-preprocess` 与 `nginx.conf.before-voice-20261216.26-speex-preprocess` 保留旧配置，回滚目标为 `voice-20261216.25-speex-resampler`。正式 stdout 仅输出监听地址与锁服配置，stderr 为空。[部署前状态](../../../artifacts/voice-deploy-20261216.26-speex-preprocess/deployment-before.json) · [部署后状态](../../../artifacts/voice-deploy-20261216.26-speex-preprocess/deployment-after.json) · [文件校验](../../../artifacts/voice-deploy-20261216.26-speex-preprocess/copy-verify.json) · [本机回读](../../../artifacts/voice-deploy-20261216.26-speex-preprocess/runtime.json) · [公网回读](../../../artifacts/voice-deploy-20261216.26-speex-preprocess/https-runtime.json) · [双栈验证](../../../artifacts/voice-deploy-20261216.26-speex-preprocess/dual-stack.json) · [公网 Accept 实测](../../../artifacts/voice-deploy-20261216.26-speex-preprocess/public-accept.json) · [正式三端语音验收](../../../artifacts/voice-deploy-20261216.26-speex-preprocess/live-production.json) · [最终状态](../../../artifacts/voice-deploy-20261216.26-speex-preprocess/final-state.json)

新增 `public/js/speex-preprocessor.js`，以 vendored `@sapphi-red/speex-preprocess-wasm@0.4.0` 提供输入降噪预处理，固定 20 ms 帧长（48 kHz 为 960 样本，44.1 kHz 为 882 样本），保留一帧延迟并让首帧原样输出，同时送入 SpeexDSP 更新内部状态，避免启动吞掉首字。降噪等级映射为 `-6/-12/-18/-24` dB，关闭依赖包 VAD 与 AGC，继续沿用现有浏览器 VAD 路径；WASM 未就绪或校验失败时回退现有 RMS 降噪。销毁时同时调用依赖包 `native.destroy()` 与 `_speex_preprocess_state_destroy(state)`，初始化前自行读取并校验 WASM，失败后可重试而不会永久卡住。`public/js/audio.js` 接入初始化、设备切换、重置、销毁与录音抽头；抽头跳过固定延迟预热补零并继续按原始采样时间对齐 48 kHz 与 44.1 kHz 录音。`scripts/copy-browser-codec.mjs` 复制 JS、WASM 与 `COPYING`，`scripts/stage-voice-release.mjs` 将三项资源与第三方许可证纳入发布必需文件校验。[输入预处理器](../../../public/js/speex-preprocessor.js) · [音频实现](../../../public/js/audio.js) · [复制脚本](../../../scripts/copy-browser-codec.mjs) · [发布校验](../../../scripts/stage-voice-release.mjs)

定向测试 `scripts/speex-preprocessor.node-test.mjs` 与 `scripts/audio-engine.node-test.mjs` 共 64/64 通过。全量回归 `npm test` **1,924/1,924** 通过，失败、取消、跳过和待办均为 0。服务端与移动端 `npm run typecheck`、`npm run build`、`npm run prepare:client` 与候选发布均通过，候选 `artifacts/releases/voice-20261216.26-speex-preprocess` 的 1,764 个清单文件 SHA-256 全部一致。[全量回归](../../../artifacts/voice-speex-preprocess-20261216/npm-test.log) · [类型检查](../../../artifacts/voice-speex-preprocess-20261216/typecheck.log) · [构建](../../../artifacts/voice-speex-preprocess-20261216/build.log) · [候选校验](../../../artifacts/voice-speex-preprocess-20261216/stage-release.log) · [候选清单](../../../artifacts/releases/voice-20261216.26-speex-preprocess/release.json)

真实 Chrome 候选验收 11/11 通过。48 kHz 与 44.1 kHz 流式输出分别与整段输出完全一致（最大差异 0），延迟分别为 960 与 882 样本（20 ms）；首帧保留、四个降噪等级衰减递增、开关与等级切换无残留、WASM 堆在 16,908,288 bytes 保持稳定、录音抽头按 `0/480/960` 帧时间轴输出、WASM 校验失败后重试成功。真实 Chrome 假麦克风采集 72,000 样本经 SpeexDSP 后早期 RMS `0.01041698` 降至后期 `0.00735455`，页面警告、错误、失败请求与候选网关 stderr 均为 0。[候选预处理器验收](../../../artifacts/voice-deploy-20261216.26-speex-preprocess/browser-preprocess.json) · [候选预处理器日志](../../../artifacts/voice-deploy-20261216.26-speex-preprocess/browser-preprocess.log)

三浏览器隔离语音验收 10/10 通过，候选网关 2055 连接隔离 TS3 19985，覆盖三端入服、立即 PTT 释放单个结束标记、300 ms 释放延迟期间续传、延迟期间重按取消、VAD hangover、按住静音、密语旧路由先于 `route 0`、输入设备丢失、换台以及页面与网关日志清洁。[隔离三端验收](../../../artifacts/voice-deploy-20261216.26-speex-preprocess/isolated.json) · [隔离三端日志](../../../artifacts/voice-deploy-20261216.26-speex-preprocess/isolated.log)

正式公网验收经 `https://primaryuan.top:2029/` 连接正式 TS3 9987。本机 2028 与公网 2029 各回读 38 项发布资源且摘要一致，新增 `/js/speex-preprocessor.js`、SpeexDSP 预处理器 JS、WASM 与 `COPYING` 均包含在回读清单中，WASM MIME 为 `application/wasm`。锁服配置、安全上下文、IPv4/IPv6 `/api/config` 200、同源 WSS 101 与跨源 WSS 403 通过。公网 Accept 滚动前禁用，滚动后启用并可推进主题选择与 Finish Setup。正式公网三个 Chrome 上下文连接 TS3 9987 的 10 项验收通过，覆盖普通双向语音、密语定向与防旁听、密语释放后恢复普通语音、同步文件清理、QA 成员零残留和网关日志清洁。[正式三端语音验收](../../../artifacts/voice-deploy-20261216.26-speex-preprocess/live-production.json) · [公网 Accept 实测](../../../artifacts/voice-deploy-20261216.26-speex-preprocess/public-accept.json)

整体客户端验收仍为 **0/6**，严格组件证据仍为 **13/413**，严格原生接口证据仍为 **0/338**，`parity-progress.json` 未修改。下一批明确 SpeexDSP AGC、VAD 与 WebRTC APM 回声消除的职责边界，再以独立 Worklet 原型和真实扬声器回环验证；登录账号、屏幕共享与视频保持后置。隔离 QEMU 与 UDP 中继已停止，2055、19985、39986 与 39987 无监听，正式 2028、2029 与 UDP 9987 保持运行。

## SpeexDSP 重采样与正式部署

2026 年 12 月 16 日上线 `voice-20261216.25-speex-resampler`。正式目录为 `D:\Service\ts-voice\releases\voice-20261216.25-speex-resampler`，发布清单中的 1,751 个文件逐一复核 SHA-256，差异为 0，无清单外文件，部署目录另保留 `release.json`。`START-VOICE.cmd` 已指向该版本的 `dist\src\index.js`，Nginx 2029 静态根目录已切换到该版本的 `public`，`/ws`、`/api/channel-file/` 与 `/api/config` 继续代理到 `127.0.0.1:2028`。正式网关由旧 node PID `82348` 切换为 PID `81588`，仅监听 `127.0.0.1:2028`，锁定 `127.0.0.1:9987`。Nginx 主进程 PID `41740` 保持运行，2029 双栈监听工作进程由 PID `78532` 切换为 PID `82472` 并提供 IPv4/IPv6。TS3 UDP 9987 PID `22828` 未重启。切换前 2028 与 2029 已建立连接数为 0。`START-VOICE.cmd.before-voice-20261216.25-speex-resampler` 与 `nginx.conf.before-voice-20261216.25-speex-resampler` 保留旧配置，回滚目标为 `voice-20261216.24-resampler`。正式 stdout 仅输出监听地址与锁服配置，stderr 为空。[部署前状态](../../../artifacts/voice-deploy-20261216.25-speex-resampler/deployment-before.json) · [部署后状态](../../../artifacts/voice-deploy-20261216.25-speex-resampler/deployment-after.json) · [文件校验](../../../artifacts/voice-deploy-20261216.25-speex-resampler/copy-verify.json) · [本机回读](../../../artifacts/voice-deploy-20261216.25-speex-resampler/runtime.json) · [公网回读](../../../artifacts/voice-deploy-20261216.25-speex-resampler/https-runtime.json) · [双栈验证](../../../artifacts/voice-deploy-20261216.25-speex-resampler/dual-stack.json) · [公网 Accept 实测](../../../artifacts/voice-deploy-20261216.25-speex-resampler/public-accept.json) · [正式三端语音验收](../../../artifacts/voice-deploy-20261216.25-speex-resampler/live-production.json) · [最终状态](../../../artifacts/voice-deploy-20261216.25-speex-resampler/final-state.json)

新增 `public/js/speex-resampler.js`，以异步初始化的 vendored SpeexDSP WASM 提供同步 `SpeexStreamingResampler` 适配器，兼容现有 `process(Float32Array)` 与 `reset()` 调用，处理任意输入长度、输出容量循环消费、WASM 内存增长后的 HEAP 视图刷新与显式 `dispose()`。依赖固定为 `@echogarden/speex-resampler-wasm@0.3.0`，静态资源位于 `public/vendor/echogarden-speex-resampler-wasm/`，包含 non-SIMD JS、WASM 与 `COPYING`。`public/js/audio.js` 的 `StreamingResampler` 优先使用 Speex，WASM 未就绪时保留 Hermite 永久回退，`AudioEngine.#initializeOutput` 在采集回调前预加载 Speex，并在移除流、重置播放、销毁与采样率切换时显式释放 Speex state。`server/src/index.ts` 为 `.wasm` 返回 `application/wasm`，`scripts/copy-browser-codec.mjs` 复制 Speex 资源，`scripts/stage-voice-release.mjs` 将 JS、WASM 与许可证纳入发布必需文件校验。[Speex 适配器](../../../public/js/speex-resampler.js) · [音频实现](../../../public/js/audio.js) · [服务端静态类型](../../../server/src/index.ts) · [发布校验](../../../scripts/stage-voice-release.mjs)

定向测试 `scripts/speex-resampler.node-test.mjs` 与 `scripts/audio-engine.node-test.mjs` 共 53/53 通过。全量回归 `npm test` **1,908/1,908** 通过，失败、取消、跳过和待办均为 0。服务端与移动端 `npm run typecheck` 及 `npm run build` 通过，候选 `artifacts/releases/voice-20261216.25-speex-resampler` 的 1,751 个清单文件 SHA-256 全部一致。[全量回归](../../../artifacts/voice-speex-resampler-20261216/full-test.log) · [候选校验](../../../artifacts/voice-speex-resampler-20261216/stage-release.log) · [候选清单](../../../artifacts/releases/voice-20261216.25-speex-resampler/release.json)

真实 Chrome 候选验收 8/8 通过，WASM 返回 200、`application/wasm`、28,088 bytes，`AudioEngine.initOutput()` 确认预加载 Speex。44.1→48 kHz 输出 96,000 样本且整段与分块差异为 0，延迟 34.8299，稳态最大误差 `6.48e-6`。32→48 kHz 输出 96,000 样本且差异为 0，延迟 48，稳态最大误差 `1.79e-5`。48→44.1 kHz 输出 88,200 样本且差异为 0，延迟 33.075，稳态最大误差 `1.68e-5`。采集路径 14 帧共 13,440 样本，最大误差 `6.48e-6`，播放逐流 3 块共 2,646 样本，与整段参考差异为 0。页面警告、错误、失败请求与候选网关 stderr 均为 0。[候选重采样验收](../../../artifacts/voice-speex-resampler-20261216/browser-resampler.json) · [候选重采样日志](../../../artifacts/voice-speex-resampler-20261216/browser-resampler.log)

正式公网验收经 `https://primaryuan.top:2029/` 连接正式 TS3 9987。本机 2028 与公网 2029 各回读 34 项发布资源且摘要一致，新增 `/js/speex-resampler.js`、Speex non-SIMD JS、WASM 与 `COPYING` 均包含在回读清单中，WASM MIME 为 `application/wasm`。锁服配置、安全上下文、IPv4/IPv6 `/api/config` 200、同源 WSS 101 与跨源 WSS 403 通过。公网 Accept 在滚动前禁用，滚动后启用并可推进主题选择与 Finish Setup。正式公网三个 Chrome 上下文连接 TS3 9987 的 10 项验收通过，覆盖普通双向语音、耳语定向与防旁听、耳语释放后恢复普通语音、同步文件清理、QA 成员零残留和网关日志清洁。[正式三端语音验收](../../../artifacts/voice-deploy-20261216.25-speex-resampler/live-production.json) · [公网 Accept 实测](../../../artifacts/voice-deploy-20261216.25-speex-resampler/public-accept.json)

整体客户端验收仍为 **0/6**，严格组件证据仍为 **13/413**，严格原生接口证据仍为 **0/338**，`parity-progress.json` 未修改。下一批先明确 SpeexDSP 输入降噪、AGC、VAD 与 WebRTC APM 回声消除的职责边界，再以独立 Worklet 原型和真实扬声器回环验证，登录账号、屏幕共享与视频保持后置。

## 流式重采样与正式部署

2026 年 12 月 16 日上线 `voice-20261216.24-resampler`。正式目录为 `D:\Service\ts-voice\releases\voice-20261216.24-resampler`，发布清单中的 1,740 个文件逐一复核 SHA-256，差异为 0，无清单外文件，部署目录另保留 `release.json`。`START-VOICE.cmd` 已指向该版本的 `dist\src\index.js`，Nginx 2029 静态根目录已切换到该版本的 `public`，`/ws`、`/api/channel-file/` 与 `/api/config` 继续代理到 `127.0.0.1:2028`。正式网关由旧 node PID `61680` 切换为 PID `82348`，仅监听 `127.0.0.1:2028`，锁定 `127.0.0.1:9987`。Nginx 主进程 PID `41740` 保持运行，2029 双栈监听工作进程由 PID `5376` 切换为 PID `78532` 并提供 IPv4/IPv6。TS3 UDP 9987 PID `22828` 未重启。切换前 2028 与 2029 已建立连接数为 0。`START-VOICE.cmd.before-voice-20261216.24-resampler` 与 `nginx.conf.before-voice-20261216.24-resampler` 保留旧配置，回滚目标为 `voice-20261216.23-jitter-trim`。正式 stdout 仅输出监听地址与锁服配置，stderr 为空。[部署前状态](../../../artifacts/voice-deploy-20261216.24-resampler/deployment-before.json) · [部署后状态](../../../artifacts/voice-deploy-20261216.24-resampler/deployment-after.json) · [文件校验](../../../artifacts/voice-deploy-20261216.24-resampler/copy-verify.json) · [本机回读](../../../artifacts/voice-deploy-20261216.24-resampler/runtime.json) · [公网回读](../../../artifacts/voice-deploy-20261216.24-resampler/https-runtime.json) · [双栈验证](../../../artifacts/voice-deploy-20261216.24-resampler/dual-stack.json) · [公网 Accept 实测](../../../artifacts/voice-deploy-20261216.24-resampler/public-accept.json) · [正式三端语音验收](../../../artifacts/voice-deploy-20261216.24-resampler/live-production.json) · [清理后占用](../../../artifacts/voice-deploy-20261216.24-resampler/production-occupancy.json) · [最终状态](../../../artifacts/voice-deploy-20261216.24-resampler/final-state.json)

`public/js/audio.js` 的 `StreamingResampler` 使用状态化三次 Hermite（Catmull-Rom）插值，在相邻输入块之间保留尾部样本、前瞻样本与插值相位，避免每个回调末端被截断造成周期边界失真。麦克风采集把设备原生采样率转换到 48 kHz 后送入声码路径，播放端按每条成员/密语流独立把 48 kHz 转换到当前 `AudioContext` 采样率；录音抽头在输入不是 48 kHz 时保留原生采样率处理后的样本，不再进行第二次重采样。标准 Catmull-Rom 系数保持不变，流式开头前两个输出因缺少前序历史不作稳态误差断言，第三个输出起与参考实现一致。[音频实现](../../../public/js/audio.js) · [音频定向测试](../../../scripts/audio-engine.node-test.mjs)

定向音频测试 48/48 通过。全量回归 `npm test` **1,903/1,903** 通过，失败、取消、跳过和待办均为 0。服务端与移动端 `npm run typecheck` 及 `npm run build` 通过，隔离候选 `artifacts/releases/voice-20261216.24-resampler` 的 1,740 个清单文件 SHA-256 全部一致。[定向测试](../../../artifacts/voice-resampler-20261216/targeted.log) · [全量回归](../../../artifacts/voice-resampler-20261216/full-test.log) · [类型检查](../../../artifacts/voice-resampler-20261216/typecheck.log) · [构建](../../../artifacts/voice-resampler-20261216/build.log) · [候选清单](../../../artifacts/releases/voice-20261216.24-resampler/release.json)

真实 Chrome 重采样验收 5/5 通过。44.1 kHz 与 32 kHz 连续输入转换到 48 kHz 时无相位漂移与周期边界失真，稳态最大误差分别为 `3.73e-5` 与 `7.81e-5`；`AudioEngine` 采集路径输出 14 个连续块并保持相位连续，每流播放路径独立重采样 3 个分块，页面警告、错误与失败请求均为 0。[重采样验收结果](../../../artifacts/voice-resampler-20261216/browser-resampler.json) · [重采样验收日志](../../../artifacts/voice-resampler-20261216/browser-resampler.log)

真实 Chrome AudioWorklet 播放抖动回归 4/4 通过，页面警告、错误与失败请求均为 0。短暂流在 600 ms 内续帧时可听样本为 2,880；空闲过期后新流样本峰值仍为 0.25；持续播放约 2,300 ms 时自适应抖动深度回落 4 次，累计裁剪 3,840 个样本，交叉淡化处最大相邻样本差约 `5.0e-6`。[播放抖动结果](../../../artifacts/voice-resampler-20261216/browser-jitter.json) · [播放抖动日志](../../../artifacts/voice-resampler-20261216/browser-jitter.log)

三浏览器隔离语音验收 10/10 通过。候选网关使用 2055，连接隔离 TS3 19985，覆盖立即 PTT、300 ms 释放延迟（实测 304 ms，期间继续发送 9 帧）、延迟期间重按取消结束帧、VAD 结束标记、静音结束、密语旧路由结束帧先于 `route 0`、输入设备丢失与换台结束标记，候选网关 stderr、浏览器警告、错误、失败请求与隔离服残留均为 0。[隔离语音结果](../../../artifacts/voice-resampler-20261216/isolated.json) · [隔离语音日志](../../../artifacts/voice-resampler-20261216/isolated.log)

正式公网验收经 `https://primaryuan.top:2029/` 连接正式 TS3 9987。本机 2028 与公网 2029 各回读 30 项发布资源且摘要一致，锁服配置、安全上下文与 WSS 握手通过。IPv4 与 IPv6 的 `/api/config` 均为 200，同源 WSS 为 101，跨源 WSS 为 403。公网首启页 Accept 在滚动前保持禁用，滚动后启用并可推进主题选择与 Finish Setup，内联客户端图标无外链引用且渐变 ID 唯一。三个独立 Chrome 上下文完成 10 项正式语音验收：普通语音 A 到 B/C 发送并接收 27 帧，反向 B 到 A/C 发送并接收 28 帧，释放密语后 A 到 B/C 发送并接收 28 帧，codec 均为 4；三次释放分别在 4、4、3 ms 后发送零负载结束帧，监听端均在 3 至 4 ms 内收到 `clientTalking=false` 并清除界面状态。密语仅目标接收，持续 33 帧，旁观者为 0 帧；释放时 `route 1`、codec 4 零负载结束帧（`wireSeq 63`）先于 `setWhisperTargets route 0`（`wireSeq 64`），目标约 3 ms 清除发言状态，密语事件去重为 1/1/0。同步文件创建到版本 2、清除到版本 3 并移除，目录恢复测试前基线；清理观察者只看到自身，占用探针只看到 `QAProdProbe-753423`，正式网关 stderr 全程为空。[正式三端语音验收](../../../artifacts/voice-deploy-20261216.24-resampler/live-production.json) · [公网 Accept 实测](../../../artifacts/voice-deploy-20261216.24-resampler/public-accept.json) · [正式占用探针](../../../artifacts/voice-deploy-20261216.24-resampler/production-occupancy.json)

整体客户端验收仍为 **0/6**，严格组件证据仍为 **13/413**，严格原生接口证据仍为 **0/338**，`parity-progress.json` 未修改。本轮补齐流式重采样的跨块相位连续、麦克风原生采样率转换、每流播放重采样与录音原生采样率保留，不计为整个 TeamSpeak 6 客户端复刻完成。真实声卡长时听感、Speex/Sinc 原生重采样、真实 TS6 同状态整页对照、更大规模并发和 `tsclient_internal` 原生内部边界继续待验，登录账号、屏幕共享与视频仍保持后置。隔离 QEMU 与 UDP 中继已停止，2055、19985、39986 与 39987 无监听，正式 2028、2029 与 UDP 9987 保持运行。

## 播放抖动回落与交叉淡化正式部署

2026 年 12 月 16 日上线 `voice-20261216.23-jitter-trim`。正式目录为 `D:\Service\ts-voice\releases\voice-20261216.23-jitter-trim`，发布清单中的 1,740 个文件逐一复核 SHA-256，差异为 0，无清单外文件，部署目录另保留 `release.json`。`START-VOICE.cmd` 已指向该版本的 `dist\src\index.js`，Nginx 2029 静态根目录已切换到该版本的 `public`，`/ws` 与 `/api/config` 继续代理到 `127.0.0.1:2028`。正式网关由旧 node PID `68116` 切换为 PID `61680`，监听 `127.0.0.1:2028`，锁定 `127.0.0.1:9987`。Nginx 主进程 PID `41740` 保持运行，2029 监听工作进程由 PID `15484` 切换为 PID `5376` 并提供 IPv4/IPv6 双栈。TS3 UDP 9987 PID `22828` 未重启。切换前 2028 与 2029 已建立连接数为 0。`START-VOICE.cmd.before-voice-20261216.23-jitter-trim` 与 `nginx.conf.before-voice-20261216.23-jitter-trim` 保留旧配置，回滚目标为 `voice-20261216.22-voice-end`。正式 stdout 仅输出监听地址与锁服配置，stderr 为空。[部署前状态](../../../artifacts/voice-deploy-20261216.23-jitter-trim/deployment-before.json) · [部署后状态](../../../artifacts/voice-deploy-20261216.23-jitter-trim/deployment-after.json) · [文件校验](../../../artifacts/voice-deploy-20261216.23-jitter-trim/copy-verify.json) · [本机回读](../../../artifacts/voice-deploy-20261216.23-jitter-trim/runtime.json) · [公网回读](../../../artifacts/voice-deploy-20261216.23-jitter-trim/https-runtime.json) · [双栈验证](../../../artifacts/voice-deploy-20261216.23-jitter-trim/dual-stack.json) · [公网 Accept 实测](../../../artifacts/voice-deploy-20261216.23-jitter-trim/public-accept.json) · [正式三端语音验收](../../../artifacts/voice-deploy-20261216.23-jitter-trim/live-production.json) · [清理后占用](../../../artifacts/voice-deploy-20261216.23-jitter-trim/production-occupancy.json) · [最终状态](../../../artifacts/voice-deploy-20261216.23-jitter-trim/final-state.json)

`public/js/audio-worklet.js` 在播放流未达到预缓冲阈值且空闲 600 ms 时删除该流，防止旧短语音污染下一次发言。持续稳定播放 400 ms 后，自适应抖动深度每次回落 20 ms，最低回到 60 ms，回落时真实裁剪排队样本。裁剪采用 5 ms 线性交叉淡化，播放与录音偏移改由音频块上的 `playOffset` 与 `recordOffset` 属性携带，插入交叉淡化块后录音偏移保持正确。`public/js/audio.js` 的兼容 `StreamBuffer` 保持相同行为。`scripts/audio-worklet.node-test.mjs` 覆盖短流续帧、空闲过期、自适应回落、交叉淡化与偏移一致性。

定向音频测试 68/68 通过。全量回归 `npm test` **1,899/1,899** 通过，失败、取消、跳过和待办均为 0。服务端与移动端 `npm run typecheck` 及 `npm run build` 通过，隔离候选 `artifacts/releases/voice-20261216.23-jitter-trim` 的 1,740 个清单文件 SHA-256 全部一致。[候选清单](../../../artifacts/releases/voice-20261216.23-jitter-trim/release.json)

真实 Chrome AudioWorklet 验收 4/4 通过。短流在 600 ms 内续帧时，续帧前峰值为 0，可听样本为 2,880，误差为 0，起播延迟约 15.5 ms。空闲过期后旧流可听样本为 0，新流 2,880 个样本的峰值与最小值均为 0.25。持续播放约 2,300 ms 时，自适应阈值回落 4 次，每次交叉淡化 240 个样本，累计裁剪 3,840 个样本，最大相邻样本差约 `5.0e-6`，内部静音样本为 0。页面警告、错误与失败请求均为 0。[AudioWorklet 验收结果](../../../artifacts/voice-jitter-20261216/browser-jitter.json) · [AudioWorklet 验收日志](../../../artifacts/voice-jitter-20261216/browser-jitter.log)

三浏览器隔离语音验收 10/10 通过。候选网关使用 2055，连接隔离 TS3 19985，覆盖普通 PTT、300 ms 释放延迟与延迟期间重按、VAD hangover 与结束标记、静音结束标记、密语路由与结束顺序、输入设备丢失、频道切换，页面警告、请求错误、候选网关 stderr 与隔离服残留均为 0。[隔离语音验收结果](../../../artifacts/voice-jitter-20261216/isolated.json) · [隔离语音验收日志](../../../artifacts/voice-jitter-20261216/isolated.log)

正式公网验收经 `https://primaryuan.top:2029/` 连接正式 TS3 9987。本机 2028 与公网 2029 均回读 30 项发布资源且摘要一致，锁服配置、安全上下文与 WSS 握手通过。IPv4 与 IPv6 的 `/api/config` 均为 200，同源 WSS 为 101，跨源 WSS 为 403。公网首启页 Accept 在滚动前保持禁用，滚动后启用并可推进主题选择与 Finish Setup，内联客户端图标无外链引用。三个独立 Chrome 上下文完成 10 项正式语音验收：三次普通语音均发送并接收 27 帧，codec 为 4，均在释放后 3 ms 发送零负载结束帧，监听端 4 ms 内收到 `clientTalking=false` 并清除状态。密语目标持续收到 33 帧，旁观者为 0 帧，释放时 `route 1`、codec 4 零负载结束帧先于 `route 0`，目标约 4 ms 清除发言状态，密语事件去重为 1/1/0。同步文件创建到版本 2、清除到版本 3 并移除，目录恢复测试前基线。清理观察者只看到自身，占用探针只看到 `QAProdProbe-502623`，正式网关 stderr 全程为空。[正式三端语音验收](../../../artifacts/voice-deploy-20261216.23-jitter-trim/live-production.json) · [公网 Accept 实测](../../../artifacts/voice-deploy-20261216.23-jitter-trim/public-accept.json) · [正式占用探针](../../../artifacts/voice-deploy-20261216.23-jitter-trim/production-occupancy.json)

整体客户端验收仍为 **0/6**，严格组件证据仍为 **13/413**，严格原生接口证据仍为 **0/338**。本轮补齐播放端预缓冲过期、自适应抖动深度回落与交叉淡化，不计为整个 TeamSpeak 6 客户端复刻完成。真人设备听感、真实 TS6 同状态整页对照、更大规模并发和 `tsclient_internal` 原生内部边界继续待验，登录账号、屏幕共享与视频保持后置。

## 上行显式语音结束标记与正式部署

2026 年 12 月 16 日上线 `voice-20261216.22-voice-end`。正式目录为 `D:\Service\ts-voice\releases\voice-20261216.22-voice-end`，发布清单中的 1,740 个文件逐一复核 SHA-256，差异为 0，无清单外文件，部署目录另保留 `release.json`。`START-VOICE.cmd` 已指向该版本的 `dist\src\index.js`，Nginx 2029 静态根目录已切换到该版本的 `public`，`/ws` 与 `/api/config` 继续代理到 `127.0.0.1:2028`。正式网关由旧 node PID `83356` 切换为 PID `68116`，监听 `127.0.0.1:2028`，锁定 `127.0.0.1:9987`。Nginx 主进程 PID `41740` 保持运行，2029 监听工作进程由 PID `84808` 切换为 PID `15484` 并提供 IPv4/IPv6 双栈。TS3 UDP 9987 PID `22828` 未重启。切换前 2028 与 2029 已建立连接数为 0。`START-VOICE.cmd.before-voice-20261216.22-voice-end` 与 `nginx.conf.before-voice-20261216.22-voice-end` 保留旧配置，回滚目标为 `voice-20261216.21-opus-reorder`。正式 stdout 仅输出监听地址与锁服配置，stderr 为空。[部署前状态](../../../artifacts/voice-deploy-20261216.22-voice-end/deployment-before.json) · [部署后状态](../../../artifacts/voice-deploy-20261216.22-voice-end/deployment-after.json) · [文件校验](../../../artifacts/voice-deploy-20261216.22-voice-end/copy-verify.json) · [本机回读](../../../artifacts/voice-deploy-20261216.22-voice-end/runtime.json) · [公网回读](../../../artifacts/voice-deploy-20261216.22-voice-end/https-runtime.json) · [双栈验证](../../../artifacts/voice-deploy-20261216.22-voice-end/dual-stack.json) · [公网 Accept 实测](../../../artifacts/voice-deploy-20261216.22-voice-end/public-accept.json) · [正式三端语音验收](../../../artifacts/voice-deploy-20261216.22-voice-end/live-production.json) · [清理后占用](../../../artifacts/voice-deploy-20261216.22-voice-end/production-occupancy.json) · [最终状态](../../../artifacts/voice-deploy-20261216.22-voice-end/final-state.json)

`public/js/voice-transmission-state.js` 只在真实语音帧发送成功后记录当前 `{revision, codec, route}`，`finish()` 仅在匹配的活动流上发送一次零负载结束帧并立即清空状态。`public/js/voice-wire.js` 新增 `encodeMicVoiceEndFrame(codec, whisperRoute)`，普通结束帧为 `[0x06][codec]`，密语结束帧为 `[0x07][route:uint32 BE][codec]`。`public/js/audio.js` 新增 `onMicGateChange`，VAD 或 PTT 门控关闭时通知主程序，`resetMicCapture()` 同步清理门控。`public/js/main.js` 接入全局 `voiceTransmission`，覆盖 PTT 释放、静音、无谈权、VAD、设备丢失、音频测试、密语进入与释放、换台、断线、采集目标丢失和编码配置变化，结束帧发送后递增 `micEncodingRevision` 丢弃迟到帧。服务端 `server/src/protocol.ts` 与 `server/src/session.ts` 支持普通与密语零负载结束帧，普通空帧经 SDK 发送合法 TS3 空 Voice 包，密语空帧复用 `sendWhisperVoice()`。[voice-transmission-state.js](../../../public/js/voice-transmission-state.js) · [voice-wire.js](../../../public/js/voice-wire.js) · [audio.js](../../../public/js/audio.js) · [main.js](../../../public/js/main.js) · [protocol.ts](../../../server/src/protocol.ts) · [session.ts](../../../server/src/session.ts)

定向测试 146/146 通过。全量回归 `npm test` **1,897/1,897** 通过，失败、取消、跳过和待办均为 0。服务端与移动端 `npm run typecheck` 及 `npm run build` 通过，隔离候选 `artifacts/releases/voice-20261216.22-voice-end` 的 1,740 个文件 SHA-256 全部一致。[定向测试](../../../artifacts/voice-end-marker-20261216/targeted.log) · [全量回归](../../../artifacts/voice-end-marker-20261216/full-test.log) · [类型检查](../../../artifacts/voice-end-marker-20261216/typecheck.log) · [构建](../../../artifacts/voice-end-marker-20261216/build.log) · [候选校验](../../../artifacts/voice-end-marker-20261216/stage-release.log)

真实 Chrome 隔离验收 10/10 通过，使用 2055 候选网关连接隔离 TS3 19985 和三个独立假麦克风上下文。立即 PTT 释放时，发送端在最后一帧后约 5 ms 发一个零负载结束帧，监听端约 7 ms 清除发言状态。300 ms PTT 释放延迟实测约 303 ms，延迟期间继续发送 9 帧，到期只发一次结束帧；延迟期间重按会取消待发结束帧，连续发送 38 帧，最终释放只发一次。VAD 静音后约 545 ms 发一次结束帧且无迟到 Opus 帧。静音路径发送匹配普通结束帧且不重复，监听端先收到 TS3 原生 `clientTalking=false`，验收以零负载帧和后续无迟到帧为准。密语结束帧携带原 route 与 codec，`wireSeq 41` 的密语结束帧先于 `wireSeq 42` 的 `setWhisperTargets route 0`，旁观者无密语帧和事件。设备丢失约 12 ms 后发结束帧，监听端约 13 ms 清除；换台约 24 ms 后发结束帧，监听端约 25 ms 清除。候选网关 stderr、浏览器警告、错误与失败请求均为 0，隔离服恢复空状态。[隔离验收结果](../../../artifacts/voice-end-marker-20261216/isolated.json) · [隔离验收日志](../../../artifacts/voice-end-marker-20261216/isolated.log) · [隔离验收脚本](../../../artifacts/voice-end-marker-20261216/live-isolated.mjs)

正式公网验收经 `https://primaryuan.top:2029/` 连接正式 TS3 9987。本机 2028 与公网 2029 均回读 30 项发布资源且摘要一致，新增 `/js/voice-wire.js` 与 `/js/voice-transmission-state.js` 已包含在回读清单中。锁服配置、安全上下文与 WSS 握手通过。公网 IPv4 与 IPv6 的 `/api/config` 均为 200，同源 WSS 为 101，跨源 WSS 为 403。公网首启页 Accept 在滚动前保持禁用，滚动后启用并可推进主题选择与 Finish Setup，内联图标检查无外链客户端图标。三个独立 Chrome 上下文完成 10 项正式语音验收：普通语音 A 到 B/C 与反向 B 到 A/C 均发送并接收 28 帧，释放密语后的普通语音 A 到 B/C 发送并接收 27 帧，codec 为 4；三次普通语音均在释放后 2 至 3 ms 发送零负载结束帧，监听端 3 至 4 ms 内收到 `clientTalking=false` 并清除界面状态，结束后无迟到帧且结束帧不重复。密语仅目标接收 32 帧，旁观者为 0 帧，释放时 `wireSeq 63` 的 `route 1`、codec 4 零负载密语结束帧先于 `wireSeq 64` 的 `setWhisperTargets route 0`，目标约 6 ms 清除发言状态，密语事件去重为 1/1/0 且无迟到帧。同步文件创建到版本 2、清除到版本 3 并移除，目录恢复到测试前同一基线文件；清理观察者只看到自身，占用探针只看到 `QAProdProbe-704907`，正式网关 stderr 全程为空。[正式三端语音验收](../../../artifacts/voice-deploy-20261216.22-voice-end/live-production.json) · [清理后占用](../../../artifacts/voice-deploy-20261216.22-voice-end/production-occupancy.json)

整体客户端验收仍为 **0/6**，严格组件证据仍为 **13/413**，严格原生接口证据仍为 **0/338**。本轮补齐上行显式语音结束标记、服务端零负载结束帧转发和对应时序验收，不计为整个 TeamSpeak 6 客户端复刻完成。真人设备听感、真实 TS6 同状态整页对照、更大规模并发和 `tsclient_internal` 原生内部边界继续待验，登录账号、屏幕共享与视频保持后置。

## 接收端 Opus 序号重排与正式部署

2026 年 12 月 16 日上线 `voice-20261216.21-opus-reorder`。正式目录为 `D:\Service\ts-voice\releases\voice-20261216.21-opus-reorder`，发布清单中的 1,739 个文件逐一复核 SHA-256，差异为 0，无清单外文件，部署目录另保留 `release.json`。`START-VOICE.cmd` 已指向该版本的 `dist\src\index.js`，Nginx 2029 静态根目录已切换到该版本的 `public`，`/ws` 与 `/api/config` 继续代理到 `127.0.0.1:2028`。正式网关由旧 node PID `82576` 切换为 PID `83356`，监听 `127.0.0.1:2028`，锁定 `127.0.0.1:9987`。Nginx 主进程 PID `41740` 保持运行，2029 监听工作进程由 PID `20704` 切换为 PID `84808` 并提供 IPv4/IPv6 双栈。TS3 UDP 9987 PID `22828` 未重启。切换前 2028 与 2029 已建立连接数为 0。`START-VOICE.cmd.before-voice-20261216.21-opus-reorder` 与 `nginx.conf.before-voice-20261216.21-opus-reorder` 保留旧配置，回滚目标为 `voice-20261216.20-loss-token`。正式 stdout 仅输出监听地址与锁服配置，stderr 为空。[部署前状态](../../../artifacts/voice-deploy-20261216.21-opus-reorder/deployment-before.json) · [部署后状态](../../../artifacts/voice-deploy-20261216.21-opus-reorder/deployment-after.json) · [文件校验](../../../artifacts/voice-deploy-20261216.21-opus-reorder/copy-verify.json) · [本机回读](../../../artifacts/voice-deploy-20261216.21-opus-reorder/runtime.json) · [公网回读](../../../artifacts/voice-deploy-20261216.21-opus-reorder/https-runtime.json) · [双栈验证](../../../artifacts/voice-deploy-20261216.21-opus-reorder/dual-stack.json) · [公网 Accept 实测](../../../artifacts/voice-deploy-20261216.21-opus-reorder/public-accept.json) · [正式三端语音验收](../../../artifacts/voice-deploy-20261216.21-opus-reorder/live-production.json) · [清理后占用](../../../artifacts/voice-deploy-20261216.21-opus-reorder/production-occupancy.json) · [最终状态](../../../artifacts/voice-deploy-20261216.21-opus-reorder/final-state.json)

`public/js/opus-reorder-buffer.js` 新增有界每流 Opus 序号重排缓冲。顺序包立即进入解码 worker，乱序包最多等待 40 ms（2 帧），缺失帧到达后按序释放。缓冲支持 uint32 回绕、重复与迟到包丢弃、容量上限 8 包、远间隔 8 帧直接释放，并在超时后按序释放一次，让 worker 的 FEC/PLC 接管。`public/js/opus.js` 在 `BrowserOpusCodec.decode()` 到 worker 前接入重排缓冲，`#queueDecodeItems` 再次校验 `_decoderTokens`，`removeDecoder`、`resetDecoders` 与 `close` 同步清理重排状态。[opus-reorder-buffer.js](../../../public/js/opus-reorder-buffer.js) · [opus.js](../../../public/js/opus.js) · [opus-reorder-buffer.node-test.mjs](../../../scripts/opus-reorder-buffer.node-test.mjs)

定向测试 18/18 通过。全量回归 `npm test` **1,886/1,886** 通过，失败、取消、跳过和待办均为 0。服务端与移动端 `npm run typecheck` 及 `npm run build` 通过，隔离候选 `artifacts/releases/voice-20261216.21-opus-reorder` 的 1,739 个文件 SHA-256 全部一致。[定向测试](../../../artifacts/voice-reorder-20261216/reorder-targeted.log) · [全量回归](../../../artifacts/voice-reorder-20261216/full-test.log) · [类型检查](../../../artifacts/voice-reorder-20261216/typecheck.log) · [构建](../../../artifacts/voice-reorder-20261216/build.log) · [候选校验](../../../artifacts/voice-reorder-20261216/stage-release.log)

真实 Chrome Worker/WASM 乱序验收 3/3 通过。输入 `[1,3,2,4]` 实际按 `[1,2,3,4]` 解码且无丢包事件，缺失帧在 40 ms 到期后仅触发一次 PLC。隔离 Chrome 在 2055 连接隔离 TS3 19985，浅色与深色各通过 13/13 项真实浏览器 DSP 验收，丢包韧性与密语隔离通过 13/13 项。页面错误、页面警告、失败请求与候选网关 stderr 均为 0。[乱序解码验收](../../../artifacts/voice-reorder-20261216/browser-opus-reorder.json) · [浅色 DSP 验收](../../../artifacts/voice-reorder-20261216/light.json) · [深色 DSP 验收](../../../artifacts/voice-reorder-20261216/dark.json) · [丢包韧性与密语验收](../../../artifacts/voice-reorder-20261216/live-resilience.json)

正式公网验收经 `https://primaryuan.top:2029/` 连接正式 TS3 9987。本机 2028 与公网 2029 均回读 28 项发布资源且摘要一致，新增 `/js/opus-reorder-buffer.js` 已随正式版本提供。锁服配置、安全上下文与 WSS 握手通过。公网 IPv4 与 IPv6 的 `/api/config` 均为 200，同源 WSS 为 101，跨源 WSS 为 403。公网首启页 Accept 在滚动前保持禁用，滚动后启用并可推进主题选择与 Finish Setup。三个独立 Chrome 上下文完成 10 项正式语音验收：普通语音 A 到 B/C 发送 27 帧且两端各接收 27 帧，反向 B 到 A/C 发送 22 帧且两端各接收 22 帧，释放密语后的普通语音 A 到 B/C 各接收 27 帧，codec 为 4；密语仅目标接收，旁观者为 0 帧，释放时发送 `route 0`。同步文件创建到版本 2、清除到版本 3 并移除，目录恢复到测试前同一基线文件；清理观察者只看到自身，占用探针只看到 `QAProdProbe-186639`，正式网关 stderr 全程为空。[正式三端语音验收](../../../artifacts/voice-deploy-20261216.21-opus-reorder/live-production.json) · [清理后占用](../../../artifacts/voice-deploy-20261216.21-opus-reorder/production-occupancy.json)

整体客户端验收仍为 **0/6**，严格组件证据仍为 **13/413**，严格原生接口证据仍为 **0/338**。本轮补齐接收端 Opus 乱序包按序解码与 40 ms 重排缓冲，不计为整个 TeamSpeak 6 客户端复刻完成。真人设备听感、真实 TS6 同状态整页对照、更大规模并发和 `tsclient_internal` 原生内部边界继续待验，登录账号、屏幕共享与视频保持后置。

## Opus 流复用丢包隔离与 PTT 释放延迟回归

2026 年 12 月 16 日上线 `voice-20261216.20-loss-token`。正式目录为 `D:\Service\ts-voice\releases\voice-20261216.20-loss-token`，发布清单中的 1,738 个文件逐一复核 SHA-256，差异为 0，无清单外文件，部署目录另保留 `release.json`。`START-VOICE.cmd` 已指向该版本的 `dist\src\index.js`，Nginx 2029 静态根目录已切换到该版本的 `public`，`/ws` 与 `/api/config` 继续代理到 `127.0.0.1:2028`。正式网关由旧 node PID `52832` 切换为 PID `82576`，监听 `127.0.0.1:2028`，锁定 `127.0.0.1:9987`。Nginx 主进程 PID `41740` 保持运行，2029 监听工作进程由 PID `83636` 切换为 PID `20704` 并提供 IPv4/IPv6 双栈。TS3 UDP 9987 PID `22828` 未重启。切换前 2028 与 2029 已建立连接数为 0。`START-VOICE.cmd.before-voice-20261216.20-loss-token` 与 `nginx.conf.before-voice-20261216.20-loss-token` 保留旧配置，回滚目标为 `voice-20261216.19-dsp-live`。正式 stdout 仅输出监听地址与锁服配置，stderr 为空。[部署前状态](../../../artifacts/voice-deploy-20261216.20-loss-token/deployment-before.json) · [部署后状态](../../../artifacts/voice-deploy-20261216.20-loss-token/deployment-after.json) · [文件校验](../../../artifacts/voice-deploy-20261216.20-loss-token/copy-verify.json) · [本机回读](../../../artifacts/voice-deploy-20261216.20-loss-token/runtime.json) · [公网回读](../../../artifacts/voice-deploy-20261216.20-loss-token/https-runtime.json) · [双栈验证](../../../artifacts/voice-deploy-20261216.20-loss-token/dual-stack.json) · [公网 Accept 实测](../../../artifacts/voice-deploy-20261216.20-loss-token/public-accept.json) · [正式三端语音验收](../../../artifacts/voice-deploy-20261216.20-loss-token/live-production.json) · [清理后占用](../../../artifacts/voice-deploy-20261216.20-loss-token/production-occupancy.json) · [最终状态](../../../artifacts/voice-deploy-20261216.20-loss-token/final-state.json)

`public/js/opus-worker.js` 的 `voice-loss` 事件项新增 `token: item.token`。`public/js/opus.js` 按当前 `_decoderTokens` 严格校验 `decoded-batch` 和 `voice-loss` 的 token，移除并复用同一 `streamId` 后，旧解码流迟到的丢包事件不会再污染新流的自适应抖动状态，转发 `onLoss` 前会剥离内部 `token` 字段以保持原回调契约。[opus-worker-resilience.node-test.mjs](../../../scripts/opus-worker-resilience.node-test.mjs) 增加丢包事件携带 token 的断言，[opus-settings-model.node-test.mjs](../../../scripts/opus-settings-model.node-test.mjs) 增加同一 `streamId` 移除并复用后旧 `decoded-batch` 与 `voice-loss` 被忽略、新 token 正常转发的回归用例。

PTT 释放延迟审查确认功能链路完整，没有实现缺口。延迟期间保持 `pttHeld = true` 继续出帧，计时到期后停止，重新按下会取消待执行的停止。`scripts/voice-core-gates.node-test.mjs` 新增 3 项运行时序测试，覆盖延迟期间继续发送、到期停止、重按取消停止、多来源交叠、reset 清理以及 0 ms 和非 PTT 立即停止。

全量回归 `npm test` **1,878/1,878** 通过，失败、取消、跳过和待办均为 0。定向测试 30/30 通过，此前一批 Opus 与音频定向测试 65/65 通过。服务端与移动端 `npm run typecheck` 及 `npm run build` 通过，隔离候选 `artifacts/releases/voice-20261216.20-loss-token` 的 1,738 个文件 SHA-256 全部一致。[全量回归](../../../artifacts/voice-loss-token-20261216/full-test.log) · [类型检查](../../../artifacts/voice-loss-token-20261216/typecheck.log) · [构建](../../../artifacts/voice-loss-token-20261216/build.log) · [候选校验](../../../artifacts/voice-loss-token-20261216/stage-release.log)

隔离 Chrome 在 2055 连接隔离 TS3 19985，浅色与深色各通过 13/13 项真实浏览器 DSP 验收，丢包韧性与密语隔离通过 13/13 项。页面错误、页面警告、失败请求与候选网关 stderr 均为 0。韧性验收覆盖独立序号流、默认丢包恢复、三项丢包韧性设置关闭后跨刷新持久化及重新启用、密语仅目标投递和释放后恢复普通语音。[浅色 DSP 验收](../../../artifacts/voice-loss-token-20261216/light.json) · [深色 DSP 验收](../../../artifacts/voice-loss-token-20261216/dark.json) · [丢包韧性与密语验收](../../../artifacts/voice-loss-token-20261216/live-resilience.json)

正式公网验收经 `https://primaryuan.top:2029/` 连接正式 TS3 9987。本机 2028 与公网 2029 均回读 27 项发布资源且摘要一致，锁服配置、安全上下文与 WSS 握手通过。公网 IPv4 与 IPv6 的 `/api/config` 均为 200，同源 WSS 为 101，跨源 WSS 为 403。公网首启页 Accept 在滚动前保持禁用，滚动后启用并可推进主题选择与 Finish Setup。三个独立 Chrome 上下文完成 10 项正式语音验收：普通语音 A 到 B/C 发送 27 帧且两端各接收 27 帧，反向 B 到 A/C 发送 27 帧且两端各接收 27 帧，释放密语后的普通语音 A 到 B/C 各接收 27 帧，codec 为 4；密语仅目标接收，旁观者为 0 帧，释放时发送 `route 0`。同步文件创建到版本 2、清除到版本 3 并移除，目录恢复到测试前同一基线文件；清理观察者只看到自身，占用探针只看到 `QAProdProbe-254859`，正式网关 stderr 全程为空。[正式三端语音验收](../../../artifacts/voice-deploy-20261216.20-loss-token/live-production.json) · [清理后占用](../../../artifacts/voice-deploy-20261216.20-loss-token/production-occupancy.json)

整体客户端验收仍为 **0/6**，严格组件证据仍为 **13/413**，严格原生接口证据仍为 **0/338**。本轮只修复解码流复用时的迟到丢包事件隔离并补齐 PTT 释放延迟时序测试，不计为整个 TeamSpeak 6 客户端复刻完成。真人设备听感、真实 TS6 同状态整页对照、更大规模并发和 `tsclient_internal` 原生内部边界继续待验，登录账号、屏幕共享与视频保持后置。

## 音频设置映射与处理状态竞态修复

2026 年 12 月 16 日上线 `voice-20261216.19-dsp-live`。正式目录为 `D:\Service\ts-voice\releases\voice-20261216.19-dsp-live`，发布清单中的 1,738 个文件逐一复核 SHA-256，差异为 0，无清单外文件，部署目录另保留 `release.json`。`START-VOICE.cmd` 已指向该版本的 `dist\src\index.js`，Nginx 2029 静态根目录已切换到该版本的 `public`，`/ws` 与 `/api/config` 继续代理到 `127.0.0.1:2028`。正式网关由旧 node PID `84920` 切换为 PID `52832`，监听 `127.0.0.1:2028`，锁定 `127.0.0.1:9987`。Nginx 主进程 PID `41740` 保持运行，2029 监听工作进程由 PID `60884` 切换为 PID `83636` 并提供 IPv4/IPv6 双栈。TS3 UDP 9987 PID `22828` 未重启。切换前 2028 与 2029 已建立连接数为 0。`START-VOICE.cmd.before-voice-20261216.19-dsp-live` 与 `nginx.conf.before-voice-20261216.19-dsp-live` 保留旧配置，回滚目标为 `voice-20261216.16-comfort-noise`。正式 stdout 仅输出监听地址与锁服配置，stderr 为空。[部署前状态](../../../artifacts/voice-deploy-20261216.19-dsp-live/deployment-before.json) · [部署后状态](../../../artifacts/voice-deploy-20261216.19-dsp-live/deployment-after.json) · [文件校验](../../../artifacts/voice-deploy-20261216.19-dsp-live/copy-verify.json) · [本机回读](../../../artifacts/voice-deploy-20261216.19-dsp-live/runtime.json) · [公网回读](../../../artifacts/voice-deploy-20261216.19-dsp-live/https-runtime.json) · [双栈验证](../../../artifacts/voice-deploy-20261216.19-dsp-live/dual-stack.json) · [公网 Accept 实测](../../../artifacts/voice-deploy-20261216.19-dsp-live/public-accept.json) · [正式三端语音验收](../../../artifacts/voice-deploy-20261216.19-dsp-live/live-production.json) · [清理后占用](../../../artifacts/voice-deploy-20261216.19-dsp-live/production-occupancy.json) · [最终状态](../../../artifacts/voice-deploy-20261216.19-dsp-live/final-state.json)

`audio-settings-model.js` 的 `FIELD_SETTING_KEYS` 补上 `automaticGainControl: AUDIO_SETTING_KEYS.automaticGainControl`。此前模型把自动增益控制保存为 `false` 后，`toSettingValues()` 不包含该字段，设置页同步时读回默认 `true`，导致关闭状态无法稳定保留。现在设置值映射与持久化状态一致，测试位于 [audio-settings-model.node-test.mjs](../../../scripts/audio-settings-model.node-test.mjs)。

`settings.js` 的 `selectPage(page, { refreshProcessingStatus = true } = {})` 仅在 `refreshProcessingStatus && currentPage === "audio"` 时异步调用 `refreshAudioProcessingStatus()`，`sync()` 改为 `selectPage(currentPage, { refreshProcessingStatus: false })`。此前每次 `settings.sync()` 都发起一次 `getProcessingStatus` 查询，用户在回声消除约束尚未更新完成时开启该开关，旧状态异步返回 `echoCancellation: false` 后会把开关改回关闭并显示警告。现在打开或切换到音频页仍会刷新状态，设置同步不会用旧状态覆盖用户操作。浏览器回归脚本 [audio-settings.browser.mjs](../../../scripts/audio-settings.browser.mjs) 新增回声消除开关保持开启以及同步期间不新增 `getProcessingStatus` 请求的断言。

全量回归 `npm test` **1,875/1,875** 通过，失败、取消、跳过和待办均为 0，服务端与移动端 `npm run typecheck` 及 `npm run build` 通过，隔离候选 `artifacts/releases/voice-20261216.19-dsp-live` 的 1,738 个文件 SHA-256 全部一致。[全量回归](../../../artifacts/voice-dsp-live-20261216/full-test.log) · [类型检查](../../../artifacts/voice-dsp-live-20261216/typecheck.log) · [构建](../../../artifacts/voice-dsp-live-20261216/build.log) · [候选校验](../../../artifacts/voice-dsp-live-20261216/stage-release.log)

隔离 Chrome 在 2055 连接隔离 TS3 19985，浅色与深色各通过 13/13 项，页面错误、页面警告、失败请求与候选网关 stderr 均为 0。验收覆盖主增益 15 ms 平滑、发言中 -6/-18/0 dB 实时压低、AGC 开关由 `true` 切换为 `false` 后保持关闭且不重新配置采集约束、舒适噪声开关与等级、软件降噪等级、VAD 开关/模式/等级，以及回声消除与硬件降噪各自发出的真实 `applyConstraints` 约束调用。Chrome 模拟麦克风不原生支持硬件回声消除，验收包装 `getSettings()` 在收到 `echoCancellation` 约束后回报该能力生效，应用侧约束调用本身真实发出，`processingStatus` 回读 `requestedEchoCancellation: true`、`echoCancellation: true`、`error: null`。[浅色 DSP 验收](../../../artifacts/voice-dsp-live-20261216/light.json) · [深色 DSP 验收](../../../artifacts/voice-dsp-live-20261216/dark.json) · [音频设置浏览器回归](../../../artifacts/voice-dsp-live-20261216/audio-settings-browser-report.json) · [浏览器 DSP 脚本](../../../artifacts/voice-dsp-live-20261216/browser-dsp-live.mjs)

正式公网验收经 `https://primaryuan.top:2029/` 连接正式 TS3 9987。本机 2028 与公网 2029 均回读 27 项发布资源且摘要一致，锁服配置、安全上下文与 WSS 握手通过。公网 IPv4 与 IPv6 的 `/api/config` 均为 200，同源 WSS 为 101，跨源 WSS 为 403。公网首启页 Accept 在滚动前保持禁用，滚动后启用并可推进主题选择与 Finish Setup。三个独立 Chrome 上下文完成 10 项正式语音验收，三个连接均声明 `voiceSequenceFrames: true` 且无序号问题：普通语音 A 到 B/C 发送 27 帧且两端各接收 27 帧，反向 B 到 A/C 发送 26 帧且两端各接收 26 帧，codec 为 4；密语仅目标接收 32 帧，旁观者为 0 帧，释放后发送 `route 0` 并恢复普通语音，A 到 B/C 各接收 27 帧。QA 同步文件创建到版本 2、清除到版本 3 并移除，目录恢复到基线；观察者与占用探针均未发现 QA 客户端残留，正式网关 stderr 全程为空。[正式三端语音验收](../../../artifacts/voice-deploy-20261216.19-dsp-live/live-production.json) · [清理后占用](../../../artifacts/voice-deploy-20261216.19-dsp-live/production-occupancy.json)

整体客户端验收仍为 **0/6**，严格组件证据仍为 **13/413**，严格原生接口证据仍为 **0/338**。本轮只补齐输出音频设置映射、处理状态刷新竞态与正式部署验收，不计为整个 TeamSpeak 6 客户端复刻完成。真人设备听感、真实 TS6 同状态整页对照、更大规模并发和 `tsclient_internal` 原生内部边界继续待验，登录账号、屏幕共享与视频保持后置。

## 舒适噪声初始化与播放路径一致性

2026 年 12 月 16 日上线 `voice-20261216.16-comfort-noise`。正式目录为 `D:\Service\ts-voice\releases\voice-20261216.16-comfort-noise`，发布清单中的 1,738 个文件逐一复核 SHA-256，差异为 0，无清单外文件，部署目录另保留 `release.json`。`START-VOICE.cmd` 已指向该版本的 `dist\src\index.js`，Nginx 2029 静态根目录已切换到该版本的 `public`，`/ws` 与 `/api/config` 继续代理到 `127.0.0.1:2028`。正式网关由旧 node PID `37608` 切换为 PID `84920`，监听 `127.0.0.1:2028`，锁定 `127.0.0.1:9987`。Nginx 主进程 PID `41740` 保持运行，2029 监听进程由 PID `81764` 切换为 PID `60884` 并提供 IPv4/IPv6 双栈。TS3 UDP 9987 PID `22828` 未重启，保持原正式服务。切换前 2028 与 2029 已建立连接数为 0。`START-VOICE.cmd.before-voice-20261216.16-comfort-noise` 与 `nginx.conf.before-voice-20261216.16-comfort-noise` 保留旧配置，回滚目标为 `voice-20261216.15-device-hold-flood`。正式 stdout 仅输出监听地址与锁服配置，stderr 为空。[本机回读](../../../artifacts/voice-deploy-20261216.16-comfort-noise/runtime.json) · [文件校验](../../../artifacts/voice-deploy-20261216.16-comfort-noise/copy-verify.json) · [公网回读](../../../artifacts/voice-deploy-20261216.16-comfort-noise/https-runtime.json) · [双栈验证](../../../artifacts/voice-deploy-20261216.16-comfort-noise/dual-stack.json) · [公网 Accept 实测](../../../artifacts/voice-deploy-20261216.16-comfort-noise/public-accept.json) · [正式三端语音验收](../../../artifacts/voice-deploy-20261216.16-comfort-noise/live-production.json) · [清理后占用](../../../artifacts/voice-deploy-20261216.16-comfort-noise/production-occupancy.json) · [最终状态](../../../artifacts/voice-deploy-20261216.16-comfort-noise/final-state.json)

`StreamBuffer.mix` 现在仅在没有活动语音流时按舒适噪声设置填充静音，再执行采样钳位与峰值计算。ScriptProcessor 回退路径复用同一混音入口，输出电平包含舒适噪声峰值，与 AudioWorklet 播放路径保持一致。`AudioEngine.#initializeOutput` 不再把已保存的 `comfortNoise` 与 `comfortNoiseLevel` 重置为默认值，并在真实 `ts-playback` Worklet 创建后立即发送当前处理参数。设置页保存或实时调整舒适噪声开关与强度时，新的参数会下发 Worklet 并持久化。实现位于 [audio.js](../../../public/js/audio.js)，合同测试位于 [audio-worklet.node-test.mjs](../../../scripts/audio-worklet.node-test.mjs)。

音频定向回归 75/75 通过。最终全量回归 1,872/1,872 通过，失败、取消、跳过和待办均为 0。服务端与移动端类型检查及构建通过。隔离候选 `artifacts/releases/voice-20261216.16-comfort-noise` 共 1,738 个文件校验通过。[全量回归](../../../artifacts/voice-comfort-noise-20261216/full-test.log) · [类型检查](../../../artifacts/voice-comfort-noise-20261216/typecheck.log) · [构建](../../../artifacts/voice-comfort-noise-20261216/build.log) · [候选校验](../../../artifacts/voice-comfort-noise-20261216/stage-release.log)

隔离 Chrome 舒适噪声验收在 2055 连接 TS3 19985，浅色与深色各通过 4 项，页面错误、页面警告均为空，测试夹具清理为空。验收确认真实 `ts-playback` Worklet 收到持久化的舒适噪声开关与电平，设置页恢复显示原值，实时修改为 `-45` 后到达 Worklet 并持久化。独立 `OfflineAudioContext` 渲染确认开启时静音段产生非零舒适噪声，关闭时静音段为零，活动语音开启舒适噪声后仍保持原样本 `0.25` 不受改动。[浅色验收](../../../artifacts/voice-comfort-noise-20261216/light.json) · [深色验收](../../../artifacts/voice-comfort-noise-20261216/dark.json) · [浏览器验收脚本](../../../artifacts/voice-comfort-noise-20261216/browser-comfort-noise.mjs)

同一候选的隔离三浏览器语音回归在浅色与深色各通过 16 项，覆盖普通语音、密语、输入设备丢失与恢复后续传、缺失期间松键与拒绝新按键、窗口失焦、换台、断线和密语释放后的路由恢复。全部断言通过，页面错误与页面警告均为空，测试夹具清理为空。[浅色隔离语音回归](../../../artifacts/voice-comfort-noise-20261216/voice-light.json) · [深色隔离语音回归](../../../artifacts/voice-comfort-noise-20261216/voice-dark.json)

正式公网验收经 `https://primaryuan.top:2029/` 连接正式 TS3 9987。本机 2028 与公网 2029 均回读 27 项发布资源且摘要一致，锁服配置、安全上下文与 WSS 握手通过。公网 IPv4 与 IPv6 的 `/api/config` 均为 200，同源 WSS 为 101，跨源 WSS 为 403。公网首启页 Accept 在滚动前保持禁用，滚动后启用并可推进主题选择与 Finish Setup。三个独立 Chrome 上下文完成 10 项正式语音验收，三个连接均声明 `voiceSequenceFrames: true`。普通语音 A 到 B/C 发送 27 帧且两端各接收 27 帧，反向 B 到 A/C 发送 28 帧且两端各接收 28 帧，codec 为 4。密语仅目标接收 32 帧，旁观者为 0 帧，释放后发送 `route 0` 并恢复普通语音，随后 A 到 B/C 各接收 27 帧。同步文件从版本 2 清空到版本 3 并移除，测试后的观察者与占用探针均未发现 QA 客户端残留，正式网关 stderr 全程为空。[正式三端语音验收](../../../artifacts/voice-deploy-20261216.16-comfort-noise/live-production.json) · [清理后占用](../../../artifacts/voice-deploy-20261216.16-comfort-noise/production-occupancy.json)

整体客户端验收仍为 **0/6**，严格组件证据仍为 **13/413**，严格原生接口证据仍为 **0/338**。本轮只补齐输出舒适噪声的初始化、播放路径一致性与正式部署验收，不计为整个 TeamSpeak 6 客户端复刻完成。真人设备听感、真实 TS6 同状态整页对照、更大规模并发和 `tsclient_internal` 原生内部边界继续待验，登录账号、屏幕共享与视频保持后置。

## 输入设备丢失时的按住续传与反泛洪退避

2026 年 12 月 16 日上线 `voice-20261216.15-device-hold-flood`。正式目录为 `D:\Service\ts-voice\releases\voice-20261216.15-device-hold-flood`，发布清单中的 1,738 个文件均已逐项复核 SHA-256，差异为 0，无清单外文件，部署目录另保留 `release.json`。`START-VOICE.cmd` 已指向该版本的 `dist\src\index.js`，Nginx 2029 静态根目录已切换到该版本的 `public`，`/ws` 与 `/api/config` 继续代理到 `127.0.0.1:2028`。正式网关由旧 PID `82488` 切换为 node PID `37608`，监听 `127.0.0.1:2028`，锁定 `127.0.0.1:9987`。Nginx 主进程 PID `41740` 保持运行，2029 监听进程 PID `81764` 提供 IPv4/IPv6 双栈。TS3 UDP 9987 PID `22828` 未重启，保持原正式服务。切换前 2028 与 2029 已建立连接数为 0。`START-VOICE.cmd.before-voice-20261216.15-device-hold-flood` 与 `nginx.conf.before-voice-20261216.15-device-hold-flood` 保留旧配置，回滚目标为 `voice-20261216.12-sequenced-streams`。正式 stdout 仅输出监听地址与锁服配置，stderr 为空。[本机回读](../../../artifacts/voice-deploy-20261216.15-device-hold-flood/runtime.json) · [文件校验](../../../artifacts/voice-deploy-20261216.15-device-hold-flood/copy-verify.json) · [公网回读](../../../artifacts/voice-deploy-20261216.15-device-hold-flood/https-runtime.json) · [双栈验证](../../../artifacts/voice-deploy-20261216.15-device-hold-flood/dual-stack.json) · [公网 Accept 实测](../../../artifacts/voice-deploy-20261216.15-device-hold-flood/public-accept.json) · [正式三端语音验收](../../../artifacts/voice-deploy-20261216.15-device-hold-flood/live-production.json) · [正式密语截图](../../../artifacts/voice-deploy-20261216.15-device-hold-flood/production-whisper.png) · [清理后占用](../../../artifacts/voice-deploy-20261216.15-device-hold-flood/production-occupancy.json)

输入设备在按住 PTT 或密语期间丢失时，网页保留原有按住意图，停止采集并更新 TS3 与工具栏状态。设备恢复后，只有原按住意图仍有效时才自动续传，并沿用原先的普通语音或原密语目标路由。设备缺失期间松开按键、失去焦点、切换频道或断线都会清理按住状态，恢复后不会自动续传。设备缺失期间新的普通按键不会激活。新的密语按住会被拒绝，已有密语按住的松开事件仍先执行，用于释放当前路由并恢复普通语音。实现位于 [main.js](../../../public/js/main.js) 与 [whisper-lists.js](../../../public/js/whisper-lists.js)。原版 MSI 的 `client_ui/main.js` 前端逻辑提供了按住意图与密语释放策略依据，`tsclient_internal` 原生内部边界及真实客户端同状态表现尚未实机核对。

快速重连或保存客户端音频状态时，服务端返回的 524 反泛洪拒绝会触发专门退避。`ReliableAudioClientStateSync` 识别对象 `code === 524` 以及字符串或消息中的 `flood`、`flooding`、`id=524`，将下一次完整快照重试的等待下限提升到 12 秒，随后沿用 1.8 倍退避并封顶 30 秒。确认成功且无在途请求后，恢复普通最小 1 秒重试间隔。等待期间状态继续变化时，重试仍发送最新完整快照。纯字符串 `"524"` 保留原有语义。实现位于 [audio.js](../../../public/js/audio.js)，合同测试位于 [audio-engine.node-test.mjs](../../../scripts/audio-engine.node-test.mjs)。

定向音频合同测试 41/41 通过。最终全量回归 1,870/1,870 通过，失败、取消、跳过和待办均为 0。服务端与移动端类型检查及构建通过。隔离候选 `artifacts/releases/voice-20261216.15-device-hold-flood` 共 1,738 个文件校验通过。[音频定向测试](../../../artifacts/voice-device-hold-flood-20261216/audio-engine-test-12s.log) · [全量回归](../../../artifacts/voice-device-hold-flood-20261216/full-test-12s.log) · [类型检查](../../../artifacts/voice-device-hold-flood-20261216/typecheck-12s.log) · [构建](../../../artifacts/voice-device-hold-flood-20261216/build-12s.log) · [候选校验](../../../artifacts/voice-device-hold-flood-20261216/stage-release-12s.log)

隔离验收在 2055 使用真实 Chrome 与隔离 TS3 19985 完成浅色与深色各 16 项，页面错误与警告均为 0，测试夹具清理为空。浅色与深色各覆盖九个阶段，包括普通 PTT 按住期间设备丢失停声并同步 `client_input_hardware=0`、`client_input_muted=0`、工具栏 `hardware-muted=true`、`muted=false`、`active=false`，恢复后无需重按续传，缺失期间松键、失焦、换台、断线与新按键拒绝，密语按住仅原目标接收且旁观者与普通流为 0，密语设备丢失停声后恢复仅原目标续传，缺失期间释放发送 `route 0` 并恢复普通 PTT，以及通过桌面可见的会话关闭按钮断线返回连接入口并清理。[浅色隔离验收](../../../artifacts/voice-device-hold-flood-20261216/light-pass.json) · [深色隔离验收](../../../artifacts/voice-device-hold-flood-20261216/dark-pass.json)

保留的失败证据记录了定位过程。旧版 1 秒普通重试在 `light-before-flood-fix.json` 中连续收到 524，首次退避提高到 5 秒后在 `light-after-5s-backoff.json` 中仍不足并继续消耗服务器配额。将首次退避提高到 12 秒后，`light-after-12s-hidden-disconnect.json` 通过 15 项，最后一步因验收脚本点击桌面布局中被 CSS 隐藏的 `#disconnect-btn` 超时。脚本随后改为先等待异步采集初始化，等待频道树 `is-current` 与 `data-cid` 同步，记录音频状态发送与回执诊断，把硬件与静音等待上限从 10 秒提高到 20 秒，断言强度未降低，并在断线阶段悬停当前会话后点击真实可见的 `.directory-server-close`。设备丢失阶段只断言 `client_input_hardware=0`，同时确认 `client_input_muted` 仍为 `0`。[修复前复现](../../../artifacts/voice-device-hold-flood-20261216/light-before-flood-fix.json) · [5 秒退避](../../../artifacts/voice-device-hold-flood-20261216/light-after-5s-backoff.json) · [脚本定位记录](../../../artifacts/voice-device-hold-flood-20261216/light-after-12s-hidden-disconnect.json)

正式公网验收经 `https://primaryuan.top:2029/` 连接正式 TS3 9987。本机 2028 与公网 2029 均回读 27 项发布资源且哈希与清单一致，锁服配置、安全上下文与 WSS 握手通过。公网 IPv4 与 IPv6 的 `/api/config` 均为 200，同源 WSS 为 101，跨源 WSS 为 403。公网首启页 Accept 在滚动前保持禁用，滚动后启用并可进入主题选择与 Finish Setup。页面内联客户端状态图标 4 个，其中可见发言状态 2 个，外部客户端引用为 0，三个渐变 ID 互不重复。正式三端使用三个独立 Chrome 上下文完成 10 项验收。三个连接均声明 `voiceSequenceFrames: true`，普通语音 A 到 B/C 发送 27 帧且 B/C 各接收 27 帧，反向 B 到 A/C 发送 27 帧且 A/C 各接收 27 帧，codec 为 4，远端发言状态在树行与事件中均出现并在松开后清除。密语列表仅包含目标 B，路由为 1，目标 B 共接收 31 帧，`whisperReceived`、密语发言状态各 1 次，普通发言状态 0 次，旁观者 C 接收 0 帧，释放后发送 `route 0` 并恢复普通语音，A 到 B/C 各接收 23 帧，所有成员 `sequenceIssues` 为空。同步文件创建到版本 2，删除后清空到版本 3，测试结束目录恢复到基线。观察者确认没有遗留 QA 客户端，部署后占用复核仅见探针自身，正式网关 stderr 全程为空。正式公网本轮复测了普通语音、密语与清理流程，设备丢失场景在隔离环境验证。[本机回读](../../../artifacts/voice-deploy-20261216.15-device-hold-flood/runtime.json) · [公网回读](../../../artifacts/voice-deploy-20261216.15-device-hold-flood/https-runtime.json) · [双栈验证](../../../artifacts/voice-deploy-20261216.15-device-hold-flood/dual-stack.json) · [公网 Accept 实测](../../../artifacts/voice-deploy-20261216.15-device-hold-flood/public-accept.json) · [正式三端语音验收](../../../artifacts/voice-deploy-20261216.15-device-hold-flood/live-production.json) · [占用复核](../../../artifacts/voice-deploy-20261216.15-device-hold-flood/production-occupancy.json)

整体客户端验收仍为 **0/6**，严格组件证据仍为 **13/413**，严格原生接口证据仍为 **0/338**。本轮证据只覆盖输入设备丢失时的按住与恢复边界、524 反泛洪退避、隔离双主题验收和正式公网语音复测，不计为整个 TeamSpeak 6 客户端复刻完成。真人设备听感、真实 TS6 同状态对照与 `tsclient_internal` 原生内部边界继续待验，登录账号、屏幕共享与视频保持后置。

## 普通语音与密语独立序号流

2026 年 12 月 16 日上线 `voice-20261216.12-sequenced-streams`。正式目录为 `D:\Service\ts-voice\releases\voice-20261216.12-sequenced-streams`，发布清单中的 1,738 个文件均已逐项复核 SHA-256，差异为 0，部署目录另保留清单文件 `release.json`。`START-VOICE.cmd` 已指向该版本的 `dist\src\index.js`，Nginx 2029 静态根目录已切换到该版本的 `public`，`/ws` 与 `/api/config` 继续代理到 `127.0.0.1:2028`。正式网关当前为 node PID `82488`，监听 `127.0.0.1:2028`。Nginx 主进程 PID `41740` 保持运行，2029 监听进程 PID `82752`。`START-VOICE.cmd.before-voice-20261216.12-sequenced-streams` 与 `nginx.conf.before-voice-20261216.12-sequenced-streams` 保留旧配置，可即时回到 `voice-20261216.10-whisper-errors`，更早稳定版本 `voice-20261216.7-state` 仍保留。正式 stdout 仅输出监听地址与锁服配置，stderr 为空。[本机回读](../../../artifacts/voice-deploy-20261216.12-sequenced-streams/runtime.json) · [公网回读](../../../artifacts/voice-deploy-20261216.12-sequenced-streams/https-runtime.json) · [双栈验证](../../../artifacts/voice-deploy-20261216.12-sequenced-streams/dual-stack.json) · [公网 Accept 实测](../../../artifacts/voice-deploy-20261216.12-sequenced-streams/public-accept.json) · [正式三端语音验收](../../../artifacts/voice-deploy-20261216.12-sequenced-streams/live-production.json) · [正式密语截图](../../../artifacts/voice-deploy-20261216.12-sequenced-streams/production-whisper.png)

新客户端在 `connect` 中声明 `voiceSequenceFrames: true` 后，下行语音使用 `[0x08][clid:uint16 BE][stream:uint8][codec:uint8][sequence:uint32 BE][raw Opus packet]`。普通语音使用 stream 0，密语使用 stream 1，服务端按 `clientId * 2 + stream` 独立维护 uint32 序号，浏览器为两类流建立独立 Opus 解码流并映射回同一成员。旧客户端仍接收 `0x04` 兼容帧。成员离开或身份替换时同步清理两类解码流。实现位于 [session.ts](../../../server/src/session.ts) · [protocol.ts](../../../server/src/protocol.ts) · [voice-wire.js](../../../public/js/voice-wire.js) · [opus.js](../../../public/js/opus.js) · [main.js](../../../public/js/main.js)。

音频设置补齐三个默认开启的开发者丢包韧性开关，覆盖 Opus 带内 FEC 发送、Opus FEC 接收恢复与自适应抖动缓冲深度。设置持久化后同时下发 worker 与 AudioWorklet，并实际控制 FEC 恢复和丢包缓冲通知。随项目打包的 `libopus-wasm 0.1.0` 提供普通 `decodePacketLoss()` 与带内 FEC，没有深度 PLC 的独立接口。网页保留普通 PLC 回退，不显示缺少底层能力的 `opus_deep_plc` 控件。入口见 [audio-settings-model.js](../../../public/js/audio-settings-model.js) · [settings.js](../../../public/js/settings.js) · [opus-worker.js](../../../public/js/opus-worker.js) · [audio-worklet.js](../../../public/js/audio-worklet.js)。

最终全量回归 1,866 项通过，失败、取消、跳过和待办均为 0，服务端与移动端类型检查及构建均通过。隔离候选在 2055 使用三个新 Chrome 上下文连接隔离 TS3 19985，13 项验收通过，页面错误、控制台错误和失败请求均为 0。验证覆盖三个新客户端声明 `voiceSequenceFrames`、旧客户端接收 `0x04` 兼容帧、普通语音 `0x08` 连续序号、密语与普通语音在 stream 1 和 stream 0 上独立推进、真实丢包下 FEC 恢复、关闭开关后仅普通 PLC、重新开启后恢复，以及三个韧性开关持久化到新页面。[全量回归](../../../artifacts/voice-stream-isolation-20261216/full-test.log) · [类型检查](../../../artifacts/voice-stream-isolation-20261216/typecheck.log) · [构建](../../../artifacts/voice-loss-resilience-20261216/build.log) · [隔离浏览器验收](../../../artifacts/voice-loss-resilience-20261216/live-resilience.json)

正式公网使用三个独立 Chrome 上下文经 `https://primaryuan.top:2029/` 连接正式 TeamSpeak 9987，10 项验收通过。三个连接均声明 `voiceSequenceFrames: true`，普通语音 A 到 B/C 发送并各接收 27 帧，反向 B 到 A/C 各接收 27 帧，codec 为 4，接收帧均为 `0x08` stream 0。密语按住后仅目标 B 收到 32 帧 stream 1，序号连续且旁观者 C 为 0 帧。释放后普通语音 A 到 B/C 恢复为各 28 帧，stream 0 序号延续且所有成员 `sequenceIssues` 为空。同步文件从版本 2 清空到 3 后已移除，目录恢复到测试前状态。测试前后占用检查均未发现 QA 语音客户端遗留，正式网关 stderr 全程为空。[正式三端语音验收](../../../artifacts/voice-deploy-20261216.12-sequenced-streams/live-production.json) · [密语截图](../../../artifacts/voice-deploy-20261216.12-sequenced-streams/production-whisper.png) · [测试前占用](../../../artifacts/voice-deploy-20261216.12-sequenced-streams/production-occupancy-before.json) · [测试后占用](../../../artifacts/voice-deploy-20261216.12-sequenced-streams/production-occupancy-after.json)

整体客户端验收仍为 **0/6**，严格组件证据仍为 **13/413**，严格原生接口证据仍为 **0/338**。本次新增证据只覆盖语音传输序号隔离、丢包韧性和正式公网验证，不计为整个 TeamSpeak 6 客户端复刻完成。登录账号、屏幕共享、视频、真实设备听感与同状态原版整页对照继续后置。

## 密语错误与频道删除修复

2026 年 12 月 16 日上线 `voice-20261216.10-whisper-errors`。正式目录为 `D:\Service\ts-voice\releases\voice-20261216.10-whisper-errors`，发布清单共 1,738 个文件，逐文件 SHA-256 校验无缺失、无差异，目录内没有清单外的文件。切换前 2028 与 2029 的已建立连接数为 0，旧正式网关 PID 14808 切换为 node PID 3488，继续监听 `127.0.0.1:2028`。Nginx 主进程 PID 41740 保持运行，工作进程重载为 PID 80668，静态根目录同步指向新版本。`START-VOICE.cmd.before-voice-20261216.10-whisper-errors` 与 `nginx.conf.before-voice-20261216.10-whisper-errors` 保留旧配置，回滚目标为 `D:\Service\ts-voice\releases\voice-20261216.7-state`。正式后端 stdout 仅输出监听与锁服配置，stderr 为空。[本机回读](../../../artifacts/voice-deploy-20261216.10-whisper-errors/runtime.json) · [公网回读](../../../artifacts/voice-deploy-20261216.10-whisper-errors/https-runtime.json) · [双栈验证](../../../artifacts/voice-deploy-20261216.10-whisper-errors/dual-stack.json) · [公网 Accept 实测](../../../artifacts/voice-deploy-20261216.10-whisper-errors/public-accept.json) · [正式三端语音验收](../../../artifacts/voice-deploy-20261216.10-whisper-errors/live-production.json) · [正式密语截图](../../../artifacts/voice-deploy-20261216.10-whisper-errors/production-whisper.png)

删除临时密语目标频道后，频道树刷新触发 `scroll`，`WhisperListsUi.#windowChange` 在用户仍按住密语按钮时调用 `close()` 和 `#releaseHold()`，进而发送 `route 0` 并中断密语。现在 `#windowChange` 在 `#holdRequested` 或 `#active` 为真时直接返回，保留用户按住状态。已有的 `cancelHold()` 与 [main.js](../../../public/js/main.js) 的 `clearWhisperRoute()` 接线保留。修复位于 [whisper-lists.js](../../../public/js/whisper-lists.js) 与 [main.js](../../../public/js/main.js)。验收脚本 `live-errors.mjs` 增加 `window.qaTrace` 仅用于定位事件与调用栈，不改变产品行为。

最终全量 Node 回归展开为 165 个测试文件，1,839 项通过，失败、取消、跳过和待办均为 0，服务端与移动端类型检查均通过。隔离候选使用真实 Chrome 假麦克风在隔离 TS3 19985 完成浅色与深色各 8 项密语错误与频道删除验收，覆盖超长密语拒绝与错误提示、重复事件去重、恢复普通语音、目标离开与同昵称替换、最后目标离线、删除频道后显式成员继续接收直至松开。旧多目标密语回归在 `.10` 上浅色与深色各 8 项通过，覆盖双显式成员、占用频道目标、旁观者隔离与释放清理。[全量回归](../../../artifacts/voice-whisper-errors-20261216/full-tests-20261216.10.log) · [类型检查](../../../artifacts/voice-whisper-errors-20261216/typecheck-20261216.10.json) · [浅色隔离验收](../../../artifacts/voice-whisper-errors-20261216/light.json) · [深色隔离验收](../../../artifacts/voice-whisper-errors-20261216/dark.json) · [浅色多目标回归](../../../artifacts/voice-whisper-multitarget-20261216/light.json) · [深色多目标回归](../../../artifacts/voice-whisper-multitarget-20261216/dark.json)

正式公网验收使用三个独立 Chrome 上下文经 `https://primaryuan.top:2029/` 连接正式 TeamSpeak 9987。三端均进入默认频道 1，普通语音 A→B/C 发送 27 帧、B/C 各接收 27 帧，反向 B→A/C 发送 26 帧、A/C 各接收 26 帧，频道 codec 为 4，远端 `clientTalking` 与树行 `talking` 状态均出现并在松开后清除。密语列表仅包含目标 B，按住后 `setWhisperTargets` 路由为 1，目标 B 收到 34 帧并显示 `talking` 与 `whispering`，`whisperReceived` 与密语发言状态各 1 次，旁观者 C 收到 0 帧且无密语事件。松开后发送 `route 0`，目标停止接收，普通语音 A→B/C 恢复为各 27 帧。正式同步目录创建 QA 身份专属文件，列表删除后版本从 2 清空到 3，测试结束已移除该文件，目录与测试前一致。清理观察者确认没有遗留 QA 客户端，正式网关 stderr 全程为空。[正式三端语音验收](../../../artifacts/voice-deploy-20261216.10-whisper-errors/live-production.json) · [密语截图](../../../artifacts/voice-deploy-20261216.10-whisper-errors/production-whisper.png) · [清理后占用](../../../artifacts/voice-deploy-20261216.10-whisper-errors/production-occupancy-after.json)

整体客户端验收仍为 **0/6**，严格组件证据仍为 **13/413**，严格原生接口证据仍为 **0/338**。本次新增证据只覆盖密语错误边界、频道删除时的显式目标保护、正式公网三端语音与密语投递，不计为整个 TeamSpeak 6 客户端复刻完成。登录账号、屏幕共享、视频与同状态原版整页对照继续后置。

## 客户端状态图标与语音菜单空态

2026 年 12 月 16 日上线 `voice-20261216.7-state`。正式目录为 `D:\Service\ts-voice\releases\voice-20261216.7-state`，发布清单共 1,738 个文件，逐文件 SHA-256 校验无缺失、无差异，目录内也没有清单外的文件。切换前 2028 与 2029 的已建立连接数为 0，旧网关 PID 78356 切换为 PID 14808。Nginx 主进程 PID 41740 保持运行，工作进程由 71840 重载为 76608，静态根目录同步切换到新版本。`START-VOICE.cmd.before-voice-state-20261216` 与 `nginx.conf.before-voice-state-20261216` 保留旧版配置。[部署记录](../../../artifacts/voice-state-20261216/deploy-evidence.json) · [本机回读](../../../artifacts/voice-state-20261216/runtime.json) · [公网回读](../../../artifacts/voice-state-20261216/https-runtime.json) · [双栈验证](../../../artifacts/voice-state-20261216/dual-stack.json) · [公网 Accept 实测](../../../artifacts/voice-state-20261216/public-accept.json)

动态成员头像不再通过 `/ts-icons.svg#client_*` 引用共享渐变。新增 [client-status-icons.js](../../../public/js/client-status-icons.js) 内联六个客户端状态 SVG，保留原版路径、`viewBox`、渐变坐标和主题变量，并在每次渲染时生成唯一的渐变 ID。树行、客户端列表、详情头像和右键菜单统一复用这些内联图标，浅色与深色下普通、发言、密语、频道指挥、无谈权和详情叠层均能正确着色。[树成员外观](../../../public/js/tree-member-appearance.js) · [成员详情](../../../public/js/ts-details.js) · [工作区操作](../../../public/js/workspace-actions.js)

密语历史与发言申请队列补齐原版空态和按钮显隐。密语历史为空时显示说明并隐藏清空按钮，收到密语后列出成员和清空入口，清空后关闭菜单并恢复空态。发言申请队列为空时显示空态，收到请求后显示申请者、留言和授予或拒绝按钮，执行动作后隐藏队列入口。[页面结构](../../../public/index.html) · [语音菜单](../../../public/js/voice-menus.js)

最终全量回归 1,829 项通过，失败、取消、跳过和待办均为 0，类型检查通过。真实 Chrome 交互探针共 11 项，在浅色与深色下各验证 24 个内联客户端状态图标、18 个互不重复的渐变 ID、外部客户端 `<use>` 为 0，并覆盖密语历史空态、记录出现、清空与发言申请队列的授予和拒绝调用。[全量回归](../../../artifacts/voice-state-20261216/full-test-current.log) · [类型检查](../../../artifacts/voice-state-20261216/typecheck-current.log) · [交互探针](../../../artifacts/voice-state-20261216/probe-candidate.json)

隔离候选使用真实 Chrome 假麦克风在隔离 TS3 19985 完成浅色与深色各 9 项检查，页面错误均为 0。覆盖远端成员右键菜单、密语帧与 `clientTalking.isReceivedWhisper=true`、树行和客户端列表及详情头像的 `talking` 与 `whispering` 状态、密语历史记录与清空、停止密语、普通 PTT 切换、密语中换台清理以及关闭传输后的断线清理。[浅色隔离验收](../../../artifacts/voice-state-20261216/state-light.json) · [深色隔离验收](../../../artifacts/voice-state-20261216/state-dark.json)

本机 2028 和公网 2029 各回读 26 项发布资源，哈希与发布清单一致，锁服配置、安全上下文和 WSS 握手通过。公网首启页的 Accept 在滚动到底前保持禁用，滚动后启用，真实点击可进入主题选择并继续到 Finish Setup，页面错误和 HTTP 错误均为 0。公网 IPv4 与 IPv6 的 `/api/config` 均为 200，同源 WSS 为 101，跨源 WSS 为 403。整体客户端验收仍为 **0/6**，严格组件证据仍为 **13/413**，严格原生接口证据仍为 **0/338**。登录账号、屏幕共享和视频保持后置，下一阶段继续优先语音核心的同状态对照与真实设备听感。

## 远端发言与密语状态

2026 年 12 月 16 日上线 `voice-20261216.5-whisper`。正式目录为 `D:\Service\ts-voice\releases\voice-20261216.5-whisper`，复制后逐项核对 1,737 个文件。切换前 2028 与 2029 的已建立连接数为 0，最终网关由 PID 77580 切换为 78356。Nginx 主进程 PID 41740 保持运行，工作进程由 7196 重载为 71840，静态根目录同步切换至新版本。`START-VOICE.cmd.before-voice-whisper-20261216` 与 `nginx.conf.before-voice-whisper-20261216` 保留旧版配置。[部署记录](../../../artifacts/voice-whisper-20261216/deploy-evidence.json) · [本机回读](../../../artifacts/voice-whisper-20261216/runtime.json) · [公网回读](../../../artifacts/voice-whisper-20261216/https-runtime.json) · [双栈验证](../../../artifacts/voice-whisper-20261216/dual-stack.json)

隔离 TS3 不下发 `notifytalkstatuschange`，普通语音和密语期间均无该通知。网关改为在 SDK 完成解密、分片重组和 QuickLZ 解压后，由 `Voice` 与 `VoiceWhisper` 包推导远端发言状态，同时保留 `notifytalkstatuschange` 解析作为兼容回退。包布局为 bytes 0-1 的 packet id、bytes 2-3 的大端 clientId、byte 4 的 codec 与 bytes 5 起的 Opus 数据。新增 [TalkActivityTracker](../../../server/src/talk-activity.ts) 按 clientId 维护 UID、`voice` 或 `whisper` 模式和 600ms 超时，支持模式切换、显式结束、超时刷新、按模式清理与全部清理。[会话接线](../../../server/src/session.ts) 在语音包到达时发送 `clientTalking`，密语额外保留 `whisperReceived`。停止、超时、换台、成员离开、成员替换、切换密语接收模式和断线均清理状态与定时器，并校验 client、generation、当前 tracker 和 UID，避免迟到事件覆盖新状态。

网页 [main.js](../../../public/js/main.js) 的 `setTalking`、`clearTalkingFor`、`clearTalkingState` 现在同步更新树行内部 `.tree-person-icons` 的 `talking` 与 `whispering` 类。密语切换到普通语音时，树图标从红色密语渐变切回普通蓝色发言样式。`clientMoved` 在频道变化时同步清理该成员发言状态。

最终全量回归 1,825 项通过，失败、取消、跳过和待办均为 0，类型检查通过。隔离候选使用真实 Chrome 假麦克风在隔离 TS3 19985 完成浅色与深色各 7 项检查，页面错误均为 0。两端各发送并接收 31 个密语帧，频道实际 codec 为 4，`clientTalking.isReceivedWhisper=true` 与 `whisperReceived` 均到达，树行、客户端列表和成员详情头像显示 `talking` 与 `whispering`。停止密语、密语切普通语音、密语中换台和断线均清理本地与远端状态，停止密语时收到服务端 `status=0`。[全量回归](../../../artifacts/voice-whisper-20261216/full-test-final.log) · [类型检查](../../../artifacts/voice-whisper-20261216/typecheck.log) · [浅色隔离验收](../../../artifacts/voice-whisper-20261216/light.json) · [深色隔离验收](../../../artifacts/voice-whisper-20261216/dark.json)

本机 2028 和公网 2029 各回读 24 项发布资源，哈希与发布清单一致。锁服配置、浏览器安全上下文、条款末尾 Accept 可点击和 WSS 握手通过。公网 IPv4 与 IPv6 的 `/api/config` 均为 200，同源 WSS 为 101，跨源 WSS 为 403。整体客户端验收仍为 **0/6**，严格组件证据仍为 **13/413**，严格原生接口证据仍为 **0/338**。与真实 TS6 客户端同权限同状态对照、真人设备听感、更大规模语音并发仍待验证，登录账号与屏幕共享继续后置。

## 频道编码与码率跟随

2026 年 12 月 16 日上线 `voice-20261216.2-codec`。正式目录为 `D:\Service\ts-voice\releases\voice-20261216.2-codec`，复制后逐项核对 1,736 个文件。切换前 2028 与 2029 的已建立连接数为 0，旧网关 PID 65496 切换为 PID 72040；Nginx 主进程 PID 41740 保持运行，工作进程由 PID 29872 重载为 7196，静态根目录同步切换至新版本。`START-VOICE.cmd.before-voice-codec-20261216` 与 `nginx.conf.before-voice-codec-20261216` 保留旧版配置。[部署记录](../../../artifacts/voice-codec-20261216/deploy-evidence.json) · [本机回读](../../../artifacts/voice-codec-20261216/runtime.json) · [公网回读](../../../artifacts/voice-codec-20261216/https-runtime.json) · [双栈验证](../../../artifacts/voice-codec-20261216/dual-stack.json)

网页 Opus 编码器现在跟随当前频道的 `codec` 与 `codecQuality`。Opus Voice（codec 4）使用 VoIP/voice 模式，Opus Music（codec 5）使用 audio/music 模式，码率按原生 `channelCodecBitrate` 映射设置。修改当前频道质量或 Voice/Music 类型后，编码器无需重新进入频道即可切换；切换目标或密语路由时重建编码状态。客户端普通语音与密语上行分别使用带 codec 字段的 `0x06`、`0x07` 帧，服务端兼容旧 `0x03`、`0x05` 帧。[编码模型](../../../public/js/opus-settings-model.js) · [语音帧协议](../../../public/js/voice-wire.js) · [服务端协议解析](../../../server/src/protocol.ts) · [单元测试](../../../scripts/opus-settings-model.node-test.mjs)

缺少频道元数据或频道使用旧 Speex/Celt 编码时，当前策略回退到 Opus Voice 并按质量等级选择码率。网页端尚未实现 Speex/Celt 实际编码，这一回退不等同于原生编解码支持。全量回归 1,818 项通过、类型检查通过。隔离 TS3 使用真实 Chrome 假麦克风完成浅色和深色各 10 项检查，实测平均包长：浅色 Voice 质量 10/2 为 `106.25/25.57 B`，Music 质量 10/2 为 `193.40/53.48 B`；深色对应为 `106.20/25.76 B` 与 `193.69/52.61 B`。当前频道质量 10→2 与 Voice→Music 热更新、密语 `0x07` codec 5 帧均已验证，临时频道已清理。[全量回归](../../../artifacts/full-test-codec-20261216-final.log) · [浅色隔离验收](../../../artifacts/voice-codec-20261216/light.json) · [深色隔离验收](../../../artifacts/voice-codec-20261216/dark.json)

本机 2028 和公网 2029 各回读 24 项发布资源，哈希与发布清单一致；锁服配置、浏览器安全上下文、条款末尾 Accept 可点击和 WSS 握手通过。公网 IPv4 与 IPv6 的 `/api/config` 均为 200，同源 WSS 为 101，跨源 WSS 为 403。整体客户端验收仍为 **0/6**，严格组件证据仍为 **13/413**，严格原生接口证据仍为 **0/338**。与真实 TS6 客户端同权限同状态对照、真人设备听感和更大规模语音并发仍待验证。

## 谈权门控与优先发言人衰减

2026 年 12 月 16 日上线 `voice-20261215.3-priority`。正式目录为 `D:\Service\ts-voice\releases\voice-20261215.3-priority`，复制后逐项核对 1,734 个文件。切换前 2028 与 2029 的已建立连接数为 0，旧网关 PID 20788 切换为 PID 65496；Nginx 主进程 PID 41740 保持运行，工作进程由 PID 69424 重载为 29872。`START-VOICE.cmd.before-voice-priority-20261215` 与 `nginx.conf.before-voice-priority-20261215` 保留旧版配置。[部署记录](../../../artifacts/voice-priority-20261215/deploy-evidence.json) · [本机回读](../../../artifacts/voice-priority-20261215/runtime.json) · [公网回读](../../../artifacts/voice-priority-20261215/https-runtime.json) · [双栈验证](../../../artifacts/voice-priority-20261215/dual-stack.json)

网页端现在按服务端谈权和优先发言人权限实时门控语音。无谈权时，普通语音和密语的 Opus 上行全部拦截，本地停止采集、清除编码缓冲和本人发言状态，并忽略服务端回显的本人 `clientTalking` 状态。按住 PTT 或密语期间授予谈权会立即恢复发送，撤销谈权会在仍按住时立即停止，无需松开重按。实现位于 [main.js](../../../public/js/main.js)、[audio.js](../../../public/js/audio.js) 和 [audio-worklet.js](../../../public/js/audio-worklet.js)；[语音门控测试](../../../scripts/voice-core-gates.node-test.mjs)覆盖谈权边界、普通与密语拦截、按住期间授予或撤销、本地采集清理及当前频道优先发言人选择。

当同一频道内有其他正在说话的优先发言人时，非优先发言人的音频按服务器 `virtualserver_priority_speaker_dimm_modificator` 衰减，优先发言人自身绕过衰减。衰减只作用于播放混音和流缓冲，不缩放录音抓取的原始 PCM。停止说话、切到其他频道或移除本人的优先发言人权限后，普通说话人恢复原音量。

隔离 TS3 使用三端 Chrome 模拟麦克风完成浅色和深色两组各 17 项检查，均无页面错误且临时频道已删除。实测普通说话人衰减比浅色为 `0.1282`、深色为 `0.1290`，对应约 17.8 dB，理论值 `10 ** (-18 / 20) ≈ 0.1259`；优先发言人自身、跨频道普通说话人及撤销优先权限后的恢复比均为 `1.0`。全量回归 1,809 项通过，类型检查通过。[全量回归](../../../artifacts/voice-priority-20261215/full-test.log) · [类型检查](../../../artifacts/voice-priority-20261215/typecheck.log) · [浅色隔离验收](../../../artifacts/voice-priority-20261215/light.json) · [深色隔离验收](../../../artifacts/voice-priority-20261215/dark.json)

本机 2028 和公网 2029 各回读 24 项发布资源，哈希与发布清单一致；锁服配置、浏览器安全上下文、条款末尾 Accept 可点击和 WSS 握手通过。公网 IPv4 与 IPv6 的 `/api/config` 均为 200，同源 WSS 为 101，跨源 WSS 为 403。整体客户端验收仍为 **0/6**，严格组件证据仍为 **13/413**，严格原生接口证据仍为 **0/338**。与真实 TS6 客户端同权限同状态对照、真人设备听感和更大规模语音并发仍待验证。

## 多人同时入服与排队

2026 年 12 月 15 日上线 `voice-20261215.2-group`。正式目录为 `D:\Service\ts-voice\releases\voice-20261215.2`，复制后逐项核对 1,734 个文件。切换前 2028 与 2029 的已建立连接数为 0，旧网关 PID 19440 切换为 PID 20788。`START-VOICE.cmd.before-voice-group-20261215` 与 `nginx.conf.before-voice-group-20261215` 保留旧版配置。本机 2028 和公网 2029 各回读 24 项资源，锁服配置、浏览器安全上下文、Accept 可点击和 WSS 均通过。[部署记录](../../../artifacts/voice-group-20261215/deploy-evidence.json) · [本机回读](../../../artifacts/voice-group-20261215/runtime.json) · [公网回读](../../../artifacts/voice-group-20261215/https-runtime.json) · [双栈验证](../../../artifacts/voice-group-20261215/dual-stack.json)

旧版 `voice-20261214.8-sync` 复现中，4 个浏览器在约 14 毫秒内同时发起连接，第 3 个在 TS3 握手阶段收到 `3329 flood protection`。按 5 秒和 8 秒间隔放行时首轮可以通过，4 个客户端同时断线重连时第 4 个仍收到 `3329`。隔离服 19985 的 `virtualserver_antiflood_points_tick_reduce=5`、`needed_command_block=150`、`needed_ip_block=250` 表明单次连接和刷新会连续消耗多条命令配额。[旧版复现](../../../artifacts/voice-group-20261215/baseline-dark.json) · [5 秒复现](../../../artifacts/voice-group-20261215/paced-dark.json) · [8 秒复现](../../../artifacts/voice-group-20261215/paced-eight-light.json)

网关在 `TSWEB_LOCK_SERVER` 开启时共享一个连接队列，允许 3 个同时握手，此后每 10.5 秒放行 1 人，最多保留 32 个等待者。会话完成地址解析后、创建 TS3 客户端前等待。新的连接请求、主动断开和 WebSocket 关闭都会中止旧的等待并从队列前移其余位置。网页复用重连弹层显示等待位置和中止入口，位置更新时刷新首次连接的 35 秒计时器，连接进行中重复点击重试会被忽略。排队弹层使用不透明底色，浅色与深色截图均已确认文字可读。[实现](../../../server/src/connection-queue.ts) · [浅色等待](../../../artifacts/voice-group-20261215/group-light-waiting.png) · [深色等待](../../../artifacts/voice-group-20261215/group-dark-waiting.png)

最终候选通过 1,789 项自动回归和类型检查。隔离服五组浏览器断言共 57 项，包含浅色与深色多人排队各 14 项、录音时间轴 5 项、频道切换重连 7 项、访客语音与密语 17 项。每组 4 个客户端同轮连接与整组断线重连后，名单、原始 UID 和频道均恢复，4 个说话者分别被其余 3 端解码为有效音频并在停止后静默。第五个客户端进入第 2 位，第 4 个取消后第五个前移并在约 10.6 秒入服，取消者从未建立 TS3 连接，也没有重复握手。[全量回归](../../../artifacts/voice-group-20261215/full-final.log) · [浅色多人](../../../artifacts/voice-group-20261215/group-light.json) · [深色多人](../../../artifacts/voice-group-20261215/group-dark.json) · [录音时间轴](../../../artifacts/voice-group-20261215/persist-dark.json) · [频道重连](../../../artifacts/voice-group-20261215/channels-dark.json) · [访客语音与密语](../../../artifacts/voice-group-20261215/live-light.json)

该间隔来自隔离服实测，不修改 TS3 服务器的防刷参数。超过 32 个等待者会提示稍后重试，公网真人多设备并发互听仍需观察。

## 重连后的语音状态

2026 年 12 月 15 日上线 `voice-20261214.8-sync`。使用上版正式网关搭配新版网页完成 7 组共 64 项隔离检查和独立断线存盘测试。核验 1,733 个文件后更新 `audio.js`、`main.js` 与清单，旧版备份在正式目录 `before-audio-sync`。发布前后可见同一条 12 月 14 日 22:46:24 建立的 2029 连接及 2028 回源连接。[双向通话、密语与发言申请](../../../artifacts/voice-reconnect-20261214/live-dark.json)

Nginx 语法检查通过。Windows 持久入站规则 `TS-Voice-Nginx-HTTPS-2029` 限定 `D:\Service\nginx-1.30.4\nginx.exe` 和 TCP 2029，检查时三个 Windows 防火墙配置文件均关闭。本机和正式域名各 23 项资源哈希匹配，Chrome 检查条款滚动后可点击 Accept、麦克风安全上下文及 WSS。主机通过正式域名分别请求 IPv4 与 IPv6，配置 200，同源 WSS 101，跨源 403。[本机回读](../../../artifacts/voice-reconnect-20261214/runtime.json) · [正式域名回读](../../../artifacts/voice-reconnect-20261214/https-runtime.json) · [双栈验证](../../../artifacts/voice-reconnect-20261214/dual-stack.json)

网页在本次连接首次同步前核对本人编号、UID 和 `isSelf`。只记入服务端给出的布尔值。麦克风静音、扬声器静音和录音立即同步，输入和输出设备就绪时补发差异。之后的名单刷新无法覆盖本地操作。回执异常时重试完整状态。[完整回归](../../../artifacts/voice-reconnect-20261214/full.log)

隔离服 19985 上通过频道菜单选择模式、刷新并立即重连录音。浅色多音轨和深色多音轨加主轨，从点击开始到对端显示 REC 并查询 TS3 确认为 386 和 396 毫秒。按旧口径从暂停按钮就绪算起分别为 292、293 毫秒，旧版曾为 21.45 秒。暂停、继续、停止时录音标记依次为 1、1、0。[浅色](../../../artifacts/voice-reconnect-20261214/persist-light.json) · [深色](../../../artifacts/voice-reconnect-20261214/persist-spaced-dark.json)

连续密集启动多组三客户端时有两次连接超时，其中一次界面明确提示服务器防刷临时封禁。拉开测试组间隔后通过。多人经同一网关密集登录的容量仍需验证。[提示截图](../../../artifacts/voice-reconnect-20261214/persist-retry-dark-error.png)

本次隔离测试使用浏览器模拟音源与真实 TS3 通道。验证了静音重连后恢复语音、设备热插拔、成员音量、按键和语音激活、断线保存两批 7 份 WAV。公网真人互听待验。[换台](../../../artifacts/voice-reconnect-20261214/channels-dark.json) · [设备](../../../artifacts/voice-reconnect-20261214/devices-light.json) · [成员](../../../artifacts/voice-reconnect-20261214/members-dark.json) · [模式](../../../artifacts/voice-reconnect-20261214/modes-light.json) · [断线保存](../../../artifacts/voice-reconnect-20261214/live-2060/result.json)

候选 `voice-20261214.8-reconnect` 另含频道详情与编辑共用一次 `channelpermlist` 的服务端优化。仅此改动时曾测得 22.468 秒延迟。该优化已随 `voice-20261215.2-group` 一并上线。[复现](../../../artifacts/voice-reconnect-20261214/persist-dedup-light.json)

## 本地录音与语音时间轴

该批部署版本为 `voice-20261214.7-recording`。核对 1,733 个文件，更新 4 个脚本和清单。上一版保存在正式目录的 `before-recording-timeline`。本机和公网各核对 23 项资源及首启条款按钮，双栈配置请求均为 200，同源 WSS 握手为 101，跨源为 403。[完整回归](../../../artifacts/voice-recording-20261214/full.log) · [本机回读](../../../artifacts/voice-recording-20261214/runtime.json) · [公网回读](../../../artifacts/voice-recording-20261214/https-runtime.json) · [双栈验证](../../../artifacts/voice-recording-20261214/dual-stack.json)

原版 MSI 的 `client_ui/main.js` 分别维护录音和暂停状态，暂停时保留录音标记。网页在隔离服测得开始、暂停、继续、停止时的 `client_is_recording` 依次为 1、1、1、0。通过实际菜单切换多轨与主轨后，输出文件集合符合选择。旧测试脚本在空白子页面重复写入默认值，改用菜单后确认刷新可以保留多轨选择。[多音轨](../../../artifacts/voice-recording-20261214/multitrack-light.json) · [主音轨](../../../artifacts/voice-recording-20261214/master-dark.json)

旧版将间断发言拼成 4.04 秒，静音成员的文件为空。新版依据音频时钟写入采集、成员和主音轨，保留前后静音及发言间隔，扣除暂停时间。标准播放路径的 4 条 WAV 均为 9.2 秒，成员轨和主轨首次发声相差约 10 毫秒。兼容路径均为 9.208 秒，相差约 30 毫秒。尚待与原版录音逐样本对照。[旧版复现](../../../artifacts/voice-recording-20261214/baseline-dark.json) · [标准路径](../../../artifacts/voice-recording-20261214/both-dark.json) · [兼容路径](../../../artifacts/voice-recording-20261214/fallback-light.json)

隔离服已验证编号复用时分轨、迟到加入、断线保存，两批 7 份 WAV 均含有效音频且同批等长。成员静音、换台和重连回归通过。快速刷新时 TS3 返回 524，录音已开始，对端 REC 在重试 21.45 秒后出现。修复见[重连后的语音状态](#重连后的语音状态)。[断线保存](../../../artifacts/voice-recording-20261214/live-2060/result.json) · [成员音量](../../../artifacts/voice-recording-20261214/members-dark.json) · [频道切换](../../../artifacts/voice-recording-20261214/channels-light.json) · [限流恢复](../../../artifacts/voice-recording-20261214/persist-retry-light.json)

## 成员音量、静音与公网访问

该批部署版本为 `voice-20261214.6-members`。发布核对 1,733 个文件，更新 6 个脚本和清单。上一版保存在正式发布目录的 `before-member-audio`。本机与公网分别回读 22 项资源，并检查锁服配置、浏览器安全上下文、条款按钮及 WebSocket。[全量测试](../../../artifacts/voice-members-20261214/full.log) · [本机回读](../../../artifacts/voice-members-20261214/runtime.json) · [公网回读](../../../artifacts/voice-members-20261214/https-runtime.json)

原版 MSI 的 `client_ui/main.js` 在成员菜单和录音混音器中读取本地静音状态。拖动成员音量实时预览，结束时保存，重置同时解除静音并回到 0 dB。网页版按 UID 恢复，修复了待播放帧覆盖新设置、名单刷新打断预览、静音图标缺失和控件不同步。紧凑树中，收到被静音成员的语音时保留本地静音图标，原版同状态画面待对照。

隔离服三浏览器模拟麦克风验证了单独静音、其他人继续收听、换台、双端重连、跨标签更新、拖动取消及音量恢复。两主题共 26 项，另有设备切换、模式、换台与密语 41 项。公网真人设备互听待核实。[旧版复现](../../../artifacts/voice-members-20261214/baseline-light.json) · [深色紧凑树](../../../artifacts/voice-members-20261214/members-dark.json) · [浅色详细树](../../../artifacts/voice-members-20261214/members-light.json) · [语音和密语](../../../artifacts/voice-members-20261214/live-dark.json)

Nginx 日志中，外部 IPv4 和 IPv6 浏览器均已成功读取 `/api/config` 和 Opus 脚本。正式域名的双栈同源握手均为 101，跨源为 403。此前 36 次频道下载请求被静态路由返回 404。已在 2029 增加只接受 32 位一次性票据的 GET 代理，配置备份为 `nginx.conf.before-voice-download-20261214`。隔离 Nginx 使用模拟内容验证整文件、续传及票据重放。正式环境用无效票据核实网关响应。[双栈验证](../../../artifacts/voice-members-20261214/dual-stack.json) · [新增配置](../../../artifacts/voice-members-20261214/download.conf) · [隔离验证](../../../artifacts/voice-members-20261214/test-download.mjs)

## 语音设备切换和恢复

上一批部署版本为 `voice-20261214.5-devices`。上版六个脚本和清单位于发布目录 `before-device-fix`。核验了 1,733 个文件，回读 18 项资源、锁服配置、WebSocket 握手及条款页 Accept 的可点击性。两个主题的模拟设备复测均能恢复双向声音，服务器状态请求均成功。真人设备与原版听感仍待验证。[全量回归](../../../artifacts/voice-devices-20261214/full.log) · [浅色双向语音](../../../artifacts/voice-devices-20261214/devices-light.json) · [部署回读](../../../artifacts/voice-devices-20261214/runtime.json)

仓库指定 MSI 中，`client_ui/main.js` 对丢失的指定设备执行 `CloseAudioDevice` 和 `setSettingsDeviceMissing`，同 ID 恢复后更新对应音频流。网页保留选择并标出缺失设备，恢复时重新采集。默认输入跟随浏览器给出的设备组。输出设备丢失会静音通话和录音回放，麦克风可独立工作。离线页覆盖了打开时缺少设备、复插、重复通知和退出释放。[离线设置验证](../../../artifacts/voice-devices-20261214/profiles-light.json)

浏览器模拟采集时，旧版在按住发言键拔插麦克风后，900 毫秒内自动发出 45 帧。网页采用重新按键才恢复发言的策略，首次切换到新输入时继承已启用的按键通话，有保存记录的设备恢复独立设置。这两条交互仍需原版同状态验证。[原始复现](../../../artifacts/voice-devices-20261214/baseline-light.json)

隔离服的连续插拔测试中，27 毫秒内两次上报硬件变化，加上后续静音切换，触发 TS3 限流 524。松开静音键后本地发送 377 帧，对端接收 0 帧。新版合并短暂的硬件切换，并在退避时收集最新状态。[失败记录](../../../artifacts/voice-devices-20261214/trace-dark.json) · [深色双向语音](../../../artifacts/voice-devices-20261214/devices-dark.json)

经用户授权，`D:\Service\nginx-1.30.4\conf\nginx.conf` 已热加载[公网配置](../../../artifacts/voice-channel-20261214/voice-public.conf)，原配置备份为同目录下 `nginx.conf.before-voice-public-20261214`。`https://primaryuan.top:2029/` 提供正式静态页面、只读 `/api/config` 和同源 `/ws`，网关使用 `127.0.0.1:2028`。双栈 HTTPS 回读及 WSS 握手通过，跨站握手返回 403。初次验收时，外网 IPv6 浏览器加载配置和 Opus 模块成功，IPv4 通过本机回流验证。公网真人语音收发待核实。[Chrome 验收](../../../artifacts/voice-devices-20261214/https-runtime.json)

## 离线麦克风预览与多键发声

该批次版本为 `voice-20261214.4-overlap`。上版四个脚本和清单位于发布目录 `before-audio-preview`。已核验 1,733 个发布文件，回读 15 项资源、锁服配置、WebSocket 握手与首启条款按钮。[全量回归](../../../artifacts/voice-preview-20261214/full.log) · [部署回读](../../../artifacts/voice-preview-20261214/runtime.json)

仓库指定 MSI 的 `client_ui/main.js` 中，音频页 `init` 会在没有采集连接时建立测试连接，启动 `startPowerDbMeter`，离开时停止电平表并调用 `undoTestConnection`。网页在未连接时用独立本地音频实例显示电平与发言状态，支持录音回放和退出释放。已覆盖拒绝授权后重试、迟到授权、切页和连服时只保留一条有效轨道。音量门限与电平条使用同一信号，原生 DSP 与真人设备听感待对照。[深色预览](../../../artifacts/voice-preview-20261214/offline-dark.json) · [浅色连服切换](../../../artifacts/voice-preview-20261214/handover-light.json)

同一个动作和目标的多个按键在最后一键松开后结束。键盘和鼠标按住发言可交叠。多个密语目标同时按住时优先保留先按下的目标，释放该键后转到仍按住的下一个目标，此优先级待原版同状态核对。隔离服验证切换时普通语音包增量为零，结束密语时取消已松开的按键通话尾音。[多键验证](../../../artifacts/voice-preview-20261214/overlap-dark.json) · [发声模式](../../../artifacts/voice-preview-20261214/modes-light.json) · [密语与审批](../../../artifacts/voice-preview-20261214/live-dark.json) · [换台重连](../../../artifacts/voice-preview-20261214/channels-light.json)

## 发声模式与按住静音

该批次版本为 `voice-20261214.3-hold`。上版六个前端文件与清单备份在发布目录 `before-modes-fix`。已回读校验 15 项资源、锁服配置、WebSocket 握手及首启条款按钮。[回归日志](../../../artifacts/voice-modes-20261214/verified.log) · [部署回读](../../../artifacts/voice-modes-20261214/runtime.json)

按原版界面说明复核了持续发送、语音激活、按键通话、按键加语音激活四种模式。旧版只保存 `micMode: "ptt"` 的用户继续按键发声。设置页和频道树同步显示本机发言状态。此前重连刷新设置会误触发松键，按住静音仍在 900 毫秒内发送 45 帧。修复后两个主题均验证断线至松键前发送增量为零，松键后对端恢复解码。验证使用 Chrome 模拟麦克风，真人设备听感待核实。[浅色紧凑](../../../artifacts/voice-modes-20261214/hold-light.json) · [深色详细](../../../artifacts/voice-modes-20261214/hold-dark.json) · [密语和发言审核](../../../artifacts/voice-modes-20261214/voice-light.json) · [换台与重连](../../../artifacts/voice-modes-20261214/channel-dark.json)

## 语音换台与重连

本机 2028 已更新到 `voice-20261214.2-reconnect`，沿用首版目录和启动入口。`before-channel-fix` 保存上版三个脚本及发布清单。正式回读核验 13 个资源、WebSocket 握手和条款按钮。[部署回读](../../../artifacts/voice-channel-20261214/runtime.json) · [回归](../../../artifacts/voice-channel-20261214/final.log)

静音、松开按键及麦克风测试时丢弃待发送的残帧。频道变动时清除旧解码与混音缓存，保留本地成员音量及静音。隔离服确认重连发送 `3` 会进入默认大厅，发送 `/3` 可恢复对应子频道。Chrome 模拟麦克风已验证默认语音激活、双方播放、切换接收人、服务端移动、断线恢复身份和静音、解静音后双向收发。[频道对照](../../../artifacts/voice-channel-20261214/path-check.json) · [深色重连](../../../artifacts/voice-channel-20261214/reconnect-dark.json) · [浅色按键与密语](../../../artifacts/voice-channel-20261214/reconnect-light.json)

`D:\Service\nginx-1.30.4` 的现行配置和项目内[候选片段](../../../artifacts/voice-channel-20261214/ts-voice.conf)的独立语法检查均通过。当前公网配置见[语音设备切换和恢复](#语音设备切换和恢复)。

## 语音首版与访客首启

2026 年 12 月 14 日，首版优先交付访客语音。独立启动入口为 `D:\Service\ts-voice\START-VOICE.cmd`。文件位于 `D:\Service\ts-voice\releases\voice-20261214.1`，首启补丁后版本为 `voice-20261214.1-entry1`，原始首启脚本与清单位于同目录 `before-entry-fix`。密语列表另存于 `D:\Service\ts-voice\data\whisper-lists`。本机手动启动，其他设备需要 HTTPS 入口。

| 范围 | 验收结果 |
|---|---|
| 正式入口 | 已核对部署清单与独立候选共 1,733 个文件，浏览器回读 12 个关键资源，锁服、WebSocket 握手、麦克风 API 和 Accept 按钮可操作性通过。[部署回读](../../../artifacts/voice-menus-20261214/runtime.json) · [首屏](../../../artifacts/voice-menus-20261214/deployed.png) · [条款末尾](../../../artifacts/voice-menus-20261214/deployed-accept.png) |
| 整体路径 | 三个全新 Chrome 上下文从条款页按 End、点击 Accept、选择主题、输入昵称到连接隔离服，完成双向语音、密语、换台、发言审核与断开。临时测试频道已删除。[深色完整流程](../../../artifacts/voice-menus-20261214/guest-dark.json) |
| 首启 | 旧版按滚动条剩余距离判断，正文已显示完整而末尾还剩 4 px 空白时仍禁用。改为校验条款加载成功且正文末尾可见。锁服首次同意后直接选主题、输入昵称。六种窗口与缩放组合通过点击和重载。[旧版](../../../artifacts/voice-menus-20261214/terms-before.json) · [修复版](../../../artifacts/voice-menus-20261214/terms-after.json) |
| 语音 | 隔离 TS3 三端联测，Chrome 模拟麦克风采集，双向 PTT、Opus 编解码、输出非零、松开停止、输入输出静音与恢复、双击换台和返回通过。限流下曾出现 524，放慢审核间隔后通过。[浅色候选](../../../artifacts/voice-menus-20261214/candidate2-light.json) · [脚本](../../../artifacts/voice-menus-20261214/live.mjs) |
| 底栏和密语 | 接入密语历史、离线标记与清空、发言队列、批准与拒绝、录音快控及展开。回复按最近在线发送人定向，快速密语跟随当前选择，指定列表按绑定 ID 解析。实测了回复、先松修饰键、快速密语切换和松开。指定列表多目标、物理设备听感、账号及屏幕共享仍待验证。 |
| 构建 | 用 [打包脚本](../../../scripts/stage-voice-release.mjs) 生成独立运行目录。连接状态定时测试注入固定时钟，避免实际调度造成一毫秒偏差。1,767 项自动回归通过，零跳过。[回归](../../../artifacts/voice-menus-20261214/terms-final.log) · [类型检查](../../../artifacts/voice-menus-20261214/release-types.log) |

## 书签关联与频道底栏

2026 年 12 月 14 日，按指定 MSI 的 `main.js` 中 `server-status-bar`、最近事件、连接信息组件以及 `main.css` 对照。基准为[原版浅色窗口](../../../artifacts/desktop-20261214/native-ready.png)，网页为 1280×800、DPR 1、简体中文，另测深色和 1024×600。原版为已登录管理员，网页为临时访客。

| 入口 | 本次行为和证据 |
|---|---|
| 侧栏和标题 | 恢复与关闭按钮左边缘为 x=191、228，图形可见范围分别为 x=200–212、235–242。书签、联系人和群聊可折叠，验证了拖放、长名称、右键、键盘、搜索收藏和跨标签删除。标题可打开服务器详情、右键隐藏、切到当前频道聊天，滑出详情后草稿仍在。小窗口侧栏水平溢出 0。发现入口在本批使用空响应。[浅色](../../../artifacts/sidebar-20261214/keyboard-light.json) · [深色](../../../artifacts/sidebar-20261214/keyboard-dark.json) · [操作脚本](../../../artifacts/sidebar-20261214/browser.mjs) |
| 服务器身份 | 访客连接时 `initserver` 可能省略唯一标识。[网关](../../../server/src/welcome.ts)优先采用服务器显式字段，缺失时从该连接握手中的服务器公钥取得 UID，部分刷新保留已有值。对照隔离服只读查询核实 UID，`localhost` 与 `127.0.0.1` 命中同一服务器书签。旧地址频道收藏合并到 UID。删除书签后对应恢复项解除，重复项受保护。[保存菜单](../../../artifacts/sidebar-20261214/keyboard-light-saved.png) · [迁移截图](../../../artifacts/sidebar-20261214/keyboard-dark-migrated.png) |
| 事件与中文 | [最近事件](../../../public/js/recent-server-events.js)展示成员进出、移动、改名、踢出、封禁与服务器消息，支持展开、始终扩展、重复点击和 Esc。实服验证中文进出、通知“全部忽略”和单行 18 像素欢迎词。向页面注入 502 条本地事件时仅保留最后 500 条，收起清空。缺少 Popover 接口时直接进入完整事件页。[中文进出服](../../../artifacts/sidebar-20261214/resized-light-recent.png) · [完整事件页](../../../artifacts/sidebar-20261214/keyboard-dark-log.png) |
| 连接与录音 | 连接质量窗口在分栏改变 30 像素时跟随按钮。模拟读数失败后 Tab 定位重试，回车恢复图表，Esc 返回触发按钮。后台轮询 2 秒边界、慢回包、连续失败和切换目标由[专项测试](../../../scripts/connection-status-error-state.node-test.mjs)覆盖。连续 Shift 加左右方向键可在 370 与 220 像素间往返，空间不足时创建频道收成图标。录音指示每两秒明暗变化一次，暂停后停止闪动，另一身份仍看到录音标记。[连接质量](../../../artifacts/sidebar-20261214/keyboard-light-quality.png) · [窄栏](../../../artifacts/sidebar-20261214/resized-light-compact.png) · [暂停](../../../artifacts/sidebar-20261214/resized-dark-paused.png) |

双身份使用同一隔离服的两个回环地址、Chrome 模拟麦克风。首次连续测试中上一轮进程提前退出，临时身份延迟超时，下一轮初始人数为 2。脚本现等待服务器确认空场再开始和退出。重测两种主题均为 1 → 2 → 1，退出后为 0，录音标志为 false → true → false。[双身份脚本](../../../artifacts/sidebar-20261214/multiple.mjs) · [浅色结果](../../../artifacts/sidebar-20261214/resized-light.json) · [深色结果](../../../artifacts/sidebar-20261214/resized-dark.json)

现有事件按钮复用 `mode_events` 图标。220 像素录音画面中服务器标题文字空间不足。原版同宽对照、密语历史与发言申请队列的条件入口、双端连接读数及真实声音仍待验收。全量构建和 1,762 项测试通过，跳过 0 项。[全量日志](../../../artifacts/sidebar-20261214/full-keyboard.log) · [类型检查](../../../artifacts/sidebar-20261214/typecheck-footer.log)

## 主窗口与多连接

2026 年 12 月 14 日，对照 `msi-source-e6756ac3` 运行的 Windows 客户端和默认浏览器模式。两端使用隔离服 `127.0.0.1:19985`、简体中文、浅色、1280×800、DPR 1。原版加载已有登录身份并具有管理权限，网页使用临时访客。另验网页深色。登录状态、权限、主题和同时在服的成员影响整页差别，FP 口径维持 0/6。

| 核验范围 | 实测与限制 |
|---|---|
| 服务器横幅 | 实际客户端只接收 HTTPS 与 `ts3image:`。隔离服提供 HTTP 图像，网页改用默认卡片，高度从 402 变为 87 像素。欢迎词起点 y=230，配额起点 y=310。旧记录中的 80 像素和 0.3 透明度来自基础 CSS，运行主题另有覆盖。[原版](../../../artifacts/desktop-20261214/native-ready.png) · [修正前](../../../artifacts/desktop-20261214/before-connected.png) · [修正后](../../../artifacts/desktop-20261214/verified-light-connected.png) |
| 图片传输 | `ts3image:` 复用频道文件解析。专项覆盖解析、重复渲染、过期回执、取消下载、加载失败及切换尺寸。隔离服没有配置可用的 TS 文件横幅，真实文件传输仍待验证。[单测](../../../scripts/server-host-banner.node-test.mjs) |
| 侧栏 | 单在线服仅有关闭按钮。历史行单击和独立恢复按钮均可连接，删除记录不会发起连接。绑定书签时按地址、身份和书签编号恢复。双身份通过两个回环地址连接同一隔离服，每行独立显示麦克风和扬声器。此前网页的 x=188、220 已由[新测量](#书签关联与频道底栏)更新。[浅色记录](../../../artifacts/desktop-20261214/verified-light.json) · [深色记录](../../../artifacts/desktop-20261214/verified-dark.json) |
| 录音与人数 | 模拟音频通过浏览器录音台启动、暂停、切服、点后台录音按钮、继续和停止。另一端暂停期仍见 REC，客户端发出的 `client_is_recording` 序列为 false → true → false。第二访客进入和离开后，详情人数和频道树同步。真实设备听感、两台独立服务器和异常断线视觉仍需核验。[暂停截图](../../../artifacts/desktop-20261214/verified-dark-paused.png) · [实测脚本](../../../artifacts/desktop-20261214/browser.mjs) |

`npm test` 构建及 1,750 项通过，跳过 0 项。`npm run typecheck` 和 `git diff --check` 通过。退出时原版隔离连接状态为 0，其余历史行挂起。临时客户端、39729 调试口和 2055 候选已关闭。[全量日志](../../../artifacts/desktop-20261214/full-final.log) · [类型检查](../../../artifacts/desktop-20261214/typecheck.log)

## 从哪里接手

| 要查的内容 | 入口 | 本次核实 |
|---|---|---|
| 网页与连接 | [HTML](../../../public/index.html) · [主程序](../../../public/js/main.js) · [首启](../../../public/js/entry-parity.js) | 静态页面和 ES 模块。[多服务器会话](../../../public/js/server-sessions.js)支持同页多连接，侧栏分别展示前台选择和输入输出状态。 |
| 目录与设置 | [侧栏](../../../public/js/directory.js) · [设置](../../../public/js/settings.js) · [账户](../../../public/js/account-settings.js) | 服务器历史、频道收藏、身份、设置及中英文切换已有入口。服务器书签支持文件夹、身份及密码。访客可从底栏、联系人和群聊进入聊天设置。侧栏支持快速连接、频道邀请和分组搜索。 |
| 工作区 | [菜单与拖放](../../../public/js/workspace-actions.js) · [详情](../../../public/js/ts-details.js) · [聊天](../../../public/js/chat-sessions.js) · [传输](../../../public/js/file-transfers.js) | 已有频道、成员、权限、聊天、上传下载等实现，历史实测按[逐项记录](review.md)查阅。 |
| 声音与媒体 | [音频](../../../public/js/audio.js) · [密语](../../../public/js/whisper-lists.js) · [录音](../../../public/js/recording-workspace.js) · [视频设置](../../../public/js/video-settings.js) | 已有 Opus、PTT、密语及本地录音。通话、摄像头与屏幕分享需要核实真实媒体链路。 |
| 网关 | [HTTP 与 WebSocket](../../../server/src/index.ts) · [会话](../../../server/src/session.ts) · [消息类型](../../../server/src/protocol.ts) | 每条 WebSocket 创建独立 Session。网页会话与网关 Session 一一对应。 |
| 复刻台账 | [任务 F01–F09](tasks.md) · [进度矩阵](parity-progress.json) · [历史交接](HANDOFF-20261212.md) · [历史日志](progress-log.md) | 交接第 0 节已补到 0.102。第 1 至 10 节保留较早快照。当前数量见下文。 |

## 12 月 14 日实施与验收

| 路径 | 已验证的行为 | 尚待核对 |
|---|---|---|
| [服务器书签](../../../public/js/directory-bookmark-list.js) · [数据层](../../../public/js/directory-server-bookmarks.js) | 支持旧数据、文件夹、搜索、新增、逐字段保存、重命名、复制、拖动排序、移入移出、递归删除。跨标签新增时保留在编输入。 | 书签与账号同步、分享和在线状态发布需要 myTS 服务。 |
| [本机密码](../../../public/js/bookmark-credentials.js) | 浏览器 IndexedDB 保存不可导出密钥和 AES-GCM 密文。按书签标识及完整地址绑定，频道密码另绑定频道名。副本重新加密，递归删除后读回为空。持久化不可用时回退到页内存，显示提示。 | 在隔离服验证了两种密码的连接帧，服务器强制验密、密码变更与拒绝需要单独验证。 |
| [连接与身份](../../../public/js/main.js) | 绑定第二身份后手动连接、启动静音恢复均通过。另一标签页选第三身份，原页丢失 WebSocket 后以第二身份重连，全局选项仍为第三身份。手动选服、已连同址复用及锁服拒绝已测。 | 多书签恢复与多连接验证见下文。原版登录身份同步待核实。 |
| [社区发现](../../../public/js/server-discovery.js) · [查询网关](../../../server/src/server-discovery.ts) | 独立候选实测官方目录前后翻页、搜索、收藏、临时 502 后重试。此次四页返回 30、30、30、1 条，共 91 个不同 ID。搜索 teamspeak 命中 7 条。 | 数量随上游变化。联网验收只查询公开目录，语音连接目标为本机隔离服。 |
| [访客聊天设置](../../../public/js/chat-setup.js) | 联系人、群聊两个入口，书签选服、公共 Homebase 查询、社区发现、myTS 限制和账户设置、Esc 返回均实测。公共查询按成员数降序取前 50 项，筛选能创建 Homebase 的条目，本次返回 0 项。 | 当前选择服务器进入语音连接。官方 Homebase 激活、联系人、群聊传输和同步仍缺接入。 |

书签批次构建加离线测试 1,680 项通过，失败、跳过、取消和待办均为零。服务端与移动端类型检查通过。Git 已跟踪差异和本批新增源码行尾检查通过。[全量日志](../../../artifacts/bookmarks-20261214/full-verified.log) · [类型检查](../../../artifacts/bookmarks-20261214/typecheck-verified.log)

浏览器使用独立候选网关 2055 和 2056、隔离 TS3 端口 19985。英文深色与简中浅色均通过，页面错误数组为空。已收回本轮候选和原版对照窗口，2027 与 2044 的既有网关仍按原进程运行。两端静态文件可随工作树更新，新增的查询路由只在新构建候选上验收。[浏览器结果](../../../artifacts/bookmarks-20261214/browser.json) · [脚本](../../../artifacts/bookmarks-20261214/browser.mjs) · [中文浅色](../../../artifacts/bookmarks-20261214/editor-light.png) · [英文深色](../../../artifacts/bookmarks-20261214/editor-dark.png) · [聊天设置](../../../artifacts/bookmarks-20261214/setup-light.png)

指定原版窗口 1227×649、DPR 1，隐藏窗口读取的书签菜单布局为 172×122，四行各高 30，网页同尺寸。编辑输入框高 26，卡片内边距 8×20。原版已登录聊天，网页以访客连接，窗口和账户状态不同，仍需同状态原始截图和像素差分。[原版布局测量](../../../artifacts/bookmarks-20261214/native-layout.json) · [网页菜单](../../../artifacts/bookmarks-20261214/menu-light.png)

## 12 月 14 日多服务器与语音

| 功能 | 已验证的行为 | 证据 |
|---|---|---|
| [多连接](../../../public/js/server-sessions.js) | 同一页首个连接使用主文档，其他连接各用一个同源子文档。每条连接独立持有 WebSocket、成员与频道数据、聊天草稿、编解码器和重连状态。切换保留连接，同址可用不同身份同时在线。关闭首条后第二条仍可操作。 | [双连接](../../../artifacts/multiserver-20261214/browser.json) · [同址双身份](../../../artifacts/multiserver-20261214/same-address.json) · [英文深色](../../../artifacts/multiserver-20261214/second.png) |
| [打开与恢复](../../../public/js/restore-bookmarks.js) | 兼容旧版单条存储。刷新按顺序恢复仍在书签树中、地址匹配且启用自动连接的书签，复原前台选择。单路意外断线后以本路身份和密码重连。关闭最后一条清空恢复列表。 | [浏览器脚本](../../../artifacts/multiserver-20261214/browser.mjs) · [恢复规则](../../../scripts/restore-bookmarks.node-test.mjs) |
| [服务器右键菜单](../../../public/js/workspace-actions.js) | 在前台操作后台连接。菜单按所点服务器读取权限、启用麦克风、切换离开状态、设置输入输出静音、查看详情、增改书签和断开。禁用 IndexedDB 后跨文档共用内存凭据，浏览器普通存储未检出测试密码。 | [回执与操作](../../../artifacts/multiserver-20261214/menu.json) · [中文浅色](../../../artifacts/multiserver-20261214/menu-light.png) |
| [音频路由](../../../public/js/audio.js) | 每页同时只有一个采集目标。默认前台切换保留原目标，允许开启自动跟随，关闭采集连接默认回到上一目标。前台设置 PTT 和按键可控制后台采集。全局静音与 PTT 同时保存，刷新后按键仍为零发包，解除静音后按住才发包。切换作废上一目标的编码帧，停采时关闭迟到的音轨。 | [发言与静音](../../../artifacts/multiserver-20261214/toolbar.json) · [音轨竞态](../../../scripts/audio-routing.node-test.mjs) |
| [工具栏](../../../public/js/session-toolbar-menu.js) | 普通单击作用于全部连接，Alt 作用于当前目标，Shift 作用于其余连接。音频以采集目标为准，离开状态以选中服务器为准。扬声器菜单在多服在线时启用。离开消息限定 80 字符，记住上次内容和范围，单服与双服更新均收到成功回执。 | [浏览器结果](../../../artifacts/multiserver-20261214/popups.json) · [扬声器](../../../artifacts/multiserver-20261214/outputs-light.png) · [在线状态](../../../artifacts/multiserver-20261214/presence-light.png) · [编辑消息](../../../artifacts/multiserver-20261214/message-light.png) |

指定客户端前端源码的模块 `17974` 负责分派作用范围，工具栏与离开消息菜单见本机排版副本 `main.pretty.js` 第 46625–46855 行。网页使用原项目的 TS3 网关和浏览器音频接口。官方账户、跨设备同步、通话、摄像头和屏幕共享仍待接入或核验。

本批在 127.0.0.1:2055 启动独立候选，通过 127.0.0.1 与 localhost 两个别名或完全相同的地址，以两套身份连入同一台隔离 TS3 服务器 19985。Chrome 使用模拟麦克风，验证了双向 Opus 包、运行中的音频上下文、切换和断线恢复。两台独立服务器、真实设备听感、后台密语、系统全局热键、跨标签采集互斥和同态整页像素仍需验证。

构建和离线测试 1,705 项通过，失败、跳过、取消和待办均为零。服务端和移动端类型检查通过。[全量日志](../../../artifacts/multiserver-20261214/full-toolbar.log) · [类型检查](../../../artifacts/multiserver-20261214/typecheck-toolbar.log)

## 12 月 14 日侧栏、搜索与邀请

原版排版副本 `main.pretty.js` 第 47882–47915 行将底栏状态绑定到聊天账户。搜索提供者、选中和键盘操作见第 14902、14984–15058、46330、46590、47213 行，同址书签选择见第 33743 行。网页侧栏采用当前连接和本地数据，原版登录态相关路径仍待验收。

| 入口 | 本次实现与验证 | 证据 |
|---|---|---|
| [访客侧栏](../../../public/js/directory.js) | 底栏显示“设置聊天”和设置齿轮。当前频道收藏移入书签工具栏。1440×900 下搜索框 250×26，底栏高 55，齿轮点击区域宽 42。中英文“创建频道”图标和文字都在按钮内。1000×550 切换侧栏标记后滚动 216 像素并保持位置。 | [浅色中文](../../../artifacts/sidebar-20261214/light-main.png) · [小窗口](../../../artifacts/sidebar-20261214/light-scrolled.png) · [锁服与输入法](../../../artifacts/sidebar-20261214/locked.json) |
| [搜索与连接](../../../public/js/directory-search.js) | F3、Ctrl+F 聚焦，方向键循环，回车选择，Esc 和失焦收起。搜索可进设置、切换服务器、定位成员和频道、匹配历史与嵌套书签、打开本地聊天记录。重复输入相同词仍保留结果。 | [键盘和鼠标](../../../artifacts/sidebar-20261214/sidebar.json) · [搜索画面](../../../artifacts/sidebar-20261214/invite-search.png) |
| [公开目录](../../../server/src/server-discovery.ts) | 地址未锁定且本地无匹配时，普通关键词延迟 300 毫秒查询。实测 teamspeak 返回 3 条，成员数依次为 1192、1、1，IP 查询返回 HTTP 400。浏览器用模拟响应核对慢请求和新查询乱序、地址和链接不外发。 | [实际目录](../../../artifacts/sidebar-20261214/quick.json) · [浏览器脚本](../../../artifacts/sidebar-20261214/browser.mjs) |
| [连接链接](../../../public/js/directory-connection-link.js) · [会话分派](../../../public/js/server-sessions.js) | 识别 ts3server、tsserver、teamspeak 和本站频道邀请。同址可继承书签的身份、昵称和默认频道。复用连接按频道 ID 或路径转入，新连接等待频道树后按 ID 加入。检查两份页面的地址、DOM、localStorage 和 sessionStorage，均未检出测试密码。 | [书签继承](../../../artifacts/sidebar-20261214/inherit.json) · [频道切换](../../../artifacts/sidebar-20261214/invite.json) · [服务器回执](../../../artifacts/sidebar-20261214/invite.log) |

隔离服连续快速切换返回 524，错误信息包含 flood。[首次拒绝记录](../../../artifacts/sidebar-20261214/cause-invite.log)保留了服务器错误码。验收脚本按实际起始频道选目标，每次成功后间隔 10.5 秒，复用一条连接切换四次，再换身份建立第二条连接。等待回执期间只保留最近一份邀请的行为由[会话测试](../../../scripts/server-sessions.node-test.mjs)覆盖。

Chrome 普通页面使用本机 2055 候选和 19985 隔离服，配置 nativeIcons 为关闭。小窗口滚动用例手动开启 data-native-sidebar 标记。原版登录聊天、官方短链接、跨设备同步和同状态整页像素比对仍待核实。2027 与 2044 读取了工作树的新页面和模块，新增网关逻辑在独立候选上验证。

该阶段构建及离线测试 1,724 项通过，失败、跳过、取消和待办均为零。服务端与移动端类型检查通过。[完整日志](../../../artifacts/sidebar-20261214/full-final.log) · [类型检查](../../../artifacts/sidebar-20261214/typecheck-verified.log)

## 12 月 14 日频道树与换台

本轮按原版 TeamSpeak 6 的频道树源码和行为做了整理，重点覆盖折叠频道预览、成员排序、成员移动、录音焦点、滚动锚点、横幅延迟和换台请求时序。原版对照范围包括频道树生成、成员行渲染、头像颜色与首字母、滚动空闲判定及横幅加载逻辑。网页实现集中在 [主界面](../../../public/js/main.js)、[频道树表现层](../../../public/js/tree-channel-presentation.js)、[成员外观](../../../public/js/tree-member-appearance.js) 和 [频道树样式](../../../public/css/teamspeak.css)。

| 项目 | 结果 | 证据 |
|---|---|---|
| 折叠频道预览 | 直属成员头像按频道排序，最多显示前 5 个，剩余成员显示上限为 99 的数量标记。图片失败回退到原版颜色和首字母。 | [双主题频道树回放](../../../artifacts/tree-20261214/tree.json) |
| 增量成员状态 | 成员进入、离开、移动、改名、提权、录音状态和频道满员状态均支持局部更新。成员移动消息携带完整对象时立即更新缓存，迟到的旧身份消息不会迁移新成员。 | [最终源码测试](../../../artifacts/tree-20261214/full-after-move.log) · [类型检查](../../../artifacts/tree-20261214/type-after-move.log) |
| 滚动和焦点 | 重建、折叠、插入、删除及自动居中后保持锚点。录音焦点在节点重建和增量刷新后恢复，成员消失时回到成员列表。 | [频道树回放](../../../artifacts/tree-20261214/tree.json) |
| 请求时序 | 单击使用已绘制快照，双击只执行换台。频道详情在单击确认后请求，双击不发频道详情读取。 | [双访客实测截图](../../../artifacts/tree-20261214/dual-joined.png) · [换台日志](../../../artifacts/tree-20261214/subscriptions.log) |
| 真实服务器边界 | 两个独立访客的连续换台和单击详情实测成功。更密集的第三次快速换台收到 TeamSpeak 524 限流，保留为服务器反洪泛边界。 | [验收汇总](../../../artifacts/tree-20261214/dual-verified.json) · [限流日志](../../../artifacts/tree-20261214/dual-524.log) · [命令频率](../../../artifacts/tree-20261214/frequency.log) |

频道树批次 npm test 通过 1,728 项，失败、跳过、取消和待办均为零。npm run typecheck 同时通过服务端和移动端配置。[完整回归日志](../../../artifacts/tree-20261214/full-after-move.log) · [类型检查日志](../../../artifacts/tree-20261214/type-after-move.log)

这次整理没有重启 2027、2044 或生产 TS3 网关。2055 只用于候选验收，测试脚本结束后已释放。

## 12 月 14 日本地录音与服务器同步

原版对照覆盖每个服务器连接的 recording 实例、录音工具栏、状态点、音量提示、文件大小换算和 clientupdate。网页保留每条连接独立的录音会话。切换面板或切换到另一台服务器时继续录制，连接断开时停止采集并保存文件。

| 场景 | 实测结果 | 证据 |
|---|---|---|
| 三名访客 | 开始、暂停、继续时，旁观者都看到 REC。停止后标记消失。中途入服者也能看见正在录音的成员。录音者首次连接、开始、停止、再次开始、断线重连共五次上报 false → true → false → true → false，逐次收到网关回执。 | [三端结果](../../../artifacts/recording-live-2060/result.json) · [浅色中文](../../../artifacts/recording-live-2060/light.png) · [深色英文](../../../artifacts/recording-live-2060/paused.png) |
| 断线与保存 | 修复重连后录音台继续计时。正常停止产生三条音轨，再次录音并中途加入一人后断线产生四条音轨。逐一检查 RIFF、WAVE、数据长度及非零采样。 | [修复前](../../../artifacts/recording-live-2060/before-reconnect.json) · [浏览器回归](../../../scripts/recording.live.browser.mjs) |
| 异步操作 | 取消目录、旧目录选择迟到、慢盘停止、同秒重录和频道切换尾帧均在浏览器受控测试中覆盖。文件保存期间阻止重复启动，重名时分配带序号的独立目录。离开频道后迟到的成员音频不会重新激活原音轨。 | [录音逻辑](../../../public/js/recording-workspace.js) · [同步字段](../../../public/js/audio-client-state.js) |
| 窄栏 | 295 像素宽时隐藏停止标签和状态点，控制区位于标题下方。510 像素宽时两者可见。提示图标固定 16 像素，暂停状态点为橙色。原版历史 854×522、DPR 1.25 记录中，暂停控制区纵坐标为 163。网页本次 854×800 实测为 163。 | [原版历史量测](../../../artifacts/ts6-native-recording-live.json) · [网页窄栏](../../../artifacts/recording-live-2060/narrow.png) · [修复前截图](../../../artifacts/recording-live-2060/before-paused.png) |
| 详情刷新 | 真实 serverInfo 回包不会关掉当前录音台。手动点击服务器标题会打开详情，正在进行的录音继续。 | [修复前调用栈](../../../artifacts/recording-live-2060/before-server-refresh.json) · [双连接脚本](../../../artifacts/recording-live-2060/child.mjs) |
| 后台连接 | 同一页以两个身份连接隔离服。主连接持有麦克风，第二连接录音并退到后台。主动关闭第二连接时，延迟 650 毫秒再关闭文件。主混音和远端成员音轨有数据，采集轨为 44 字节空 WAV。模拟一条写入失败，前台显示带服务器名的失败提示。 | [修复前三个空文件](../../../artifacts/recording-live-2060/before-child.json) · [修复后](../../../artifacts/recording-live-2060/child.json) · [模拟写入失败](../../../artifacts/recording-live-2060/child-failure.json) |

运行 `npm test` 完成构建后，按顺序执行 `node scripts/recording.live.browser.mjs`、`node artifacts/recording-live-2060/child.mjs` 和 `node artifacts/recording-live-2060/child.mjs --write-failure`。各次测试启动本地 2060 网关，锁定 127.0.0.1:19985 隔离服，使用独立 Chrome 上下文、模拟麦克风和浏览器私有文件系统。隔离服默认频道应为空。日志中的访客权限错误 2568 来自频道权限和服务器详情查询。[完整回归 1,731 项](../../../artifacts/recording-live-2060/test.log) · [服务端及移动端类型检查](../../../artifacts/recording-live-2060/typecheck.log)

原版 CDP 39728 离线。本次原版依据为本机已提取的界面代码、语言包及历史量测。同状态实时对照、两台独立服务器与真实麦克风验证仍待完成。2027 和 2044 正在使用此前的服务端进程。


## 12 月 14 日接续实施

| 范围 | 已完成与实测 | 证据 |
|---|---|---|
| 服务器信息详情 | 修复共享详情宿主缺少 TS6 服务器信息样式的问题。主题变量、按钮和 SVG 尺寸、事件视图、设置 footer、默认横幅和全宽卡片均按挂载层级补齐。深色和浅色主题的桌面详情与活动侧滑均实测，服务器链接图标为 44×22、配额箭头为 22×22，事件设置菜单能打开，滚动与关闭返回通过。 | [server-information.css](../../../public/css/server-information.css) · [server-host-banner.node-test.mjs](../../../scripts/server-host-banner.node-test.mjs) · [server-details-2062](../../../artifacts/server-details-2062/result.json) |
| 频道编辑与多选 | 频道标题栏和右键菜单都能打开频道编辑器。隔离回放覆盖取消、展开高级选项、标题与按钮不重叠、频道删除和过期删除失败回执。两名成员的戳一下、文本消息、踢出频道和踢出服务器均按原版上限显示，回放确认跳过自身后只发给另一名成员。 | [workspace-actions.js](../../../public/js/workspace-actions.js) · [ts-details.js](../../../public/js/ts-details.js) · [workspace-replay-2061](../../../artifacts/workspace-replay-2061/result.json) |
| 通知消息 | 戳一下通知补齐时间、头像、可折叠回复、原版消息前缀及安全 Markdown。实服测试覆盖加粗、HTTPS 链接、无效 javascript 链接、HTML 字面量、表情短码和链接点击，未触发误回复。表情目录首次 503 后可重试，迟到目录不会覆盖新文本节点。 | [main.js](../../../public/js/main.js) · [chat-tools.js](../../../public/js/chat-tools.js) · [member-messages-2061](../../../artifacts/member-messages-2061/result.json) · [chat-emoji-2061](../../../artifacts/chat-emoji-2061/result.json) |
| 头像 | 隔离访客真实上传和删除通过。服务器返回上限 200,000 字节，取消删除不发送请求，确认删除收到删除回执，菜单和预览同步移除。 | [account-avatar.node-test.mjs](../../../scripts/account-avatar.node-test.mjs) · [member-menu-2062](../../../artifacts/member-menu-2062/result.json) |

此次接续全量回归共 1,734 项通过，类型检查通过，git diff --check 通过。为补齐错误捕获和菜单几何检查新增的证据均位于对应 artifacts/ 目录。当前工作树原有未提交内容仍保留，未执行提交、重置、清理或生产服务重启。服务器详情空横幅修复后实测宽度 253、最小高度 80、透明度 0.3，链接和配额尺寸符合原版提取值。

仍有两项边界。原版 CDP 127.0.0.1:39728 当前离线，因此本批使用已提取的 TS6 CSS/JS 和历史量测做原版依据。真实语音听感、摄像头、屏幕分享、官方账户同步和生产服状态仍未完成同状态验收。2027 与 2044 运行中的服务端未重启。

## 整理时的校验

- [指定 MSI](../../../teamspeak-client.msi) 与提取的 `html/client_ui/main.js` SHA-256 均匹配固定基准。只读运行清单生成器，组件表与接口表哈希均和进度矩阵一致。[复算输出](../../../artifacts/status-20261214/inventory.json)
- [组件表](ts6-web-components.csv) 有 814 条来源记录，归并为 413 个组件，其中 331 个进入可评估集合，13 个具备现有规则的三类证据。[原生接口表](ts6-web-native-api.csv) 有 338 项，其中 308 项可评估。进度矩阵中的 46.56% 是五维源码映射估算。
- [测试入口](../../../package.json) 现在按三个目录匹配 32 个编译后的服务端测试文件和 117 个前端及工具测试文件，补入此前漏列的 [12 条统计规则测试](../../../scripts/lib/ts6-parity-status.node-test.mjs)。Node v24.19.0 下运行 `npm test` 完成构建，1,651 项通过，失败、跳过、取消和待办均为零。[完整日志](../../../artifacts/status-20261214/npm-test.log)
- `npm run typecheck` 覆盖服务端和移动端两套 TypeScript 配置。[检查日志](../../../artifacts/status-20261214/typecheck.log)

## 历史画面的实际覆盖

按原版和网页两张 PNG 的 SHA-256 成对去重，14 份视觉记录来自 5 组历史裁图。浅色 13 条，深色 1 条。同一张成员行裁图支撑了多个组件。以下为本次用仓库 PNG 解码器重算的 RGB 一致率。[测量明细](../../../artifacts/status-20261214/visual-audit.json)

| 裁图 | 记录数 | 任一 RGB 通道有差异的像素 | RGB 完全一致 | 每通道允许偏差 2 |
|---|---:|---:|---:|---:|
| 浅色频道行 | 3 | 11,635 / 180,000 | 93.536% | 99.908% |
| 浅色成员行 | 5 | 18,773 / 180,000 | 89.571% | 99.912% |
| 浅色频道树 | 4 | 71,110 / 360,000 | 80.247% | 99.485% |
| 浅色服务器标题区域 | 1 | 70,879 / 360,000 | 80.311% | 99.478% |
| 深色成员行 | 1 | 32,212 / 180,000 | 82.104% | 99.406% |

历史组件规则使用右列的 99% 门槛，FP-2 要求同状态静态区域 RGB 零差异。五组都存在差异。部分采集依赖原版 CEF 字形、头像和底栏图层，普通浏览器独立运行的效果需要单独核验。

## 2026 年 12 月 14 日首启与邀请回归

指定 MSI 的登录校验、主题选择、完成页及条款逻辑分别见提取版 main.analysis.js 第 17553–17566、49893–49957、59733–59817 行。网页采用同源内置 v8 条款，按浏览器语言选择文件。现有中英文文件内容相同，正文均为英文。界面文案分别支持中文和英文。登录与创建账户目前会显示访客入口，官方账户认证与同步仍待接入。[首启代码](../../../public/js/entry-parity.js) · [浏览器回归](../../../scripts/first-launch.browser.mjs)

- 首次通过频道邀请进入时加载条款。2027 保持网关锁定地址，2044 能使用邀请地址。两端均验证了请求挂起 15 秒、404、空正文、截断、重试、拒绝后快速返回、滚到底后再滚回和版本写入。强制更新时重试仍隐藏拒绝入口。[2027](../../../artifacts/entry-recovery-20261214/first-launch.json) · [2044](../../../artifacts/entry-recovery-20261214/optional-2044/first-launch.json) · [历史 13 项断言](../../../artifacts/entry-recovery-20261214/terms-interaction.json)
- 邮箱回车聚焦密码，校验域名与密码长度，显示密码时切换图标，进入访客设置时清空密码。点击和键盘选择主题后，按“继续”才生效。完成并刷新后页面与两处偏好均为浅色。320 × 568、360 × 740、720 × 320 和 1280 × 800 验证了按钮命中、说明卡片避让、主题选择及返回。两端均无页面异常。[窄屏](../../../artifacts/entry-recovery-20261214/theme-320x568.png) · [横屏](../../../artifacts/entry-recovery-20261214/theme-720x320.png) · [完成页](../../../artifacts/entry-recovery-20261214/verified/ts6-web-entry-finish-1280x800-parity.png)

以历史原版英文 PNG 为基准，1280 × 800、DPR 1，逐像素比较完整 RGB 图像，包括窗口按钮。下表的高色差表示至少一个通道绝对差大于 16。原版 39728 和独立网页候选 2055 在本次核对时均离线，FP-2 的实时同状态对照待完成。[对比脚本](../../../artifacts/entry-recovery-20261214/compare.cjs) · [改动前](../../../artifacts/entry-recovery-20261214/before/comparison.json) · [改动后](../../../artifacts/entry-recovery-20261214/verified/comparison.json)

| 页面 | 差异像素数 | 高色差像素数 | 画面与差分 |
|---|---:|---:|---|
| 登录 | 25,376 → 4,373 | 13,720 → 578 | [原版](../../../artifacts/ts6-native-login-1280x800.png) · [网页](../../../artifacts/entry-recovery-20261214/verified/ts6-web-entry-account-1280x800-parity.png) · [差分](../../../artifacts/entry-recovery-20261214/verified/account-diff.png) |
| 主题选择 | 97,524 → 18,407 | 30,945 → 1,957 | [原版](../../../artifacts/ts6-native-first-launch-theme-1280x800.png) · [网页](../../../artifacts/entry-recovery-20261214/verified/ts6-web-entry-theme-1280x800-parity.png) · [差分](../../../artifacts/entry-recovery-20261214/verified/theme-diff.png) |

两端静态文件均与本地源码一致。首启专项到访客连接表单为止，TS3 双访客通信见下节。全量 1,736 项通过，失败、取消、跳过、待办均为零。[静态文件和进程](../../../artifacts/entry-recovery-20261214/runtime.json) · [测试](../../../artifacts/entry-recovery-20261214/test.log) · [类型](../../../artifacts/entry-recovery-20261214/typecheck.log) · [构建](../../../artifacts/entry-recovery-20261214/build.log) · [差异](../../../artifacts/entry-recovery-20261214/git-diff-check.log)

## 2026 年 12 月 14 日设置页与访客回归

本批以仓库指定 MSI 为对照，浏览器证据集中在 [settings-recovery-20261214](../../../artifacts/settings-recovery-20261214/)。深色和浅色主题各实测 14 个设置页，1280 × 800，DPR 1。页面和控制台错误均为零。当前矩阵检查页面结构和交互，FP-2 的原版同状态像素对照仍待完成。[矩阵结果](../../../artifacts/settings-recovery-20261214/matrix/results.json)

| 入口 | 本次验证 | 证据 |
|---|---|---|
| 音频与通知 | 用受控设备验证输入、输出、通知切换、设备消失与恢复、回声消除、降噪、试听录制与播放。选择器、触发区和箭头高 33px。按键通话使用当前语言的单个热键标题，仅录制时显示红色录制图标。320、360、421 像素宽度均能逐个点击四档松开延迟并恢复初值。 | [音频报告](../../../artifacts/settings-recovery-20261214/audio-1024x625-dpr1.5-report.json) · [窄屏](../../../artifacts/settings-recovery-20261214/audio-320x740-light.png) · [录制](../../../artifacts/settings-recovery-20261214/audio-1024x625-dpr1.5-recording.png) · [通知](../../../artifacts/settings-recovery-20261214/notifications.log) |
| Video 设置 | 受控 RTP 和 WebCodecs 探测覆盖 OpenH264、硬件加速、后端过滤、36 个高级参数、不同类型的单项和当前后端全部重置、持久化与 Escape 焦点恢复。目录 503、结构错误、部分及全部能力探测失败均有恢复路径，页面恢复后丢弃过期探测结果。 | [浏览器报告](../../../artifacts/settings-recovery-20261214/video.json) · [脚本](../../../scripts/video-settings.browser.mjs) |
| 成员与频道 | 每次连接共用图标下载，权限组改名沿用原图，显式清零移除，改变编号后清除旧地址。断开时释放对象 URL。新开详情最多复用一次同一会话、频道和对象在两秒内取得的菜单详情，主动刷新重新查询。英文密语菜单用 Add to Whisperlist。 | [受控中英文会话](../../../artifacts/settings-recovery-20261214/toolbar-session.json) · [浏览器脚本](../../../artifacts/settings-recovery-20261214/toolbar-session.mjs) |
| 2027 双访客 | 真实 TS3 验证退出后详情保留、同一身份重连、菜单权限、详情开关两种换台、事件顺序、提示音和窄屏操作。两名访客均断开，页面错误为零。早期快速重连曾返回 524，本次回归采用两次移动间隔约 15 秒，密集请求下的限流风险仍在。 | [真实访客报告](../../../artifacts/settings-recovery-20261214/guest-2027.json) · [进程快照](../../../artifacts/settings-recovery-20261214/process-continuity.json) |

原版底栏仅在服务器声明 `STREAM_P2P` 时提供直播。本批采用原版 `video_screen.svg` 路径，网页缺少收看能力时禁用并显示“即将推出”。当前网桥的三种二进制帧仅传输 Opus。原版直播会话协商、摄像头、屏幕共享、应用音频和跨端收看仍待实现。真实设备听感、管理员同服对照和官方账户同步也待验证。[协议缺口](tasks.md#2026-12-14-设置与媒体传输核对) · [直播入口截图](../../../artifacts/settings-recovery-20261214/stream-zh_Hans.png)

全量测试 1,736 项通过，失败、跳过、取消和待办均为零。类型检查、构建、13 个脚本语法检查和 Git 差异检查通过。[测试](../../../artifacts/settings-recovery-20261214/npm-test.log) · [类型](../../../artifacts/settings-recovery-20261214/typecheck.log) · [构建](../../../artifacts/settings-recovery-20261214/build.log) · [语法](../../../artifacts/settings-recovery-20261214/syntax.json) · [差异](../../../artifacts/settings-recovery-20261214/git-diff-check.log)

## 2026 年 12 月 14 日成员选择与频道交互

本批核对 F03 的频道树和 T16 的多选入口。[选择逻辑](../../../public/js/tree-selection.js) · [成员和频道行](../../../public/js/main.js)

| 核对项 | 实测结果 | 证据 |
|---|---|---|
| 原版选择逻辑 | 运行指定 MSI 前端的选择器及成员、频道点击方法。在 Windows、详情展开、固定树顺序下，枚举 11 种输入组成的长度 1 至 4 序列。16,104 组最终有序成员 ID 的差异由 4,640 组降至 0。 | [比对脚本](../../../artifacts/tree-selection-20261214/compare-selection.mjs) · [修改前](../../../artifacts/tree-selection-20261214/before.json) · [修改后](../../../artifacts/tree-selection-20261214/verified.json) |
| 深浅主题交互 | 临时网关 2055 连接回环隔离服 19985。Ctrl 追加已打开的成员、右键取消后 Shift 范围、键盘切换、本人双击改名和其他成员双击打开私聊均通过。重复点当前成员复用详情。成员离开时焦点回到父频道，可按 Enter 选择。 | [深色菜单](../../../artifacts/tree-selection-20261214/dark-menu.png) · [浅色私聊](../../../artifacts/tree-selection-20261214/light-chat.png) · [浏览器脚本](../../../artifacts/tree-selection-20261214/live.mjs) |
| 改名稳定性 | 修改前完整名单刷新可能移除正在编辑的输入框。修复后，静音、收到真实成员快照和跨标签设置同步引发整树重建，原输入框、焦点、草稿和选区都保留，Escape 可取消。相同成员编号换 UID 时重新创建音量和菜单控件。 | [复现](../../../artifacts/tree-selection-20261214/snapshot-before.log) · [深色编辑器](../../../artifacts/tree-selection-20261214/dark-rename.png) · [浅色编辑器](../../../artifacts/tree-selection-20261214/light-rename.png) |
| 换台与限流 | 详情栏关闭时单击延后激活频道，改点成员会取消待执行的频道动作。新访客双击只发一次换台，无频道详情请求。整套操作后同一访客等待 15 秒再换台收到 524，另一次等待 45 秒后成功。两个间隔仅用于测试，服务器实际恢复时间仍待测量。 | [15 秒](../../../artifacts/tree-selection-20261214/after-batch-15s.json) · [45 秒](../../../artifacts/tree-selection-20261214/live.json) · [运行日志](../../../artifacts/tree-selection-20261214/live-45s.log) |

选择差分的外部依赖采用模型对象。双访客浏览器在 1440 × 900 下用可见频道树进行鼠标操作，隐藏的固定列表通过 DOM 事件检查副本隔离。原版客户端与网页同服、逐像素和实际音频对照仍待完成。FP、组件与原生接口计数沿用页首口径。

专项 90 项和完整回归 1,741 项全部通过。2027 和 2044 提供的两个网页脚本均与磁盘 SHA-256 一致。[专项](../../../artifacts/tree-selection-20261214/target.log) · [完整回归](../../../artifacts/tree-selection-20261214/test-final.log) · [类型检查](../../../artifacts/tree-selection-20261214/typecheck-final.log) · [构建](../../../artifacts/tree-selection-20261214/build.log) · [文件核对](../../../artifacts/tree-selection-20261214/source-check.json)

## 2026 年 12 月 14 日详情栏与窗口缩放

原版 `main.analysis.js` 第 13523–13636 行将频道树默认宽度设为 500，树和详情栏最小宽度分别为 220、295。第 49484、49632–49638 行按视图宽度分级，第 71121–71126 行按成员信息条的 `clientWidth < 400` 切换卡片排列。

| 场景 | 浏览器实测 |
|---|---|
| 桌面详情 | 1440 像素窗口下，服务器、频道、成员标题与正文从 295 扩至 670 像素。阅读区按原版分级在 640、800、1000、1200、1600 像素封顶。 |
| 窄栏与手机 | 最窄桌面详情为 295 像素，成员信息条从横向溢出 113 像素降到 0。手机 390 像素视口使用完整宽度。399 像素信息条上下排列，400 和 401 像素并排。 |
| 分隔条与缓存 | 首次访问、方向键、Shift 加方向键、鼠标拖动和双击复位均核对读数。已保存的 617 像素树宽在窄窗缩到 220 后放大恢复，改成 607 后同样恢复。重复选择自身时保留 99 像素滚动位置。 |

隔离网关 2055 连接 127.0.0.1:19985，深色英文 DPR 1、浅色简中 DPR 1.25 各记录 42 组。原版函数与 CSS 对照覆盖 78 组桌面分栏、84 组阅读区、64 组成员信息条，差异为零。原版进程同服同状态截图与声音仍待核对。类型检查、构建和 1,743 项测试通过。2027 和 2044 各 7 份静态文件与本地 SHA-256 一致。

[深色](../../../artifacts/detail-layout-20261214/checked-dark.json) · [浅色](../../../artifacts/detail-layout-20261214/checked-light.json) · [旧偏好](../../../artifacts/detail-layout-20261214/saved-width.json) · [源码差分](../../../artifacts/detail-layout-20261214/native-diff.json) · [静态资源](../../../artifacts/detail-layout-20261214/asset-check.json) · [回归](../../../artifacts/detail-layout-20261214/checked-test.log) · [类型检查](../../../artifacts/detail-layout-20261214/checked-run-typecheck.log) · [构建](../../../artifacts/detail-layout-20261214/checked-run-build.log)

## 本人说明编辑与同步

原版 `main.pretty.js` 第 71183–71185、71279–71286、130532–130550 行按连接维护本人编辑状态，提交时读取文本框草稿。网页端在本人拥有 `b_client_modify_own_description` 时显示编辑入口。网关同时核对本人、在线编号、UID、客户端类型和权限，接受最多 200 字符的说明和空值。[界面](../../../public/js/ts-details.js) · [状态与回执](../../../public/js/main.js) · [网关](../../../server/src/workspace.ts)

| 复现与处理 | 验证 |
|---|---|
| `clientupdate` 写普通英文和中英混合文本均返回 1538。改用 `clientedit clid=… client_description=…` 后保存成功。 | 隔离服移除换行并保留中文、空格和竖线。ServerQuery、本人浅色中文页和旁观者深色英文页显示相同内容。[原始失败](../../../artifacts/self-description-20261214/trial4.json) · [编辑](../../../artifacts/self-description-20261214/final-editing.png) · [保存](../../../artifacts/self-description-20261214/final-saved.png) · [旁观者](../../../artifacts/self-description-20261214/final-observer.png) |
| 服务器先发 `clientUpdated`，随后才返回操作成功。原逻辑会用草稿覆盖已同步的文字。现在以服务器更新为准。 | 点击清空后旁观者在当前页看到占位文字。撤销权限后编辑入口消失，重连后仍不可编辑。临时组已删除，两个访客均发出断开请求。[时序复现](../../../artifacts/self-description-20261214/trace.json) · [最终结果](../../../artifacts/self-description-20261214/final.json) |
| 编辑期间切换查看其他成员会保留本人草稿。断线、身份替换或撤权会清除编辑状态。 | 受控浏览器回放覆盖两种回执顺序、焦点和选区、失败重试、连续提交、切换目标、取消与错误提示清理。身份替换另有 Node 测试。[回放脚本](../../../scripts/self-description.browser.mjs) · [双语结果](../../../artifacts/self-description-20261214/browser.log) · [完整回归](../../../artifacts/self-description-20261214/full-final.log) · [类型检查](../../../artifacts/self-description-20261214/typecheck.log) |

## 整理时的运行环境快照

| 地址 | 本次观察 |
|---|---|
| 回环 TCP 2027 | 首页及配置 HTTP 200，锁定服务器。启动入口见 [START-VOICE.cmd](../../../START-VOICE.cmd)。生产 TS3 监听 UDP 9987，PID 22828。 |
| 回环 TCP 2044 | 首页及配置 HTTP 200，地址可选。隔离 TS3 监听 127.0.0.1 UDP 19985，PID 47956。隔离实测须显式指定目标。 |
| 回环 TCP 39728、2055 | 本批复核时两个端口均无监听。原版对照窗口和独立候选已关闭。 |

2027 和 2044 返回的 HTML、主脚本与当前文件内容相同。两端配置响应均缺少当前网关源码会返回的 `nativeIcons` 和 `nativeText`，网页按关闭处理。运行中的后端与工作树存在版本差异。本批另有 2027 双访客实测。原版与网页同服对照和真实设备听感仍待验证。

## 后续处理顺序

1. **补齐同状态对照。** 以 2055 独立候选和隔离服 19985 的实测为起点，让原版与网页使用相同的访客状态、语言、主题、尺寸和 DPR。逐项比较首启、入服、书签、侧栏搜索、静音和窗口缩放的原始截图与事件序列。
2. **核对书签与聊天入口。** 继续验证强制密码、切换身份后的权限、原版已登录聊天状态、Homebase 选择和官方会话恢复。
3. **核对动态状态。** 对照原版在切换语言、主题、断线及重连时的活动列表、侧栏标签和底栏状态。隔离服验证发言权限和优先发言者状态，按同服事件补录动画。
4. **复测多服务器语音。** 用两台独立隔离服务器和真实设备验证后台密语、麦克风设备切换、录音与音频测试期间的输入归属。对照原版手动转移采集后重启的目标选择。
5. **核实账户及媒体依赖。** 首启账户操作当前回到访客流程。分别确认官方登录、同步、联系人、社区、群聊、通话、摄像头和共享可用接口。按 F09 汇总整页、交互、权限、音频与生产访客回归。

## 整理前快照与恢复

工作树原有 991 项，已跟踪修改 19 项、未跟踪 972 项、暂存 0 项。按路径分布为根目录 42、public 525、server 70、scripts 204、docs 150。根目录有 34 个来源待确认的文件，其中 32 个为空、2 个有内容，均已登记。[分类清单](../../../artifacts/status-20261214/audit.json)

- [changes.tar](../../../artifacts/status-20261214/changes.tar) 保存 991 份原始文件，包括 MSI 与未跟踪源码。逐项核对了归档中的路径、顺序及 SHA-256，全部通过。[文件清单](../../../artifacts/status-20261214/manifest.json) · [归档校验值](../../../artifacts/status-20261214/SHA256SUMS)
- 恢复到本人说明验收批次时，在原始归档上再覆盖[增量归档](../../../artifacts/status-20261214/continuation.tar)。增量只含相对首次清单新增或内容变化的文件。核对时使用[增量清单](../../../artifacts/status-20261214/continuation.json)中的路径和 SHA-256。首次清单中的路径全部保留。
- 恢复到主窗口批次时，在以上两份归档上再覆盖 [desktop.tar](../../../artifacts/status-20261214/desktop.tar)。第二份增量含源码、测试和本次整理文档，按 [desktop.json](../../../artifacts/status-20261214/desktop.json) 核验。
- 恢复到书签关联与频道底栏批次时，最后覆盖 [sidebar.tar](../../../artifacts/status-20261214/sidebar.tar)，按 [sidebar.json](../../../artifacts/status-20261214/sidebar.json) 校验 31 份新增或变化文件。
- 恢复到语音首版与访客首启修复时，在 sidebar 之后覆盖 [voice-menus.tar](../../../artifacts/status-20261214/voice-menus.tar)，按 [voice-menus.json](../../../artifacts/status-20261214/voice-menus.json) 校验。
- 恢复到语音换台与重连修复时，在 voice-menus 之后覆盖 [voice-channel.tar](../../../artifacts/status-20261214/voice-channel.tar)，按 [voice-channel.json](../../../artifacts/status-20261214/voice-channel.json) 校验。
- 恢复到发声模式与按住静音修复时，在 voice-channel 之后覆盖 [voice-modes.tar](../../../artifacts/status-20261214/voice-modes.tar)，按 [voice-modes.json](../../../artifacts/status-20261214/voice-modes.json) 校验。
- 恢复到离线麦克风预览与多键发声批次时，在 voice-modes 之后覆盖 [voice-preview.tar](../../../artifacts/status-20261214/voice-preview.tar)，按 [voice-preview.json](../../../artifacts/status-20261214/voice-preview.json) 校验。
- 恢复到语音设备切换批次时，在 voice-preview 之后覆盖 [voice-devices.tar](../../../artifacts/status-20261214/voice-devices.tar)，按 [voice-devices.json](../../../artifacts/status-20261214/voice-devices.json) 校验。
- 恢复到成员音量批次时，在 voice-devices 之后覆盖 [voice-members.tar](../../../artifacts/status-20261214/voice-members.tar)，按 [voice-members.json](../../../artifacts/status-20261214/voice-members.json) 校验。
- 恢复到录音时间轴批次时，在 voice-members 之后覆盖 [voice-recording.tar](../../../artifacts/status-20261214/voice-recording.tar)，按 [voice-recording.json](../../../artifacts/status-20261214/voice-recording.json) 校验。
- 恢复到语音重连批次时，在 voice-recording 之后覆盖 [voice-reconnect.tar](../../../artifacts/status-20261214/voice-reconnect.tar)，按 [voice-reconnect.json](../../../artifacts/status-20261214/voice-reconnect.json) 校验。
- 恢复到多人连接排队批次时，在 voice-reconnect 之后覆盖 [voice-group.tar](../../../artifacts/status-20261214/voice-group.tar)，按 [voice-group.json](../../../artifacts/status-20261214/voice-group.json) 校验。
- 需要还原时，在独立的 `8c3a1fe` 检出目录解开归档，按清单校验。仅需 19 个已跟踪文件的差异时，可单独使用[二进制补丁](../../../artifacts/status-20261214/tracked.patch)。补丁已通过反向检查。
- 归档覆盖整理前 Git 状态列出的文件。被忽略的历史截图、日志、构建产物、依赖与本地配置需从原工作区取用。本页所链接的 `artifacts/` 资料保存在本机。


## 2026-12-16 Opus Deep PLC 与正式部署

- **实现与默认配置。** 自定义 libopus 1.6.1 WASM 生成物大小为 2,582,753 字节，SHA-256 为 `287cf3eb58827cfe0fa921d96e9989ff143f952f2e614c3f744a0c9b912f72ec`，`BUILD-INFO.json` 标记 `deepPlc: true`、`decoderComplexityCtl: 4010`。标准 PLC 解码器复杂度为 0，Deep PLC 复杂度为 5。设置页使用中文标题“Opus 深度 PLC（接收）”和说明“使用 Opus 神经网络补充丢失的接收语音帧。”，该项默认开启，并通过 `settings.dev.loss_resilience.opus_deep_plc` 持久化、Worker `setResilience` 与 FEC 优先级接线。

- **构建与全量回归。** 最终源码 `npm test` **1,981/1,981** 通过，失败、取消、跳过和待办均为 0；`npm run typecheck` 与 `npm run build` 通过；候选 `voice-20261216.35-opus-deep-plc` 的 **1,782/1,782** 个清单文件 SHA-256 一致，无缺失、无差异、无清单外文件。

- **候选 Chrome 与隔离三端验收。** 真实 Chrome Deep PLC 验收 **6/6** 通过。WASM 与 Worker 加载初始化约 `191.7 ms`，128 帧编码约 `122.1 ms`，120 帧接收解码约 `6.8 ms`，接收解码实时倍数约 `352.94x`；Deep PLC 与标准 PLC 最大采样差为 `0.161407`，标准 PLC RMS 为 `0.063089`，Deep PLC RMS 为 `0.058919`。关闭后与标准 PLC 输出逐样本一致，重新开启后与 Deep PLC 输出逐样本一致；FEC 开启时缺帧优先标记 `recovered: true`，关闭 FEC 后退回 `concealed: true`。中文 UI、默认开启、localStorage 持久化、刷新保持和重新开启均通过，浏览器已用 JS 堆约 `17.67 MB`、总量约 `26.54 MB`、上限约 `4.40 GB`，页面错误、警告、失败请求与候选网关 stderr 均为空。隔离 QEMU 内 TS3 经候选网关 2055 的三端语音回归 **13/13** 通过，覆盖 Voice quality 0/2/6/10、Music 双声道、密语隔离、Music 切回 Voice，以及候选网关 stderr、浏览器错误、警告和失败请求为空。

- **正式部署与切换。** 已部署 `voice-20261216.35-opus-deep-plc`，公网入口为 `https://primaryuan.top:2029/`，本地正式网关仅监听 `127.0.0.1:2028` 并锁定 `127.0.0.1:9987`。正式网关由 node PID `81952` 切换为 PID `29628`，Nginx 主进程 PID `41740` 保持运行，2029 双栈工作进程由 PID `81284` 切换为 PID `50688`，TS3 UDP 9987 PID `22828` 未重启。切换前 2028 与 2029 已建立连接数为 0。`START-VOICE.cmd` 与 `nginx.conf` 已指向 `.35`，对应 `.before-voice-20261216.35-opus-deep-plc` 备份保留。回滚目标为 `voice-20261216.34-voice-session-isolation`，`.33`、`.34` 与 `.35` 均保留，正式 stdout 仅含监听与锁服配置，stderr 为 0 字节。

- **正式公网验收。** 本机 2028 与公网 2029 各回读 45 项资源且摘要一致，锁服配置、安全上下文、健康检查与 Accept 交互通过。IPv4/IPv6 `/api/config` 均返回 200，同源 WSS 返回 101，跨源 WSS 返回 403。公网真实 Chrome Deep PLC 验收 **5/5** 通过，WASM 与 Worker 资源、Deep PLC/FEC 行为及即时切换、中文设置与重载持久化均通过，页面错误、警告与失败请求为空。正式 TS3 9987 三个 Chrome 上下文语音回归 **10/10** 通过，覆盖独立身份加入、0x08 序列语音布局、双向普通语音、密语定向投递与防旁听、释放后恢复普通语音、同步密语文件清理到基线、观察者确认 QA 成员零残留，以及正式网关日志清洁。

- **隔离环境清理。** QEMU PID `84600` 与 UDP 中继 PID `40940` 已停止，2055、19985、39984、39985、39986 与 39987 均无残留监听；正式 2028、2029 与 UDP 9987 保持运行。

- **严格聚合。** 本轮未新增 canonical 三段证据，`parity-progress.json` 未修改，SHA-256 仍为 `CFFAD41071350688DE002809633519F2084B5929D45615263BACF569CFF2B2EB`。正式门禁仍为 **0/6**，严格组件仍为 **13/413**，严格原生 API 仍为 **0/338**。真实声卡长时听感、真实 TS6 同状态对照、更大规模并发与 `tsclient_internal` 原生内部边界仍待后续验证，登录账号、屏幕共享与视频保持后置。

- **证据。** [全量回归](../../../artifacts/voice-deep-plc-20261216/test.log) · [类型检查](../../../artifacts/voice-deep-plc-20261216/typecheck.log) · [构建](../../../artifacts/voice-deep-plc-20261216/build.log) · [候选校验](../../../artifacts/voice-deep-plc-20261216/stage-release.log) · [候选清单](../../../artifacts/releases/voice-20261216.35-opus-deep-plc/release.json) · [候选 Chrome 验收](../../../artifacts/voice-deep-plc-20261216/live-deep-plc.json) · [候选 Chrome 日志](../../../artifacts/voice-deep-plc-20261216/live-deep-plc.log) · [隔离三端验收](../../../artifacts/voice-deep-plc-20261216/live-opus-codecs.json) · [隔离三端日志](../../../artifacts/voice-deep-plc-20261216/live-opus-codecs.log) · [隔离清理](../../../artifacts/voice-deep-plc-20261216/isolation-cleanup.json) · [部署前状态](../../../artifacts/voice-deploy-voice-20261216.35-opus-deep-plc/deployment-before.json) · [部署后状态](../../../artifacts/voice-deploy-voice-20261216.35-opus-deep-plc/deployment-after.json) · [本机回读](../../../artifacts/voice-deploy-voice-20261216.35-opus-deep-plc/runtime.json) · [公网回读](../../../artifacts/voice-deploy-voice-20261216.35-opus-deep-plc/https-runtime.json) · [双栈验证](../../../artifacts/voice-deploy-voice-20261216.35-opus-deep-plc/dual-stack.json) · [公网 Deep PLC](../../../artifacts/voice-deploy-voice-20261216.35-opus-deep-plc/public-deep-plc.json) · [正式三端验收](../../../artifacts/voice-deploy-voice-20261216.35-opus-deep-plc/live-production.json) · [最终状态](../../../artifacts/voice-deploy-voice-20261216.35-opus-deep-plc/final-state.json)

## 2026-12-16 AudioWorklet 内 WebRTC GMM VAD 与正式部署

- **实现与关键修复。** WebRTC GMM VAD 已迁入与 AEC3 共用的 `ts-aec` AudioWorklet，`AudioEngine` 状态回报 `vadEngine: "webrtc-gmm"` 与 `vadExecution: "audio-worklet"`，不再创建主线程检测器。`public/js/webrtc-vad.js` 移除对 `public/js/webrtc-aec.js` 的静态导入，改为在 `createWebRtcGmmVad()` 内动态导入，避免 `AudioWorkletGlobalScope` 执行主线程 `URL` 加载器时导致处理器未注册。共享节点继续支持 AEC3 与 GMM VAD 并发、关闭 AEC3 后保持 VAD、generation 校验、reset 后忽略旧消息、模式切换复用同一节点、销毁清理，以及 `vad-error` 时仅一次回退主线程 WebRTC GMM。[GMM VAD 实现](../../../public/js/webrtc-vad.js) · [AEC Worklet](../../../public/js/aec-worklet.js) · [音频实现](../../../public/js/audio.js) · [模块图回归测试](../../../scripts/webrtc-vad.node-test.mjs)

- **回归与候选。** 定向测试 `webrtc-vad`、`webrtc-aec` 与 `audio-engine` 共 **94/94** 通过，全量 `npm test` **1,991/1,991** 通过，失败、取消、跳过和待办均为 0，`npm run typecheck` 通过。候选 `voice-20261216.36-worklet-vad` 的 **1,782** 个清单文件逐一校验 SHA-256，无缺失、无差异、无清单外文件。[候选清单](../../../artifacts/releases/voice-20261216.36-worklet-vad/release.json)

- **隔离验收。** 真实 Chrome 隔离验收 **11/11** 通过，覆盖共享 `ts-aec` 节点创建、真实语音门控与直通 RMS、AEC3 与 GMM VAD 并发、关闭 AEC3 后 VAD 保持、匹配 generation 生效与旧消息忽略、模式切换复用节点、销毁清理、直接 `ts-aec` 噪声与语音分类、`vad-error` 单次回退主线程及候选日志清洁。隔离 TS3 三端语音回归 **13/13** 通过，覆盖 Voice 0/2/6/10、Music 立体声、密语隔离与切回 Voice，页面警告、错误、失败请求与网关 stderr 均为空。[真实 Chrome Worklet VAD 报告](../../../artifacts/voice-worklet-vad-20261216/live-worklet-vad-report.json) · [隔离三端语音报告](../../../artifacts/voice-worklet-vad-20261216/live-opus-codecs.json) · [隔离三端日志](../../../artifacts/voice-worklet-vad-20261216/live-stereo.log)

- **正式部署。** 本轮由 `voice-20261216.35-opus-deep-plc` 切换到 `voice-20261216.36-worklet-vad`，正式目录为 `D:\Service\ts-voice\releases\voice-20261216.36-worklet-vad`。发布清单 1,782 个文件全部通过 SHA-256 校验。`START-VOICE.cmd` 与 Nginx 2029 静态根目录已指向 `.36`，`.before-voice-20261216.36-worklet-vad` 备份保留，回滚目标为 `.35-opus-deep-plc`。正式网关由 node PID `29628` 切换为 `80408`，仅监听 `127.0.0.1:2028` 并锁定 `127.0.0.1:9987`。Nginx 主进程 PID `41740` 保持运行，2029 IPv4/IPv6 工作进程由 PID `50688` 切换为 `45796`，TS3 UDP 9987 PID `22828` 未重启，切换前 2028 与 2029 已建立连接数为 0，正式 stdout 仅输出监听与锁服配置，stderr 为 0 字节。首次切换因沙箱身份无法停止旧网关与重载 Nginx 被拒绝访问，已自动回滚，随后以具备进程控制权限的身份重试成功，首次失败报告保留为 `deployment-failure-attempt1.json`。[部署前状态](../../../artifacts/voice-deploy-voice-20261216.36-worklet-vad/deployment-before.json) · [部署后状态](../../../artifacts/voice-deploy-voice-20261216.36-worklet-vad/deployment-after.json) · [首次失败回滚记录](../../../artifacts/voice-deploy-voice-20261216.36-worklet-vad/deployment-failure-attempt1.json)

- **正式公网验收。** 本机 2028 与公网 2029 各回读 **45** 项发布资源，摘要与发布清单一致，WASM MIME 为 `application/wasm`，锁服配置、安全上下文、Accept 交互、IPv4/IPv6 `/api/config` 200、同源 WSS 101 与跨源 WSS 403 均通过。公网真实 Chrome Worklet VAD **11/11** 通过，确认页面资源摘要、`vadEngine: "webrtc-gmm"`、`vadExecution: "audio-worklet"`、AEC3 与 GMM VAD 并发、节点复用、generation 校验、独立 `ts-aec` 噪声与语音分类、异常回退及网关日志清洁。正式 TS3 9987 三端语音回归 **10/10** 通过，覆盖独立身份加入、0x08 序列语音布局、双向普通语音、密语定向与防旁听、释放后恢复普通语音、同步密语文件清理到基线、QA 成员零残留和网关日志清洁。验收后 2028 与 2029 无已建立连接，2055、19985、39984 至 39987 无监听残留。[本机回读](../../../artifacts/voice-deploy-voice-20261216.36-worklet-vad/runtime.json) · [公网回读](../../../artifacts/voice-deploy-voice-20261216.36-worklet-vad/https-runtime.json) · [双栈验证](../../../artifacts/voice-deploy-voice-20261216.36-worklet-vad/dual-stack.json) · [公网 Worklet VAD 验收](../../../artifacts/voice-deploy-voice-20261216.36-worklet-vad/public-worklet-vad.json) · [正式三端语音验收](../../../artifacts/voice-deploy-voice-20261216.36-worklet-vad/live-production.json) · [最终状态](../../../artifacts/voice-deploy-voice-20261216.36-worklet-vad/final-state.json)

- **严格进度与剩余缺口。** 整体客户端验收仍为 **0/6**，严格组件证据仍为 **13/413**，严格原生接口证据仍为 **0/338**，`parity-progress.json` 未修改，SHA-256 仍为 `CFFAD41071350688DE002809633519F2084B5929D45615263BACF569CFF2B2EB`。真实声卡长时听感、真实 TS6 同状态对照、更大规模并发与 `tsclient_internal` 原生内部边界仍待后续验证，登录账号、屏幕共享与视频保持后置。
