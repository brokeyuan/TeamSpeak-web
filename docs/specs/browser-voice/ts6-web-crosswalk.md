# TeamSpeak 6 原版与网页对照

基准是用户提供的 Windows MSI。网页侧以当前 `ts-voice` 工作树和 `2027` 的 TS3 访客入口为准。此次盘点来自静态代码和已有验收记录。表中的「已接入」指功能链路具备对应实现，像素与实机验收另有记录。

- [逐组件与注册名对照](ts6-web-components.csv)
- [逐原生接口对照](ts6-web-native-api.csv)
- [逐图标、提示音、字体和其他图像对照](ts6-web-assets.csv)
- [原版交互代码定位](native-ui-analysis.md)
- [既有实机和像素验收](review.md)

## 01 启动、窗口和外观

| 原版入口或组件 | 网页对应 | 状态与差距 |
| --- | --- | --- |
| `ts-app`、`CentralHeader`、`CentralWindowItem`，左侧资源区、频道树、右区和通知层 | [index.html](../../../public/index.html#L112)、[teamspeak.css](../../../public/css/teamspeak.css) | 部分。已有连接界面和响应式分栏。原版多窗口状态、标题栏和部分可见性规则尚无逐页匹配。 |
| `ts-first-launch`、条款、主题、模拟界面和完成流程 | [index.html](../../../public/index.html#L43)、[entry-parity.js](../../../public/js/entry-parity.js)、[entry-parity.css](../../../public/css/entry-parity.css) | 部分。已接入原版启动页、官方版本 8 条款、登录、主题、完成页、滚动门控、拒绝和返回。中文章节进度使用 `1 / 4`，英文使用原版的 `1 of 4`。登录仍提供网页访客分支，官方账户恢复、完整授权和多窗口首启状态尚未接入。条款横向几何已与原版更新条款变体对齐，初始模板纵向和整图像素仍待零差异验收。 |
| `ts-settings-theme-picker`、主题 token、`ts-settings-window-scale-picker` | [teamspeak.css](../../../public/css/teamspeak.css)、[settings.js](../../../public/js/settings.js) | 部分。深色、白色、系统主题、中英文和小中大显示尺寸可切换并保存。三档已对齐顶栏、频道行、主要图标和预览行尺寸。自定义主题与完整几何仍待验。 |
| `ResizableArea`、`ResizeHandle` 和 `showRightSlot` | [main.js](../../../public/js/main.js#L468)、[main.js](../../../public/js/main.js#L1673) | 部分。网页可调整频道列和右栏展开状态；多处尺寸约束、布局持久化与原版窗口细节待验。 |
| `ts-button`、`ts-icon-stack`、列表、弹层、输入框和 CSS 过渡 | [ts-icons.svg](../../../public/ts-icons.svg)、[workspace-actions.css](../../../public/css/workspace-actions.css) | 网页有结构对应。部分图标同名，组件状态、字号、阴影、主题和动效仍需按视图验证。 |

## 02 连接、目录、身份和账户

| 原版入口或组件 | 网页对应 | 状态与差距 |
| --- | --- | --- |
| `startConnection`、服务器地址、昵称、密码和首选频道 | [index.html](../../../public/index.html#L60)、[session.ts](../../../server/src/session.ts#L199) | 已接入基础访客直连。配置允许锁定 TS3，当前 2027 采用锁定模式。 |
| `ts-connection-selector`、`spawnNewServerConnectionHandler` | [session.ts](../../../server/src/session.ts#L111) | 缺失。每个网页会话只有一个 TS 客户端，没有原版多服标签或连接切换。 |
| `ts-server-card`、本地查找、频道搜索、服务器在线列表 | [directory.js](../../../public/js/directory.js#L136) | 部分。目录围绕当前服务器和现有成员数据；不等同于原版多服搜索和发现。 |
| `ts-bookmark-card`、`ts-edit-bookmark`、`ApplySyncableItemAction` | [directory.js](../../../public/js/directory.js#L256)、[main.js](../../../public/js/main.js#L245) | 部分。网页保存频道收藏和最后连接，缺原版服务器配置档案、自动连接、身份绑定和同步。 |
| `ts-connection-share`、短链接、分享给联系人 | [session.ts](../../../server/src/session.ts#L49)、[protocol.ts](../../../server/src/protocol.ts#L7) | 缺失。输入栏文字有邀请链接，地址代码以主机名和端口路径为主。创建、解析和分享官方邀请的链路未接。 |
| 原版重连控制器与 `CancelReconnect` | [connection-reconnect.js](../../../public/js/connection-reconnect.js)、[main.js](../../../public/js/main.js#L879)、[session.ts](../../../server/src/session.ts#L500) | 部分。已接入原版 2,000 ms 重试、保留工作区、Abort、首选频道满员后禁止取消并改连默认频道。真实隔离 TS3 的网页桥断链在 2,152 ms 后恢复原频道；原生阻塞层像素差分、长时间断服、参数错误终止条件和语音流恢复仍待验。 |
| `ts-server-host-message-dialog`、`ts-server-kicked-message-dialog`、`ts-server-identity-message-dialog` | [session.ts](../../../server/src/session.ts#L262)、[main.js](../../../public/js/main.js#L751) | 部分。已有断开或错误消息传输；封禁覆盖层已接原因、操作者、倒计时、永久态及到期重连。其他连接受限弹层仍需对照。 |
| `ts-identity-settings`、`ts-identity-selector`、`ts-identity-improve` | [settings.js](../../../public/js/settings.js#L353)、[session.ts](../../../server/src/session.ts#L211) | 部分。当前保存一个 TS3 身份并显示公开 UID，缺多身份、导入导出、安全等级提升。 |
| `ts-sign-in-card`、`LoginAccount`、注册、二步验证与恢复密钥 | [settings.js](../../../public/js/settings.js#L228)、[protocol.ts](../../../server/src/protocol.ts#L7) | 缺失。原版接入 myTeamSpeak 和桌面桥；网页现有访客连接与这些账户流程独立。 |
| `ts-discovery`、社区和 `connectToHomebase` | [directory.js](../../../public/js/directory.js#L420) | 缺失。当前目录只显示已连接服务器，未接公共目录、社区、Homebase 服务。 |

## 03 频道、成员和管理

| 原版入口或组件 | 网页对应 | 状态与差距 |
| --- | --- | --- |
| `ts-server-tree-item-channel` 与 `explicitClick` | [main.js](../../../public/js/main.js#L1150) | 已接入核心。按频道计时 300 毫秒，桌面窄窗鼠标保持频道视图。现已支持 Ctrl/Meta 增减、Shift 连续多选及拖放标记。原版同服逐项复验待隔离 TS3。 |
| `Single`、`SingleExplicit`、`Double`，当前频道 `Chat` | [main.js](../../../public/js/main.js)、[ts-details.js](../../../public/js/ts-details.js) | 部分。已有频道和成员右侧详情、即时单击、延时单击和双击取消展开。贴合原版的编辑控件、布局与过渡仍待验。 |
| 频道树 `has-password`、`is-full`、折叠和节点预览 | [main.js](../../../public/js/main.js)、[metadata.ts](../../../server/src/metadata.ts) | 部分。显示层级、人数、选中、发言、密码锁、满员和默认频道。频道 Banner 和完整的角色图标栈仍缺。 |
| `tryJoinChannelAndShowPasswordPrompt`、`MoveToChannel`、781 | [workspace-actions.js](../../../public/js/workspace-actions.js#L244)、[session.ts](../../../server/src/session.ts#L478) | 已接入核心。密码弹层、错误原位重试、提交后确认。既有截图显示背景和渲染仍有差异。 |
| 777 与 778 的顶部容量通知 | [index.html](../../../public/index.html#L174)、[main.js](../../../public/js/main.js#L1330) | 已接入核心。支持两类真实 TS3 回包、计数、消失和关闭，不错播切换音。初次连接满员属于独立流程。 |
| `ts-info-edit-channel`、`tsv-info-edit-grid` | [ts-details.js](../../../public/js/ts-details.js)、[session.ts](../../../server/src/session.ts) | 部分。真实 TS3 已验证主题、描述、上限、类型、编码和加密。按原版卡片顺序展示，支持详情内主题、描述与名称编辑。高级编辑项与像素差分待验。 |
| `ChannelCreated`、`ChannelDeleted`、`ChannelEdited`、`ChannelMoved` | [welcome.ts](../../../server/src/welcome.ts)、[session.ts](../../../server/src/session.ts) | 已接入增删改移及刷新选中详情，真实 TS3 验证通过。原版逐事件验收见 review.md。 |
| `ts-create-channel-menu`、`ts-inline-create-channel-menu`、`SetEditedProperties` | [workspace-actions.js](../../../public/js/workspace-actions.js)、[workspace.ts](../../../server/src/workspace.ts) | 部分。支持创建临时和永久子频道、改名、修改主题或描述、删除。顶层创建、完整编辑、排序、拖拽待补。 |
| `channelsubscribeall` 与逐频道订阅 | [session.ts](../../../server/src/session.ts#L375) | 部分。网桥尝试订阅全部频道；没有跟踪原版的逐频道订阅状态和用户选择。 |
| `ts-server-tree-item-client`、`ts-info-edit-client`、`ts-avatar` | [main.js](../../../public/js/main.js)、[ts-details.js](../../../public/js/ts-details.js)、[metadata.ts](../../../server/src/metadata.ts) | 部分。支持静音和离开状态、发言、组、版本和平台等资料。头像文件、完整角色图标和原版详情布局待补。 |
| 成员 `showChat`、`doPoke`、`SetVolumeModifier` | [workspace-actions.js](../../../public/js/workspace-actions.js#L313)、[main.js](../../../public/js/main.js#L1808) | 部分。已有发私信、戳一戳和本地静音，独立会话及其他菜单动作缺失。 |
| `CanExecuteAction`、`ts-ban-client-dialog`、组管理和批量移动 | [workspace-actions.js](../../../public/js/workspace-actions.js)、[workspace.ts](../../../server/src/workspace.ts) | 部分。权限菜单支持移入本频道、踢出、限时封禁及发言权限请求。已有成员服务器组分配和撤销、频道组切换、批量拖放。组本身的创建、编辑和完整权限管理待补。 |
| `PermissionsClientInsufficient`、`ts-permissions-inspector` | [workspace.ts](../../../server/src/workspace.ts)、[session.ts](../../../server/src/session.ts) | 部分。菜单使用当前语音身份查询权限，执行时重新核对，由 TS3 裁定。专用拒绝弹层、权限检查器和编辑工具待补。 |
| `ts-info-edit-server`、服务器快照和权限密钥 | [workspace-actions.js](../../../public/js/workspace-actions.js)、[server-snapshot-live.ts](../../../server/src/server-snapshot-live.ts)、[privilege-keys-workspace.js](../../../public/js/privilege-keys-workspace.js) | 部分。候选已接入欢迎消息编辑、图标管理、封禁列表、临时密码、权限密钥和服务器快照。各项仍有同数据整页视觉终验，不能据此宣告全部设置页完成。 |
| `showConnectionInfoMenu`、`TSConnectionInfoGraph` | [connection-info.ts](../../../server/src/connection-info.ts#L256)、[connection-info.js](../../../public/js/connection-info.js#L430)、[workspace-actions.js](../../../public/js/workspace-actions.js#L444) | 部分。成员右键通过当前语音身份读取 `getconnectioninfo` 与 `clientinfo`。底栏结构现为原版三组 SVG：主图 `260×182`、四层偏移 `0/52/104/156` 且每层固定 36 个 bar 与 36 个 line，文件传输输入和输出各为 `260×38`，无真实传输轨道时只有背景和标签。原版 locale 冒号、1 Hz 采样、10 px/s 滚动和 300 ms 过渡已接入。MSI 的 `Noto Sans` 资源与网页逐字节一致，原版和网页成员菜单均为 `271.600006×337.600006`，图表均为 `260×294`，带界面 Chrome 与原版中文标签宽均为 `123.5px`。服务器级 `requestServerConnectionInfo` 已接入通知捕获、权限降级和来源标记；剩余差异是部分服务端字段、原版同状态视觉差分与文件传输真实轨道。 |

## 04 消息、附件和社交

| 原版入口或组件 | 网页对应 | 状态与差距 |
| --- | --- | --- |
| `chat-view-channel`、`ts-chat-messages` 和频道消息 | [main.js](../../../public/js/main.js#L1568)、[chat-history.js](../../../public/js/chat-history.js)、[session.ts](../../../server/src/session.ts#L300) | 部分。当前会话收发、时间显示、草稿、频道和私聊标签、未读状态及按服务器/本人隔离的本地历史已接入。历史最多保留 50 个会话、2,000 条消息和约 2 MB，刷新后可定位并重新打开历史私聊；原版跨设备历史、会话管理及完整消息操作仍未对应。 |
| 私聊 `showChat`、独立标签和未读定位 | [main.js](../../../public/js/main.js#L1617)、[workspace-actions.js](../../../public/js/workspace-actions.js#L313)、[chat-sessions.js](../../../public/js/chat-sessions.js) | 部分。私聊拥有独立标签、未读和关闭状态，关闭后仍可从历史搜索和 Show in chat 重新打开并定位同一消息。原版其他设备会话和 myTeamSpeak 同步仍缺。 |
| 服务器消息 | [main.js](../../../public/js/main.js#L1617)、[main.js](../../../public/js/main.js#L1755) | 部分。可显示服务器消息，主编辑区固定发送到当前频道。 |
| `ts-chat-input-textarea`、格式工具栏、建议与快捷操作 | [index.html](../../../public/index.html#L170)、[chat-tools.js](../../../public/js/chat-tools.js#L319) | 部分。已有自动增高多行输入、Shift+Enter 换行、Markdown 格式工具与菜单；原版完整提及补全和专用快捷交互仍待补齐。 |
| `ts-chat-message-unread`、搜索、回复、反应、编辑、删除和置顶 | [main.js](../../../public/js/main.js#1568)、[chat-search-model.js](../../../public/js/chat-search-model.js)、[chat-search-workspace.js](../../../public/js/chat-search-workspace.js)、[protocol.ts](../../../server/src/protocol.ts#L48) | 部分。网页消息现具有稳定本地 `messageId`、未读状态、本地历史搜索、分页、高亮、Show in chat 和旧请求防覆盖。TS3 纯文本协议仍不提供原版的回复、反应、编辑、删除、置顶及服务器权威消息标识。 |
| `emoji`、`ts-integration-giphy-panel`、`ts-lightbox` | [chat-tools.js](../../../public/js/chat-tools.js#L384)、[main.js](../../../public/js/main.js#L1596) | 部分。内置表情及直接图片链接预览可用；Giphy、账号侧资源和原版灯箱交互缺失。 |
| `ts-info-files-channel`、`ts-info-files-client`、`TSChatInputFilePreview` | [channel-files.js](../../../public/js/channel-files.js)、[channel-files.ts](../../../server/src/channel-files.ts)、[channel-uploads.ts](../../../server/src/channel-uploads.ts)、[channel-downloads.ts](../../../server/src/channel-downloads.ts) | 部分。频道右键和中键可打开文件工作区。列表、搜索、排序、下载、新建文件夹、上传选择器、文件拖放、取消和同名拒绝已接隔离 TS3。键入前缀定位在 1 秒后重置。原版工具栏的 `TSIcon.Upload` 使用同一 SVG 路径，四个工具按钮的实测大小均为 22 × 26 CSS px。原版权限提示位、粘贴、目录批量上传、私聊附件和文件预览待对照。 |
| Quick Info、Detailed Info、应用传输队列 | [file-transfer-inspector.js](../../../public/js/file-transfer-inspector.js)、[file-transfers.js](../../../public/js/file-transfers.js)、[channel-downloads.ts](../../../server/src/channel-downloads.ts) | 部分。按原版代码偏移 3590488、3613637 接入服务器传输统计和三种范围。上传及下载队列默认各并发 3，关闭频道面板继续传输，下载完成由网桥验证，支持确认取消、重试、历史单项删除和确认清除。浏览器历史保存在当前页面内。采样曲线、原生权限提示和所有状态的像素差分待对照。 |
| `SettingsFileTransfer` | [settings.js](../../../public/js/settings.js)、[transfer-preferences.js](../../../public/js/transfer-preferences.js)、[transfer-bandwidth.ts](../../../server/src/transfer-bandwidth.ts) | 部分。按原版 General 与 Transfer Limits 接入两种主题、默认并发 3/3、合计上限 10、0.5 MiB/s 调节步长和实时生效的分方向会话总限速。支持保存对话框的同源安全上下文可逐次选择下载文件。浏览器默认路径由浏览器提供，网页还缺原版的固定下载目录管理。 |
| `pauseTransfers`、`resumeTransfers`、`forceStartTransfer` | [file-transfers.js](../../../public/js/file-transfers.js)、[resumable-download.js](../../../public/js/resumable-download.js)、[resumable-upload.js](../../../public/js/resumable-upload.js)、[file-transfer-init.ts](../../../server/src/file-transfer-init.ts) | 部分。浏览器选择本地文件的下载路径用 TS3 `seekpos` 与 HTTP 206 续传。上传通过 `ftstop delete=0` 保留片段，按 TS3 确认的实际偏移发送尾部。并发已满时等待同方向任务暂停，再强制开始。已暂停上传的取消撤销当前会话内的恢复资格，保留服务器片段。浏览器自身下载管理、系统文件对话框与跨会话恢复仍待对照。 |
| 完成通知和系统下载位置 | [main.js](../../../public/js/main.js)、[file-transfer-inspector.js](../../../public/js/file-transfer-inspector.js)、[settings.js](../../../public/js/settings.js) | 部分。对应原版偏移 1079217，文件页正在显示时抑制重复完成通知，离开文件页后在通知中显示文件名、大小与上下行图标。上传通知可打开原频道文件页。下载通知中的原版系统文件打开与打开文件夹操作仍待对照。 |
| `ts-contacts-list`、`ts-matrix-contacts-filter`、`ts-presence` | [directory.js](../../../public/js/directory.js#L429)、[protocol.ts](../../../server/src/protocol.ts#L57) | 缺失。网页的在线成员来自 TS3，账户联系人、状态、资料与分享属于独立链路。 |
| `chat-view-matrix`、`ts-create-group-chat`、语音和呼叫事件 | [protocol.ts](../../../server/src/protocol.ts#L57) | 缺失。Matrix／Homebase 账户会话、群聊、邀请、活动历史和呼叫模型未接。 |

## 05 语音、音效和媒体

| 原版入口或组件 | 网页对应 | 状态与差距 |
| --- | --- | --- |
| TS3 频道语音、发言和客户端图标过渡 | [audio.js](../../../public/js/audio.js#L144)、[main.js](../../../public/js/main.js#L842)、[teamspeak.css](../../../public/css/teamspeak.css) | 已接入核心。已有双向 Opus 及发言过渡；发送固定 Opus Music，仅接收 Opus Voice 和 Music。 |
| 原版麦克风、输出静音与 TS 状态广播 | [main.js](../../../public/js/main.js#L950)、[protocol.ts](../../../server/src/protocol.ts#L7) | 部分。网页会控制本地音频，但 TS3 设备和静音状态还没有广播路径。 |
| 音量和成员增益 `master-fader`、`ts-client-volume` | [main.js](../../../public/js/main.js#L629)、[main.js](../../../public/js/main.js#L1457) | 已接入核心。本地总输入、总输出、成员增益与静音可用；原版设备和控制选项待核对。 |
| `audio-device-selector`、`ts-audio-device-recovery`、`ts-settings-audio-test` | [settings.js](../../../public/js/settings.js#L408)、[audio.js](../../../public/js/audio.js#L191) | 部分。用浏览器默认设备；缺输入输出选择、设备重连、麦克风试听和自测。 |
| 降噪、回声抑制、自增益、VAD 和延迟 | [audio.js](../../../public/js/audio.js#L1)、[audio.js](../../../public/js/audio.js#L191) | 部分。网页固定浏览器音频处理参数和检测阈值，未接原版可调项。 |
| 全局 PTT、Push-to-Mute、快捷键配置文件 | [settings.js](../../../public/js/settings.js#L420)、[main.js](../../../public/js/main.js#L1007) | 部分。支持页面内 PTT 和三个按键预设；原版系统级行为及其他动作需要相应桌面接入。 |
| `manage-whisper-lists`、`ts-whisper-history-menu`、请求发言权限 | [whisper-lists.js](../../../public/js/whisper-lists.js)、[whisper-voice.ts](../../../server/src/whisper-voice.ts)、[whisper-sync.ts](../../../server/src/whisper-sync.ts) | 部分。已有指定成员、频道、组范围和网页身份同步。发言权限请求和取消已有桥接。原版接收历史、账户同步及全部范围的双端实测仍待验。 |
| `ts-server-recording`、录音状态和时间线 | [recording-workspace.js](../../../public/js/recording-workspace.js)、[recording-model.js](../../../public/js/recording-model.js)、[recording-workspace.css](../../../public/css/recording-workspace.css) | 部分。已接 Multitrack/Master/Both、真实 PCM16 WAV、暂停不写盘、目录句柄恢复、500ms live edge、动态 Ruler、独立 `.ts-mixer-playhead`、Gone、混合器 fader/mute、条件录音菜单、客户端树 REC、底部状态和共享写盘预算。普通浮动菜单按 MSI 模板对齐到 `360 x 186`，写盘丢弃 warning 状态为 `360 x 236`。录音热键首次创建隐藏工作区时不会关闭 Server Information，也不会清空目录句柄或重复弹目录选择器。原版同状态整页差分、隔离 TS3 双端录音、2027 真实访客音频实收和原生 C++ 队列容量仍待验收。 |
| `ts-screenshare`、`ts-video-settings`、媒体呼叫和观看者管理 | [settings.js](../../../public/js/settings.js#L228)、[protocol.ts](../../../server/src/protocol.ts#L7) | 缺失。需要各自的媒体和连接协议。原版部分能力还依赖平台会话。 |

## 06 设置、通知和桌面集成

| 原版入口或组件 | 网页对应 | 状态与差距 |
| --- | --- | --- |
| `ts-settings-view`、分类与页面路由 | [settings.js](../../../public/js/settings.js#L228) | 部分。14 项导航有 7 页可打开。账户、隐私、视频、密语、文件、系统和远程应用为禁用入口。 |
| 语言、显示和主题 | [settings.js](../../../public/js/settings.js#L375)、[main.js](../../../public/js/main.js#L365) | 部分。深色、白色、系统和中英文已接。窗口缩放、其他语言以及外观高级选项缺失。 |
| 聊天工具栏三态、事件过滤、时间格式 | [settings.js](../../../public/js/settings.js#L430)、[main.js](../../../public/js/main.js#L1558) | 已接入核心。已实现隐藏、动态、固定，及事件显示和时间格式。其余聊天偏好仍待逐项补齐。 |
| `ts-notification-settings`、`NotificationsCenter`、事件声音映射 | [settings.js](../../../public/js/settings.js#L443)、[main.js](../../../public/js/main.js#L1547) | 部分。已有戳一戳音、切换音、事件列表和满员警告。缺原版逐事件矩阵、通知输出设备、独立音量和完整通知中心。 |
| 原版录音、断线、被踢、权限等音效资源 | [public/sound](../../../public/sound)、[音效资源表](ts6-web-assets.csv) | 部分。网页集成有限的声音，资源是否逐字节相同见资源表。 |
| OS Specific、托盘、锁屏静音和任务栏通知 | [settings.js](../../../public/js/settings.js#L228) | 缺失。浏览器版目前无对应的 Windows 桌面生命周期。 |
| Remote Apps、桌面扩展和自动菜单 | [settings.js](../../../public/js/settings.js#L228)、[protocol.ts](../../../server/src/protocol.ts#L7) | 缺失。网页只有扩展分类入口，现有网桥无对应执行或配置接口。 |

## 07 网桥消息逐项对应

| 网页协议 | 原版功能入口 | 现状 |
| --- | --- | --- |
| `connect`、`connected` | `startConnection` 和原版连接处理器 | 建立 TS3 访客会话，服务端回传身份、频道和成员 ID。 |
| `disconnect`、`disconnected` | 断开、踢出与原版连接状态机 | 显式断开结束网页会话。SDK 网络断开回传 `reconnect: true`，踢出和封禁回传 `false`。网页按 2,000 ms 自动重试并可取消，恢复时保留工作区并优先回到原频道。 |
| `refresh`、`channels`、`clients` | 服务端树快照与增量事件 | 已有快照和部分成员增量。频道和成员的属性、权限及完整增删改移模型缺失。 |
| `serverInfo` 请求及响应 | `ts-info-edit-server`、`RequestProperties` | 只读概览，含名称、人数、版本、平台和运行时间等；不含编辑接口。 |
| `join`、`joined`、`joinFailed` | `tryJoinChannelAndShowPasswordPrompt`、`MoveToChannel` | 已有 UI 状态、错误关联、781 密码提示及 777/778 警告。 |
| `clientEnter`、`clientLeave`、`clientMoved` | TS6 树节点及频道活动事件 | 基础增量已接。成员改名、组变化、踢出等细分表现和权限缺口另见上表。 |
| `chat`、`textMessage` | 频道、私信和服务器消息 | 网桥可转发 TS3 文本。网页主编辑器默认发频道，私信从成员菜单发，收信共用日志。 |
| `poke`、`poked` | `doPoke` | 已有发送、显示和提示音；原版通知中心、用户上下文和配置未全接入。 |
| `startTalking`、`stopTalking`、`clientTalking` | 原版客户端发言和静音状态 | 类型存在。网页当前用接收的语音包驱动发言动画，网桥分发器没有处理两个上行状态声明。 |
| `0x03`、`0x04` 二进制帧 | TS3 音频传输与 TS6 音频层 | 已带 Opus 音频与发送者 ID。密语路由、录音状态、视频和屏幕共享无对应帧。 |
| `error` | 原版错误消息表、通知和专用弹层 | 有通用错误、密码、满员和重连中的频道满员回退。其余错误路径、权限和主机消息还需逐项接入。 |

消息表对照的是 [当前声明](../../../server/src/protocol.ts#L7)、[网桥分发](../../../server/src/session.ts#L149) 和 [网页接收分支](../../../public/js/main.js#L725)。界面存在菜单或设置入口时，仍要以消息和运行时代码判断是否已接通。

另将原版界面直接引用的 338 个 `tsclient_internal` 成员逐项列出，包括 610 个引用位置。它们按 TS3 会话、管理、身份、设备、文件、桌面和平台服务分别指向网页实现或缺口证据。[逐原生接口对照](ts6-web-native-api.csv)

## 08 原版样式、语言和资源定位

| 原版来源 | 网页对应 | 对照结果 |
| --- | --- | --- |
| 主题 CSS 动态插入的 `--tsv-bg`、`--tsv-shaded-bg`、`--ts-new-header-bg` | [teamspeak.css](../../../public/css/teamspeak.css) | 深色基准 `#2b3346`、`#222a3c`、`#121a2c` 对应网页背景、面板、顶栏；白色对应 `#f5f5f5` 和 `#ebebeb`。各容器组合仍受实际布局影响。 |
| `explicitClick` 和发言 CSS 开始／结束状态 | [main.js](../../../public/js/main.js#L1150)、[teamspeak.css](../../../public/css/teamspeak.css#L179) | 300 毫秒同频道双击、发言开始 5 毫秒与结束 150 毫秒有对应。原版全局选中和详情区域还含其他状态。 |
| 密码菜单的标题、输入控件、错误行与局部动画 | [workspace-actions.css](../../../public/css/workspace-actions.css)、[workspace-actions.js](../../../public/js/workspace-actions.js#L244) | 已对齐关键交互和测得外框尺寸。原版合成层与局部色差见验收。 |
| `error.generic` 与 `channel.error.max_clients_reached` | [index.html](../../../public/index.html#L174)、[main.js](../../../public/js/main.js#L26) | 中英文逐句对齐。深色提示外框位置和尺寸已对齐，底层内容仍有差异。 |
| `en.json`、`zh_Hans.json` | [main.js](../../../public/js/main.js#L20)、[settings.js](../../../public/js/settings.js#L23)、[workspace-actions.js](../../../public/js/workspace-actions.js#L1) | 原版分别有 3,266 与 3,237 个键。网页从多个模块提供已实现功能的文案。表格中的同义功能映射需要结合行为判断，键名相同与否不能代表完整覆盖。 |
| SVG、WAV、字体和其他静态图像 | [逐资源对照](ts6-web-assets.csv) | 已按 SHA-256、图标路径指令及规范化名称做逐条对照。三种证据强度不同，资源存在不代表运行时可见。 |

## 可复核范围

原版组件为编译后的 Vue 渲染层。CSV 的定位使用 `main.js` 中从 0 开始、按 JavaScript 字符串计算的 UTF-16 偏移；注册名给出宿主与对应位置。注册名、组件定义和普通过渡名是不同记录口径。源文件 SHA-256、字段含义和计数见下方。原版 `tsclient_internal` 的调用可定位到使用处，安装包内编译的 C++、系统和服务端实现需按接口与行为验证。

同名图标只证明网页 sprite 中有可对应符号。标题、配色、圆角、透明背景、布局位置和动效仍以各页面同状态截图及操作实测验收。运行态结果沿用已有记录，此表没有把已有测试扩展到尚未验证的分支。

| 验证项 | 结果 |
| --- | --- |
| 用户提供的 MSI SHA-256 | `e6756ac30872dc0091266fe7b3b8baf563333fc082d46d7b0add67248cec0fc1` |
| 解包 `html/client_ui/main.js` SHA-256 | `352683c3eb1d674c6b0fe098ec8ba132b696739a33424080c9266b751de41537`，8,363,942 字节，语法诊断 0 |
| 解包 `html/client_ui/main.css` SHA-256 | `ae349aa2f33da6ae6e638c211e758e9a6cd1da2d07399701453a52ed7a2ac72d` |
| 组件定义与注册 | 217 个定义名、235 处命名位置，276 个字面注册名、1,033 个注册位置。独立平衡括号扫描复核了注册位置数。 |
| 动态与匿名入口 | 组件表共 814 行。除 559 行初始定义、注册、别名与动态配置外，另列 251 个有字面渲染调用的名称，涉及 1,918 处调用。另有 4 个名称及 7 处调用待归因。 |
| 原生宿主调用 | 338 个直接成员名，610 处引用。逐项标出调用组、现状和网页或网桥依据。动态属性与宿主二进制实现另有边界。 |
| 文件资源 | 834 条。图标 403、提示音 61、字体 63、其他图像 307。整文件哈希相同 6 条、SVG 路径相同 74 条、同名候选 7 条。 |

定位方法是用 TypeScript JavaScript 语法树检查组件选项对象及字面 `components` 注册。CSV「模块和绑定」显示可定位的 webpack 模块和注册表达式。「相近定义」是同名或规范化后相近的定义，异名与动态数组仍从挂载点、渲染分支、模块和字段名复核。 `components:Ci` 是原版聊天事件表，两个图表的 `components` 字段另作非组件用途记录。原版缺少 source map，文件名、模块号和偏移只对应上述构建。

组件和注册项可能多次指向同一功能，CSV 记录数和状态数不用于换算功能完成率。具体已实现和缺失判断，以本页按行为核对的表项为准。

## 09 频道文件表操作

| MSI 中的 `main.js` 定位 | 网页与网桥 | 隔离实测与缺口 |
| --- | --- | --- |
| 3605102 附近的文件行菜单、选区菜单和改名输入；3577375 的提交与回滚 | `public/js/channel-files.js` 文件菜单与行内编辑；`moveChannelFile` 到 `ftrenamefile` | 双向改名读回，文件扩展名前的初始选区、同名覆盖与权限拒绝。错误通知回显 TS3 数字码，来源文件名称保留。 |
| 3596858 的路径栏落点，3578138 附近的文件夹落点，3603676 的拖动载荷 | 同频道拖入目录、父目录行或路径栏 | 实测网页拖入子目录，由原版读回。 |
| 2099820 的频道落点校验，3927347 的整行高亮，3930690 的跨频道根目录移动及密码弹窗 | 频道树 `bindFileTreeDrop` 与 `askMovePassword`，网桥 `ftrenamefile` 分别传源 `cpw` 与目标 `tcpw` | 双端分别移动至受保护目标及互相读回，核对取消、无密码目标、同频道拒绝、错密重试。成功或非密码失败均打开目标，失败通知显示在来源频道。 |
| 3606736 的单项与多选确认，3576861 的删除提交，2029173 的原生模型桥 | `deleteChannelFile` 到 `ftdeletefile`，确认框与多选 | 取消无删除命令，确认后原版读回，文件与文件夹多选删除，密码拒绝后取消整批。 |
| 同一行组件的 `copyURLButton` | TS3 地址、频道、文件元数据组成 `ts3file://`，锁定网桥可配置公开的地址与 UID | 已验证剪贴板中是隔离语音服 19985。 |
| 2030033 的目录递归、3575350 附近的选择目录与任务派发、4675043 的默认目录设置 | `planChannelDownloads` 生成相对路径，将每个文件交给已有的暂停、续传和并发队列，文件传输设置用 IndexedDB 保存目录句柄 | 同一 TS3 文件目录经两端读取并核对字节。网页恢复已授权句柄、支持取消选择、保留父目录且不创建空目录。浏览器设置显示并复制目录名称。无 File System Access 的多级目录下载和真实系统选择器尚未验。 |
| 1016150 附近的通知时长、合并和待显示队列，2599730 的关闭手势，2752010 的频道内容通知挂载 | `public/js/channel-file-notices.js`，挂载在文件工作区标题下方。改名与删除利用 WS 返回的 `fileErrorCode`，移动与其他操作显示对应说明 | 深浅两主题同尺寸原版与网页截图。真实权限失败覆盖五种请求，核对显示时长、来源频道、合并和三种关闭方式。其他通知入口、全部错误及像素验收仍在推进。 |
| 3579381 递归读取目录，3579978 接收系统拖放，3621819 引入 `TSChatDropzoneOverlay`，3260246 渲染提示 | `public/js/channel-upload-plan.js` 在 drop 事件内取得入口，递归生成本地计划，`channel-files.js` 按父子顺序创建目录并复用上传队列。投放时固定目的地。 | 相同隔离 TS3 实测嵌套目录、零字节、空目录、同名目录中止和网页逐字节读回。网页先读取本地计划，原版边建远端目录边读取本地条目。两套主题在相同视口与缩放对照。 |
| 2029173 将选区一次交给宿主 `deleteFiles`，3576861 按结果更新表格或显示选区总数 | `channelFileBatchDelete` 能力打开后，单个 `deleteChannelFile` 请求带完整选区，网桥发一条带多组 `name` 的 `ftdeletefile`。未公布能力的网桥保留逐项调用。 | 同服实测中间路径失效回报 2054，前项已从 TS3 删除，后项保留，双方显示选区总数。网页显式刷新后完成第二批删除。 |

## 10 客户端权限行

| MSI 中的 `main.js` 位置 | 网页实现与验收情况 |
| --- | --- |
| 1387294 依据两种 `permission_list` 权限展示对应工作区入口 | 权限数据读取仍由实际语音身份向 TS3 发起。临时普通访客实测两种列表读取都被拒绝。 |
| 4354600–4365200 渲染已分配值、加载后允许 Add 或 Remove，复制权限名，双击新增及直接切换布尔值 | 网页将 Add、Remove、Negate、Skip、Copy 接入现有菜单框架并使用原版图标。2027 夹具验证了菜单次序、鼠标入口、复制的标识、初值 1、布尔值添加、Negate 写入、频道组标志隐藏和写入参数。权限行不再添加原版没有的名称 `title` 或行焦点，并恢复原模板的 `.ts-permission-actions.tsv-reveal-on-hover` 对应动作：已授予显示 Delete，未授予显示 Add，`i_icon_id` 未授予显示 ServerIcons。原版后端写入错误由服务器反馈。授权原版同服对照待验证。 |
| 4348418–4351350 的 `ts-input-as-text`、4355549 的整数转换和 4363414 的权限行绑定 | 数值在行内编辑。新项默认 1，聚焦全选。Enter 抬键或普通失焦提交，Esc 取消。输入按原版整数规则处理，限制在 ±999999999，失败恢复已分配值或撤销临时新增。网页用受控报告和拒绝回包验收两个作用域。 |
| 4359007 从权限行打开图标弹层，3632400–3634278 定义选取、清除和网格，2180047 处理内置图标 | 网页用原包的轻量图标弹层布局。`i_icon_id` 未授予时 Add 和双击都使用 `server_icons`，选择后显示实际预览并保留 Negate/Skip。服务器图标目录和预览接现有传输协议。权限值用有符号表示，读取文件名用无符号表示。弹层清除写入 0，行菜单移除删除整个赋值。上传入口使用内容 CRC32 并保留重名拒绝。真实隔离服已测普通访客读取目录和上传被拒，单张预览可取回。授权目录、赋值及上传的原版实机截图待验。 |

## 11 独立服务器图标工作区

本节偏移以仓库 MSI 内 `main.js` 的 UTF-8 字节计。

| 原版入口和状态 | 网页实现与验收情况 |
| --- | --- |
| 1551663 服务器右键 Management，4323413 Server Info 能力判断，4333868 图标管理按钮 | 以语音会话的 `b_icon_manage` 控制入口。信息视图目前只有图标这一项管理能力，因此访客时不显示该入口。同一隔离服实测普通访客隐藏入口，设置和删除请求均被网桥拒绝。 |
| 4297583 起模块 33609 的独立页面、视图模式、上传和刷新 | 工具栏和图库接入 `server-icons-workspace.js`。四档 16、22、33、55 CSS px，默认 33。真实隔离服取回并渲染图标。管理员视觉差分和授权上传待验。 |
| 模块 33609 的 `ctxMenu` 与四个目标子菜单，原包里的 `BookmarkEdit` 指向 `bookmarks` | 原版菜单次序、箭头、返回、目标标题、层级及三枚入口图标已接入。目标可用时读取现有图标 ID。受控浏览器验收服务器组、频道组、频道、客户端和服务器五个目标，正式写入仍由 TS3 决定。 |
| 模块 33609 的 `removeIcon`、`deleteIcon`、`deleteAllIcons` | 区分服务器图标设为 0 与删除图库文件。取消时不写入，批量删除遇到首个错误后停止。自动检查核对 TS3 命令和 ID 符号转换。 |

## 12 服务器封禁列表

本节偏移以仓库 MSI 内 `main.js` 的 UTF-16 代码单元计。

| 原版入口和状态 | 网页实现与验收 |
| --- | --- |
| 1096466 注册 BanList，1512399 服务器右键入口，4285365 服务器信息入口 | 连接建立且具有 `b_client_ban_list` 时显示「管理 → 显示封禁列表」。服务器信息管理区域按能力显示按钮。旧网桥通过 `serverBans` 配置能力隐藏入口。 |
| 1882028 列表管理器，4234389 分页选项，4237659 三秒刷新间隔，4239825 列表模板，4241907 分页栏 | 默认 25 条，支持 10、25、50、100、200，保留 TS3 顺序。显示匹配模式、原因和按需展开的创建者、到期时间与执行次数。 |
| 4230173 创建／编辑模板，4226701 输入验证，4227452 原创建时间与余数，4228576 提交与回读 | 表单按 Name、IP、myTS ID、UID、Reason、Duration 排列。支持秒至年与永久，按时长权限筛选选项。编辑保留原到期时间的计算基准，先校验，再按原版次序删除旧规则和新增替代规则。第二步失败时保留输入，提示旧规则已删除。 |
| 4237789 清空列表，4238224 单条移除 | 清空需要常驻确认，删除一条可关闭未来确认。隐私页重置确认同时恢复删除封禁提示。所有网桥动作使用当前语音身份。 |

## 13 服务器临时密码

本节偏移以仓库 MSI 内 `main.js` 的 UTF-16 代码单元计。

| 原版代码位置 | 网页实现与验收 |
| --- | --- |
| 1097478 注册 TempPws，1512541 服务器右键，4285516 服务器信息入口 | 连接后检查全部管理或仅本人管理权限。右键菜单和信息页管理区域接入临时密码列表，旧网桥通过 `serverTempPasswords` 能力字段隐藏入口。 |
| 4777224 删除权限，4777967 复制，4778344 详情，4780450 列表 | 按服务端顺序显示密码、频道图标与名称。展开顺序为描述、创建者、起止时间。提供复制与按权限删除。取消与记忆确认状态已在受控浏览器验证。 |
| 4768843 时长上限，4770435 默认频道，4771031 频道菜单，4773686 表单 | 按原版字段顺序显示 100 字符输入、递归频道菜单和时长。默认频道、默认一年、六档时长及空密码禁用已接入。 |
| 1904666 校验频道密码，2183940 请求列表，2184200 删除，2184347 创建，4771513 创建分支 | 使用当前语音身份。真实隔离 TS3 核实 `verifychannelpassword` 的 `password` 参数为 SHA-1 Base64，错密返回 781。ServerQuery 创建的唯一临时密码让网页进到指定加密频道，已清理。语音端授权创建、删除和原版实机差分待验。 |

## 14 服务器信息与欢迎消息

本节偏移以仓库 MSI 内 `main.js` 的 UTF-16 代码单元计。

| 原版代码位置 | 网页实现与验收 |
| --- | --- |
| 1322964 服务器头部点击，4276780 欢迎内容字段，4292283 欢迎卡片 | 点击服务器标题打开右侧信息工作区，欢迎消息位于横幅下方，无额外标题。空字符串显示 MSI 本地化占位。卡片与文本区域使用 MSI 的色值、边距和普通／斜体字体原文件。 |
| 2180840 请求服务器属性，1533365 入服欢迎事件 | 普通语音客户端从 `initserver` 取得初始内容，并在收到 `notifyserveredited` 后用 `servergetvariables` 请求新属性，合并 `notifyserverupdated`。同一隔离服原版和网页实测都收到更新，入服事件未重复。 |
| 1506534 编辑入口，4292467 欢迎消息权限，2983140 原文编辑与 100 ms 失焦，4286342 保存 | 入口按 `b_virtualserver_modify_welcomemessage` 判断，工作区进入编辑后通过卡片点击或铅笔打开原文输入。1024 字符、自动增高、失焦恢复格式、取消及底栏保存已接入。TS3 决定最终写权限。受控浏览器验证草稿冲突和保存反馈，真正管理员保存与原完整服务器设置待同服验收。 |
| 2935042 统一富文本组件 | 渲染常用 Markdown 与 BBCode。已实测粗体、斜体和行间距。Markdown 与 BBCode 混用和完整富媒体格式仍待对齐。 |

## 15 服务器信息的配额、统计与底栏

本节偏移以仓库 MSI 内 `main.js` 的 UTF-16 代码单元计。

| 原版代码位置 | 网页实现与验收 |
| --- | --- |
| 4283583 属性请求，4292799 配额父组件，3554794 配额组件，1674038 二进制单位格式 | 网页使用当前语音身份读取和合并 TS3 属性。文件传输卡默认折叠，展示月度上传、下载以及各自的额度。隔离服访客实测键盘展开、128 GiB 变更时保留展开状态、额度恢复和计数与 TS3 一致。原版及网页均显示本测试服默认上限为 4 PiB。未知上限时网页仅展示已用量。 |
| 3621910 统计组件，4275575–4276960 用户、频道、时间值，4277351 图标提示 | 人数扣除查询会话。用户及频道在左，运行时间及创建时间在右。运行时间详情仅在图标处触发，延迟 350 ms。网页在 430 px 保持双列、390 px 验证单列。 |
| 4278421 地址，4278041 许可证，4315864 底栏 | 底栏显示玩家连接地址、非默认语音端口、版本与平台。隔离服实测地址及 `3.13.9 • Linux`。网页在实际提供许可证类型时才加该行，所测 TS3 未返回许可证类型。服务器提供 HTTP(S) 链接时显示附加卡片。 |
| 4292988、4293165、4293343 额外存储卡 | 头像、图标、附件的额外配额未接入。所测 TS3 未提供这些 TS6 数据。 |

原版先前在 1280 × 800、DPR 1.25 下采样。网页用相同设置对照，折叠及展开配额、统计卡和底栏的边界坐标最大相差 0.047 CSS px。原版客户端重启后失去调试端口，未取得本节刷新后的原版图像。证据见 `artifacts/ts6-msi-server-info-data-probe.json` 与 `artifacts/ts6-msi-server-facts-live.json`。

## 16 服务器设置的常规与用户限制

本节偏移以仓库 MSI 内文件的 UTF-16 代码单元计。

| 原版代码位置 | 网页实现与验收 |
| --- | --- |
| `main.js` 4295250 起的设置区，`main.css` 141092–141306 的过渡 | 从服务器信息页进入编辑。常规卡、用户数限制卡、带下边线的标题和高级切换按 MSI 模板组装。设置标题加载原包的 TS Gothic。进场使用 350 ms ease-in-out，原版进出场逐帧差分待验。 |
| `main.js` 4296409 名称、4296648 拼音名称、4297810 公共目录、4299489 用户限制、4299925 预留空位 | 接入上述字段和既有欢迎信息。后端按每字段权限及实际已取得数据返回可编辑项。拼音名称和公共目录开关只在高级模式显示，收起保留草稿。 |
| `main.js` 2180555 的属性提交与 4316069 的底部操作 | 底部以 Cancel 和 Save Options 操作。网页提交变更字段，以普通语音身份重新检查权限和读回值，在一条 TS3 `serveredit` 中发送。发生冲突可回读后保留草稿。受控管理员流程和真实隔离服访客门控均已验证，真实授权写入待验。 |
| `main.js` 4272370 的密码显示，4286342 的保存确认及后续高级卡片 | 密码已在第 17 节接入。公共目录地址、SFU、默认组、托管、带宽、防洪、其他、安全、日志及横幅编辑仍待接入。原版临时窗口当前没有可用调试端口，管理员页面截图和像素差分待验。 |

隔离 TS3 同时通过语音回包提供拼音名称、预留空位与目录开关。网页访客无编辑入口。用隔离服查询临时修改名称后，网页收到真实通知即时更新，随后恢复。证据见 `artifacts/ts6-msi-server-settings-live.json`。

## 17 服务器密码编辑与确认

| 原版位置 | 网页实现与验收 |
| --- | --- |
| `main.js` 4271884 的八星哨兵、4272370–4272567 的密码模型、4297288 的表单绑定 | 按 `b_virtualserver_modify_password` 显示密码项。受保护时使用八星哨兵。网桥只返回布尔保护状态及修订，网页不从服务器获取旧密码。哨兵前缀不产生写入。 |
| `main.js` 4286342–4286809 的添加、修改、移除分支 | Save Options 右侧锚定 200 CSS px 的警告浮层，保留原版三条英文确认文案并使用主题对应的红色按钮。取消及 Esc 保留草稿，不触发保存。网页使用浏览器对话框处理焦点和键盘。浏览器受控授权已验。 |
| `main.js` 2180555 的 `setServerProperties`，`TeamSpeak.dll` RVA `0x14d0769` 的 `serveredit` 构造 | 新密码随保存发送，语音身份重新检查权限及保护标志。服务器编辑事件递增会话修订，用于保护状态不变的外部修改。网桥不会把密码放入保存回包或服务器信息。隔离服确认访客写入被拒、外部设置经真实通知刷新。授权的网页语音写入和原版管理员像素验收仍待完成。 |

## 18 默认组选择器

| 原版代码位置 | 网页实现与验收 |
| --- | --- |
| `main.js` 4282336–4283017 默认组 getter，4300750 附近的 `ts-widget-grid` | 高级设置中按服务器访客、频道访客、频道管理员顺序显示三个不可搜索的单选下拉。服务器组和频道组分开读取，只使用 `type=1` 普通组。目录按 `sortid` 和数字组 ID 排序，`savedb=0` 显示原版 ` [temp]` 后缀。 |
| 原版 `multiselect` 的 Arrow、Enter、Escape、Tab 行为 | 网页支持鼠标、上下方向键、Home、End、Enter 选择、Escape/Tab 关闭不改值。下拉会在内容区域上方或下方打开，并受滚动区域高度限制。隐藏高级区再打开时保留选择。 |
| `main.js` 2180555 `setServerProperties` | 后端按三个独立修改权限读取目录，保存前检查候选 ID 属于对应组目录。隔离 TS3 实测复制三种等权限测试组、实时修改三个默认 ID、访客写入拒绝、恢复和清理。网页受控回包验证临时组标记、键盘、窄屏、冲突重读保留仍有效选择。 |

证据见 `artifacts/ts6-msi-default-groups-live.json`、`artifacts/ts6-msi-web-default-groups.png` 和 `artifacts/ts6-msi-web-default-groups-narrow.png`。


## 19 Hosting 设置

| 原版代码位置 | 网页实现与验收 |
| --- | --- |
| main.js 4303263 附近的 Hosting 卡片、locales 中的 server.edit.host_button.* | 高级设置按 MSI 顺序显示按钮图片 URL、按钮点击 URL 和按钮标签。输入长度分别为 512、512 和 50。 |
| main.js 4303263 附近的 hostMessage、hostMessageSegments 与 onHostMessageSegmentChanged | 显示主机消息、说明和四种单选模式。模式 0 为禁用、1 为记录、2 为弹窗、3 为强制断开。网页通过既有 changes/expected 提交数字值，键盘焦点和冲突重读保持。 |
| TS3 virtualserver_hostbutton_*、virtualserver_hostmessage、virtualserver_hostmessage_mode | 隔离 TS3 实测五个字段的真实改动、ServerQuery 读回和恢复。当前 TS3 没有向普通观察客户端发送这些字段的 notifyserveredited 行，因此通知项单独记为未观察，属性读回已通过。网页受控回包验证字段显隐、长度、模式选择和提交参数。 |

证据见 artifacts/ts6-msi-hosting-live.json、artifacts/ts6-msi-web-hosting.png。


## 20 Bandwidth 设置

| 原版代码位置 | 网页实现与验收 |
| --- | --- |
| main.js 4307900 附近的 Bandwidth 卡与 server.edit.filetransfer.legacy.speed_limit.* | Advanced 区显示旧式下载、上传速率限制，单位为 KB/s。原版的 -1 无限值保留。 |
| main.js 4307900 附近的 server.edit.filetransfer.quota.* | 显示下载和上传配额，单位为 MiB。输入 -1 表示无限。字段按 TS3 的真实字节值转换，保存时转换回协议值。 |
| TS3 virtualserver_max_*_bandwidth 与 virtualserver_*_quota | 隔离 TS3 实测 4 KB/s、7 KB/s、128 MiB、256 MiB 的写入读回和恢复。网页前端受控回包验证四字段、单位和 -1。 |

证据见 artifacts/ts6-msi-bandwidth-live.json。


## 21 Security 与 Logging 设置

| 原版代码位置 | 网页实现与验收 |
| --- | --- |
| main.js 4312400 附近的 Security 卡、server.edit.security.identity_level 和 voice_encryption | 高级区显示最低身份安全级别和语音加密模式。身份级别范围从 8 开始。加密模式顺序按 MSI 为全局禁用 1、全局启用 2、按频道配置 0。 |
| main.js 4313500 附近的 Logging 卡、server.edit.logging.* | 显示用户、频道、服务器、文件传输、权限和 ServerQuery 六项复选框，按 MSI 顺序排列。 |
| TS3 virtualserver_needed_identity_security_level、codec_encryption_mode、min_clients_in_channel_before_forced_silence、log_* | 隔离 TS3 实测安全和六项日志字段的真实写入与恢复。网页受控回包验证 Security、Logging 控件和模式选择。强制静音数值已接入协议映射，完整 Flood Protection 卡片仍待完成。 |

证据见 artifacts/ts6-msi-security-logging-live.json 与 artifacts/ts6-msi-web-logging.png。


## 22 Flood Protection 设置

| 原版代码位置 | 网页实现与验收 |
| --- | --- |
| main.js 4308450 附近的 Flood Protection 卡片 | Advanced 区显示每周期减少点数、阻止命令所需点数、阻止 IP 所需点数，顺序和说明按 MSI。三个输入最小值为 1。 |
| TS3 antiflood_points_* 属性 | 隔离 TS3 实测 7、170、280 的真实写入和恢复，网页字段映射使用 antiflood 权限和 serveredit。 |
## 23. Miscellaneous 与 Host Banner

| MSI / 原版字段 | TS3 wire / 读回 | 网页实现 | 证据与边界 |
|---|---|---|---|
| Host Banner image URL | virtualserver_hostbanner_gfx_url | server-settings.js 高级 Host Banner 卡片 | artifacts/ts6-msi-host-banner-live.json，真实写入、读回、恢复通过 |
| Host Banner click URL | virtualserver_hostbanner_url | 同上 | 同上 |
| Host Banner refresh interval | virtualserver_hostbanner_gfx_interval | 0 表示关闭，非零小于 60 秒在控件层阻止保存 | 同上。TS3 普通观察客户端无对应编辑通知 |
| Host Banner adjustment | virtualserver_hostbanner_mode，0/1/2 | 不调整、拉伸、保持长宽比 | 同上 |
| Priority Speaker volume modifier | virtualserver_priority_speaker_dimm_modificator | Miscellaneous 数字字段，按数值读回 | artifacts/ts6-msi-misc-live.json，TS3 返回四位小数，数值等价通过 |
| Empty temporary channel delete delay | virtualserver_channel_temp_delete_delay_default | Miscellaneous 秒数字段 | 同上 |
| Advanced permissions | b_virtualserver_modify_hostbanner 及对应字段权限 | 后端 allowedFields 按真实 permget 过滤 | server-settings.test.ts 覆盖字段集合与 wire 映射 |
| Original visual state | 原版设置工作区 | 网页设置工作区 | 2027 浅色截图已保存。原版管理员同屏截图和逐像素差分待原版调试端口及授权管理员身份恢复 |

### 23.1 本批运行回归

- MSI SHA-256 E6756AC30872DC0091266FE7B3B8BAF563333FC082D46D7B0ADD67248CEC0FC1 仍是唯一基准。
- npm test 通过 151 项，npm run typecheck 通过。
- 2027 PID 28724 使用 127.0.0.1:9987，双访客回归通过。
- 生产 TS3 PID 9416 从 2026-12-03 11:28:07 持续运行，UDP 9987 未重启。

### 23.2 Server Information Host Banner

| MSI / 原版机制 | 网页实现 | 验证 |
|---|---|---|
| Server Information Host Banner 公开图片容器为 255 × 80，背景 `rgb(245,245,245)`，根圆角 15px | `tsv-server-host-banner-container` 与原版相同 | 原版和网页隔离 TS3 同视口均为 `(744,127,255×80)` |
| 编辑态根卡片增加 `--tsv-padding-v`，内部卡片横向内边距 10px | `.is-banner-editing` 为 8px，overlay card 为 `4px 10px 0` | 仓库 MSI CSS 和网页 computed style |
| Finish 按钮固定右侧和底部 10px，模式分段控件自然宽度靠左 | 按钮使用 10px 定位，`.tsv-bar.ts-option-row` 使用 flex，不拉伸分段控件 | reveal 中点与右下角真实指针均通过，按钮矩形不相交 |
| segmented control 的 `maxVisibleElements: 1`，当前项加 reveal | 三项 DOM，选中项隐藏，Up/Down、Enter、Escape 和焦点恢复 | artifacts/ts6-host-banner-parity-live.json |
| 调整模式 2 使用 `width:100%`，模式 1 增加 `maxHeight:300px` | 复用 bannerInlineStyle，图片 URL 变化和刷新间隔即时生效 | 真实 `serverinfo` 保存模式 1 并恢复原值 |

- 本批 `npm test` 321/321、`npm run typecheck` 和 `git diff --check` 通过。
- 2027 网桥为 PID 20392，真实 TS3 双访客回归全部通过，生产 TS3 PID 22828 与 UDP 9987 未改变。
- 原版管理员编辑态截图尚缺，当前编辑布局依据仓库 MSI DOM/CSS，公开 Banner 依据两端同视口运行时几何。

### 23.3 Server Information Host Button

| MSI / 原版机制 | 网页实现 | 验证 |
|---|---|---|
| `infoGridItems` 仅在 `properties.hostButtonUrl !== ""` 时添加第三项 | `server-facts.js` 使用同样的显隐分支 | URL 非空显示、实时更新、清空隐藏 |
| 标题取 `hostButtonTooltip`，空值回退 `universal.more_information` | 相同标题回退顺序 | 原版和网页同服标题一致 |
| 副标题直接使用 `hostButtonUrl`，单行省略 | 完整 URL 写入 `.server-fact-secondary` | 超长 URL 为 `clientWidth=187 / scrollWidth=1620` |
| 主图标固定 `O.NY.Globe`，`hostButtonGfxUrl` 不参与渲染 | 内联原版三条 path，共享 sprite 同步替换，不请求图片字段 | 浏览器无 `legacy-button.png` 请求 |
| 原版打开外链由 CEF 宿主执行 | 仅接受 `http:` 与 `https:` 的锚点 | 相对 URL、脚本、数据、文件协议均拒绝 |
| 原版字体链和 antialiased 栅格 | `Noto Sans` 字体资源及原版 smoothing 声明 | 字体 SHA-256 一致 |

- 原版卡片矩形 `(744,540.200012,255×54.400002)`，网页 `(744,540.21875,255×54.40625)`，最大差约 `0.0188 CSS px`。两端图标 `22 × 22`，hover 圆角 `8px`。
- 证据为 `artifacts/ts6-host-button-live-parity.json`、`artifacts/ts6-host-button-native-1024x615.png`、`artifacts/ts6-host-button-web-1024x615.png` 和 `artifacts/ts6-host-button-diff-1024x615.png`。
- `319 × 69` 切片任一通道异色为 21.044%，差大于 16 的通道为 16.2555%，平均通道差为 13.8116。主要剩余差来自 CEF/Chromium 文本和 SVG 抗锯齿，FP-2 未通过。

### 23.4 Host Banner 四状态矩阵

| MSI / 原版机制 | 网页映射 | 同服结果 |
|---|---|---|
| 根类 `ts-card ts-widget full no-padding tsv-server-host-banner` | 使用同一根类常量 | 四状态一致 |
| 仅图片态添加 `tsv-server-host-banner-container` | `hostBannerBodyClass(true)` | 默认态空类，图片态为同一类 |
| 公开图容器内链接先于图片 | 更新时 `prepend` 链接 | DOM 顺序一致 |
| 模式按钮最长边 22px、工具行 36px、控件 26px、圆角 4px | 同一作用域覆盖三档 display token | computed geometry 一致 |
| 默认 Banner 高度按 16px 上下区域加 55px 内容 | 1024 / 900 宽度均 255×87 | 原版与网页逐项相同 |
| 图片 Banner 高度 80px | 1024 / 900 宽度均 255×80 | 原版与网页逐项相同 |

- 原版与网页在 `1024 × 615`、DPR 1.5 和 900 × 615、DPR 1.5 下均为白色主题。默认态根矩形分别为 `(744,127,255×87)`、`(620,127,255×87)`，图片态为 `(744,127,255×80)`、`(620,127,255×80)`。
- 默认态颜色差约 0.6836%，最大通道差 11，集中在圆角抗锯齿。图片态颜色差约 14.9543%，来自同一外链图片在 CEF 与 Chrome 中的缩放重采样。不能把组件几何一致写成整图 RGB 零差。
- 矩阵文件 `artifacts/ts6-host-banner-matrix-current.json` 的 `passed=true`、`fixtureRestored=true`。并排图覆盖默认与图片两种 Banner 的 1024 和 900 两档宽度。
- 完整测试 353/353、TypeScript 和空白检查通过。2027 PID 35080 使用真实生产入口完成双访客回归，生产 TS3 PID 22828 与 UDP 9987 未中断。
- 原版管理员编辑态的同状态全图仍未取得，隐藏分段菜单的窄工作区及多语言长标签差分继续留在后续队列。

## 24. 聊天多行输入

| 原版机制 | 源码 | 网页实现 | 证据 |
|---|---|---|---|
| 自动增高 | TSChatInputTextarea 与 max-height 250px | textarea rows=1，按 scrollHeight 增高 | 2027 实测两行高度 59px |
| Shift+Enter | 保留浏览器换行 | keydown 跳过 Shift、Ctrl、Alt、Meta 与 IME | 未发送 |
| Enter 发送 | 原聊天提交 | form.requestSubmit 进入原 submit | 两行原文由第二个语音客户端收到 |

2027 回归见 artifacts/ts6-msi-2027-chat-multiline.json。原版与网页完整输入框逐像素差分仍待补验。
## 25. 连接详情中文字段

bandwidthSentLastMinuteControl 的中文标签为“控制发送速率（最近一分钟）”，与 MSI 的控制分类和英文键保持一致。连接详情单测覆盖该字段。
## 26. 成员详情国家地区名称

原版对 client_country 使用本地化地区名称。网页通过 Intl.DisplayNames 映射 ISO 代码，未知代码回退原值。scripts/ts-details-location.node-test.mjs 覆盖英文、简体中文、未知值和空值。
## 27. 原版外观页与服务器树显示偏好

原版 SettingsAppearance 实测控件顺序为默认主题、用户主题、显示大小、语言、图标查看模式、服务器显示偏好、树样式和聊天样式。网页已在 settings.js 补齐六个显示偏好，main.js 接入旧偏好兼容、实时保存和服务器树重绘。可用的国家旗帜、频道横幅和频道指挥官字段通过协议数据驱动。徽章和联系人高亮保留为数据可用时的显示分支。
## 28. 原版音频设置

原版音频页的播放设备、自动增益、回声消除、回声减弱和舒适噪音已在网页 settings.js 中具备对应键和控件。main.js 通过 tsweb:setting-change 将偏好传给 AudioEngine，audio.js 和 audio-worklet.js 负责浏览器支持范围内的处理。

## 29. 聊天与通知设置

| MSI 原版结构 | 网页映射与验证 |
|---|---|
| SettingsChat 的联系人、富文本、工具栏、Mermaid、传入聊天、系统事件、历史、24 小时和图片下载 | public/js/settings.js 采用原版顺序和默认值，兼容旧键及 TS6 的 only-simple。
| SettingsChat 的 Markdown 帮助和忽略用户列表 | 网页保留可展开帮助和空列表状态。独立帮助文档和真实忽略用户数据源待补。 |
| SettingsNotifications 的声音设备和音量 | 网页增加播放设备、默认设备、无设备和 dB 音量控件。
| SettingsNotifications 的系统消息范围 | 网页增加全局私聊、全局群聊、服务器私聊和频道聊天四个开关。
| SettingsNotifications 的 11 个声音分组和事件行 | 网页增加分组总开关、32 条事件行、三档状态、高级子事件树、右键显示高级和原版 WAV 试听。 |

2027 agent-browser 实测控件结构、分组禁用联动、通知状态持久化。现有生产 TS3 未停止。

## 30. 通知高级事件

| MSI 机制 | 网页实现与证据 |
|---|---|
| soundNotifications 的合并事件与 advanced 子事件 | settings.js 的 NOTIFICATION_ADVANCED 映射，覆盖连接、消息、频道切换、状态、审核、设置、密语、直播、通话、录音和警告 |
| 右键显示高级、父行编辑提示、子事件状态、隐藏高级确认 | notification context menu、advanced editing info、子事件三档控件和确认关闭，2027 agent-browser 已实测 |
| Disabled／Enabled／Important 数字状态 | 网页持久化为字符串化数字 0、1、2，界面文案与 MSI 对齐 |
| 系统通知两档状态 | 无通知／系统通知警报分段控件，状态描述随选择同步 |

声音试听和运行时播放现根据原版 `defaultEventType/subType` 从完整声音表选择资源。浏览器侧沿用同名 `soundNotifications` JSON 结构和数字状态。

## 31. 通知图标、设备和试听

| MSI 原版 | 网页实现 |
|---|---|
| ItemClose、Accept、ItemPin | public/ts-icons.svg 新增 item_pin，settings.js 按原版 16×16 与 22×22 视图框渲染 |
| notificationsDevice id voice | 默认值为 voice，旧 playback_device 自动迁移 |
| notificationLevel -23 | 默认值为 -23 dB，并按 dB 换算实际 WAV 音量 |
| playSoundForDefaultEvent | 61 个原版 WAV、67 条事件路由、按 dB 音量、按文件节流、静音和离开例外及输出设备路由 |

MSI 声音表引用的 57 个文件已全部存在，未映射事件保持静默。浏览器宿主仍无法完整复制桌面端系统输出设备枚举。

## 32. 通知 JSON 持久化模型

| MSI 原版 | 网页实现 |
|---|---|
| soundNotifications Array | 生成 11 个 eventCategory，32 个 coalesced group，mapper 使用原版 defaultEventType 和 subType 数字对 |
| messageNotifications Object | 生成字符串键 0、1、2、3，值为 0/1 |
| reduce() 字段 | 网页保留 groupItems、globalEnabledState、coalescedSettings、coalescedEventType、state、isAdvanced、mapper |
| load/save JSON blob | 浏览器侧使用同名 localStorage blob，平面网页键与 native blob 双向迁移 |

剩余差异是原版 tsclient_internal 的桌面存储位置和未知键保留策略，浏览器端已具备结构兼容。

## 33. 运行时声音门控

原版通过 getStateForSetting 在分组关闭、普通状态、高级状态之间选择最终 0/1/2。网页 main.js 读取同名 soundNotifications localStorage blob，连接、断开、频道与成员事件、聊天、戳一戳、权限和错误都使用对应 defaultEventType/subType。旧 notifyPoke 和 notifyChannelSwitch 仅参与迁移。
## 34. OS 与 Video 设置入口

| MSI 原版入口 | 网页实现 | 当前边界 |
|---|---|---|
| SettingsOS 的 Windows 应用程序卡片 | `public/js/settings.js` 的 `data-setting-page="os"` | 自动启动、任务栏和系统锁定回调需要桌面宿主桥接，网页保存偏好并保留确认流程 |
| SettingsVideo 的 OpenH264 与硬件加速 | `data-setting-page="video"`，开关状态写入工作区偏好并可重载恢复 | 浏览器不会因此获得桌面 FFmpeg 或 `tsclient_internal` 编码能力 |
| AV1、H.264、VP9、VP8 编码器顺序 | `video-settings.js` 读取 `public/video-coders.json`，按原版顺序渲染编码与解码后端 | 单后端选择器禁用，多后端可选择并打开齿轮工作区 |
| 编码器高级参数 | 布尔、数值、枚举参数，逐项重置和全部重置，键盘和 Escape 返回 | 参数覆盖保存到 `tsweb_video_codec_overrides_v1`，尚未驱动真实媒体编码 |

原版与网页以 1280 × 800、DPR 1、简体中文采集基础、展开和高级页的深浅主题截图。比较区域 `{x:526,y:44,w:754,h:756}` 的 `>16` 异色像素范围为基础页 1.813%–1.710%、展开页 5.975%–5.723%、高级页 5.305%–5.065%。剩余差异集中在长列表文本栅格，未达到 FP-2 的零差异门槛。2027 真实 TS3 访客回归通过，生产 UDP 9987 未停止。
## 35. Whispers 设置页面

| MSI 原版入口 | 网页实现 | 当前边界 |
|---|---|---|
| SettingsWhispers 与 `manage-whisper-lists` | 设置导航 `data-setting-page="whispers"`，复用 `WhisperListsUi` 和 `WhisperListStore` | 列表、编辑器和实时组目录走网页网桥，原版 myTeamSpeak 云列表未接入 |
| 密语目标类型和范围 | 客户端、频道、服务器组、频道组、频道指挥官、所有客户端及七种范围 | 同一隔离 TS3 的目标路由证据保留在既有组密语回归 |

2027 浏览器验证设置入口、创建列表、打开编辑器和关闭后回到主界面。

## 36. 快捷键设置与警告提示

| MSI 原版入口 | 网页实现 | 当前边界 |
|---|---|---|
| SettingsKeybind 的配置文件新增、选择和删除 | `keybind-settings.js` 维护原版配置文件结构，默认配置、活动配置、六个绑定上限、冲突检查和旧模式迁移已有自动测试 | 仅实现浏览器可用热键，原版桌面全局捕获仍属于宿主层 |
| PTT 行及 22 × 26 增删按钮 | `keybind-settings.css` 对齐 26 px 行高、原版字体栈、深色 `#1588fa` 与白色 `#22658f` | 同一 DPR 下仍有 CEF/Chromium 文本栅格差异 |
| TSNotification Warning | 主界面警告容器、五秒生命周期、五条上限、重复计数、渐变、模糊背景和关闭按钮 | 浏览器无法替代原版每个系统通知宿主事件，现覆盖网页内可达触发 |

原版和网页在 1024 × 787、DPR 1.25 下，配置文件新增按钮、PTT 行和增删按钮坐标与尺寸一致。深色 PTT 行大于 16 的异色像素为 4.877%，白色为 4.797%。警告覆盖层、卡片和关闭按钮分别为 `(270,44,754×46)`、`(327,48,640×38)` 和 `(932,56,22×22)`。匹配截图中覆盖层大于 16 的异色像素为深色 9.401%、白色 9.805%，卡片为 11.661%、11.018%。证据在 `artifacts/ts6-msi-keybind-connected-diff-1024x787.json` 与 `artifacts/ts6-msi-keybind-warning-matched-diff-1024x787.json`。

`keybind-settings.js` 已修复“选择”按钮不进入录制和重渲染丢失焦点的问题。`main.js` 在设置对话框打开时把警告层迁入顶层，对话框关闭后迁回主工作区。浏览器回归验证 F8 冲突提示、Escape 关闭设置后的保留状态和关闭按钮，结果在 `artifacts/ts6-keybind-warning-browser-regression.json`。163 项自动测试、TypeScript、脚本语法和 2027 双访客回归通过，生产 TS3 PID 9416 与 UDP 9987 未停止。

## 37. 原版通知声音资源与状态机

| MSI 原版入口 | 网页实现 | 当前边界 |
|---|---|---|
| `native/sound/default` 的 WAV 资源 | `public/sound` 保存 61 个安装包原始文件 | 浏览器不能保证全部 WAV 编解码器在各平台一致，2027 Chromium 已验证 |
| 原版 67 条 `defaultEventType/subType` 声音表 | `notification-sounds.js` 完整映射，57 个唯一文件，未映射事件静默 | Stream、Call、LocalRecording 等入口受网页现有产品能力约束 |
| Disabled、Enabled、Important 三档状态 | 读取 `soundNotifications` 分类和事件 mapper，0 静默、1 普通、2 静音或离开时播放 | 设置 UI 与 JSON 统一使用原版数字语义 |
| 设备、dB、节流与播放例外 | none 静默，dB 转线性增益，按文件节流，Important、离开及自我静音按原版例外，支持 voice 输出设备路由 | 桌面系统输出设备枚举仍需网页设备和权限适配 |
| 设置页试听 | 按完整事件键选择原版 WAV，不播放浏览器替代音调 | 2027 已验证普通项和高级子项 |

2027 在 1280 × 800、DPR 1 实测普通试听 `connected.wav`、高级试听 `connection_lost.wav`、真实连接 `connected.wav` 和入站私聊 `chat_message_inbound.wav`。四项均为 -20 dB 并路由到指定测试输出设备，关闭消息分类后不再播放。证据为 `artifacts/ts6-web-notification-sounds.png` 与 `artifacts/ts6-web-notification-sounds.json`，页面错误为空。

## 38. 权限工作区编辑能力

| MSI 原版机制 | 网页实现与验收 |
|---|---|
| 权限列表由 `b_virtualserver_client_permission_list` 与 `b_virtualserver_channelclient_permission_list` 控制可见性 | 右键工作区已按两项真实权限决定是否显示 Client Permissions 与 Channel Client Permissions |
| Client 修改力量、Channel 修改力量和 `b_permission_modify_power_ignore` | 后端通过当前语音身份的 `permget` 读取自身力量，通过 `permoverview` 读取目标所需力量。原版权限行只在目录加载完成后控制编辑入口显隐，不再用推测的修改力量隐藏整页控件，实际写入仍由 TS3 最终裁定 |
| 权限查询失败、权限缺失或字段异常 | 列表权限缺失时显示原版错误正文并隐藏搜索和筛选工具；版本 `3.12.0` 的不兼容错误优先于列表权限错误。底层查询错误同时进入通知中心 |
| `permission.flags.*.tooltip` | Negate 与 Skip 使用共享顶部提示层，指针停留 350 ms 后显示，离开或按下时立即隐藏。标记沿用 MSI 的 away/online 主题变量，不添加原版不存在的权限行或标记焦点 |
| 权限行 Add 菜单和 `i_icon_id` | 打开菜单时固定原权限行锚点，避免菜单动作执行后 `event.currentTarget` 失效；图标选择器按原行右缘定位 |

2027 的 `1024 × 625`、DPR 1.5 浏览器夹具验证 Client 与 ChannelClient 两种范围、目录加载后的 Add/Remove、`i_icon_id` 菜单锚点、Negate/Skip 350 ms 提示、`3.12.0` 优先错误态、列表权限缺失时工具隐藏、固定加载失败正文和真实底层错误通知。权限行实测为 `(764,267,240×24)`，类型栏 `36×13`，名称区 `180×19`，Negate/Skip 计算色分别为 `rgb(247,84,19)` 和 `rgb(1,192,11)`。`i_icon_id` 指针与菜单左缘均为 `784px`。证据为 `artifacts/ts6-client-permissions-ui-fixture.json` 与 `artifacts/ts6-client-permissions-ui-fixture.png`。该夹具使用受控网桥回包；同状态原版管理员权限行截图仍待补验。

## 39. 通知设置事件行

| MSI 原版结构 | 网页实现与验收 |
|---|---|
| `tsv-notifications-content-item`、`tsv-item-container`、`tsv-item-content` | 网页采用同一可见层级和 58 px 事件内容行 |
| `tsv-segmented-control` 与 `item-close`、`accept`、`item-pin` | 三档控件为 `90 × 26`，单档为 `30 × 26`，三项图标按 MSI 资源渲染 |
| 试听控件与 `phonetic-available` | 试听控件为 `57.2 × 22`，图标为 `22 × 22` |
| 右侧操作栏与高级收起按钮 | 操作栏为 `100 × 42`，高级收起按钮为 `82.4 × 22` |

原版和网页在 `1024 × 640`、DPR `1.25` 的浅色状态完成同状态几何验收，截图和数值见 `artifacts/ts6-native-notification-settings-1024x640-light.png`、`artifacts/ts6-web-notification-settings-1024x640-light.png` 与 `artifacts/ts6-notification-layout-parity.json`。67 条声音路由和 61 个原版 WAV 已由单元测试及浏览器回归覆盖，但未逐行采集 67 个原版事件截图。

## 40. 原版源码假阴性校正

本节以仓库内 `teamspeak-client.msi` 和固定解包目录中的原版 `main.js`、`main.css` 为准。此前的自动清点把旧 CSV 的状态、说明和网页证据无条件带回新表，因此源码已经接通的 API 仍可能长期显示为“缺失”。生成器现在使用显式源码校正表覆盖这些旧结论，并在 `--write` 前继续校验每个网页证据路径和行号。

| 原版 `tsclient_internal` API 与 UTF-16 偏移 | 旧自动状态 | 校正状态 | 网页入口与现有验证 | 仍需补齐 |
| --- | --- | --- | --- | --- |
| `banClient` 2125316 | 缺失 | 部分对应 | [workspace.ts](../../../server/src/workspace.ts)、[workspace-actions.js](../../../public/js/workspace-actions.js)、[member menu test](../../../scripts/workspace-actions-member-menu.node-test.mjs) | 网页提供原因和 1 分钟至 7 天的限时封禁，原版服务器上限、永久封禁和逐项失败状态未全覆盖。 |
| `createChannel` 2160393 | 缺失 | 部分对应 | [workspace.ts](../../../server/src/workspace.ts) 的 `channelcreate`、真实频道创建工件 | 临时和永久子频道已接，顶层创建、完整字段集和原版创建菜单状态仍缺。 |
| `deleteChannel` 1900011 | 缺失 | 已有核心对应 | [workspace.ts](../../../server/src/workspace.ts)、[workspace-actions.js](../../../public/js/workspace-actions.js) 与 [真实 force 矩阵](../../../artifacts/ts6-msi-web-channel-delete-race-live.json) | 直接成员、直接子频道与实时缓存校准共同决定 `force=0|1`。原版 Warning 结构、取消重开、失败重开和成功关闭父菜单已接。 |
| `getConnectionInfo` 1930113 | 缺失 | 已有核心对应 | [connection-info.ts](../../../server/src/connection-info.ts)、[connection-info.test.ts](../../../server/src/connection-info.test.ts)、成员右键连接信息 | 成员级字段、通知捕获、无效字段和 1 Hz 历史均已测，服务器级底栏采样使用独立协议。 |
| `requestServerConnectionInfo` 2183457 | 缺失 | 已有核心对应 | [connection-info.ts](../../../server/src/connection-info.ts)、[session.ts](../../../server/src/session.ts)、[main.js](../../../public/js/main.js)、[connection-info.test.ts](../../../server/src/connection-info.test.ts) | 后端发送 `serverrequestconnectioninfo` 并捕获 `notifyserverconnectioninfo`。无读取权限时降级为己方成员连接数据并标记来源，缺失字段保持 `unavailable`。底栏打开时按 1 Hz 采样。 |
| `kickFromChannel` 2124922 | 缺失 | 已有核心对应 | [workspace.ts](../../../server/src/workspace.ts) 的 `clientkick reasonid=4`、成员菜单测试 | 原版默认频道限制和实机拒绝文案仍需同服差分。 |
| `requestServerGroupList` 2092087 | 缺失 | 已有核心对应 | [workspace.ts](../../../server/src/workspace.ts) 与 [session.test.ts](../../../server/src/session.test.ts) | 目录读取已接，原版组权限编辑器未接。 |
| `requestChannelGroupList` 2092147 | 缺失 | 已有核心对应 | [workspace.ts](../../../server/src/workspace.ts) 与频道组命令测试 | 目录读取已接，频道组本身创建、编辑和完整权限页仍未接。 |
| `requestServerGroupClientAction` 2123173 | 缺失 | 已有核心对应 | `servergroupaddclient`、`servergroupdelclient` 与阈值测试 | 单人添加和移除已接，批量 API 仍另列。 |
| `requestChannelGroupClientSet` 2124298 | 缺失 | 已有核心对应 | [session.test.ts](../../../server/src/session.test.ts) 的 `setclientchannelgroup` | 原版完整组编辑器仍缺。 |
| `requestServerGroupAssignByIds` 2216899 | 缺失 | 部分对应 | 当前逐成员组操作 | 原版 JSON `version=1` 批量载荷、原子性边界和逐项错误回执未接。 |
| `requestPermissions` 2182301 | 缺失 | 部分对应 | [client-permissions.ts](../../../server/src/client-permissions.ts)、[client-permissions.test.ts](../../../server/src/client-permissions.test.ts) | 已接 `client` 与 `channelClient` 两个范围，原版服务器组、频道组及其他通用 scope 未接。 |
| `requestPermissionsAdd` 2182832 | 缺失 | 部分对应 | `clientaddperm`、`channelclientaddperm`、值与 negated/skip 测试 | 两个客户端范围可写，通用 scope 缺失。 |
| `requestPermissionsDel` 2183073 | 缺失 | 部分对应 | `clientdelperm`、`channelclientdelperm` 测试 | 两个客户端范围可删，通用 scope 缺失。 |
| `requestFileList` 2028650 | 缺失 | 部分对应 | [channel-files.ts](../../../server/src/channel-files.ts)、[channel-files.test.ts](../../../server/src/channel-files.test.ts) | 频道目录、密码与递归文件工作区已接，客户端文件和原版文件权限提示仍未接。 |
| `uploadFile` 2032571 | 缺失 | 部分对应 | [session.ts](../../../server/src/session.ts)、[file-transfer-init.ts](../../../server/src/file-transfer-init.ts)、上传测试 | 频道与图标上传、暂停、取消、续传已接，客户端文件上传和桌面本地路径仍缺。 |
| `downloadFile` 1124687 | 缺失 | 部分对应 | [session.ts](../../../server/src/session.ts)、下载测试与浏览器 Range 续传 | 频道下载已接，客户端文件、桌面固定目录和系统打开操作仍缺。 |
| `deleteFiles` 2029217 | 缺失 | 已有核心对应 | `ftdeletefile` 多路径命令与文件测试 | 文件、目录和多选删除已接，完整权限提示变体仍需差分。 |
| `moveFile` 2029426 | 缺失 | 已有核心对应 | `ftrenamefile`、源/目标频道密码与文件测试 | 改名、同频道和跨频道移动已接，原版拖放动画仍需同服确认。 |
| `setWhisperList` 2512007 | 缺失 | 已有核心对应 | [main.js](../../../public/js/main.js)、[session.ts](../../../server/src/session.ts) 与原版 VoiceWhisper 帧测试 | 直接客户端和频道目标已接，账户历史未接。 |
| `setGroupWhisperTarget` 2512198 | 缺失 | 已有核心对应 | [whisper-voice.ts](../../../server/src/whisper-voice.ts)、组范围测试与隔离服工件 | 四种组类型和七种范围已编码，完整原生交互差分仍待补。 |
| `getWhisperlists` 2496687 | 缺失 | 部分对应 | [whisper-sync.ts](../../../server/src/whisper-sync.ts) 与身份作用域同步测试 | 网页有自有同步，原版 myTeamSpeak 账户密语列表仍缺。 |
| `clearWhisperList` 2510447 | 缺失 | 已有核心对应 | [main.js](../../../public/js/main.js) 的空目标停止、[whisper-lists.js](../../../public/js/whisper-lists.js) 的释放清理 | 网页已清理活动目标，原版宿主层密语历史仍缺。 |
| `setWhisperReceiveMode` 2185776 | 缺失 | 部分对应 | [whisper-voice.ts](../../../server/src/whisper-voice.ts)、成员密语状态渲染 | 可接收并显示密语，原版账户和设置层的接收模式模型未接。 |

组件的源码校正同时替换了旧 CSV 中与真实实现矛盾的“缺失”。`ts-ban-client-dialog`、两个创建频道菜单和 `ts-info-edit-channel` 改为部分对应。`ts-info-files-channel`、权限检查器与权限行、`PermissionGroups`、`manage-whisper-lists` 和 `TSConnectionInfoGraph` 改为结构替代。`ts-info-files-client` 与 `TSChatInputFilePreview` 仍保持缺失，避免把频道文件工作区误算成客户端附件或聊天附件预览。

固定输入验证结果如下。

| 验证项 | 结果 |
| --- | --- |
| MSI SHA-256 | `e6756ac30872dc0091266fe7b3b8baf563333fc082d46d7b0add67248cec0fc1` |
| 原版 `main.js` SHA-256 与长度 | `352683c3eb1d674c6b0fe098ec8ba132b696739a33424080c9266b751de41537`，8,363,942 字节 |
| 原版 `main.css` SHA-256 | `ae349aa2f33da6ae6e638c211e758e9a6cd1da2d07399701453a52ed7a2ac72d` |
| 原始源码语法诊断 | 0 |
| 校正覆盖 | 24 个原生 API 名和 10 个组件名 |
| 原生接口状态变化 | 缺失 249 → 226，部分对应 63 → 75，已有核心对应 7 → 18 |
| 组件状态变化 | 缺失 314 → 297，部分对应 232 → 235，结构替代 166 → 180 |
| 临时生成回读 | 814 个组件行、338 个原生 API 行，CSV 表头、列宽和行数校验通过 |

生成器修改集中在 [generate-ts6-parity-inventory.mjs](../../../scripts/generate-ts6-parity-inventory.mjs)。本次没有修改仓库内 CSV、产品代码或运行服务。临时验证使用系统临时目录中的 CSV 副本，因此仓库 CSV 仍保留旧状态，下一次有意执行生成器的 `--write` 时会应用本节校正。

## 41. 剩余差异执行队列

### 浏览器直做

| 优先级 | 可执行差异 | 完成判据 |
| --- | --- | --- |
| P1 | 权限工作区的完整原生交互，包括行菜单的 Add、Remove、Copy，图标弹层，键盘焦点和只读状态。 | 使用原版固定偏移 4354600–4365200 与 1024 × 615、DPR 1.25 同状态截图，菜单次序、图标、行高和焦点路径一致。 |
| P1 | 成员与频道的右键菜单完整顺序、分隔线、图标、子菜单返回、危险色和异步组数据加载。 | 原版与网页连同一隔离 TS3，同一个真实管理员身份逐项展开并记录菜单外框、行高、锚点和权限显隐。 |
| P1 | 封禁弹层、频道创建/编辑/删除弹层的完整字段、确认、失败恢复和焦点陷阱。 | 正常、无权限、目标消失、网络失败四条路径与 TS3 数字错误在相同位置显示，页面状态不丢失。 |
| P2 | 频道文件工具栏、权限提示、粘贴上传、拖放高亮、选择框和文件错误通知的剩余原生状态。 | 两个方向、深浅主题、键盘与指针操作均使用同尺寸截图和 DOM 几何差分。 |
| P2 | 密语列表编辑器、Hold to Whisper 状态、组范围切换和无目标/跨服务器错误。 | 原版与网页使用相同列表、组、频道和成员，逐项比较控件状态、提示音和释放清理。 |
| P2 | `TSConnectionInfoGraph` 的活动文件传输视觉与同主题原始差分。 | 主图四层和 36 槽、文件传输空态、1 Hz 采样、10 px/s 滚动、层高 48/26 px、关闭后无请求均已锁定。再用真实上传和下载触发文件 SVG，并在原版与网页同主题、同 viewport 下比较活动轨道、无效值和 300 ms 过渡。 |
| P3 | 频道折叠后当前成员定位、拖放动效和滚动位置恢复。 | 多层频道、当前成员被折叠、批量多选拖放和拒绝移动均能回到原版相同节点。 |

### TS3 bridge

| 优先级 | 可执行差异 | 完成判据 |
| --- | --- | --- |
| P1 | 通用 `requestPermissions` scope，包括服务器组、频道组及其增删读回。 | 使用当前语音身份完成目录、赋值、negated/skip 和删除测试，无 ServerQuery 超级用户。 |
| P1 | `requestServerGroupAssignByIds` 的批量 JSON、逐项结果与部分失败模型。 | 两个成员、三个组和中间失败时，网页与原版收到相同的逐项状态并保持可重试。 |
| P1 | 完整 `CreateChannel` 的高级字段集，以及原版与网页同场景的删除 Warning 视觉差分。 | 删除 `force` 矩阵已在隔离 TS3 通过；继续覆盖创建高级字段和同服逐帧视觉。 |
| P1 | 客户端文件浏览、上传、下载、删除、移动及密码提示，与频道文件严格分开。 | 网页与原版共享同一客户端文件记录，双向文件逐字节一致，频道文件表格不被复用到错误 scope。 |
| P2 | 服务器级 `requestServerConnectionInfo` 的剩余原始视觉和字段补全。 | 在已通的独立协议、权限降级、1 Hz 采样和文件传输轨道基础上，用同服原版与网页对齐 `pingDeviation`、空闲时间、客户端/服务器 IP 端口等缺字段，并比较主图和两轨文件传输。 |
| P2 | `banClient` 的服务器最大时长、永久封禁和完整失败回执。 | 访问真实服务器权限值决定时长选项，原版与网页在边界时长、无权、目标已离开和永久规则上一致。 |
| P3 | 密语接收模式和非账户依赖的会话内历史。 | 开始、停止、无目标、目标离开和重连后历史与原版事件时序一致。 |

### 官方服务凭据

| 优先级 | 可执行差异 | 完成判据 |
| --- | --- | --- |
| P1 | myTeamSpeak 登录、令牌刷新、撤销、二次验证和安全恢复流程。 | 必须在用户明确授权的官方账户环境中完成，浏览器不接触客户端安全存储中的明文凭据。 |
| P1 | 原版 `getWhisperlists` 与账户侧密语列表同步。 | 网页自有列表与原版账户列表冲突、合并、删除墓碑和断开重连均有确定性结果。 |
| P2 | 账户书签、联系人、服务器发现、Homebase 和 Matrix 会话。 | 使用官方授权会话验证分页、权限、失效令牌和隐私删除，不把网页本地替代物计为完成。 |

### 桌面专用替代

| 优先级 | 可执行差异 | 完成判据 |
| --- | --- | --- |
| P1 | 全局 PTT/PTM、系统音频设备与输出路由。 | 浏览器可获得相同热键和设备的平台提供替代流程，无权限时明确降级，不伪装成桌面全局捕获。 |
| P1 | 本地下载目录、系统文件选择器、打开文件和打开所在文件夹。 | 支持 File System Access 的浏览器保留已授权句柄和目录层级，其余浏览器提示用户选择并说明平台限制。 |
| P2 | 系统通知、任务栏、自启动、托盘和多窗口宿主行为。 | 每项提供浏览器能力映射或明确标记桌面专用，网页设置不写入无效桌面偏好。 |
| P2 | 桌面编解码器、硬件加速、屏幕共享和远程应用。 | 使用浏览器实际支持的 WebCodecs/WebRTC 路径作为替代，基线截图和功能清点中不宣称原版桌面实现已复刻。 |

### Server Information Client List

| 优先级 | 原版源码行为 | 网页状态 |
| --- | --- | --- |
| 已对齐 | `main.analysis.js` 的昵称、UID、IP、首次连接、上次连接、Homebase since、总连接数复制顺序及语言包标签。 | 字段顺序、标签和可选时间行已实现，浏览器夹具读取六类展开详情并通过。 |
| 已对齐 | Refresh 使用 `tsv-bar-item tsv-action tinted`，五秒内只由逻辑层阻止重复刷新。 | 单层动作结构、图标、冷却和首次直接列表请求已实现。 |
| 已对齐 | Client List 使用 `clientdblist` 与 `clientdbfind`，默认页大小 25，选项为 10、25、50、100、200。 | 分页、搜索、offset、页大小选项和页脚隐藏分支已有单测与浏览器夹具证据。 |
| 已对齐 | 描述先 `decodeHtml`，再由 `parsed-text-render` 生成可交互链接、Markdown、剧透等节点，并使用 shorten 与移除换行模式。 | 描述通过共享 parsed-text 渲染，链接恢复指针交互，段落保持单行布局。 |
| 已对齐 | `CurrentlyNotPossible` 在 Client List 加载中静默返回，其他异常进入全局错误中心。 | 权限拒绝显示列表本地空态，其他错误继续进入全局通知。 |
| 已对齐 | Homebase 行只由 `homebase_list` 的 `clientDatabaseId` 成员关系决定，时间来自同一记录的 `since`。 | 后端提供明确 `homebaseMember` 时进入活动态，`homebaseSince` 独立控制时间行；没有 enrichment 时不伪造状态。 |
| 已对齐 | `TSListSimpleCell` 使用 `tsv-item-active-secondary`，Homebase active 不映射为通用 `tsv-selected`。 | 行层使用原版共享活动类，展开和选择态保持独立。 |
| 已对齐 | 页大小使用 `TSPagination` / Multiselect，菜单最大 300px、每项 40px，并根据视口向上或向下展开。 | 默认 25、五档选项、动态高度、上下展开、方向键、Enter、Tab、指针区域和加载期改选重放均由专项单测与浏览器夹具覆盖。 |
| 已对齐 | Multiselect 在 Escape keyup 关闭自身且原版不停止传播。 | 网页保持组件 keyup 和传播合同，Server Information 与 Client List 的外层 keydown 跳过打开状态的选择器。真实 Chromium 确认第一次 Escape 只关闭菜单、值不变且工作区保留。 |
| 已对齐 | 无权限、空结果、普通错误使用不同状态。全量复制中的昵称、UID、IP 都经过 `decodeHtml`。 | 权限拒绝、空结果和普通错误已分流；单项与全量复制共用纯文本净化。 |
| 无 TS3 等价 | `tsclient_internal.tschat_homebaseList`、服务器头像删除和 Homebase 管理使用 myTeamSpeak / 原生宿主桥。 | 标准 ServerQuery 不提供等价操作，网页不得伪造成功或把本地替代物计为客户端功能完成。 |

### Server Snapshot

| 状态 | 原版源码行为 | 网页状态 |
| --- | --- | --- |
| 已对齐 | Snapshot 创建、目录选择、变量替换、引用图标、服务器组分配、冲突策略、进度和 Apply/Revert 分支。 | 服务端编译目录选择并在 Create/Apply 中使用 operation ID；前端提供 Create、Apply、Cancel、Revert、进度、警告和错误状态。 |
| 已对齐 | Snapshot 权限使用 `negate`、`skip`，新名称与现有名称采用不同重命名尝试上限。 | 文档校验和写入使用同一字段及上限，覆盖服务器、频道、组、成员和引用图标。 |
| 已对齐 | Apply 结果由操作过程生成，Revert 应针对实际已部署操作。 | 服务端保留当前客户端最后一次成功 Apply 的 operation ID，Revert 不信任浏览器重放内容。 |
| 已验证 | Cancel 与进度必须反映实际异步操作。 | 隔离 TS3 真实浏览器取消在检查点返回并收到 7 条进度；Create/Apply 各收到 12 条。 |
| 待验收 | 创建、部署、变量、图标、警告、错误、Apply 和 Revert 的深浅主题同状态外观。 | 功能链路通过，原版/网页同视口截图、几何和原始差分尚未完成，不计 FP-2。 |

## 42. Client / ChannelClient 原生权限树与筛选菜单

本节以仓库 MSI 解包源码中的 `PermissionDetails`、`permissions-inspector` 和运行时后置 CSS 为准。

| 状态 | 原版源码行为 | 网页实现与证据 |
|---|---|---|
| 已对齐 | 一级分类使用 `ts-widget-wrapper` 和根 `ts-permissions-inspector`，子分类增加 `ts-child-permissions` 与 `indentation-N`。 | [client-permissions.js](../../../public/js/client-permissions.js) 生成同名根、子组和 `ts-permission-entry`；专项测试锁定递归结构。 |
| 已对齐 | 根标题使用 `ts-widget-section-header`，子组使用 `ts-permissions-group-header`、`ts-permission-group-header-title` 与 `tn-container` 图标。 | 2027 白色主题实景显示根标题、子组图标、Expander 和权限行，不再被旧 Grid 的 0 高度轨道隐藏。 |
| 已对齐 | Expander 使用 18px `ts-expander-chevron`，根和子组同步折叠状态；筛选自动展开匹配分类。 | Click、Enter、Space、`aria-expanded`、Filtered/Hidden 计数和 1–4 级缩进已由单测与浏览器夹具覆盖。 |
| 已对齐 | 筛选动作通过全局 ContextMenu 浮层显示，不复用页面内 `<details>`。 | 七个动作、复选角色、原版 sprite 图标、右键锚点、Escape 与设置持久化通过 2027 夹具。 |
| 已对齐 | 权限内容使用 NavigationBar 后独立可滚动内容区，行高取动态主题的 `var(--tsv-bar-element-height)`。 | 两行 Grid 后内容区为 414px，权限行为 26px；类型 `36px`，信息区约 `157 × 26px`，动作外层 `22 × 26px`，内部按钮 `22 × 22px`。 |
| 已对齐 | `.ts-permission-info` 直接包含可截断文字，Client 与 ChannelClient 使用目标客户端图像。 | 权限名称恢复为直接文本节点和单行省略；两种作用域先使用客户端人形占位图，真实 `iconId` 到达后替换头像。 |
| 已对齐 | 搜索只改变过滤集合，选项菜单左键和右键都固定锚定按钮右下方。 | 搜索和清空搜索保留折叠状态；菜单右缘与按钮对齐，固定纵向锚点通过动态断言。具体读取错误进入内容区，第七项保持英文 `Load Client List`。 |
| 已实测 | 权限列表读取后渲染编辑入口，由 TS3 最终判定写入权限。 | 隔离候选在真实 TS3 中完成 Client 与 ChannelClient 新增、写入 `23`、读回和删除；完整测试 416/416，2027 双访客回归通过。 |
| 待验收 | 原版和网页使用同一管理员、主题、分类展开、筛选和焦点状态截图。 | 当前只有 2027 受控夹具及早期原版权限工作区截图，不能以不同数据状态拼成全图零差，不计 FP-2。 |
| 待验收 | 移动端 NavigationBar、全局菜单展开方向和触屏折叠。 | 桌面结构已通过，移动几何仍需原版同视口证据。 |
## 43. 权限组目录同步与成员移除

| 状态 | 原版行为 | 网页实现与证据 |
|---|---|---|
| 已对齐 | 权限组目录在权限工作区打开期间保持最新，关闭后不再需要更新。 | 前端按工作区引用计数订阅，最后一个工作区关闭时停止后端监听。 |
| 已对齐 | 服务器组、频道组和默认组变化后使用新目录替换当前视图。 | 真实隔离 TS3 完成创建、重命名、默认组徽标和恢复。页面无旧行残留，关闭后无目录事件。 |
| 已对齐 | 成员移除入口取决于操作者移除力量与目标组所需移除力量。 | 真实 TS3 验证等于阈值可移除、低于阈值隐藏入口并保留成员。 |
| 已对齐 | TS3 拒绝和 flood prevention 必须保留失败状态，不能显示伪成功。 | 后端返回具体 TS3 错误。QA 单连接串行查询，测试夹具临时提高并恢复隔离服 flood 上限。 |
| 已验证 | 2027 生产入口只重启网页网桥，不影响 TS3 语音进程。 | 2027 网桥 PID 38020，生产 TS3 PID 22828、原启动时间和 UDP 9987 未变。双访客回归通过。 |
| 待验证 | 原版与网页同一管理员组、同一成员和同一主题下的移除菜单、确认层和错误层原始差分。 | 功能与协议通过，视觉同状态证据仍待补，因此不宣告整体 FP-2。 |

## 44. PermissionGroups 原生 simple-cell

| 状态 | 原版源码行为 | 网页实现与证据 |
|---|---|---|
| 已对齐 | 组目录使用 `ts-widget-wrapper`、`ts-widget-section-header`、`ts-card` 和 `ul.tsv-list`。 | [permission-groups-workspace.js](../../../public/js/permission-groups-workspace.js) 生成同结构，新建编辑器作为列表末尾项。 |
| 已对齐 | 每组使用 `ts-list-simple-cell` 的 class 和 append 顺序。 | 组行为 `li.tsv-item`，内部依次为 `tsv-item-container`、`tsv-item-content`、图标槽、文本、徽标与 highlight；专项测试锁定 DOM 顺序。 |
| 已对齐 | 参考视口组行高度 28px，单元格左右边距 20px，图标槽 32px。 | 原版和网页均为首行 `(759,272,235×28)`、单元格 `(779,272,195×28)`、文本 `(811,272,163×28)`、图标槽 `(779,272,32×28)`。 |
| 已验证 | 权限页根为 295px，滚动体宽度相同，标题高 44px，组卡片从 `y=221` 开始。 | 原版与 2027 均为权限根 `(729,119,295×496)`、内容区 `(729,201,295×414)`、组区域 `(739,221,275×+)`、标题 `(759,233,235×35)`。 |
| 已验证 | 组目录功能需要保持创建、重命名、默认组、成员、行权限菜单和频道组差异。 | 权限专项 22/22、完整 501/501、两项 TypeScript 和空白检查通过；2027 相同视口浏览器夹具无页面错误。 |
| 待验收 | 原版与网页使用同一真实组清单、组图标、主题和滚动位置。 | 当前原版为隔离服真实数据，网页为受控合成目录，因此只确认源码 DOM 和列出的几何，不把整页图像差异计为完成。 |

## 45. PermissionGroups 导航、Escape 与图标回退

| 状态 | 原版源码行为 | 网页实现与证据 |
|---|---|---|
| 已对齐 | `serverGroups`、`channelGroups` 和导航候选按 `BigInt(sortId)`、再按 `BigInt(id)` 排序。 | [permission-group-model.js](../../../public/js/permission-group-model.js) 导出共享排序，总览和 [permission-groups-workspace.js](../../../public/js/permission-groups-workspace.js) 导航共同使用；测试覆盖乱序与超大 ID。 |
| 已对齐 | `navigationMenuData` 在当前组存在时返回对象，即使按钮数组为空；菜单最小宽度取导航按钮 `offsetWidth`。 | 网页保留当前组存在即打开菜单的生命周期，并把按钮宽度传给菜单 `minWidth`。 |
| 已对齐 | 菜单在键盘 Escape 时关闭，工作区不应同时执行返回。 | 网页在 document `keydown` 捕获阶段关闭菜单、阻止传播并清理监听。扩展 Chromium 夹具确认关闭菜单后仍在详情页。 |
| 已对齐 | 重命名使用当前名称作为编辑器占位显示；请求开始时先关闭编辑器。 | 编辑器占位符为 `existing?.name ?? New Group`，确认后先清除状态和重绘，再等待真实 TS3 回包。 |
| 已对齐 | 组图标为 URL 时直接显示；下载失败或无权限时使用 Empty。 | 直接图片失败和服务器图标失败均回退 `/ts-icons.svg#empty`，五种图标状态夹具通过。 |
| 已验证 | 组目录创建、重命名和删除必须由真实 TS3 裁定。 | 隔离 TS3 上服务器组与频道组重命名、删除均读回成功；权限不足的重命名返回错误且服务器名称保持不变。 |
| 已验证 | 2027 需保持真实访客和现有语音服可用。 | 2027 双访客回归通过；生产 TS3 PID 22828、启动时间和 UDP 9987 未变化。最新完整测试 511/511，TypeScript 和空白检查通过。 |
| 待验收 | 原版与网页同数据、同组图标、同主题和同滚动位置的全图零差。 | 当前仅确认源码契约、组件几何、真实服务器写回和交互，不宣告 PermissionGroups FP-2 完成。 |

## 46. Settings Audio Test 连接隔离

| 状态 | 原版源码行为 | 网页实现与证据 |
|---|---|---|
| 已对齐 | Audio Test 初始化和离开时管理独立测试连接，停止后恢复此前语音连接。 | [audio.js](../../../public/js/audio.js) 在测试录音时抑制正式上行，在停止、设置销毁、`pagehide` 和 `beforeunload` 时恢复。 |
| 已对齐 | `StartRecordingMuteLoopback` 录制测试样本时不把测试音频发送到正式用户连接。 | `_processMic()` 仍生成测试 PCM，但在 `_audioTestTransmitSuppressed` 为真时跳过 `_onMicFrame()`。确定性测试覆盖麦克风开启和 PTT 按住状态。 |
| 已对齐 | `StartPlaybackLoopback` 在测试处理路径回放录音。 | 测试回放使用独立 AGC 和增益节点，不接入正式 `_playbackAgc`、ducking 或远端混音；正式输出音量和 AGC 设置同步更新测试链。 |
| 已对齐 | 设置页销毁或组件离开时必须停止录制和回放。 | `settings.dispose()` 调用 `stopAudioTest({ discard: true })`；主页面生命周期监听 `pagehide` 与 `beforeunload`。 |
| 已验证 | 音频初始化后应显示设备真实状态并响应设备变化。 | 初始化完成后执行设备 reconciliation；18994 假设备录制、回放和 PTT 通过，2027 桌面与窄屏设置页通过且无页面错误。 |
| 待验收 | 原版使用宿主层独立 test server connection handler 和 C++ DSP。 | 浏览器仍共享同一 `AudioContext`、物理设备和输入预处理，只隔离正式上行与正式输出链；不能宣称 DSP 字节级或完整连接处理器等价。 |
| 已验证 | 修改不得影响现有语音服务。 | 最新完整测试 561/561、两项 TypeScript 和空白检查通过；本轮只使用 18994 隔离候选和 2027 Node 网桥，生产 TS3 未停止或修改。 |

## 47. Settings Video 高级参数与运行时结构

本节以仓库 MSI 解包源码中的 `TS6_SettingsVideo`、`TSVideoSettings`、`resetFFmpegUserOverwrite`、FFmpeg 参数行和 Vue Multiselect 结构为准。

| 状态 | 原版源码行为 | 网页实现与证据 |
|---|---|---|
| 已对齐 | 基础页顺序为 OpenH264、硬件加速、AV1/H.264/VP9/VP8。macOS 不提供 OpenH264。 | [video-runtime-model.js](../../../public/js/video-runtime-model.js) 和 [video-settings.js](../../../public/js/video-settings.js) 按平台与能力生成同一顺序，macOS 和失败状态矩阵通过。 |
| 已对齐 | 高级页有 38 个参数行，布尔、数值、字符串和枚举控件使用原版行间距与多行下拉规则。 | 原版和网页在 `1024 × 625`、DPR 1.5 下卡片高均为 3100px，逐行错位为 0。 |
| 已对齐 | 布尔参数由开关 label 和附属 Reset 并列组成，Reset 不能成为 label 内的交互元素。 | 布尔行恢复 `div.ts-video-toggle-copy + button + label.ts-video-option-switch` 结构，真实鼠标 Reset 通过。 |
| 已对齐 | 数字输入提交后应保留当前页面节点，后续点击使用新状态。 | `updateNumberValue()` 原地更新输入、变更态和 Reset，浏览器矩阵确认失焦后立即点击 Reset 生效。 |
| 已对齐 | `resetFFmpegUserOverwrite(isEncoder, codecType, coderName)` 只清除当前后端参数。 | 单项 Reset 和 Reset All 共享同一后端路径，专项测试验证其他方向、编解码器和旧迁移后端保留。 |
| 已对齐 | `ffmpeg_user_data` 保存 `supportHw`、编码与解码首选 coder 和每个 coder 的参数覆盖。 | 旧格式迁移、嵌套结构归一化、刷新恢复和运行时 `ffmpeg_user_data` 快照均通过专项测试。 |
| 已对齐 | 设置页需要 Back、Escape、焦点恢复、窄屏和无横向溢出。 | 18994 与 2027 的真实 Chromium 矩阵覆盖完整路径，页面错误为空。 |
| 待补齐 | 原版设置连接 C++ FFmpeg，实际枚举并驱动 NVENC、QSV、OpenH264 等后端。 | 网页使用 WebRTC 和 WebCodecs 能力过滤目录，尚无摄像头与屏幕共享媒体链，因此运行时编码结果仍待后续实现。 |

## 48. Settings OS 隐藏窗口与 About 内部导航

本节以仓库 MSI 解包源码中的 Windows 任务栏偏好、About 页面、许可证和更新日志为准。

| 状态 | 原版源码行为 | 网页实现与证据 |
|---|---|---|
| 已对齐 | Windows 任务栏偏好写入 `application.minimize_to_tray` 和 `application.ignore_exit_request` 两个布尔键。 | [settings-os-about-model.js](../../../public/js/settings-os-about-model.js) 和 [main.js](../../../public/js/main.js) 使用两个原版键；旧三态键只用于迁移，确认后删除。 |
| 已对齐 | 当前任务栏选项从菜单隐藏，菜单根据可用空间展开，并支持键盘操作与焦点恢复。 | 网页恢复三项原版菜单、危险确认层、上下展开、方向键、Enter、Escape 和入口焦点恢复。 |
| 已对齐 | About 显示 MSI 版本、内部版本和 Chromium 运行时版本。 | 页面显示 `6.0.0-beta5.1`、`1793887494` 和 `151.0.7922.76`。 |
| 已对齐 | 许可证列表有 99 行，每行 50px，左侧图标或占位槽为 40px。 | [settings.js](../../../public/js/settings.js) 按原版行合同渲染 99 条许可证，浏览器夹具逐项读取数量与高度。 |
| 已对齐 | 条款、许可证和更新日志从 About 进入，Escape 返回并恢复入口焦点与滚动位置。 | 设置使用内部导航栈，内部导航不创建额外弹窗，返回焦点和滚动状态通过夹具。 |
| 已对齐 | 更新日志包含 99 个版本，更新检查 loader 保持短时可见避免闪烁。 | [changelog-native.json](../../../public/changelog-native.json) 保存 99 个版本，[settings.js](../../../public/js/settings.js) 保证 loader 至少显示 1500ms。 |
| 已验证 | 深色、白色和移动布局都需要保持可用。 | [ts6-settings-os-about-browser.mjs](../../../artifacts/ts6-settings-os-about-browser.mjs) 覆盖三种布局，移动文档宽度与 390px 视口一致且页面错误为 0。 |
| 宿主差异 | 桌面客户端可直接控制托盘图标、系统关闭拦截和退出流程。 | 浏览器保存并呈现相同偏好与菜单，不伪造桌面窗口 API 已实现。该差异保留为宿主能力边界。 |
| 已验证 | 修改不得停止现有语音服务。 | 2027 回归通过，生产 TS3 保持 PID 22828、原启动时间和 UDP 9987。证据见 [OS 桌面页](../../../artifacts/ts6-settings-os-web.png)、[About](../../../artifacts/ts6-settings-about-web.png) 和 [许可证](../../../artifacts/ts6-settings-about-licenses-web.png)。 |

## 49. Settings Appearance 默认主题与用户主题

本节以仓库 MSI 的 `TSThemePicker`、`TSSettingsUserStylePicker`、`applyUserStyle`、Appearance 最终 CSS 和包内主题图标为准。

| 状态 | 原版源码行为 | 网页实现与证据 |
|---|---|---|
| 已对齐 | Stock Theme 由两个直接包含文本的 `div` 组成，没有缩略图、图标或隐藏 radio。 | [settings.js](../../../public/js/settings.js) 生成原版文字节点和 class，仅增加不改变视觉的 radio 语义与键盘焦点。 |
| 已对齐 | Dark 预览为 `#1C2539 / #FFFFFF`，Light 为 `#bccbeb / #1a1a1a`。 | 浏览器测得背景为 `rgb(28, 37, 57)` 与 `rgb(188, 203, 235)`，padding 为 `16px 10px`，列间距 10px。 |
| 已对齐 | User Theme 卡片为 `210 × 184px`、`2px` 外边距、`4px` 内边距、最大图片 `200 × 155px`。 | [settings.css](../../../public/css/settings.css) 使用同一外框和图片尺寸，浏览器测得卡片 `210 × 184px`、padding `4px`。 |
| 已对齐 | 工具按钮顺序为目录、说明、刷新，点击主题后修改或创建 `link#userStyle`。 | [user-themes.js](../../../public/js/user-themes.js) 使用同一 link id，目录和说明映射为浏览器静态工作区，刷新重新读取 registry。 |
| 已对齐 | 主题资源来自应用扩展目录。 | 网页限定为规范化的 `/themes/` 同源资源，拒绝 API 路径、编码穿越、脚本 URL、外部 URL 和无扩展 CSS。 |
| 已对齐 | 关闭用户主题会删除 `link#userStyle`。 | 关闭时同时取消仍在加载的请求，旧 Promise 以 superseded 终止，节点和样式不会继续更新。 |
| 已验证 | 外观修改应跨刷新恢复，页面不能产生缺失资源错误。 | 主题应用后刷新恢复通过，原版 `serverprov.png` 已补入；2027 `1024 × 615` 浏览器夹具的页面错误为 0，`/themes/` 和 DOCS 均 200。 |
| 已验证 | 修改不得停止现有语音服务。 | 2027 网桥仅重启为 PID 46744；生产 TS3 PID 22828、启动时间和 UDP 9987 未变。完整测试 623/623、两项 TypeScript 和空白检查通过。 |
| 待验收 | 整页外观需要在原版和网页相同主题、滚动位置和焦点状态下逐项比对。 | 当前已对齐源码、DOM 合同和关键几何；整页原始差分、网络失败恢复和跨标签同步仍需补验。 |

## 50. Server Information Events / ServerLog

本节以仓库 MSI `main.analysis.js` 的 ServerLog 状态、筛选持久化、分页组件、事件模板和最终 CSS 级联为准。

| 状态 | 原版源码行为 | 网页实现与证据 |
|---|---|---|
| 已对齐 | ServerLog 记录当前会话的 15 类结构化事件，不读取服务器历史日志。 | [server-event-model.js](../../../public/js/server-event-model.js) 定义同一事件 ID 和模板，[main.js](../../../public/js/main.js) 把连接、断开、移动、编辑、组和服务器消息映射到结构化记录。 |
| 已对齐 | 筛选保存到 `server_log_filter`，查询显示保存到 `server_log_show_queries`，大视图标志保存到 `server_log_always_open_large`。 | [server-information.js](../../../public/js/server-information.js) 使用同一版本化对象和三个设置键，并兼容读取旧数组格式。 |
| 已对齐 | 标题搜索为大小写不敏感子串，UID、myTSID 和 metadata 精确匹配；搜索存在时绕过类型和查询筛选。 | 纯模型覆盖所有匹配路径，网页搜索 Escape、active clear 和 input 状态与 `ts-text-input` 结构一致。 |
| 已对齐 | 默认每页 50，选项为 10、25、50、100、250、500、1000；第 0 页为最新页，页内按时间正序。 | [server-page-size-picker.js](../../../public/js/server-page-size-picker.js) 实现多选键盘与几何合同，模型测试覆盖越界页、页大小和稳定排序。 |
| 已对齐 | 滚动顶部阈值为 `scrollTop <= 6`，事件变化后按源码条件自动滚动。 | [server-information.js](../../../public/js/server-information.js) 使用同一阈值和最新页滚动状态。 |
| 已对齐 | 导航高 74px，搜索框 207px，分页底栏 55px，事件行使用最终 CSS 级联。 | 隔离服浏览器测得导航 `275 × 74px`、搜索框 `207 × 26.65625px`、底栏 `295 × 55px`、事件行约 45.328px，滚动区内边距 `8px 2px 8px 10px`。 |
| 已验证 | 真实事件需要和 TS3 会话状态同步，页面不能出现异常或丢失分页。 | `19004` 连 `127.0.0.1:19985` 产生 6 条真实事件，分页范围、设置菜单、加入事件和页面错误检查通过。2027 连真实生产 TS3 的同视口几何和页面错误检查也通过。证据见 [隔离服截图](../../../artifacts/ts6-msi-web-server-events-1024x625.png)、[隔离服 JSON](../../../artifacts/ts6-msi-web-server-events-regression.json)、[2027 截图](../../../artifacts/ts6-msi-web-server-events-2027.png) 与 [2027 JSON](../../../artifacts/ts6-msi-web-server-events-2027.json)。 |
| 已验证 | 修改不能停止现有语音服务。 | 完整测试 697/697、两项 TypeScript 和空白检查通过；2027 与隔离候选可访问，生产 TS3 PID 22828 和 UDP 9987 未变。 |
| 待验收 | 原版和网页应在相同事件序列、滚动位置和焦点状态做整页差分。 | 源码、DOM 合同、关键几何和真实隔离事件已对齐；整页同状态图像差分仍保留在视觉终验队列。 |

## 51. Local Recording 取消、静默错误与头像结构

本节以仓库 MSI `main.analysis.js` 的 `PickFolderAndStart()`、热键异常路径、`TS6_ServerRecording` 状态点、icon stack 和完整工作区模板为准。

| 状态 | 原版源码行为 | 网页实现与证据 |
|---|---|---|
| 已对齐 | 目录选择取消从 `PickFolderAndStart()` 返回 `false`，UI 保持 Idle，不显示启动失败。 | [recording-workspace.js](../../../public/js/recording-workspace.js) 使用内部 `START_CANCELLED` 区分取消和失败；取消路径不创建错误节点，Start 恢复可用。 |
| 已对齐 | Start、Stop、Save Session 和 Pause/Resume 热键路径采集异常后静默；菜单和工作区主动操作显示错误。 | `startRecording`、`stopRecording`、`saveSession` 和 `runWorkspaceAction` 增加 `reportErrors`，热键传 `false`，菜单与按钮保留错误输出。 |
| 已对齐 | 错误文本直接字符串化并保留 `Error:` 前缀，动态状态节点没有额外 ARIA 角色。 | `formatActionError()` 使用 `String(error)`；录音 warning 和动态状态消息的额外 `role`、`aria-live` 已移除。 |
| 已对齐 | 完整工作区基础状态点可独立脉冲，动态类只表示暂停，不添加 `is-recording`。 | CSS 只让可见的 `.ts-recording-stats .ts-recording-dot:not([hidden])` 执行 pulse，状态切换只添加 `is-paused`。 |
| 已对齐 | 音轨头像使用三层 `tsv-icon-stack`、`tsv-item-icon-stack` 和 `tsv-avatar` 结构，遮罩来自应用资源。 | 普通客户端与 Master 使用同结构，[client_detailed_mask.svg](../../../public/images/icons/client_detailed_mask.svg) 直接取自 MSI，遮罩位置、重复方式和 `28 × 28px` 尺寸通过夹具。 |
| 已验证 | 取消、热键静默、状态点和头像结构不能破坏录音文件生命周期。 | 19006 与 2027 夹具通过，两个录音会话生成有效 RIFF/WAVE，页面和 console error 为 0。完整 `npm test` 741/741，TypeScript 和空白检查通过。 |
| 待验收 | 原版与网页同状态整页图像、同一隔离 TS3 双端录音和原生队列容量。 | 当前证据为源码合同、浏览器夹具和 2027 回归；全部保留在 Local Recording 终验队列。 |

## 52. Server Snapshot 批量服务器组分配

本节以仓库 MSI `main.analysis.js` 的 `assignServerGroupMembers()` 和 `requestServerGroupAssignByIds()` 为准。

| 状态 | 原版源码行为 | 网页实现与证据 |
|---|---|---|
| 已对齐 | 批量请求为 `{"version":1,"add":[...]}`。长度大于 32 的 UID 写入 `client_uid`，其他 UID 写入 `migration`，每项都带 `vs_group_id`。 | [server-snapshot-live.ts](../../../server/src/server-snapshot-live.ts) 的 `buildServerGroupAssignRequest()` 生成同一 JSON 结构，运行时批处理从该结构读取身份和组 ID。 |
| 已对齐 | 回调成功返回全部 UID，失败只增加一条 `serverGroupMemberAssignment` 的 `batch` 错误并返回空列表。 | `requestServerGroupAssignByIds()` 任一成员解析或写入失败时返回空数组，只追加一条 `identifier: "batch"` 错误，保留首个失败成员和目标组作为诊断详情。 |
| 已对齐 | 批处理前后通过 progress 回调显示分配中与已完成。 | Snapshot 部署在成员总数为零时不报告批处理，存在成员时先报告 `Assigning N members to server groups`，完整成功后报告 `Assigned N members to server groups`。 |
| 已验证 | 请求构造、成功写入和失败回执需要确定性覆盖。 | `server-snapshot.test.ts` 新增三项测试，覆盖 version 1 JSON、两成员成功及第二个成员失败时的整体失败语义，共 25/25 通过。完整 `npm test` 为 744/744。 |
| 待验收 | 原版与网页在同一隔离服务器上执行相同快照、成员 UID 和冲突策略。 | 当前完成源码合同和命令级单元验证，真实隔离快照双端部署与最终结果状态截图仍保留在 Server Snapshot 同服验收队列。 |

## 53. 通用上下文菜单与录音工作区焦点

本节以仓库 MSI `main.analysis.js` 的通用上下文菜单 `Push()`、`Pop()`、document Escape、窗口 resize，以及 `TS6_ServerRecordingMenu` 和 `TS6_ServerRecording` 挂载路径为准。

| 状态 | 原版源码行为 | 网页实现与证据 |
|---|---|---|
| 已对齐 | 通用菜单 `Push()` 只创建和定位菜单，不自动聚焦。 | [workspace-actions.js](../../../public/js/workspace-actions.js) 打开成员、频道和通用菜单时保持触发前焦点，不聚焦菜单或首项。 |
| 已对齐 | `Pop()` 关闭菜单时不回焦触发器。 | 网页关闭通用菜单后不把焦点送回频道行、成员行或其他触发元素。 |
| 已对齐 | Escape 由 document 级 `keyup` 关闭菜单，窗口 `resize` 直接关闭。 | 通用菜单和录音菜单均使用 document `keyup`，`keydown` 不关闭；resize 直接关闭。夹具对两阶段键盘事件和 resize 建立硬性断言。 |
| 已对齐 | `TS6_ServerRecordingMenu.mounted()` 只启动计时器，模板没有 autofocus。 | [recording-workspace.js](../../../public/js/recording-workspace.js) 不再聚焦 Start、Pause 或菜单根节点。 |
| 已对齐 | 完整 `TS6_ServerRecording` 不主动聚焦工作区根节点。 | `show()` 与 `start()` 已移除网页私有 `focus` 参数及根节点聚焦，不改变当前工作区和目录句柄生命周期。 |
| 已对齐 | `RecordingManager.applyRecordingState()` 用 `stateCueFor()` 为开始、暂停、恢复和停止选提示音，并在首次同步时抑制声音。 | [recording-state-cue.js](../../../public/js/recording-state-cue.js) 实现四种迁移和静默首次同步。[recording-workspace.js](../../../public/js/recording-workspace.js) 的本地动作及失败重建统一经过该 tracker。专项 6/6。 |
| 已验证 | 焦点修正不能破坏菜单、拖拽、录音和键盘路径。 | 通用菜单夹具在 `1280 × 768` 为 `180.59375 × 378`，菜单和禁封覆盖层 animation 均为 `0s`。录音夹具在 2027 生成两个会话六份 RIFF/WAVE，页面和 console error 为 0。 |
| 已验证 | 2027 应连接真实生产 TS3 完成普通访客回归，生产语音服保持运行。 | 双访客加入和离开、访客管理菜单隐藏、成员详情、频道详情和窄屏鼠标行为通过。生产 TS3 保持 PID 22828、原启动时间和 UDP 9987。 |
| 已验证 | 完整测试和类型检查。 | `npm test` 750/750，两套 TypeScript 和 `git diff --check` 通过，后者只有 CRLF 提示。 |
| 待验收 | 原版与网页同状态整页图像、同一隔离 TS3 双端真实录音和原生 C++ 队列容量。 | 当前证据为源码合同、专项测试和 2027 浏览器夹具。浏览器写盘预算不能替代原生 `RecordingManager` 队列容量。 |

## 54. 创建频道卡片真实拖放

本节以仓库 MSI 的创建频道菜单卡、树拖放位置、channel create wire object 和临时频道定位路径为准。

| 状态 | 原版源码行为 | 网页实现与证据 |
|---|---|---|
| 已对齐 | `channel-create` 拖动载荷包含类型与 ID 键，创建卡片自身仍可选择前后、内部或根 Bottom。 | [workspace-actions.js](../../../public/js/workspace-actions.js) 设置相同 DataTransfer 键，[channel-create-request.js](../../../public/js/channel-create-request.js) 生成对应请求对象。 |
| 已对齐 | 频道行前 25% 为前插，中间 50% 为子频道，下 25% 为后插，根树空白为 Bottom。 | 当前树拖放使用同一几何分区。隔离 TS3 对四类创建的实际 order 和 `pid` 读回正确。 |
| 已对齐 | 根 Bottom 不向频道创建请求发送 `order`。 | 网页根 Bottom wire object 省略 `order`，频道内 Bottom 继续发送目标 order。 |
| 已对齐 | 创建失败时卡片保持打开，只有本人临时频道移动后才滚动定位。 | 创建和失败路径保留卡片，`pendingScrollToTempChannel` 仅在对应 `clientMoved` 事件消费。 |
| 已验证 | 拖放应通过浏览器真实事件进入服务端，而不是夹具直接调用创建。 | [ts6-channel-create-drag-live.cjs](../../../artifacts/ts6-channel-create-drag-live.cjs) 使用真实鼠标拖动，产生 `dragstart`、`dragover`、`drop` 与 `dragend`，结果见 [JSON](../../../artifacts/ts6-channel-create-drag-live.json)。 |
| 已验证 | 修复不能破坏频道菜单、私聊草稿、未读、权限禁用和其他 2027 行为。 | 2027 创建拖放夹具现为 18 项，最新完整测试 781/781，两套 TypeScript 和空白检查通过。生产 TS3 PID 22828、启动时间和 UDP 9987 未变。 |
| 已验证 | 树拖动进入底部 10% 区域后按 200ms 线性节拍每次滚动 10px，离开边缘停止。 | 2027 的 60 个溢出频道夹具从顶部持续滚动并停止。真实隔离 TS3 使用 32 个溢出频道，从 `scrollTop=0` 到 `306px`，直接释放后保持 `306 -> 306`，自动滚动后的落点创建新频道并由服务器读回。 |
| 已验证 | 拖放载荷、四类位置、密码与生命周期和清理不能依赖合成 drop。 | 五个真实创建拖动均产生完整 `channel-create` DataTransfer 键，TS3 读回前插、子频道内插、后插、根 Bottom、密码和生命周期通过。测试清理 39 个频道，页面与 console error 为 0，完整测试 781/781。 |
| 待验收 | 原生拖动预览和拖动过程的实际指针反馈属于相同交互合同。 | 边框前后、内部、后插合同、根 Bottom 静默失败和多层折叠成员定位已通过当前夹具，系统拖动图像的逐帧原版/网页对照仍待补。 |

## 55. 多层级折叠成员定位

| 状态 | 原版源码行为 | 网页实现与证据 |
|---|---|---|
| 已对齐 | `Find Client in Server` 必须展开目标成员的频道祖先，然后将行滚入可见区并聚焦。 | [main.js](../../../public/js/main.js) 与频道树定位逻辑展开全部祖先并执行滚动和焦点恢复。 |
| 已验证 | 定位逻辑不能只对被展开的其他同级成员生效。 | 隔离 19004 的真实连接成员被折叠后执行定位，`ancestorExpanded`、`memberVisible`、`memberFocused` 均为真。 |
| 已验证 | 四层嵌套频道及窄屏成员定位必须保持同一行为。 | `1280 × 768` 与 `390 × 844` 夹具均展开四层祖先、滚入视口并聚焦，手机布局同时切回频道面板。 |
| 已验证 | 不能破坏 2027 正式入口。 | 2027 正式入口读取并渲染 8 个频道，隔离入口读取并渲染 6 个频道。结果见 [定位 JSON](../../../artifacts/ts6-2027-hidden-member-locate-results.json)。 |

## 56. 原生树拖拽几何与 DataTransfer

本节以仓库 MSI `main.analysis.js` 的 `dragNewComponent()`、客户端拖拽载荷、`v-dnd` 指令和 `handleDragover()` 为准。

| 状态 | 原版源码行为 | 网页实现与证据 |
|---|---|---|
| 已对齐 | 频道以内容节点的中心线为基准，`abs(clientY - centerY) < height / 4` 为内部，否则按中心上下选择前插或后插。指针不经过内容节点时后插。 | [tree-selection.js](../../../public/js/tree-selection.js) 使用内容按钮矩形和严格四分之一边界，行内控件映射到同一几何。 |
| 已对齐 | 频道拖动图像取 `item_node_content`，偏移使用同一内容节点内的指针坐标，多选时仍使用发起拖动的频道。 | 网页从未把外层行作为拖拽图像，当前测试明确锁定内容按钮节点、相对坐标和边框。 |
| 已对齐 | 拖拽只从树条目本身启动，重命名时设置 `effectAllowed = none` 并阻止。 | 网页增加 `event.target === event.currentTarget` 守卫。频道和本人昵称均支持 F2 行内重命名，编辑期间 `dragstart` 被取消。 |
| 已对齐 | 客户端类型为 `client`，载荷包含客户端、当前频道、聚合客户端与频道 ID以及连接处理器键。 | 网页恢复 `client` 类型，补齐 `x-ts-client/<id>`、`x-ts-channel/<id>`、客户端当前频道和连接处理器字段。 |
| 已对齐 | `v-dnd` 只对合法目标 `preventDefault()`，不显式修改 `dropEffect`。 | 有效频道投放和根创建投放不再写 `dropEffect = "move"`。 |
| 已对齐 | `drop` 使用 `dragenter`/`dragover` 保存的 `drag_border`，不依赖最终 drop 事件目标重新推导。 | 网页使用最近一次合法 `dragover` 的目的地和位置，drop 只消费该状态。 |
| 已验证 | 修改不能破坏频道创建、私聊、工作区和 2027 入口。 | 拖拽专项 13/13，完整 `npm test` 787/787，两套 TypeScript 和空白检查通过。2027 拖放夹具 18 项、当前里程碑 12 项通过，生产 TS3 PID 22828 和 UDP 9987 未变。 |
| 待验收 | 原生拖动幽灵属于完整拖拽体验。 | 系统拖动幽灵和原版/网页同场景拖动录像仍待视觉终验。逐项投放错误和频道行内重命名守卫已有真实隔离 TS3 证据。网页额外保留键盘菜单与 ARIA 语义。 |

## 57. F2 行内重命名与 Error Toast

| 原版入口 | 网页实现 | 验证边界 |
|---|---|---|
| `main.analysis.js:14241` 的无修饰键 F2 | 全局 `keyup` 只对无 Alt、Shift、Ctrl、Meta 的 F2 生效，目标为当前详情频道或本人 | Alt+F2 浏览器夹具不进入编辑 |
| `main.analysis.js:67501`、`:67517`、`:67633` | Enter 提交，Escape 和 blur 取消，频道 40 字符、昵称 30 字符，进入和退出后 50ms 聚焦 | 真实隔离 TS3 完成频道和昵称读回，blur 后焦点回详情 |
| `main.analysis.js:67566` | 编辑状态保留 `draggable=true`，在 `dragstart` 中阻断并设置 `effectAllowed=none` | 真实浏览器编辑态拖动事件为 `defaultPrevented=true` |
| `main.analysis.js:21849` 的 `_onServerError` | 保留服务器正文，追加可选 `extraMessage`，空正文回退八位大写十六进制 | 真实 `2568` 显示 `insufficient client permissions (id=2568)` |
| `main.analysis.js:13213`、`:13259`、`:13307` | Error 正文主前景色，待处理队列与可见队列同标题合并，首次真正显示时播放一次错误音效 | 同标题合并与音效去重按源码合同实现，视觉和音频终验仍待补 |

证据为 [F2 结果](../../../artifacts/ts6-real-f2-rename.json) 与 [真实拖放结果](../../../artifacts/ts6-real-tree-drop.json)。系统拖拽幽灵的逐帧外观仍在视觉终验队列。

## 58. 成员头像、徽章、Banner 与组继承

本节以仓库 MSI `main.analysis.js` 的客户端模型、头像原生桥、频道 Banner 行为、组排序和继承来源为准。

| 状态 | 原版源码行为 | 网页实现与证据 |
|---|---|---|
| 已对齐 | `flagAvatar` 是字符串。上传头像通过 `requestAvatar`，myTeamSpeak 头像通过独立原生桥读取。 | [protocol.ts](../../../server/src/protocol.ts) 和 [metadata.ts](../../../server/src/metadata.ts) 保留字符串；[ts-details.js](../../../public/js/ts-details.js) 只把实际安全 URL 作为头像。 |
| 已对齐 | 头像优先使用客户端头像，其次 myTeamSpeak 头像，最后显示占位。 | 网页按 `avatarUrl`、`avatar_url`、`clientAvatar.url`、`avatarSet.url`、`myTeamSpeakAvatar` 选择，失败恢复 `client_placeholder`。 |
| 已对齐 | 原始徽章 UUID 需要徽章目录和签名验证，不能直接作为图片 URL。 | 裸 UUID 和 `signedBadges` 不进入图片节点。只有已有安全 `url`、`image`、`iconUrl` 或 `detailedUrl` 的徽章才显示。 |
| 已对齐 | Banner 支持默认图、失败回退、`bannerMode=1` 的 `max-height: 300px` 和 `bannerMode=2` 的全宽。 | 成员和频道详情共用安全媒体合同，浏览器夹具断言 Banner 加载类和模式 1 的计算样式。 |
| 已对齐 | 频道组继承来源在成员当前频道与继承频道不同时显示。 | 成员详情读取 `channelGroupInheritedChannelId`，通过频道快照解析名称并渲染继承说明。 |
| 已对齐 | 详情必须使用完整客户端字段，精简实时缓存不能覆盖详情接口结果。 | [main.js](../../../public/js/main.js) 使用 `{...member, ...extra}` 合并，并在服务器身份变化时重建详情视图。 |
| 已验证 | 不能把私有协议、脚本 URL 或裸徽章标识交给浏览器图片元素。 | 纯测试覆盖 HTTP、HTTPS、站点相对路径和白名单位图，拒绝脚本协议、`tsic:`、`ts3image:` 和 SVG data URL。 |
| 已验证 | 媒体和组信息不能破坏主界面、菜单、拖拽、封禁和移动布局。 | 2027 夹具覆盖 Banner、头像成功和回退、徽章、三个组行、继承文本、频道菜单、组操作、多选拖拽、错误通知、封禁和 390px 移动布局。 |
| 已验证 | 完整回归和现有语音服。 | `npm test` 800/800、两套 TypeScript、JavaScript 语法和空白检查通过。2027 网桥重启为 PID 43236，生产 TS3 PID 22828 和 UDP 9987 未变。 |
| 待验收 | 上传头像、opaque myTeamSpeak 头像、官方徽章目录和签名验证需要原生能力或专用服务。 | 当前实现明确回退且不伪造资源。后续需要头像/徽章资源代理、服务器文件读取和 myTeamSpeak 资料接口。 |

## 59. 频道容量三态图标与成员详情请求边界

本节以仓库 MSI 的频道树 `get displayIcons()`、图标资源映射和详情视图初始化路径为准。

| 状态 | 原版源码行为 | 网页实现与证据 |
|---|---|---|
| 已对齐 | `hasPassword` 优先返回 `ChannelYellow + ChannelStatusRestricted`，其次满员返回 `ChannelRed + ChannelStatusFull`，默认和普通频道各使用单一图标。 | [channel-capacity.js](../../../public/js/channel-capacity.js) 返回同一分支和层顺序。 |
| 已对齐 | 基础层位于前，状态层位于后。满员状态层为 `22 × 22` 同起点，密码状态层使用 `tsv-icon-portrait`，最终为 `38 × 22` 并左右各外扩 `8px`。 | [main.js](../../../public/js/main.js) 与 [workspace-actions.css](../../../public/css/workspace-actions.css) 对齐 DOM `name`、类名、顺序和实际布局矩形。 |
| 已对齐 | 外层图标栈使用 `tsv-icon`、`tsv-icon-stack` 和树项栈类名。 | 网页频道图标已补 `tsv-icon`、`tsv-icon-stack`、`tsv-item-icon-stack`，密码状态补 `tsv-icon-portrait`。 |
| 已对齐 | 浅色主题使用 `--tsv-icon-shaded-bg: #3b0808`。 | [teamspeak.css](../../../public/css/teamspeak.css) 修复后置通用规则覆盖，浅色计算值保持原版色。 |
| 已修复 | 成员详情初始化需要能异步解析服务器组图标。 | 2027 回归发现不存在的 `workspaceActions.prepareServerIcon` 调用，现已统一为 [main.js](../../../public/js/main.js) 的 `requestServerIcon()`。诊断页错误由 2 降为 0。 |
| 已验证 | 原版和网页需使用相同真实频道状态对照资源名、层顺序和几何。 | 两端连同一隔离 TS3，满员、密码和普通频道合同一致。证据见 [双端结果](../../../artifacts/ts6-channel-capacity-native-web.json)、[满员网页](../../../artifacts/ts6-channel-capacity-full-web.png) 与 [密码网页](../../../artifacts/ts6-channel-capacity-password-web.png)。 |
| 已验证 | 修改不能破坏 2027 正式入口。 | 真实双访客回归通过成员进出、访客管理隐藏、八行连接信息、四行趋势历史、密语、成员详情、频道详情、Server Information、窄窗鼠标行为和退出。 |
| 已验证 | 完整回归与现有语音服。 | `npm test` 819/819、两套 TypeScript、相关 JavaScript 语法和空白检查通过。生产 TS3 PID 22828 与 UDP 9987 未停止或重启。 |
| 待验收 | 频道树 hover 动画、详情摘要容量叠层、系统拖动幽灵和整页零差异图像仍属于视觉交互终验。 | 当前证据覆盖源码合同、计算几何、真实同服 DOM 和 2027 正式入口，不覆盖上述剩余状态。 |

## 60. 频道树滚动条占位与行几何

| 状态 | 原版源码或运行态行为 | 网页实现与证据 |
|---|---|---|
| 已对齐 | 原版在 `854 × 521`、DPR 1.5 下的树宽为 `289px`，行起点为 `280px`，行宽为 `261px`，纵向滚动容器位于树内部。 | [client-shell.css](../../../public/css/client-shell.css) 使用 `padding: 0 10px` 和稳定滚动槽。[隔离候选结果](../../../artifacts/ts6-channel-row-current.json) 与 [2027 结果](../../../artifacts/ts6-2027-channel-row-current.json) 均得到 `289/280/261px`。 |
| 已对齐 | 树滚动需要占用稳定的 8px 滚动槽，是否可滚动不能改变频道行内容宽度。 | Chromium 计算得到树内边距 `0 8px 0 10px`，频道行几何不随内容数量变化。 |
| 已对齐 | 频道容量图标按基础层和状态层分开组合，树行本身没有按钮式按压变换。 | 密码叠层仍为 `38 × 22`，hover、pressed、focus 的 filter、transform、boxShadow 均为空值。 |
| 已对齐 | 旧网页默认的 `459px` 与 `500px` 宽度不能继续覆盖原版默认值。 | [directory.js](../../../public/js/directory.js) 一次性迁移两个旧默认值并保留其他自定义宽度，静态专项锁定该行为。 |
| 已验证 | 滚动条结构改动不能破坏频道操作和 2027。 | 隔离候选与 2027 均通过首击、300ms 双击加入、深层折叠定位和成员焦点恢复；专项 16/16。 |
| 待验收 | 原版全部主题和全部嵌套层级的树纵向几何。 | 当前只完成原版当前状态下的树宽、滚动槽和首层行对照，主题与逐层 indent/spacer/banner 仍需逐项快照。 |

## 61. ChannelMask 与频道自定义 Avatar

本节以仓库 MSI 的 `ts-icon-stack`、频道树 `channelIcons`、`channelAvatar`、`channelMask` 和真实原版运行态为准。

| 状态 | 原版源码行为 | 网页实现与证据 |
|---|---|---|
| 已对齐 | `hasPassword` 优先返回黄色基础层和限制状态层，其次满员返回红色基础层和满员状态层。 | [channel-capacity.js](../../../public/js/channel-capacity.js) 返回同一优先级和层顺序。 |
| 已对齐 | 图标栈先渲染状态层，再渲染带 mask 的自定义头像。头像没有额外灰度和透明度。 | [main.js](../../../public/js/main.js) 将 Avatar 追加到栈末尾；[workspace-actions.css](../../../public/css/workspace-actions.css) 保持 `filter:none`、`opacity:1`。 |
| 已对齐 | mask 为 `url(channel_mask.svg)`、位置 `center`、重复 `no-repeat`。 | 网页使用安装包原样提取的 [channel_mask.svg](../../../public/images/icons/channel_mask.svg)。 |
| 已修复 | 直接频道图标 URL 在节点挂载前也要完成应用，异步结果只允许回写同一频道。 | 直连 URL 跳过已连接检查，异步 `iconId` 仍验证频道 ID 和节点状态。 |
| 已验证 | 原版和网页需在同一隔离 TS3 上比较密码、满员、普通频道的头像层。 | 两端在 `854 × 521`、DPR 1.5 下，密码层 `38 × 22` 左移 `8px`，满员层和头像均 `22 × 22`，头像都是最后叠层。证据见 [双端组合结果](../../../artifacts/ts6-channel-avatar-states-live.json)。 |
| 已验证 | 加载请求去重和失败回退不能删除基础状态图标。 | [树表现夹具](../../../artifacts/ts6-tree-presentation-current.cjs) 验证共享图标只请求一次，失败图标不生成 Avatar 且保留基础图标。 |
| 待验收 | 原版和网页最终需要同状态原始像素差分。 | 当前原版行带有焦点或悬停边框，网页为普通行，[差分](../../../artifacts/ts6-channel-avatar-states-diff.json) 明确记录该条件差异，不声明零像素。 |

## 62. PermissionGroups 独立控制值与真实写回

本节以仓库 MSI `main.analysis.js` 的 PermissionGroups 权限行 `showContextMenu()`、模板门控和真实 TS3 写入回执为准。

| 状态 | 原版源码或服务端行为 | 网页实现与证据 |
|---|---|---|
| 已对齐 | 权限行菜单只在 `scope.isLoaded` 后创建，Add/Remove 的模板门控使用同一加载状态。 | [workspace-actions.js](../../../public/js/workspace-actions.js) 和 [permission-groups-workspace.js](../../../public/js/permission-groups-workspace.js) 使用同一合同，未用推测的 `row.editable` 隐藏行控件。 |
| 已对齐 | 权限写入最终由 TS3 授权检查决定，权限拒绝需要保留服务端结果。 | 服务端继续发送真实 `serverPermissionEdit`，浏览器与 TS3 回执保持独立，拒绝不会被改写成成功。 |
| 已修复 | 权限组编辑需要读取操作者的核心控制权限，缓存缺失时仍要取得准确值。 | [server-permissions.ts](../../../server/src/server-permissions.ts) 的 `ownPermissionValues()` 现在始终检查缓存缺口，仅对缺失值执行 `permget`。 |
| 已验证 | `b_permission_modify_power_ignore` 是服务器组权限控制值的一部分。 | [server-permissions.test.ts](../../../server/src/server-permissions.test.ts) 精确断言 `permget permsid=b_permission_modify_power_ignore` 与恢复后的 `editable:true`，专项 16/16。 |
| 已验证 | Add Negate/Skip、Remove Negate/Skip、Remove Permission 应产生真实权限值、标志位和删除回执。 | 隔离 TS3 `19007` 捕获 5 个 `serverPermissionEdit` 帧。前四步值均为 `23`，Negate/Skip 依次切换为开/关、开/开、关/开、关/关，最后一步读回权限不存在。 |
| 已验证 | 五步矩阵必须完成服务端读回和测试资源清理。 | 隔离服逐项读回一致，测试身份、控制器组、目标组和数据库条目全部清理，最终为 `passed:true`、`cleanupPassed:true`。证据见 [JSON](../../../artifacts/ts6-isolated-server-permissions-results.json)。 |
| 已验证 | 菜单应与权限行的真实授予状态对应。 | 菜单顺序为 `Remove Permission`、`Add Negate Flag` 或 `Add Skip Flag`、`Copy Permission Name`。菜单约 `172 × 122 CSS px`，内容项 `170 × 30`，字体 `450 15px / 19px`，圆角 `8px`，背景使用原版动态主题渐变。[截图](../../../artifacts/ts6-server-permission-menu-19007.png) |
| 待验收 | 服务器组权限作用域之外仍有独立验收边界。 | Client、ChannelClient、频道组、同一管理员同状态全图和 F04 整体继续按各自证据登记，本表只记录服务器组权限作用域。 |

## 63. 权限写入回执、并发顺序与 Server Information 两栏

本节以原版“成功回调前不提交编辑值”的权限行行为、TS3 错误码和 2027 的 Server Information 原生几何基准为准。

| 状态 | 原版源码或真实服务端行为 | 网页实现与证据 |
|---|---|---|
| 已对齐 | 权限编辑只在写入回调成功后保留新值。 | [session.ts](../../../server/src/session.ts) 在同一连接上串行执行权限命令，失败时重新读取作用域并返回权威报告。[workspace-actions.js](../../../public/js/workspace-actions.js) 按报告回退，不保留未确认值。 |
| 已对齐 | 服务端拒绝必须保留 TS3 原始错误码与语言资源文案。 | 真实 `2568` 回复包含 `failure:"denied"` 和 `code:2568`，UI 显示 `insufficient client permissions` 并恢复 `23`。证据为 [拒绝回执](../../../artifacts/ts6-web-permission-denied-19007.json)。 |
| 已对齐 | 读取与写入对同一作用域不能交叉观察中间状态。 | 同一连接的权限读写共享 FIFO，排队写入或读取开始前再次核对 SDK Client。[session.ts](../../../server/src/session.ts) 覆盖权限队列移动、超时和断线切换。 |
| 已修复 | 权限行可编辑性必须依据本连接真实权限，缓存只提供优化。 | [server-permissions.ts](../../../server/src/server-permissions.ts) 对本批缺失值执行精确 `permget`，新增缓存未完成回退测试，专项 17/17。 |
| 已验证 | 并发和失败回退不能破坏既有频道客户端权限移动检测。 | 补齐 SDK 测试桩 `CommandTimeoutError` 后，相关 6/6 回归通过。 |
| 已对齐 | Server Information 打开后，桌面频道区扩展到右侧 295px 工作区之外的全部可用宽度。 | [server-information.css](../../../public/css/server-information.css) 使用 `calc(100% - 295px) / 295px` 两栏。2027 在 `1024 × 625` 下从错误 `x=559` 修正为原生 `x=729`。 |
| 已验证 | 工作区导航、搜索和页脚必须保持原生尺寸。 | 2027 实测导航 `275 × 74`、搜索 `207 × 26.65625`、页脚 `295 × 55`。证据为 [ServerLog JSON](../../../artifacts/ts6-2027-server-log-smoke.json) 与 [截图](../../../artifacts/ts6-2027-server-log-1024x625.png)。 |
| 已验证 | 修改不能停止生产语音服务。 | 2027 网桥切换为 PID `27752`，生产 TS3 保持 PID `22828`、UDP `9987` 和原启动时间。完整测试 `872/872`，双访客与 ServerLog 回归通过。 |
| 待验收 | Client、ChannelClient、频道组权限的真实拒绝回退仍需逐作用域记录。 | 当前真实 `2568` 证据覆盖服务器组；其他作用域已由单元和竞态测试保护，但没有同等级真实 TS3 拒绝截图。 |

## 64. Settings Appearance 语言重启提示

本节以仓库 MSI 的 `SettingsAppearance`、`TSUserInputDialog`、语言比较函数和原版 locale 为准。

| 状态 | 原版源码行为 | 网页实现与证据 |
|---|---|---|
| 已对齐 | 选择语言时先保存 `application.language`，再决定是否显示重启提示。 | [settings.js](../../../public/js/settings.js) 先写入偏好。Cancel、Escape 和外部点击都不会恢复旧语言。 |
| 已对齐 | 提示左边缘为选择器右边界减 `200px`，顶边为选择器顶部。内层对话框宽 `200px`。 | 浏览器实测选择器右边界 `984`、顶部 `317`，弹窗 `left=784`、`top=317`，外层 `201.59375px`，内层 `200px`。 |
| 已对齐 | 结构包含 Cancel 行、Warning 标题、重启说明和 Warning Confirm，没有确认复选框。 | 浏览器读取到 `Warning`、`Cancel`、`Confirm`，复选框数量为 0，初始焦点位于 Cancel。 |
| 已对齐 | 内联警告与重启弹窗使用两条不同的语言比较路径。 | [appearance-settings-model.js](../../../public/js/appearance-settings-model.js) 分别保留 `_` 到 `-` 前缀比较和原始键 `startsWith` 判断，专项 16/16。 |
| 已验证 | 提示不能触发浏览器原生确认框，Cancel 不能关闭设置，Confirm 只能重载一次。 | 浏览器回归记录 `nativeDialogs=[]`，Escape 后设置仍可见，语言仍为 `zh_Hans`，Confirm 导航计数只增加 1。 |
| 已验证 | 深色和白色主题都要保持提示结构、尺寸和焦点。 | 两种主题的浏览器截图和 JSON 均为 `passed:true`，console error 为 0。[深色](../../../artifacts/ts6-language-restart-dialog-web-dark.png) [白色](../../../artifacts/ts6-language-restart-dialog-web-light.png) [结果](../../../artifacts/ts6-language-restart-dialog-web.json) |
| 已验证 | 当前修改不能停止生产语音服务。 | 2027 回归前后 Node 网桥 `40120`、隔离候选 `44132`、隔离 QEMU `19652` 和生产 TS3 `22828` 的启动时间未变化。完整测试 `901/901`。 |
| 待验收 | 原版与网页需要在同一滚动位置和焦点状态做原始像素差分。 | 当前已完成源码合同、锚点、尺寸、持久化、键盘和主题浏览器验收，整页原始差分继续保留。 |

## 65. Settings Notifications 高级项菜单与确认框

本节以仓库 MSI 的 `.ts-context-menu`、`.tsv-tool-menu`、`li.tsv-item`、`TSUserInputDialog`、主题变量和语言资源为准。

| 状态 | 原版源码或运行态行为 | 网页实现与证据 |
|---|---|---|
| 已对齐 | 右键菜单根为绝对定位的 `.ts-context-menu`，内部为 `.tsv-tool-menu`，每一项是完整 `li.tsv-item`。 | [settings.js](../../../public/js/settings.js) 已移除网页私有 `article/ul/button` 结构，使用原版容器、内容和 accessory 层级。 |
| 已对齐 | 菜单项图标与文字间距为 `10px`，图标悬停为 `scale(1.15)`、`.1s ease-out`，菜单背景由 `::before` 两色渐变组成且不透明度为 `.8`。 | [settings.css](../../../public/css/settings.css) 使用原版深色 `#0B1124`/`#222C41` 和白色 `#C9D9E5` 主题合同。 |
| 已对齐 | 菜单外层为 `171.333 × 31.333`，内层和项为 `170 × 30`。 | 网页同尺寸运行态为 `171.328 × 31.328`、`170 × 30`、`160 × 22` 内容区。 |
| 已对齐 | Hide Advanced 使用 `tsv-user-input-dialog`、Cancel 行、Warning 标题、`pre` 说明和 Warning Confirm。 | 网页外层 `201.328 × 150`，内层 `200 × 148.656`，Cancel `200 × 30`，Confirm `180 × 26`，使用原版红色半透明渐变。 |
| 已对齐 | 菜单和确认框没有打开过渡动画，确认框不主动聚焦 Cancel。 | 计算样式 animation/transition 为 `0s`/`none`，焦点保持在触发控件。 |
| 已验证 | 同窗口大小和缩放下的触发方向、页面边界、右键与 Escape 行为。 | 在 `854 × 521`、DPR 1.5 下，网页菜单为 `x=674.672, y=294`，原版为 `x=672.667, y=282`。横向差约 `2 px`，纵向来自当前滚动行不同。外点、Escape 和焦点恢复通过浏览器回归。 |
| 已验证 | 修改不能破坏通知设置和 2027。 | 19013 与 2027 专项均通过，页面与 console error 为 0。完整 `npm test` 为 `904/904`，两套 TypeScript 和 `git diff --check` 通过。 |
| 待验收 | 原版和网页需在相同滚动偏移、选中行和焦点状态生成整页图像差分。 | 当前证据锁定源码结构、计算样式、尺寸、主题、触发方向和行为。不同滚动位置下的纵向坐标不能计为零像素完成。 |
| 证据 | 原版菜单与确认框截图及 JSON。 | [网页菜单](../../../artifacts/ts6-notification-menu-web-854x521-light.png) [网页菜单数据](../../../artifacts/ts6-notification-menu-web-854x521-light.json) [网页确认框](../../../artifacts/ts6-notification-hide-advanced-dialog-web-854x521-light.png) [网页确认框数据](../../../artifacts/ts6-notification-hide-advanced-dialog-web-854x521-light.json) [原版菜单](../../../artifacts/ts6-msi-native-notification-menu.png) [原版确认框](../../../artifacts/ts6-msi-native-notification-hide-advanced-dialog.png) |

## 66. Whispers 类型记忆与组目标同步

本节以仓库 MSI 的 Whispers 目标类型、组目录、客户端拖放目标和同步数据合同为准。

| 状态 | 原版源码或真实运行态 | 网页实现与证据 |
|---|---|---|
| 已对齐 | 切换“列表”和“组”只修改目标类型，不清空另一类目标。 | [whisper-lists.js](../../../public/js/whisper-lists.js) 持久化活动类型，切换时保留列表目标和组目标。 |
| 已对齐 | 组菜单只包含 `type !== 0 && type !== 2` 的服务器组和频道组。 | 目录归一化保留数字 `type` 并使用同一过滤，专项 4/4。 |
| 已对齐 | 新列表重名时按 `New Whisperlist (1)`、`New Whisperlist (2)` 递增。 | 商店层实现原版同级命名合同，中英文专项 5/5，隔离候选和 2027 浏览器运行时均通过。 |
| 已修复 | 组目标同步数据包含服务器名称。 | [whisper-sync.ts](../../../server/src/whisper-sync.ts) 允许 `serverName`，真实隔离服重连写入通过。 |
| 已验证 | 原版真实指针可从组切到客户端与频道，再切回组并保留服务器组、所有频道。 | 原版证据为 [真实指针结果](../../../artifacts/ts6-msi-native-whisper-type-real-pointer.json)。 |
| 已验证 | 类型和目标必须在浏览器重连后恢复。 | 隔离和 2027 均通过完整重连状态机及测试列表清理。[隔离结果](../../../artifacts/ts6-whisper-target-mode-live.json) [2027 结果](../../../artifacts/ts6-whisper-target-mode-live-2027.json) |
| 已验证 | 修改不能停止生产语音服务。 | 2027 测试期间生产 TS3 保持 PID 22828、UDP 9987。最新完整测试 948/948，TypeScript 与空白检查通过。 |
| 待验收 | 原版能读取其他在线服务器的组目录。 | 网页仍为单连接架构，`getServers()` 和 `readGroups()` 只覆盖当前连接。 |
| 待验收 | myTeamSpeak 云密语同步与官方邀请短链接。 | 当前网页同步为本项目服务端合同，邀请为本地 URL 合同。 |
