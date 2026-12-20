# TeamSpeak 6.0.0 界面程序定位

## 频道文件

编译后的 `main.js` 在字符偏移 1369809 处创建频道右键的 Browse Files 项，`ownClientCanBrowseFiles` 控制该项显隐并打开 `ChannelFiles`。1903099 处按频道权限提示的浏览位 1024 判断，-1 也允许尝试。旧协议文件模型在 2028668 处调用 `requestFileList`，把 `DatabaseEmptyResult` 解释为空列表。创建目录调用在 2029619 附近。

同一隔离 TS3 的原版根目录展示 Quick Info、活动传输计数和 Name、Size、Date 三列。子目录顶部显示路径并增加返回上一级的 `..` 行。读回 `ParityUiFiles/ReadMe.txt` 为 25 字节。原版文件区域在 1280 × 800 内容区为 551 × 681，左上角在 (729, 119)。原始截图和根目录、子目录数据在 `artifacts/ts6-msi-channel-files-native.png` 和 `artifacts/ts6-msi-channel-files-native.json`。

网桥从当前语音会话发送 `ftgetfilelist`，按频道和路径收集 `notifyfilelist` 与 `notifyfilelistfinished`，同时处理 1281 空目录。下载先通过 TS3 发起传输，再以单次下载地址流式返回字节。密钥留在网桥进程内。真实 TS3 的 `cpw` 接受 TeamSpeak 的频道密码编码，沿用加入频道实现。密码错误提示和访客拒绝已实测。

以用户提供的 Windows MSI 为基准。界面位于 `html/client_ui`。使用 TypeScript 语法树解析了 8,363,942 字节的压缩 `main.js`，解析错误为 0。包中没有找到独立 source map。下表是 JavaScript 字符索引，从 0 开始。

| 组件或行为 | 代码定位 | 字符索引 |
| --- | --- | ---: |
| 聊天编辑工具栏 | `ts-chat-input-edit-toolbar` | 3342846 |
| 按钮派发编辑命令 | `case"toggleBold"` | 3300573 |
| 私聊入口 | `client.action.open_chat` | 1406550、1407166 |
| 戳一戳标题和提交 | `client.action.poke.title` | 1379269、1385679 |
| 创建频道的桌面调用 | `this.internal_data.CreateChannel` | 1335728 附近 |
| 编辑工具栏默认值 | `this.chat_input_toolbar_visibility` | 1054833 |
| 服务器运行时间卡片 | `server.info.uptime` | 4277267 |
| 工具栏可见性设置 | `settings.chat.text_edit.toolbar_visibility` | 4662263 |
| 进出等事件开关 | `settings.chat.filter.moderation` | 4665572 |
| 24 小时时间格式 | `settings.chat.timestamp.format.24` | 4666518 |

工具栏根据隐藏、动态或固定模式决定是否显示，点击按钮后派发编辑器命令，例如粗体插入 Markdown 强调标记。原版配置初始化默认始终显示工具栏、显示事件、使用 24 小时制。颜色、圆角和溢出按钮等从同包的 CSS 及渲染函数读取。

私聊入口调用原版对象的 `showChat`。戳一戳使用消息对话框，代码为相关提交路径指定 `maxLength:100`。网页端通过现有 TS3 桥接发送私聊和戳一戳，成员静音在本地播放层生效。带密码加入使用桥接的频道移动命令，服务器资料显示桥接返回的版本、平台、人数和运行时间。

包内的 Vue 界面可以定位组件、按钮事件、设置状态和桌面调用边界。官方账户、跨服群聊、桌面集成和权限操作需要另外记录并逐项验证。


## 原版菜单与权限调用

频道和成员树节点分别是 `ts-server-tree-item-channel` 与 `ts-server-tree-item-client`。两者把对象交给 `TSUnifiedObjectMention.openContextMenu`，它根据频道、成员或群聊并发构造动作，按顺序合并为 `ts-tool-menu`。频道加入调用 `tryJoinChannelAndShowPasswordPrompt`。成员操作调用 `doPoke`、`muteClient` 或 `SetVolumeModifier`，踢出、移动和封禁则额外查询原版 `CanExecuteAction`。

`ts-create-channel-menu` 是底部创建卡片，`ts-inline-create-channel-menu` 用于右键创建子频道或插入到下面。表单有名称、频道类型、密码和排序字段，显示条件由相应 `b_channel_create_*` 权限控制。确认后调用 `sc_handler.CreateChannel(parentId, properties)`，收到匹配的 `ChannelEventType.Create` 才关闭。仅有截图无法确认这些分支。

`ts-info-edit-server` 显示人数、频道、运行时间和创建时间，按连接状态调用 `RequestProperties` 和 `FileTransferQuota`。网页本轮已接入现有 TS3 提供的只读资料。原版右侧详情及编辑区还有权限和状态分支。

| 可复查符号 | UTF-8 字节偏移 |
|---|---:|
| `TSUnifiedObjectMention.openContextMenu` | 1455798 |
| `channelButtons` | 1407709 |
| `serverButtons` | 1415511 |
| `ts-inline-create-channel-menu` | 1403847 |
| `ts-create-channel-menu` | 4186507 |
| `ts-info-edit-server` | 4327832 |


## 网页功能复核

- 频道和成员菜单已接到网页。桌面右键与 Shift+F10、手机更多操作、密码输入及离开弹窗通过验证。浏览器发出的私聊、戳一戳和带密码加入请求符合现有 TS3 桥接格式。
- 聊天工具栏使用原版的三档显隐规则。桌面与手机验证了编辑选区、Markdown 预览、链接协议处理和无页面横向溢出。
- 聊天设置、通知设置和公开 UID 已在 1280 × 800 与 390 × 844 验证。测试覆盖隐藏聊天事件、切换时间格式、关闭戳一戳通知与隐藏事件列表，并检查刷新后的工具栏和事件列表状态。
- `npm run typecheck` 与 `npm test` 通过，后者含 5 项既有会话测试。新增网页功能使用模拟桥接事件检查。本轮没有重跑真实 TS3 会话中的新增指令，原版菜单和新网页组件的像素差分也有待采集。


## 频道交互与动效

原版的频道密码分支根据 `ChannelInvalidPassword = 781` 打开输入菜单。发言图标的原版 CSS 在进入发言时采用 5 ms，在离开发言时采用 150 ms。切换成功提示音为 `sound/default/channel_switched.wav`。

网页区分选中、等待确认、当前频道三个状态。桥接回显加入请求 ID，密码错误可以立即重试。等待期间暂停文字和语音发送，确认后才显示新频道的聊天与草稿。切换提示音可在通知设置关闭。菜单和频道树反映系统减少动态效果偏好。

使用模拟桥接及合成麦克风，在 1280 × 800 桌面和 390 × 844 手机验证了错误回包、密码重试、旧回包过滤、声音触发次数、草稿恢复，以及等待期间暂停上行。

## 真实 TS3 频道切换验收

原版 TS6 和 Chromium 接入同一个隔离 TS3 实例，内容区为 1280 × 800，DPR 1。原版中单击只选中，双击进入；密码错误时保留原弹窗，清空输入并显示 `Invalid password`。正确密码提交后关闭弹窗，成员树定位到密码频道。

语音协议的 `clientmove` 需要 Base64 编码的 SHA-1 摘要。测试服对明文返回 781，对同一密码的正确摘要确认移动。网桥按该格式发送频道密码。错误请求保留频道 ID 和请求 ID。不存在的频道实测返回 768，并被译成不要求密码的失败回包。

网页深色和白色主题均通过真实 TS3 的单击选中、双击加入、取消密码菜单、显示和隐藏密码、错误后原位重试、正确加入，以及返回频道后恢复草稿。每个主题有三次确认成功和三次浏览器播放成功，失败未触发提示音。网页 WAV 的 SHA-256 与原版安装包的音效相同。正常切换不弹等待提示，密码反馈保留在输入菜单中。

原版和网页白色错误态弹窗均为 202 × 211，取消行 200 × 30，输入框 170 × 26，错误行 200 × 26，加入按钮 180 × 30。截图以原始像素并排保存在 `artifacts/ts6-live-password-light-compare.png`。弹窗半透明，截图受各自底层内容影响。深色的完整逐像素差分与音频设备输出时序尚未核验。

本机 `2027` 进程使用此构建，浏览器访客连接到现有 TS3 并断开成功，Web 入口加载了新版图标和提示音。

## 右侧紧凑详情、组菜单和封禁

- `ts-info-edit-channel` 通过 `TSChannelBanner` 显示图标和主题，下方依次是描述、人数与子频道、音频质量与编码，以及类型与标记。权限允许时进入专门编辑状态。
- `ts-info-edit-client` 把头像和描述组合在一行，组区单独显示，权限通过时显示添加组入口。连接、位置与 UID/版本在底部。
- 原版服务器组子菜单使用每个组的成员增删许可和勾选态，频道组是互斥选择。网页使用当前权限的 TS3 响应生成相应菜单。
- `ts-server-kicked-message-dialog` 从 `BanFromServer` 读取操作者、理由及剩余时间。原版计时每 250 ms 刷新，时长为 0 时显示永久封禁，正时长到期后提供重连。
- 独立的音量菜单有滑块、静音和重置。网页沿用现有每成员播放增益上限，原版滑块完整 dB 范围仍需同场对齐。

## 首启条款流程

- 原版首次启动在启动页后进入版本化条款，再依次显示登录、主题和完成页。中文章节进度使用 `1 / 4`、`2 / 4`、`3 / 4`，英文章节进度使用 `1 of 4`、`2 of 4`、`3 of 4`，由本地化模板 `{x} / {y}` 与 `{x} of {y}` 分别生成。
- 条款文档由官方版本 8 入口加载，进入允许的标题、段落、列表和链接标签。加载阶段保留 500 ms 延迟。Accept 在滚动到文档底部前保持禁用，Reject 返回启动页。从登录返回条款时滚动位置重置为顶部。
- 原版更新条款覆盖层在 `1024 × 640`、DPR 1.25 下测得标题 `(0,8,1024 × 72.8)`、滚动区 `(128,80.8,788 × 495.2)`、卡片 `(128,110.8,760 × 28833.2)`、正文 `(143,145.3,730 × 28763.7)` 和 Accept `(437,591,150 × 26)`。卡片内边距 15 px、上外边距 30 px、圆角 15 px。
- 该原版状态只有 Accept，没有初始首启模板中的步骤行和 Reject。网页保留初始模板，同时对齐可比较的横向几何。用于对照的 DOM 数值和网页数值记录在 `artifacts/ts6-entry-terms-geometry-compare.json`。
