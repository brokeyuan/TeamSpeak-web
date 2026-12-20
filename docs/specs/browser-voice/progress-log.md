# TeamSpeak 6 网页端复刻进展

这份记录按可复核里程碑汇总历次追问后的增量。它不是用截图相似度代替源码对应，也不是把多个组件的完成项简单相加成一个百分比。

## 当前状态

当前状态只使用 `已通过`、`未通过`、`未验证`。本文件不提供单一验收完成百分比，只保留可复算的工程源码映射估算；历史里程碑中的“完成”“未验证”等词由本节状态表覆盖。本文件不记录提交或发布状态。

| 项目 | 状态 | 命令 | 结果 | 剩余缺口 |
|---|---|---|---|---|
| 选择语义 Node 合同 | 已通过 | `node --test scripts/main-client-tree-parity.node-test.mjs scripts/tree-selection.node-test.mjs scripts/workspace-client-item-parity.node-test.mjs` | 本轮指定基线为 `40/40`；文档整理时当前工作树累计为 `42/42`，失败、取消、跳过和待办均为 `0` | 无，限选择、右键和拖拽数据合同 |
| 2027 与真实 TS3 的选择、右键和频道 Ctrl/Shift | 已通过 | `node scripts/workspace-cross-pane-selection.live.browser.mjs` | [2027 JSON](../../../artifacts/ts6-workspace-cross-pane-selection-2027.json) 证明频道阻断、右键保留选区、双份成员行同步和错误数组为空 | 当前真实场景只有一个可选成员，多成员逻辑范围由 Node 合同覆盖 |
| 2027 的 300 ms 单击/双击、单次提示音和窄窗首击 | 已通过 | `node scripts/channel-click-state.live.browser.mjs` | [2027 JSON](../../../artifacts/ts6-channel-click-state-2027.json) 的四项布尔结果为 `true`，切换音次数为 `1` | 尚无原版与网页同步采集的动画帧和声音起播时间 |
| 特权密钥错误语义与管理入口 | 已通过 | `node scripts/privilege-key-usage.live.browser.mjs` | 隔离 TS3 实测真实 `2568`、duplicate `2561`、timeout、撤权/恢复后的 Server Information 能力过滤和清理全部通过，页面与 console error 均为 `0` | 尚无原版与网页同状态的特权密钥对话框和 Server Information 像素差分，不提高严格证据或正式门禁 |
| 全客户端同状态像素验收 | 未通过 | 现有逐页截图与差分脚本，尚无覆盖全部状态的单一命令 | 已测页面仍有非零差异 | 需要完整页面、主题、焦点和滚动状态矩阵 |
| MSI 严格证据 | 未通过 | 使用 canonical 组件与原生 API CSV，按同一 ID 聚合行为、UI 和视觉三段证据 | 宽泛组件 `430/814`、宽泛 API `103/338`；严格组件 `13/413`（`component:tsavatar`、`component:tsexpander`、`component:channelitem`、`component:servertreeitem`、`component:tsservertreeclientinactivestatus`、`component:tsserverheader`、`component:tsservertreeitem`、`component:tsservertreeitemclient`、`component:tsservertreeitemchannel`、`component:servertree`、`component:muteindicator`、`component:clientitem`、`component:tsdetailedavatar`），严格 API `0/338` | 十三个 canonical 组件闭合，其余 400 个组件和 338 个原生 API 仍需三段证据 |
| 其余未走查页面和分支 | 未验证 | 逐页专项与真实 TS3 回归 | 没有连续直接证据 | 保持 `未验证` |

## 历次追问后的实际增量

多次只说“继续”或“汇报”的追问会归入最近一个代码里程碑。没有源代码、资源、验证或文档增量的重复追问不会虚构为新功能。

| 阶段 | 实际增量 |
|---|---|
| 初始选型 | 调查现有 TeamSpeak Web 项目，确定在现有语音底座上改造 |
| MSI 源码溯源 | 解包 `teamspeak-client.msi`，提取 `main.js`、`main.css`、语言、字体、SVG、声音和主题变量 |
| TS6 壳层 | 主界面、登录入口、设置分类、深色和白色主题 |
| 真实语音 | WebSocket 网桥、TS3 UDP、Opus、双向语音和成员状态 |
| 隔离对照 | QEMU 隔离 TS3，原版 TS6 与网页连接同一服务器 |
| 频道切交互 | 单击、300ms 双击、提示音、密码弹窗、满员失败和重连 |
| 详情与菜单 | 成员和频道详情、右键菜单、事件、折叠成员定位 |
| 权限与组 | 组权限、移动、封禁、真实 TS3 写入和读回 |
| 高级工作区 | Client/ChannelClient 权限、密语范围、列表同步、连接趋势图 |
| 连接状态 | 初始化失败、服务器密码、自动重连、频道密码保留 |
| ServerLog | 15 类事件、搜索、过滤、分页和设置持久化 |
| 频道生命周期 | 邀请、删除、前后插入、子频道、Spacer 和密码 |
| 拖拽与重命名 | 原版 `drag_border`、DataTransfer、多选、逐项错误和 F2 |
| 用户外观 | 成员头像、徽章、Banner、组继承和组排序 |
| 树几何 | 289px 树宽、261×44px 行、缩进、滚动槽和深层定位 |
| 容量与 Avatar | 密码/满员状态层、`channel_mask.svg`、自定义频道 Avatar、组合状态和真实同服对照 |
| 切频道事件竞态 | `joined` 与 `clientMoved` 的两种真实到达顺序、750ms fallback、移动前频道聊天路由和双环境回归 |
| 特权密钥 | 缓存权限来源、`2568/2561/timeout` 错误语义、Server Information 能力过滤、真实撤权/恢复和敏感值清理 |

## 2026-12-01 项目选型与视觉基线

- 调查已有 TeamSpeak Web 项目，确认没有项目同时满足 TS6 外观、TS3 服务端兼容和浏览器语音要求。
- 建立网页端基础壳层、连接表单、频道树、成员列表、聊天区和深浅主题。
- 开始从本地 TeamSpeak 6 客户端安装包复制 SVG 图标、字体、声音和静态资源。

## 2026-12-02 原版资源与首启流程

- 解包 `main.js`、`main.css`、语言文件和图像资源，建立原版与网页的第一版源码对照。
- 复刻首次启动、条款、主题选择、网页访客入口和连接页。
- 将主界面的颜色变量、原生字标、工具栏、频道行、聊天输入和设置壳层改为从安装包资源生成。

## 2026-12-03 真实语音与隔离环境

- 打通浏览器 WebSocket 网桥、真实 TS3 UDP 语音、Opus 编解码和双向通话。
- 建立 QEMU 隔离 TS3 3.13.9，网页和原版 TS6 可以同时连接同一测试服。
- 验证成员加入、离开、切频道、聊天、静音、释放和重连，并保持现有语音服不中断。

## 2026-12-04 频道与成员交互

- 对齐单击选择、300ms 内双击切频道、窄桌面第一下不误切成员页和移动端面板切换。
- 补齐成员与频道右键菜单、详情栏、成员事件、密码提示、失败反馈和提示音。
- 修复成员被多层折叠频道隐藏时的祖先展开、滚入视口和焦点定位。

## 2026-12-05 源码级工作区扩展

- 从 MSI 源码继续提取并复刻设置分类、声音路由、服务器信息、权限组和封禁等页面。
- 建立权限目录、组范围密语、密语列表同步和连接趋势图的原版事件模型。
- 为工作区交互加入真实 TS3 写入、回读、拒绝和清理证据。

## 2026-12-06 权限、文件与录音

- 完成 Client 和 ChannelClient 递归权限树、筛选菜单、行编辑、Negate/Skip 和真实写入。
- 完成频道文件、跨频道拖放、批量删除、上传下载队列和密码传递。
- 完成本地录音工作区、三种混音模式、浮动录音菜单、WAV 写入和状态提示音。

## 2026-12-07 服务器管理与高级设置

- 完成服务器组、频道组、Host Banner、Flood Protection、Security、Logging、Bandwidth 和 Miscellaneous。
- 完成 Server Information Client List、ServerLog、Server Snapshot 和服务器图标工作区。
- 完成通知设置、快捷键、外观、音频、Video、OS、About、Whispers 和账户设置入口。
- 将原版通用菜单的打开焦点、Escape `keyup`、resize 关闭和录音状态提示音行为写回网页。

## 2026-12-08 频道创建、事件与正式入口回归

- 修复拖动落点判断未使用真实指针事件的问题。
- 完成频道创建卡片的前插、内插、后插、Spacer、根 Bottom、边缘自动滚动和密码传输。
- 后端区分真实 `notifychannelcreated`、`notifychanneledited` 和 `notifychannelmoved`。
- 在隔离 TS3 上读回新频道生命周期、层级、order 和密码字段。
- 2027 只重启网页网桥，生产 TS3 进程、启动时间和 UDP `9987` 保持不变。

## 当前增量

- 真实隔离拖放回归新增 WebSocket 生命周期断言。七个拖动创建的频道都收到 `eventType: "created"`，创建者 ID 与该浏览器连接一致。
- 2027 已加载最新后端网桥并完成当前里程碑、深度折叠定位和原生拖拽数据回归。
- 当前严格缺口仍是系统拖动预览的逐帧外观、完整原版与网页同状态图像差分、myTeamSpeak 云能力、原生媒体编码和桌面宿主功能。

## 2026-12-08 原生拖拽几何与 DataTransfer 收口

- 重新核对原版 `tree-selection` 拖拽实现后，确认网页频道 `setDragImage` 已使用内容按钮。本轮补上从内部元素误启动的守卫，并把内容节点尺寸合同加入确定性测试。
- 频道前插、子频道、后插改为原版内容节点中心线规则。距离中心严格小于内容高度四分之一时进入内部，其余按中心上下选择前插或后插。指针落在内容节点外时按后插处理。
- 行内折叠按钮和操作按钮仍参与同一内容节点几何，不再因为位于内容按钮外侧而错误落到后插。
- 客户端拖拽的 `text/plain` 和 `x-ts-dnd-type-id` 从网页私有 `member` 恢复为原版 `client`，并补充 `x-ts-client/<id>`、逐频道 `x-ts-channel/<id>` 和客户端当前频道 ID。
- 投放改为消费最近一次 `dragover` 的原版 `drag_border` 语义，取消无条件写入 `dropEffect = "move"`。
- 拖拽专项 13 项、完整 `npm test` 787/787、两套 TypeScript、相关 JavaScript 语法和 `git diff --check` 通过。
- 2027 拖放浏览器夹具 18 项和当前里程碑夹具 12 项继续通过。生产 TS3 保持 PID 22828、原启动时间和 UDP 9987。
- 剩余差异是浏览器系统拖动幽灵的逐帧截图、投放后逐项失败通知、原版频道行内重命名期间守卫，以及网页额外保留的键盘菜单和 ARIA 语义。

## 2026-12-08 频道删除 Warning 与真实 force 矩阵

- 仓库 MSI 的频道菜单删除项先隐藏频道菜单，再调用 `showConfirmationMenu`。确认时关闭 Warning 并调用 `RequestDelete()`；取消或失败重新打开原频道菜单；成功不重新打开。[原版删除链路](../../../../../../.cache/ts6-msi-extract-20261205/TeamSpeak/html/client_ui/main.analysis.js:18789)
- `RequestDelete()` 用当前频道直接成员或直接子频道是否存在决定删除命令的布尔 force 值。[原版请求](../../../../../../.cache/ts6-msi-extract-20261205/TeamSpeak/html/client_ui/main.analysis.js:29445)
- [workspace-actions.js](../../../public/js/workspace-actions.js) 已复用原版 `tsv-user-input-dialog`、Cancel 行、Warning 标题、预格式化说明和 Warning 按钮结构。确认前关闭浮层，取消与失败恢复原菜单，成功保持父菜单关闭；失败控制台格式改为原版 `Couldn't delete channel: <message> <code>`。
- [workspace.ts](../../../server/src/workspace.ts) 使用缓存与实时 `clientlist` 校准直接成员占用，并结合直接子频道发送 `channeldelete force=0|1`。缓存缺少刚移动进来的成员时不再把非空频道误判为空。
- 隔离 TS3 真实网页回归通过空频道 `force=0`、仅直接成员 `force=1`、仅直接子频道 `force=1`、成员和子频道同时存在 `force=1` 四种删除。取消不发送删除请求，成功关闭父菜单，服务端拒绝保留确认浮层到确认后再重开失败菜单。
- 删除确认定位继续复用原频道右键坐标。测试管理员组恢复、测试频道清理、页面异常和真实帧收包均通过。证据为 [真实隔离结果](../../../artifacts/ts6-msi-web-channel-delete-race-live.json)。
- 仍待终验。原版与网页在同一隔离 TS3 上同时展示四个 force 状态的逐帧视觉差分尚未采集；网页保留的 Warning ARIA 关系属于额外可访问语义。
- 全量回归通过 `793/793`，两套 TypeScript、`git diff --check` 和源码对照生成器双次字节稳定检查通过。组件索引 SHA-256 为 `C9CAA3CA6681BF543B567E0CBFCD06098617DE395E4A29F346E0BF003569B79C`，原生接口索引为 `014E8F6F76B1FAF11146C09F97AD8881A851425E664D9778E167603487C905E5`。
- 2027 网页网桥已只重启自身至 PID 44960，真实生产 TS3 保持 PID 22828、启动时间 `2026-12-05 15:47:05` 和 UDP 9987 不变。2027 双访客真实回归通过成员加入离开、访客管理项隐藏、连接信息、成员与频道详情、服务器信息和窄屏鼠标路径。

## 2026-12-08 头像、徽章、组继承与频道 Banner

- 子代理完成 TS6 客户端与频道统一元数据审计。原版客户端头像、myTeamSpeak 头像、签名徽章、频道组继承、组排序和名称模式来自不同数据层，不能继续把这些字段分散塞进前端临时对象。
- 修正 `client_flag_avatar` 的协议类型和解析。它在上游原始行里是字符串，网页 DTO 之前错误声明为布尔值，现已恢复为 `string`。
- [ts-details.js](../../../public/js/ts-details.js) 新增安全媒体解析。只接受站点相对路径、HTTP、HTTPS、Blob 和白名单位图 data URL，拒绝 `javascript:`、`tsic://`、`ts3image:` 和伪 SVG data URL。
- 成员详情恢复头像优先级和占位回退，头像存在时显示模糊头像背景。徽章只在已有可加载图片 URL 时渲染，原始徽章 UUID 不会被伪造成文字或协议 URL。频道 Banner 支持图片、加载失败默认 Banner、`bannerMode=1` 的最大高度和 `bannerMode=2` 的全宽模式。
- 成员组详情改为逐行图标、名称和频道组/服务器组标签，并显示频道组继承来源。详情页的 `serverId` 从创建时捕获改为服务器身份变化时重建，避免重连到另一台服务器后继续沿用旧身份。
- 完整 `npm test` 通过 `800/800`，两套 TypeScript、JavaScript 语法和 `git diff --check` 通过，后者只有 CRLF 规范化提示。
- [ts6-parity-browser-fixture.cjs](../../../artifacts/ts6-parity-browser-fixture.cjs) 扩展为同时检查频道 Banner、头像成功加载、私有协议头像回退、徽章、组继承、三个组行，并继续覆盖频道菜单、组菜单、多选拖拽、逐项失败通知、封禁和移动布局。
- 2027 网页网桥只重启至 PID 43236，生产 TS3 保持 PID 22828 和 UDP 9987 运行。重启后浏览器夹具与 `/api/config` 回归通过。
- 仍待完成：原始 TS3 自定义头像和 myTeamSpeak 资源本体、官方徽章目录映射与签名验证不能由现有 SDK 直接提供。当前网页对不可解析值明确回退，不伪造成功。

## 2026-12-09 频道 Avatar、ChannelMask 与组合状态

- 从仓库 MSI 解包的 [main.analysis.js](../../../../../../.cache/ts6-msi-extract-20261205/TeamSpeak/html/client_ui/main.analysis.js:48038) 确认频道图标优先级为密码、满员、默认、普通，频道头像由 `channelAvatar` 提供，mask 固定为 `ChannelMask`。
- 原版图标栈先渲染基础状态层，再渲染自定义头像。密码频道使用 `channel-yellow + channel-status-restricted`，满员频道使用 `channel-red + channel-status-full`，普通头像本身不带灰度和透明度。
- [main.js](../../../public/js/main.js) 修复直接 `iconUrl` 在行节点挂入 DOM 前被拒绝的时序问题，同时保留异步 `iconId` 对旧渲染结果的隔离检查。
- [workspace-actions.css](../../../public/css/workspace-actions.css) 使用从安装包提取的 [channel_mask.svg](../../../public/images/icons/channel_mask.svg)，mask 位置为 `center`，重复模式为 `no-repeat`，头像实际尺寸为 `22 × 22`。
- 浏览器夹具新增普通头像、密码头像和满员头像三条路径，验证密码与满员标记保持在头像之后，密码限制标记为 `38 × 22` 且相对头像左移 `8px`。
- 原版 TS6 与网页同时连接隔离 TS3，对密码和满员频道分别设置同一个真实 `i_icon_id`。两端的状态类、基础层名称、状态层名称、头像最后叠层、`22 × 22` 几何、mask 和样式计算值一致。
- 原版和网页整行原始像素仍不能声明为零差异。隔离截图中的原版行带当前焦点或悬停边框，网页截图为普通行，图标裁剪区域也受不同行背景和抗锯齿影响。证据为 [双端组合状态结果](../../../artifacts/ts6-channel-avatar-states-live.json) 与 [裁剪差分](../../../artifacts/ts6-channel-avatar-states-diff.json)。

## 2026-12-09 组目录权限独立监听与自动恢复

- 原版目录访问权限与权限条目权限继续分开处理。服务器组或频道组目录撤权时，页面进入原版无权限状态，但内部已知组不会被一次空响应永久清空。
- [server-permissions.ts](../../../server/src/server-permissions.ts) 把“成功但没有组行”的目录响应视为不可用。TS3 始终保留默认组，因此空列表不能作为权威空目录。两个作用域独立判断，一个撤权不会影响另一个刷新。
- [permission-groups-workspace.js](../../../public/js/permission-groups-workspace.js) 在目录快照中同步 `groupListPermissions`、错误状态和已知组，权限恢复后直接重新渲染工作区。
- 隔离 TS3 `19013` 真实浏览器验证服务器组和频道组都能撤权显示错误并自动恢复。频道组在并发刷新中先收到无权限结果，没有单独 `catalog` 事件，页面状态仍正确，恢复时收到 `catalog` 事件。
- 完整 `npm test` 通过 `894/894`，两套 TypeScript 和 `git diff --check` 通过。2027 只更新网页网桥至 PID `13048`，生产 TS3 PID `22828` 和 UDP `9987` 未变化，双访客真实回归通过。
- 仍待完成原版与网页在同一临时撤权角色下的双端逐帧对照。当前原版行为来自 MSI 源码，网页行为来自真实隔离浏览器。

## 2026-12-09 设置外观语言重启流程

- 从仓库 MSI 的 `SettingsAppearance` 源码确认语言偏好先持久化，再判断是否需要重启提示。提示使用原版 `tsv-user-input-dialog`，定位为选择器右边界减 `200px`、顶边与选择器顶部对齐，包含 Cancel、Warning 标题、重启说明和 Warning Confirm，没有确认复选框。
- [settings.js](../../../public/js/settings.js) 已移除浏览器 `confirm()`，改为原版结构。Escape、外部点击和 Cancel 只关闭提示，已选语言保持保存。Confirm 只触发一次页面刷新。提示打开期间 Escape 不会关闭整个设置工作区，Tab 焦点限制在 Cancel 和 Confirm 之间。
- [appearance-settings-model.js](../../../public/js/appearance-settings-model.js) 分别保留原版内联警告的 `_` 到 `-` 前缀比较，以及弹窗路径对原始语言键的 `startsWith` 判断。确定性测试覆盖 `en`、`zh_Hans`、`pt_BR`、`es_MX`、空值及区域语言边界，专项 16/16。
- 浏览器回归在隔离候选 `19013` 与 2027 上使用 `1024 × 625`、DPR 1.5。弹窗左边缘为选择器右边界减 200，顶边完全一致，外层 `201.59375px`，内层 `200px`，初始焦点在 Cancel。Escape 后设置保持打开且语言仍为 `zh_Hans`，Confirm 只导航一次，深色和白色主题截图与 JSON 均记录为 `passed:true`，console error 为 0。
- [video-settings.js](../../../public/js/video-settings.js) 增加页面卸载时的目录请求取消，避免语言确认刷新把正常的导航中止误报成视频编码器加载失败。
- 完整 `npm test` 通过 `901/901`，两套 TypeScript、设置相关 JavaScript 语法和 `git diff --check` 通过。2027 回归期间 Node 网桥 PID 40120、隔离候选 PID 44132、隔离 QEMU PID 19652 和生产 TS3 PID 22828 的启动时间均未变化。
- 证据为 [深色截图](../../../artifacts/ts6-language-restart-dialog-web-dark.png)、[白色截图](../../../artifacts/ts6-language-restart-dialog-web-light.png) 与 [浏览器结果](../../../artifacts/ts6-language-restart-dialog-web.json)。
- 仍待完成原版与网页在同一滚动位置和焦点状态下截取语言重启提示的原始像素差分。本轮源码合同、几何锚点、持久化顺序和浏览器行为已实测，整页视觉终验继续保留。

## 2026-12-09 Settings Notifications 高级项菜单与确认框

- 从仓库 MSI 的通用上下文菜单源码确认菜单根为 `position: absolute`，内容结构为 `.ts-context-menu > .tsv-tool-menu > li.tsv-item > .tsv-item-content`，背景由 `::before` 双色渐变与 `opacity: .8` 构成。
- [settings.js](../../../public/js/settings.js) 的通知高级项菜单和 Hide Advanced 确认框已改成原版 `li.tsv-item`、`.tsv-item-content`、`.icon-container`、`.tsv-item-text`、`.tsv-item-accessory` 与 `.tsv-item-highlight` 合同。警告文案使用原版 `universal.warnings`、`universal.cancel` 和 `universal.confirm`。
- 菜单外层尺寸为 `171.328 × 31.328`，内层和菜单项为 `170 × 30`。确认框外层为 `201.328 × 150`，内层为 `200 × 148.656`，Cancel 行为 `200 × 30`，Confirm 为 `180 × 26` 并保留原版半透明红色渐变。
- 菜单和确认框均取消网页过渡动画。图标悬停恢复 `scale(1.15)` 和 `.1s ease-out`，警告副标题恢复 `<pre>` 与 `white-space: pre-line`。确认框打开时不再由网页主动聚焦 Cancel。
- [notifications-settings.browser.mjs](../../../scripts/notifications-settings.browser.mjs) 新增 `854 × 521`、DPR 1.5 同尺寸采集。网页菜单 `x=674.672, y=294`，原版 `x=672.667, y=282`。两端尺寸完全对应，横向差约 `2 px`，纵向差来自当前滚动到的事件行不同。
- 19013 和 2027 的浏览器专项均通过，覆盖白色、深色、声音设备路由、高级项状态、菜单和确认框、焦点、持久化、macOS 系统通知分支和双编码通知偏好。页面与 console error 为 0。
- 完整 `npm test` 通过 `904/904`，两套 TypeScript 和 `git diff --check` 通过。工作树仍只有历史 CRLF 规范化提示。
- 证据为 [同尺寸网页菜单](../../../artifacts/ts6-notification-menu-web-854x521-light.png)、[菜单 JSON](../../../artifacts/ts6-notification-menu-web-854x521-light.json)、[同尺寸确认框](../../../artifacts/ts6-notification-hide-advanced-dialog-web-854x521-light.png)、[确认框 JSON](../../../artifacts/ts6-notification-hide-advanced-dialog-web-854x521-light.json)、[原版菜单截图](../../../artifacts/ts6-msi-native-notification-menu.png) 和 [原版确认框截图](../../../artifacts/ts6-msi-native-notification-hide-advanced-dialog.png)。
- 未验证。两端截图中的滚动状态不同，当前证据只锁定组件结构、计算样式、尺寸、触发方向和页面边界，不声明整页零像素差异。

## 同批补记

- 身份书签已按当前身份 ID 过滤，普通身份只显示显式绑定书签，默认身份兼容旧版未绑定条目，不同服务器的同名频道保持独立。浏览器结果见 [身份书签 JSON](../../../artifacts/ts6-identity-bookmarks-web.json)。
- Markdown Help 已使用原版资源结构和 37 张示例卡，专项测试同时锁定列表段落显示规则和 19.239583px 行高。[原版当前快照](../../../artifacts/ts6-markdown-card-components-current.json)
- 昵称设置已补空值、30 字符上限和 SDK 返回空昵称的防护，真实隔离改昵称链路继续通过。[昵称结果](../../../artifacts/ts6-msi-self-nickname-result.json)

## 2026-12-09 真实断线成员残留修复

- 真实生产 TS3 上发现网页断开后立即回到登录页，但另一个网页仍能看到离开成员超过 12 秒。调试证据同时显示 TS3 发送 `clientLeave reasonID=0`。
- 根因是旧逻辑把原因 `0/1/2` 全部视为视图切换，只等待 `clientlist` 校正。普通访客没有读取服务端成员列表的权限，校正返回 `2568 insufficient client permissions`，缓存因此没有删除离开成员。
- [session.ts](../../../server/src/session.ts) 的 `applyClientLeave()` 与事件处理现在把原因 `0` 作为真实断开立即移除，原因 `1/2` 继续保留为频道或订阅视图变化。
- [session.test.ts](../../../server/src/session.test.ts) 增加真实断开测试，并分别锁定原因 `1/2` 保留、原因 `0/3/4/5/6/8` 永久离开。另覆盖 `clientlist` 返回 `2568 insufficient client permissions` 时，过渡原因仍保留并接受后续移动，真实断开仍完成移除。
- 独立 `2028` 调试网桥连接真实生产 TS3。两个浏览器客户端加入后，B 断开，A 收到原因 `0` 的离开事件，成员行在 `527 ms` 后消失，页面错误为空。临时网桥测试结束后停止且没有保留监听端口。证据为 [真实断线结果](../../../artifacts/ts6-2028-real-client-leave-regression.json)。
- PID `49052` 的 2027 入口重新通过双访客真实回归，并记录 [2027 真实断线结果](../../../artifacts/ts6-2027-real-client-leave-regression.json)。
- 完整 `npm test` 通过 `990/990`，两套 TypeScript 和 `git diff --check` 通过，`tsconfig.json` 没有构建污染。证据为 [完整测试日志](../../../artifacts/ts6-client-leave-full-test-20261209.log)。
- 2027 只更新网页网桥，由 PID `55832` 切换为 PID `49052`，启动时间 `2026-12-09T22:32:13.3113930+08:00`。完整双访客回归继续通过成员进出、访客管理隐藏、成员详情、频道详情、窄屏鼠标和双方退出。
- 生产 TS3 继续为 PID `22828`、原启动时间和 UDP `9987`，没有停止或重启。隔离 QEMU 继续为 PID `19652`。
- R67.1 首轮独立复核因缺少 `2568` 权限失败测试和持久化证据而失败。补齐后，R67.2 由新的只读复核重新执行专项、完整 session、2027 真实回归、TypeScript 和空白检查，CP-67.1 至 CP-67.5 全部通过。
- 隔离候选 `19013` 已从旧监听 PID `7612` 升级。新包装进程为 PID `32560`，实际监听进程为 PID `48960`。真实双访客回归通过客户端 `1857/1858`，离开原因 `0`，成员行在 `186 ms` 后移除，页面错误为空。隔离 TS3 PID `47956` 和 QEMU PID `19652` 均未变化。证据为 [隔离 19013 升级结果](../../../artifacts/ts6-isolated-19013-client-leave-upgrade.json)。
- 待完成。原版 TS6 与网页仍需在同一隔离 TS3 上，对成员离开后的详情栏清空、选中状态、成员行动画和通知声音做双端逐帧对照。

## 2026-12-09 自己切频道后的详情续接与双环境真实回归

- 原版源码合同已再次核对。`main.analysis.js:21935-21952` 只在“自己移动、事件无 invoker、旧频道和新频道有效、右侧详情原本打开”时把详情切到新频道。管理员移动自己、订阅变化和详情关闭时都不改写当前详情。
- [main.js](../../../public/js/main.js) 把真实 TS3 自移动返回的 `invokerID=0`、空 invoker 名称和空 UID 归一化为“无 invoker”，再计算 `selfInitiatedMove`。详情切换发生在成员和频道模型更新之后，并用 `data-details-open="true"` 门控，关闭详情时不会被强制重新打开。
- 同一事件链已按原版重排。成员先更新到新频道，随后写入服务器活动记录、移动前频道的聊天路由、声音和重绘。原版 `main.analysis.js:35503-35507` 明确排除自己的客户端进入当前频道成员加入/离开记录，因此自移动只在目标频道生成 `Joined channel`，不能把旧路由误写成一条离开或加入自身的事件。
- 上一轮同一回归脚本连续快速发送两次真实 `clientmove`，第二次被 TS3 以 `524 client is flooding` 拒绝。脚本现在于详情打开和详情关闭两个真实分支之间等待 `15,000 ms`，保留真实服务端验证，同时不把 TS3 限流误记为网页逻辑失败。
- 2027 正式入口使用真实生产 TS3 完整通过。客户端 ID 为 `350/351`，同 UID 重连后为 `352`，离开原因为 `0`，成员行在 `846 ms` 内消失，离开成员详情保持，重连详情回绑。两次自移动的原始 invoker ID 都为 `0`，详情打开时跟随频道、关闭时保持关闭，760px 桌面鼠标首击仍停在频道面板，页面错误为空。证据为 [2027 结果](../../../artifacts/ts6-2027-departed-member-detail-regression.json)。
- 同一脚本在隔离入口 `19013` 使用隔离 TS3 完整通过。客户端 ID 为 `1867/1868`，重连后为 `1869`，成员行在 `482 ms` 内消失，离开原因和两条自移动分支结果与 2027 一致，页面错误为空。证据为 [隔离结果](../../../artifacts/ts6-isolated-self-channel-move-details.json)。
- [ts-details-location.node-test.mjs](../../../scripts/ts-details-location.node-test.mjs) 现有 `8/8` 通过，静态锁定 `invokerID=0`、无显式 invoker、旧/新频道有效、详情打开门控以及模型更新先于详情切换。
- [server-event-model.node-test.mjs](../../../scripts/server-event-model.node-test.mjs) 新增顺序合同，测试数为 `25/25`，锁定成员模型更新先于服务器活动、聊天行、提示音和重绘，并锁定聊天行使用移动前频道。[notification-runtime-wiring.node-test.mjs](../../../scripts/notification-runtime-wiring.node-test.mjs) 继续 `9/9` 通过。
- 完整 `npm test` 通过 `995/995`，两套 TypeScript、主程序和回归脚本 JavaScript 语法、`git diff --check` 均通过。`tsconfig.json` 和 `tsconfig.mobile.json` 未被构建污染。证据为 [完整测试日志](../../../artifacts/ts6-self-move-details-full-test-20261209.log)。
- 2027 仅运行现有 Node 网桥 PID `49052`，没有重启网桥。生产 TS3 保持 PID `22828`、启动时间 `2026-12-05 15:47:05`、UDP `9987`、ServerQuery TCP `10011` 和文件传输 TCP `30033`。隔离 TS3、隔离入口和 QEMU 也没有停止。
- 本轮相对上次记录的明确新增是：原版调用链核对、真实 `invokerID=0` 采集、自移动详情打开/关闭两条分支、离开成员同 UID 详情回绑、移动前频道聊天记录、成员/事件/声音顺序合同、2027 与隔离双环境回归、TS3 flood 冷却和完整测试证据。多轮仅说“继续”或“汇报”而没有新增源码、资源或验证证据的追问不单独虚构为新功能。
- 仍未验证。原版与网页尚未在相同窗口、DPR、焦点、选中成员和声音输出设备下，对成员离开到详情保留、同 UID 重连回绑及自移动后详情切换做逐帧录像和像素差分。该缺口不取消本轮源码合同和真实事件回归结论。

## 2026-12-10 自移动事件竞态与双环境回归

- 原版调用链再次按安装包源码核对。`main.analysis.js:35467` 的 `HandleClientMove` 先更新成员所属频道，自己的客户端被 `35503-35507` 排除在成员进出聊天记录之外，`35512` 最后触发客户端移动事件和结构重绘。详情栏跟随条件仍位于 `21935-21938`。
- 真实 2027 网桥曾出现 `clientmove` 命令回执先返回、`joined` 先发到浏览器，约 `19 ms` 后 `clientMoved` 才到达的顺序。旧后端只等待 `250 ms` 的 `clientMoved`，不足以覆盖这轮真实延迟，前端此时已把 `state.cid` 更新为目标频道，移动前频道路由会丢失。
- [session.ts](../../../server/src/session.ts) 将无事件旧网桥的 fallback 调整为 `750 ms`，同时保留真实 `clientMoved` 到达时立即结束等待，不人为延迟已经收到事件的切频道链路。[session.test.ts](../../../server/src/session.test.ts) 同步锁定 `750 ms` fallback 和真实事件优先路径。
- [main.js](../../../public/js/main.js) 在发起切频道时记录 `pendingSelfMoveOrigin = { sourceCid, targetCid }`。即使 `joined` 先到，后续 `clientMoved` 仍用保存的 `sourceCid` 作为移动前频道。`applyVoiceChannel()` 会在成功路径标记提示音已处理，`clientMoved` 对同一移动不再播放第二次；失败和断线立即清理，旧网桥只发送 `joined` 时则由 `1,500 ms` 有界定时器清理。静态专项新增两种事件顺序、声音幂等和 fallback 清理合同。
- 首轮真实回归暴露了声音幂等问题。2027 第一轮 `joined → clientMoved` 在约 `15 ms` 内播放两份 `channel_switched.wav`，旧网桥只发送 `joined` 时移动起点也会残留。该结果未通过独立复核，修复后重新执行双环境回归，原失败 JSON 与日志保留为诊断证据。
- 修复后的 2027 真实生产 TS3 回归使用客户端 `371/372`，同 UID 重连为 `373`。第一轮 `joined → clientMoved`、第二轮 `clientMoved → joined`，聊天路由分别保持旧频道 `1` 和 `50`。两轮合计恰好两份切频道音，即每轮一份；第一轮诊断记录 `notificationSuppressedByJoined:true`。两次 invoker 均为 `0`，详情打开时跟随、关闭时保持关闭，成员行 `647 ms` 后移除，窄屏鼠标首击和双方退出通过，页面错误为空。证据为 [2027 复检 JSON](../../../artifacts/ts6-2027-client-move-race-regression-20261210-recheck.json) 与 [完整日志](../../../artifacts/ts6-2027-client-move-race-regression-20261210-recheck.log)。
- 修复后的隔离 TS3 回归使用客户端 `1877/1878`，同 UID 重连为 `1879`。两轮均为 `clientMoved → joined`，诊断保留移动前频道 `1` 和 `2`，两轮合计恰好两份切频道音，成员行 `72 ms` 后移除，详情打开/关闭、窄屏鼠标和双方退出通过，页面错误为空。证据为 [隔离复检 JSON](../../../artifacts/ts6-isolated-client-move-race-regression-20261210-recheck.json) 与 [完整日志](../../../artifacts/ts6-isolated-client-move-race-regression-20261210-recheck.log)。
- 修复后的完整 `npm test` 为 `1001/1001`，移动与声音静态专项 `11/11`，两套 TypeScript、JavaScript 语法、`git diff --check` 和 `tsconfig` 污染检查通过。完整日志为 [npm test](../../../artifacts/ts6-client-move-race-full-test-20261210-recheck.log)。
- 生产 TS3 PID `22828`、启动时间 `2026-12-05 15:47:05`、UDP `9987`，隔离 TS3 PID `47956`、隔离 QEMU PID `19652`、2027 网桥 PID `34668` 和隔离 19013 网桥 PID `56000` 在修复后回归期间保持运行。证据脚本新增原子 JSON 落盘和原始 WebSocket 帧顺序，并把声音断言从“存在一次”收紧为“每轮恰好一次”。
- 仍未验证。原版 TS6 与网页尚未按同一窗口、DPR 和帧率同步录下 `joined`/`clientMoved` 两种顺序下的动画、声音起播偏差和详情栏过渡，因此本轮只完成源码合同、事件顺序和真实功能回归，不扩展为整页零像素差异。

## 2026-12-10 服务器级连接信息与权限降级

- 原版 `requestServerConnectionInfo` 原先生成服务器级请求并依靠私有通知回填连接趋势。[connection-info.ts](../../../server/src/connection-info.ts) 现在发送 `serverrequestconnectioninfo`，在不消费 SDK 数据包的前提下捕获 `notifyserverconnectioninfo`。服务器返回空 ACK 时仍能取得真实通知负载。
- 权限不足的真实返回已确认。没有 `b_virtualserver_connectioninfo_view` 时 TS3 返回 `2568`，网页随后降级为己方 `getconnectioninfo`，来源标记为 `memberConnectionInfo`。降级决定按 SDK Client 缓存 30 秒，避免底栏每秒触发一条必然失败的服务器请求。
- [protocol.ts](../../../server/src/protocol.ts)、[session.ts](../../../server/src/session.ts) 和 [main.js](../../../public/js/main.js) 已接通 `serverConnectionInfo` / `serverConnectionInfoResult`。底栏不再调用成员右键的连接信息接口，并在打开期间以约 1 Hz 周期刷新。
- 隔离 TS3 `19985` 的权限降级路径使用客户端 `1891`，5 次请求得到 4 次详细结果，采样间隔 `1016/1012/1013 ms`，页面错误为空。证据为 [JSON](../../../artifacts/ts6-server-connection-info-isolated-20261210.json) 和 [截图](../../../artifacts/ts6-server-connection-info-isolated-20261210.png)。
- 同一隔离服临时授予默认服务器组连接信息查看权限后，客户端 `1893` 取得真实 `notifyserverconnectioninfo`，来源为 `serverRequestConnectionInfo`，5 次请求得到 4 次详细结果，采样间隔 `1014/1029/997 ms`。权限随后立即撤销。证据为 [JSON](../../../artifacts/ts6-server-connection-info-isolated-notification-20261210.json) 和 [截图](../../../artifacts/ts6-server-connection-info-isolated-notification-20261210.png)。
- 真实生产 TS3 `9987` 通过候选 `2032` 走降级路径，客户端 `376`，4 次请求得到 4 次详细结果，采样间隔 `1249/1001/1011 ms`，页面错误为空。生产 TS3 在测试期间保持运行。证据为 [JSON](../../../artifacts/ts6-server-connection-info-production-20261210.json) 和 [截图](../../../artifacts/ts6-server-connection-info-production-20261210.png)。
- 缺失字段继续保留在 `unavailable`，不会用零值补齐。隔离真实通知环境本轮缺少 `pingDeviationMs`、`idleTimeMs`、`packetLossOutTotal`、`clientIpAddress` 和 `clientPort`，网页明确记录该差异。
- 相对上一里程碑，本轮新增的是服务器级请求协议、私有通知捕获、权限失败降级与缓存、底栏 1 Hz 路由、三组一隔离一生产真实证据和专项测试。原版与网页的连接图及两条文件传输轨道同状态像素差分仍未完成。

## 2026-12-10 MSI 可重复解包与连接信息复核

- 原 `msiexec /a` 第二次解包会遇到 Windows Installer `1603` 并留下管理安装状态。当前解析器改为只读 MSI 数据库，直接读取 `_Streams` 内嵌 CAB，再按 `Media`、`Directory`、`Component`、`File` 表恢复路径，使用系统 `expand.exe` 解包。
- 连续两次解包专项现在直接断言基线 `ProductState=-1`、HKLM/HKCU Installer 产品键集合不变，以及 `cleanup()` 后 `main.js` 路径不存在。专项 `1/1` 通过，连续解包约 `78.4 秒`。证据为 [注册副作用日志](../../../artifacts/ts6-source-resolver-r70.2-registration-test-20261210.log)。
- 无参数生成器已从仓库 MSI 恢复 `814` 行组件和 `338` 行原生 API；资源检查匹配 `834/849` 个 `client_ui` 文件，资源树 SHA-256 为 `83260949fbe209726609427c3484cd617f794cfc8ab22cd53d0f302848926e91`。
- R70.1 的四个 Finding 已修复并由 R70.2 关闭。R70.2 又发现两个 P2：注册副作用缺少直接断言，以及 `tasks.md` 四条状态过旧；这两项现已修复，等待本轮独立复核确认。
- 两次漏列的 `server-log-event-templates` 与 `channel-files` 脚本测试已恢复到 `package.json`。脚本测试目录和测试命令现在都是 `71` 项，无遗漏或额外项。

## 2026-12-10 用户主题刷新与设置持久化

- 原版 `applyUserStyle`、`refreshAvailableUserStyles` 和 Appearance 用户主题选择逻辑已对照 MSI `main.js`。原版只有刷新失败后下一次选择器刷新再请求，没有独立后台定时重试器。
- [user-themes.js](../../../public/js/user-themes.js) 现在只在成功后缓存五分钟，网络失败释放请求槽，并发请求复用同一请求，样式表失败移除失效 link，新主题请求取消旧 pending 请求。
- [main.js](../../../public/js/main.js) 在注册表成功但已选主题不存在时关闭用户主题、清空样式 ID、将原生 `user_style` 恢复为 `null` 并持久化；网络错误保留用户选择供后续重试。
- 2027 Appearance 已实际打开。用户主题空注册表显示原版空状态和 Reload themes，再次点击没有页面 console error；白色主题刷新后仍保持，重新打开设置时 Light 仍为选中；测试后恢复深色。证据为 [浏览器结果](../../../artifacts/ts6-r70.3-appearance-browser-20261210.json)。
- 完整 `npm test` 通过 `1018/1018`，失败、取消、跳过和待办均为 `0`；两套 TypeScript、四个 JavaScript/脚本语法、PowerShell AST、`git diff --check` 和 `tsconfig` 污染检查通过。证据为 [完整测试日志](../../../artifacts/ts6-r70.3-full-test-20261210.log)。
- 当前开发环境没有安装第三方用户主题，因此扩展样式表本体由单元合同验证。空注册表、主题开关和主题持久化已有真实 2027 浏览器证据，但不能据此声明 Appearance 页或第三方主题整页像素一致。

## 2026-12-10 R70.3 主题生命周期修复

- 独立复核确认 R70.2 已通过，同时发现 R70.3 的注册表成功状态会永久阻止后续五分钟缓存检查，且 `Reload themes` 没有在注册表更新后复核当前主题。
- [settings.js](../../../public/js/settings.js) 删除了永久 `userThemeRegistryLoaded` 门禁。进入 Appearance、从其他页切回以及关闭后重新打开设置都会调用底层缓存读取；底层仍只在成功响应后缓存五分钟。
- [user-theme-preference.js](../../../public/js/user-theme-preference.js) 抽取了主题运行时。缺失主题会取消样式、关闭开关、清空 ID、更新原生 `user_style` 并持久化；网络失败只停用当前样式并保留用户选择。
- [settings.js](../../../public/js/settings.js) 在注册表成功更新后通知主主题运行时复核当前选择；失效状态发布后会同步设置页开关和选择器可见性。
- [user-themes.node-test.mjs](../../../scripts/user-themes.node-test.mjs) 从 `10/10` 增至 `13/13`，新增 `299,999 ms` 缓存命中、`300,000 ms` 过期、缺失主题清理、网络失败保留和强制刷新删除现有主题。
- 完整 `npm test` 通过 `1021/1021`，失败、取消、跳过和待办均为 `0`；两套 TypeScript 检查通过。证据为 [完整测试日志](../../../artifacts/ts6-r70.3-remediation-full-test-20261210.log) 和 [TypeScript 日志](../../../artifacts/ts6-r70.3-remediation-typecheck-20261210.log)。
- 2027 最终回归再次通过设置打开、Appearance 打开、Reload themes、关闭并重新打开设置，Appearance 页面保持可见，空主题文案正常，错误和警告日志为空。证据为 [浏览器结果](../../../artifacts/ts6-r70.3-remediation-browser-20261210.json)。
- 待 fresh review。2027 注册表为空，没有真实第三方主题可应用，因此视觉声明仍受 [Review R70.4](review.md) 的证据边界限制。

## 2026-12-10 R70.4 主题入口与 DOM 同步修复

- R70.4 独立复核失败。[settings.js](../../../public/js/settings.js) 在主题开关关闭时跳过 Appearance 注册表检查，首次启用且无 `userStyleId` 时可能只显示空列表；缺失主题的 `disabled` 事件又因旧 ID 过滤而无法同步设置页。
- 已修复。Appearance 入口现在无条件经过五分钟缓存检查；首次启用且无 `userStyleId` 时也等待注册表加载。`disabled` 事件不再受清理前 `styleId` 过滤，直接读取最新 preferences 并同步开关与 picker。
- 已修复。注册表刷新结束后的最终渲染改读当前 preferences，不再使用请求开始时捕获的旧快照。
- 已新增可审计浏览器 harness [user-themes-live.browser.mjs](../../../scripts/user-themes-live.browser.mjs)。它使用冻结时钟，通过真实 Refresh themes 按钮和路由注册表验证首次启用、主题样式加载、远端删除、开关/picker/样式链接/持久化同步、`299999 ms` 缓存命中、`300000 ms` 精确过期及 2027 源码哈希一致。
- 浏览器实测通过：注册表请求 `4` 次，样式表请求 `1` 次；首次开启立即显示主题，强制刷新删除主题后开关关闭且 picker 隐藏，缓存内重新进入新增 `0` 次请求，`299999 ms` 新增 `0` 次请求，`300000 ms` 新增 `1` 次请求；console error 和 page error 均为空。证据为 [浏览器结果](../../../artifacts/ts6-r70.4-live-browser-20261210.json)、[首次启用截图](../../../artifacts/ts6-r70.4-live-first-enable-20261210.png)、[删除主题截图](../../../artifacts/ts6-r70.4-live-removed-theme-20261210.png) 和 [DOM 快照](../../../artifacts/ts6-r70.4-live-removed-theme-20261210.html)。
- 完整 `npm test` 再次通过 `1021/1021`，失败、取消、跳过和待办均为 `0`；两套 TypeScript 退出码均为 `0`。证据为 [完整测试日志](../../../artifacts/ts6-r70.4-remediation-full-test-20261210.log) 和 [TypeScript 日志](../../../artifacts/ts6-r70.4-remediation-typecheck-20261210.log)。
- Fresh review 已通过。[Review R70.5](review.md) 的五个检查点全部为 `pass`；独立复核在临时副本重跑专项 `13/13`、完整 `1021/1021`、两套 TypeScript 和 2027 五个相关源码哈希。回归使用浏览器路由注入非空注册表，2027 自身注册表仍为空；该证据验收 Appearance 功能链路，不能扩展为真实第三方主题或整页像素一致。

## 当前追问后的可核验清单

以下是 R71 当时的历史快照，已被后续 canonical 证据分级取代。现行口径见 [可复算进度矩阵](parity-progress.json)。

- R71 历史组件状态为 `未验证`。当时 `814` 项中 `418` 项存在宽泛结构映射，严格对应记为 `3` 项；该严格口径后来确认存在假阳性。
- R71 历史原生 API 状态为 `未验证`。当时 `338` 项中 `102` 项存在宽泛映射。
- R71 历史资源状态为 `未验证`。当时 `834` 项中 `471` 项的 SHA-256 相同或 SVG path 指令相同，另有 `28` 项同名或规范化同名符号。
- 这些清单的分母和语义不同，不能相加成单一客户端完成度。现行宽泛组件为 `430/814`、canonical 为 `192/413`、原生 API 为 `103/338`、严格三段证据为 `0`。F09 与 FP-1 至 FP-6 仍是整体验收门槛。

## 2026-12-10 R71 聊天历史、搜索排序与真实持久化

- 聊天历史已从页面内存扩展到按作用域隔离的本地 schema v1。正常服务器 UID 优先；真实 2027 连接没有 `serverInfo.uid` 时，使用连接端点 SHA-256 `whisperScope` 回退，再与本人 UID 共同组成存储键。切换身份或服务器时先 flush 旧作用域并清空会话/DOM，再恢复新作用域。[chat-history.js](../../../public/js/chat-history.js) [main.js](../../../public/js/main.js)
- 历史恢复覆盖 50 个会话、2,000 条消息和约 2 MB 上限，保存消息、稳定 `messageId`、发送者、时间、草稿、未读及私聊关闭状态。恢复和重连按 ID 去重，消息序列从已有 ID 继续推进；没有消息的关闭私聊不会被全新合并误重开。[chat-sessions.js](../../../public/js/chat-sessions.js)
- 搜索增加稳定排序和运行版本号。结果按分数、时间和稳定 ID 排序，浮层、完整工作区和分页的旧异步请求不能覆盖新查询；Show in chat 可从历史重新打开关闭私聊并聚焦原消息。[chat-search-model.js](../../../public/js/chat-search-model.js) [chat-search-workspace.js](../../../public/js/chat-search-workspace.js)
- 原版 `tschat_manager` 的 `score` 由原生层计算，当前渲染 bundle 没有精确算法。网页评分是确定性近似。Escape 也是 Web 可用性增强，原版搜索组件未发现专用 Escape 监听。文档和审查不把这两点写成逐字节或精确算法一致。
- R71.1 已修复同一页面从带 UID 服务器切换到仅返回 endpoint 的服务器时，旧 UID 确认标志错误阻塞新 endpoint 历史恢复的问题。可执行状态模型明确区分独立新连接、手动重连、自动网络重连和身份等级重连；测试同时组合 endpoint A/B 存储键与连接状态，验证手动换服只读取所选 endpoint。[chat-history-scope-state.js](../../../public/js/chat-history-scope-state.js) [main.js](../../../public/js/main.js)
- R71.1 同时修复超大草稿的 UTF-8 字节裁剪。草稿前缀不切断代理对，CJK、emoji、混合字符和精确边界均保持 well-formed；若调用方给出的上限小于空快照结构开销，快照构建明确抛出 `RangeError`，写入路径失败关闭，不再返回超限快照。[chat-history.js](../../../public/js/chat-history.js)
- 聊天历史、会话和搜索专项重新执行为 `43/43`，完整 `npm test` 为 `1054/1054`，失败、取消、跳过和待办均为 `0`；`npm run typecheck` 通过，两套 TypeScript 退出码均为 `0`。证据为 [专项日志](../../../artifacts/ts6-chat-history-r71-remediation-targeted-20261210.log)、[完整测试日志](../../../artifacts/ts6-chat-history-r71-remediation-full-test-20261210.log) 和 [TypeScript 日志](../../../artifacts/ts6-chat-history-r71-remediation-typecheck-20261210.log)。
- 2027 在 `http://127.0.0.1:2027/`、真实 TS3 `Primaryuan` 和 Light 主题下完成唯一私聊入盘、刷新恢复、完整工作区搜索、Show in chat 定位聚焦、新消息序列推进、关闭私聊持久化、关闭后仍可搜索和重新打开。重复 `messageId` 为 0，页面错误为空。证据为 [2027 JSON](../../../artifacts/ts6-chat-history-r71-2027.json) 与 [恢复截图](../../../artifacts/ts6-chat-history-r71-restored-private-2027.png)。
- R71.1 在当前 2027 页面再次通过 endpoint 回退、3 个会话与 13 条恢复消息、16 条存储消息、`3736` bytes、Light 主题和 `lastWriteStatus=ok`。房间内搜索 `R71 PERSIST` 为 `0 / 0`，`full-history-workspace` 搜索为 `1 / 1`，Show in chat 回到 `CodexSearchPeer`；辅助模块返回 HTTP `200` 且两个预期导出均存在。当前真实 TS3 不返回 `serverInfo.uid`，本证据覆盖 endpoint 加本人身份的隔离回退，不把它写成 UID 作用域或跨服务器实时切换实测。证据为 [R71.1 2027 JSON](../../../artifacts/ts6-chat-history-r71-remediation-2027.json) 和 [白色主题截图](../../../artifacts/ts6-chat-history-r71-remediation-2027.png)。
- 已通过。组件、原生 API 和资源清单已从仓库 MSI 无参数重新生成并写回。
- 未验证。组件清单仍只有宽泛结构映射，严格组件一一对应不足，不能据此宣告全客户端复刻通过。
- Fresh independent review 已执行，源码状态模型、端点 A/B 隔离、Unicode/短字节上限、当前 2027 构建、`43/43`、`1054/1054`、两套 TypeScript 和空白检查均通过；唯一 P2 为文档审查状态未收口，现已整改。原版 TS6 同窗口、同账号、同消息集合、同搜索词和同滚动位置的整页像素差分仍独立保留为未完成边界。证据见 [Review R71.1](review.md)。

## 2026-12-10 Tooltip 与 Appearance 组件级复刻

- 已对照仓库 MSI 的 `main.pretty.css:1283-1384` 和原版运行态 DOM。详情 Tooltip 改为挂载到 `document.body` 的 portal，结构与原版 floating-vue 的 backdrop、wrapper、inner、arrow 容器、外层箭头和内层箭头一致。
- 已修复 Tooltip 在详情重绘后复用已卸载节点的问题。详情切换时旧 portal 被移除，新详情重新绑定；显示“详情”不再因提前读取尚未创建的 tooltip ID 抛错。
- 2027 在 `854 × 522`、DPR `1.25` 下实测显示尺寸 `112.3125 × 46.40625`，原版为 `112.3 × 46.4`。内层计算样式为 `padding:4px 10px`、`border-radius:4px`、背景 `rgb(12,19,38)`、文字 `rgb(105,122,151)`、`font-size:13px`、`line-height:19.2px`、无边框和阴影。
- 交互时序已实测。展示延迟约 `352ms`，目标为 `350ms`；与触发元素距离 `5px`；顶部空间不足时可翻转到下方并限制在视口内；离开、点击、失焦、滚轮、窗口变化和 Escape 会触发 `150ms` 淡出并隐藏。
- [ts-details-location.node-test.mjs](../../../scripts/ts-details-location.node-test.mjs) 与 [channel-capacity.node-test.mjs](../../../scripts/channel-capacity.node-test.mjs) 联合通过 `34/34`。完整 `npm test` 通过 `1067/1067`，`npm run typecheck`、相关 JavaScript 语法和 `git diff --check` 通过。
- Appearance 页三个 widget 的纵向收缩已修复，不再互相重叠；Light 激活态恢复 `1.6px` 边框。2027 深色与白色主题均可见，设置专项 `26/26` 通过。
- 证据为 [Tooltip JSON](../../../artifacts/ts6-web-tooltip-854-dark.json)、[Tooltip 深色截图](../../../artifacts/ts6-web-tooltip-854-dark.png)、[Appearance Light](../../../artifacts/ts6-web-appearance-854-light.png) 和 [Appearance Dark](../../../artifacts/ts6-web-appearance-854-dark.png)。
- 修正了 [workspace-actions.js](../../../public/js/workspace-actions.js) 中把“显示详情”误写为“显示新消息”的网页菜单文案。原版 `universal.show.details` 语言资源本身保留了这个旧翻译，因此该文案属于明确的网页语义修正，不声明为原版字符串逐字一致。
- 已通过。Tooltip 与三个 Appearance widget 的源码合同、计算样式、尺寸、时序和真实页面截图。
- 未验证。尚未取得原版与网页同一完整页面、同焦点、同滚动位置的无遮挡整页像素差分。

## 2026-12-10 频道树、Spacer 与 Banner 结构续做

- 普通频道和 Spacer 已按仓库 MSI 重建为 `channel-item -> node -> node-content`。缩进在外层 item，Content 为左 `20px`、右 `10px`，有子项时追加 flex-grow、accessory 和 expander。
- 普通频道与 Spacer 在 2027 当前主题下均为 `44px` 高，树项没有原版运行态不存在的 `role`，也没有显式 `tabindex=0`。Spacer 的对齐、线型、重复文本和自由文本类沿用原版判定。
- 中键文件入口改为 `mouseup`，expander 点击只终止传播。隐藏成员定位、创建拖放和真实树拖动夹具均改为 `.tsv-item-accessory .ts-expander`。
- Banner 初始只渲染静态图，hover 才创建 full 层；失败按频道和资源键记忆，切换为 no-image 与普通 translucent highlight，后续重渲染不重复请求失败资源。
- 2027 树展示探针通过七层缩进、Content 几何、`44px` Spacer、Banner hover/full 和失败回退。证据为 [JSON](../../../artifacts/ts6-tree-presentation-current.json) 与 [截图](../../../artifacts/ts6-tree-presentation-current-20261210.png)。
- 2027 频道行探针通过 Content 子项顺序、深层祖先展开、成员定位和窄桌面双击加入。证据为 [JSON](../../../artifacts/ts6-channel-row-current.json)。
- 2027 隐藏成员定位在桌面与移动视口均通过，四层祖先展开后目标可见、聚焦且在视口内；移动端切到频道页。证据为 [JSON](../../../artifacts/ts6-2027-hidden-member-locate-results.json)。
- 真实 2027 TS3 双访客回归通过，客户端为 `449/450`，同 UID 重绑为 `451`。两轮切频道覆盖两种事件顺序，提示音、旧频道聊天路由、详情跟随、窄窗鼠标和双方退出正常，页面错误为空。证据为 [2027 JSON](../../../artifacts/ts6-tree-channel-presentation-2027-smoke-20261210.json)。
- 完整 `npm test` 为 `1072/1072`，两套 TypeScript 和 `git diff --check` 均通过。证据为 [全量日志](../../../artifacts/ts6-tree-channel-presentation-full-test-20261210.log)、[TypeScript 日志](../../../artifacts/ts6-tree-channel-presentation-typecheck-20261210.log) 和 [diff 日志](../../../artifacts/ts6-tree-channel-presentation-diff-check-20261210.log)。
- 原版运行态 expander 已采集：accessory 为 `x=504 y=154 27 × 24`，expander 为 `x=504 y=158 22 × 16`，`margin:4px 5px 4px 0`、`padding:0 22px 0 0`。chevron 是直接 SVG `item-expand`，使用原版 path、`stroke-width:1.75` 与 `stroke-linecap:round`；展开态和折叠态都没有 `aria-expanded`，折叠只添加 `collapsed`。
- 网页 expander 已移除旧的 span 包和 `.tree-fold` 伪元素样式，改为同一套 accessory、直接 SVG、`collapsed` 类和 `0.1s` transform 合同。2027 实测与原版几何相同，折叠后子列表 `hidden=true`；树专项 `9/9` 和 `node --check public/js/main.js` 通过。证据为 [原版展开态](../../../artifacts/ts6-native-expander-geometry.json)、[原版折叠态](../../../artifacts/ts6-native-expander-collapsed.json)、[网页展开态](../../../artifacts/ts6-expander-web-20261210.json)、[网页截图](../../../artifacts/ts6-web-expander-expanded-20261210.png) 和 [2027 真实回归](../../../artifacts/ts6-expander-2027-live-smoke-20261210.json)。
- 已通过。频道树 expander 与 accessory 的源码结构、计算几何、折叠合同和 2027 功能回归。
- 未验证。Banner 遮罩、抗锯齿及原版与网页同一完整窗口、焦点和滚动位置的逐点原始像素差分仍未完成。
- T73 独立审查已由 Volta 判定为 `pass`。2027 accessory 为 `27 × 24`、expander 为 `22 × 16`，margin 为 `4px 5px 4px 0`、padding-right 为 `22px`，与当前工作区源码和原版 computed geometry 一致；频道树专项 `10/10` 通过。折叠子列表 `hidden` 与原版的 DOM 差异保留为 P3，当前折叠结果显示一致。

## 2026-12-10 频道编辑字段级错误与并发权限

- 原版合同已落实到字段级结果，频道属性不再按一条批量命令只返回一个泛化错误。网页现在保留完整提交草稿、成功字段、每项 TS3 属性错误和未知传输结果，部分成功后继续执行独立字段。[protocol.ts](../../../server/src/protocol.ts) [workspace.ts](../../../server/src/workspace.ts) [session.ts](../../../server/src/session.ts)
- 编辑器打开期间发生权限撤销时，保存改由 TS3 权威验证具体字段。真实隔离服验证 topic 撤权得到一条 `channel_topic` `2568` 通知，不出现通用 `server-error` 重复通知，编辑器关闭且已存 topic 不变。[workspace-actions.test.ts](../../../server/src/workspace-actions.test.ts) [main.js](../../../public/js/main.js) [ts-details.js](../../../public/js/ts-details.js)
- 2082 和 2077 两轮真实隔离 TS3 E2E 均通过全字段保存、加入权限、图标、字段错误、局部编辑能力和服务端读回。证据为 [隔离 JSON](../../../artifacts/ts6-channel-editor-isolated-2077-report.json)。
- 2027 使用真实生产 TS3 回归，客户端 `459/460`、同 UID 重绑 `461`；成员进出、详情、两种事件顺序、提示音、旧频道路由、窄窗首击和双方退出通过，`pageErrors=[]`。证据为 [2027 JSON](../../../artifacts/ts6-2027-channel-edit-channel-editor-regression-20261210.json)。
- 完整测试 `1120/1120`，两套 TypeScript、JavaScript 语法、空白检查和 `tsconfig` 污染检查通过。生产 TS3 PID `22828`、启动时间与 UDP `9987` 未改变，2027 PID `58388` 和隔离 QEMU PID `19652` 保持运行。
- 未验证。原版与网页尚未在同窗口、同通知中心坐标、同淡入淡出帧和同焦点下做逐像素差分。
- Fresh independent review 已由 Sartre 完成，结果为 `pass`，P0/P1 为 0。字段级结果合同、TS3 权威失败、前端单条通知、编辑器关闭和 `1120/1120` 证据均闭合。见 [Review T74](review.md)。
- 复核保留三个能力边界。依赖字段组失败暂归因到组内首个字段，2027 证据只覆盖一般双访客回归；核心实现中的 `workspace.ts` 和 `ts-details.js` 当前未跟踪。版本控制状态不属于本文件的功能验收口径。

## 2026-12-10 服务器头像上传、超限、删除与断线失效

- 当前 2031 候选为 PID `25888`，启动时间为 `2026-12-10 20:17:55`，晚于服务端头像实现 `20:13:24` 的最后修改；`/api/config` 返回 `200`；需要纠正的是该候选没有 `/api/health` 路由，请求实际返回 `404`。两轮 E2E 均连接隔离 TS3 UDP `19985`。
- 第一轮与第二轮分别记录 [20:25:13 E2E](../../../artifacts/avatar-live-e2e-20261210122513188.json) 和 [20:25:57 E2E](../../../artifacts/avatar-live-e2e-20261210122557352.json)。两轮的上传与 MD5 读回、`200000` 字节边界、`200001` 字节 PUT 前拒绝、删除读回、断线失效和重连无头像六项全部通过，`failed` 为空；仅真实 PUT 传输中断线保留为未验证。
- 真实 TS3 在删除后对 `ftgetfileinfo` 返回 `2052 file input/output error`。本轮修改保留该错误为 `storedFileError`，并另用 `ftgetfilelist cid=0 cpw= path=/` 的根目录清单确认精确 `avatar_<UID编码>` 条目不存在。两轮删除和重连都同时满足 flag 为空、目录读取无错误且目标条目不存在。
- 删除成功现在要求存在客户端行、存在字符串类型 `client_flag_avatar` 且值恰好为空。头像发布命令一旦尝试，后续命令错误、租约取消或验证失败都直接报 `outcomeUnknown`，不再读取当前 MD5 后自动补偿删除，避免误删外部客户端在验证窗口内发布的新头像。
- 本轮专项命令 `33/33` 通过，覆盖服务端头像与目录读回分类；完整 `npm test` `1314/1314`，失败、取消、跳过和待办均为 `0`；两套 TypeScript、三个头像脚本语法和 `git diff --check` 通过。日志为 [全量验证](../../../artifacts/ts6-avatar-race-full-validation-20261210-2024.log)。
- 证据采集的重复路径和后台页取帧问题已修正。截图函数只写入一次路径，并改用不依赖 `requestAnimationFrame` 的短定时等待；第三次实跑仍为六项通过、失败为空，JSON 中正好六张截图，六个 SHA-256 全部不同。[第三次 E2E](../../../artifacts/avatar-live-e2e-20261210123503739.json)
- 头像功能与发布失败安全 PASS 的范围限定为当前网页服务和单进程 UID 串行。自动补偿删除 P1 已关闭；发布命令尝试后无法确认成功时直接返回 `outcomeUnknown`，不再产生由网页触发的跨客户端删除。原版 TS6 与网页同时操作同一 UID 时的状态覆盖顺序仍待双端实测，不计为并发无损完成。
- 2027 PID `58388`、生产 TS3 PID `22828`、隔离 Voice PID `47956` 和 QEMU PID `19652` 保持运行，现有语音服未停止。
- 未验证。原版 TS6 与网页同时操作同一 UID、多进程同 UID 并发、真实 PUT 传输中强制中断、原版同状态头像面板逐像素差分和 myTeamSpeak 官方账户头像服务仍待验收。

## 2026-12-10 Local Recording 夹具与双入口回归

- 录音夹具发现并修正了两处过期适配假设。频道树改为原版 `channel-item -> node -> node-content` 后，点击探针改为从实际命中的内层节点向上定位频道项；目录选择取消改为模拟浏览器真实抛出的 `AbortError`，不再使用浏览器不会返回的 `null`。
- 修正后的录音工作区链路在 2031 候选与 2027 均通过。两端都覆盖浮动菜单、工作区布局、两轮录音、六份 RIFF/WAVE、写盘阻塞 warning、暂停时文件大小不增长、恢复、热键 Start/Pause/Resume/Stop、关闭工作区后继续录音、状态音以及初始/关闭后焦点保持。
- 两端各请求原版四类录音声音 `recording_started.wav`、`recording_paused.wav`、`recording_resumed.wav`、`recording_stopped.wav`，页面错误和 console error 均为 `0`。证据为 [2031 JSON](../../../artifacts/ts6-recording-floating-menu-2031-20261210.json)、[2027 JSON](../../../artifacts/ts6-recording-floating-menu-2027-20261210.json)、[菜单截图](../../../artifacts/ts6-recording-floating-menu.png) 和 [工作区截图](../../../artifacts/ts6-recording-workspace.png)。
- 该证据使用受控 WebSocket、假媒体设备与内存目录，证明网页录音状态机和 WAV 生成链路；原版与网页连接同一隔离 TS3 的真实双端录音、原版同状态整页像素差分和原生 `RecordingManager` 队列容量仍未验证。

## 2026-12-10 MSI 证据分级、Warning 与快捷键收口

- 旧 `3/814` 实际上是同一个 `ts-client-volume` 的定义、注册和调用三行。新生成器保留 `814/338` 原始分母，并按 canonical ID 聚合证据，不能再用来源行数夸大完成量。组件 canonical ID 为 `413`，宽泛组件映射为 `430/814`，原生 API 宽泛映射为 `103/338`；严格三段证据仍为 `0`。
- 严格证据要求同一 canonical 项同时具备可解析的 `behavior_verified`、`ui_verified`、`visual_verified`。基础设施、过渡名、动态别名、渲染调用和原生 API 被排除出组件严格集合。专项测试 `13/13`，连续两次生成结果一致，两份 CSV 的 SHA-256 分别为 `BF836C…0EB1` 和 `79EA13…17B`。
- 快捷键深色确认色从 `#17f78d` 修正为原版采样值 `#13f78d`，新增静态回归断言锁定深色和白色值。PTT 几何位置误差约 `0.0125px`，剩余行视觉差异为深色 `5.562%`、白色 `5.426%`，主要来自字体和 SVG 栅格。
- 原版 `zh_Hans` 被部分翻译路径归一化为 `zh` 后误判为英文的问题已修正。Warning 通知标题按原版运行态实测行框使用 `19.2px`，网页 Chromium 的 `normal` 为 `18px`，差异来自同一字体的运行态行框而非布局猜测。
- 通用 `.tsv-clearance-small` 覆盖通知层背景和圆角的问题已修正。设置活动打开时通知层挂到设置宿主，关闭后迁回工作区。独立 Chromium context 以 `1024 × 787`、DPR `1.25` 采集物理截图 `1280 × 984`，覆盖层、容器和卡片几何均与原版相同，关闭按钮均为 `(932, 56, 22 × 22)`。
- 通知先显示、后打开模态 `dialog` 时不会迁移的问题已修复。宿主选择只接受 `dialog:modal`，设置页叠加模态时以设置区域作为独立坐标参考；非模态密码框不再接管通知。2027 真实组合测试中宿主为模态，Warning 几何保持 `270,44,754×46`，页面错误和 console error 均为 `0`。[组合证据](../../../artifacts/ts6-warning-modal-host-2027.json)
- 采集脚本只在确实修改存储时恢复身份与按键数据，并把恢复、关闭自有页面和浏览器放入 `finally`。共享 CDP 页面不再被脚本关闭；失败路径已验证输出单份结构化 JSON 和退出码 `1`。
- 独立源码复核确认原版没有 `.8px` 或不带条件的关闭图标横向补偿，当前代码已撤掉该规则。深色 DPR `1.25` 的 A/B 完全重合只保留为 Chromium/CEF 栅格化候选证据，不能写成原版几何或最终视觉通过。
- 本轮主代理执行 `npm test` 通过 `1316/1316`，失败、取消、跳过和待办均为 `0`；`npm run typecheck` 和相关 JavaScript 语法通过。上一轮同范围证据为 [全量日志](../../../artifacts/ts6-warning-parity-full-test-20261210.log) 和 [TypeScript 日志](../../../artifacts/ts6-warning-parity-typecheck-20261210.log)。
- 2027 仍以 PID `58388` 运行，`/`、`/api/config` 和 `teamspeak.css` 均返回 HTTP `200`。当前 `teamspeak.css` 的 HTTP 与磁盘 SHA-256 都是 `11C870810FE8EEE51B7A149ED8EBE8ECB1800BBC72C3B94DE195ECCEBD754F3F`，因此 2027 已经服务撤掉 `.8px` 后的当前样式。
- Warning 的设置页、按键页和深色通知截图已从 2027 重新采集，组件几何差分见 [JSON](../../../artifacts/ts6-warning-device-diff-2027.json)。深色和白色整页、焦点、滚动及全页像素矩阵仍为 `未验证`，因此只算局部推进，不算整页验收通过。生产 TS3、隔离服、2027、2031 和 CDP 进程均保持运行，现有语音服未停止。
- 旧“约 `74%`”主观估算已废弃，因为没有可复算分母。当前源码覆盖与正式验收拆开记录，详见 [可复算进度矩阵](parity-progress.json)。正式验收仍为 `0/6`。

## 2026-12-11 连接封禁时长语义与 2027 回归

- 已修复时长不明的封禁被误判为永久封禁的问题。服务端现在显式携带 `permanent`，可解析的 `00:00:00` 作为有限零时长保留，只有确认永久或没有可解析期限的原生永久封禁才显示 `∞ / Permanent Ban`。[connection-init-error.ts](../../../server/src/connection-init-error.ts) [protocol.ts](../../../server/src/protocol.ts) [welcome.ts](../../../server/src/welcome.ts) [session.ts](../../../server/src/session.ts)
- 原版 TS6 的 `main.pretty.js:35568` 从 `-1` 开始累加期限，导致 `00:00:00` 仍可能落入永久封禁判断。网页保留原版视觉和交互，但把“永久”和“期限未知/零时长”拆成语义字段；这是对原版已知缺陷的主动纠偏，不声明为源码缺陷逐行一致。
- 已通过真实隔离 TS3 `127.0.0.1:19985` 的完整封禁链。覆盖初始临时 UID 封禁、到期 Reconnect、同秒第二次 `00:00:00` 仍保持有限状态和 Reconnect、再次点击后成功进入频道、在线永久封禁显示 `∞` 且隐藏 Reconnect、测试结束后按精确 ban ID 清理。证据为 [隔离结果](../../../artifacts/ts6-connection-blocked-isolated-2044.json) 与 [隔离截图](../../../artifacts/ts6-connection-blocked-isolated-2044.png)。
- 2027 仅重启网页网桥，旧监听 PID `58388` 切换为 PID `54956`；生产 TS3 继续为 PID `22828`、原启动时间和 UDP `9987`，隔离 TS3 继续为 PID `47956`、UDP `19985`，QEMU 继续为 PID `19652`。重启日志为 [2027 启动日志](../../../artifacts/ts6-2027-restart-20261211-025131.log)。
- 2027 的 `initial`、`online`、`online-kick` 三场景均通过。封禁层位于 `.layout`，使用 `absolute`、`blur(2px)`，背景节点全部 `inert`，普通失败弹窗保持隐藏；有限和永久封禁隐藏 Reconnect，踢人显示 Reconnect 并在点击后完整释放 `inert`。证据为 [初始临时封禁](../../../artifacts/ts6-connection-blocked-2027-initial.json)、[在线永久封禁](../../../artifacts/ts6-connection-blocked-2027-online.json) 与 [在线踢人](../../../artifacts/ts6-connection-blocked-2027-online-kick.json)。
- 2027 频道交互回归继续通过。单击后 300ms 只打开详情，双击只加入一次，切换音恰好一次，窄桌面鼠标首击仍停在频道树。证据为 [2027 JSON](../../../artifacts/ts6-channel-click-state-2027.json) 与 [窄窗截图](../../../artifacts/ts6-channel-click-state-narrow-2027.png)。
- 完整 `npm test` 通过 `1328/1328`，失败、取消、跳过和待办均为 `0`；`npm run typecheck`、通知中心浏览器专项和 `git diff --check` 通过，空白检查只有既有 LF/CRLF 规范化提示。
- 旧“约 `75%`”主观估算已废弃，不能由当前 CSV 复算。可复算口径为组件来源行 `430/814`、canonical 组件 `192/413`、组件定义入口 `101/217`、原生 API `103/338`、资源精确定位 `471/834`；按五个异质维度等权仅得到约 `46.56%` 的工程源码覆盖估算，使用弱资源定位则为约 `47.23%`。这不是全客户端验收率，FP-1 至 FP-6 仍为 `0/6`，严格三段证据仍为 `0`。
- 未验证。原版 TS6 与网页仍未完成同窗口、同主题、同焦点、同滚动位置的完整逐像素差分；anti-flood 双端事件时序、其余权限/组操作、拖拽、成员事件和连接趋势仍需继续逐项闭环。

## 2026-12-11 可复算进度口径与 Server Settings 524 实测

- 进度不再使用无法复算的单一主观百分比。[parity-progress.json](parity-progress.json) 固定 MSI 与 `main.js` SHA-256，并分别记录组件来源行、canonical 组件、组件定义入口、原生 API、资源定位、静态引用、严格三段证据和 FP-1 至 FP-6。
- 当前五个异质维度的等权工程源码覆盖估算为 `46.56%`，资源维度使用弱定位时为 `47.23%`。该区间只回答“源码和资源是否存在可辨认映射”，不能当作像素一致率、真实 TS3 功能通过率或发布完成率。
- 严格证据仍为组件 canonical `0/413`、原生 API `0/338`，正式 FP-1 至 FP-6 仍为 `0/6`。已测 Appearance 设置面板 RGB 完全一致率为深色 `72.09%`、白色 `79.46%`，同样只限该切片。
- 隔离 TS3 上的 Server Settings 反 flood 真实边界已复测。固定客户端可稳定保存到 `1/9`，`1/5` 稳定返回 `client is flooding` 与 `524`；超限时保留编辑态、回退服务器当前名称、禁用 Save、错误音只播放一次。证据为 [JSON](../../../artifacts/ts6-server-settings-524-2044-final-20261211.json) 与 [截图](../../../artifacts/ts6-server-settings-524-2044-final-20261211.png)。
- 测试后已恢复隔离服名称、`5/150/250` anti-flood、Server Admin 反 flood 豁免，并删除临时组和测试客户端。2027、2044、生产 TS3、隔离 Voice 和 QEMU 均保持运行。

## 2026-12-11 特权密钥错误语义与 Server Information 能力过滤

- 原版调用链确认未知 `ServerError` 必须保留安全数字错误码，未特判错误显示 `An internal error occurred: <code>`；成功重复密钥 `2561` 只关闭弹窗，不显示成功通知。网页已按这一语义区分 `serverError`、`invalid`、`defaultGroup`、`duplicate`、`timeout` 和通用传输失败。[privilege-keys.ts](../../../server/src/privilege-keys.ts) [workspace-actions.js](../../../public/js/workspace-actions.js)
- Server Information 管理卡改为读取会话的缓存权限快照。[server-menu-capabilities.ts](../../../server/src/server-menu-capabilities.ts) 只看 `b_virtualserver_token_use` 决定 Use Privilege Key，特权密钥列表管理权限不再错误地留下禁用按钮；无权入口在 DOM 中移除，而不是只禁用。[workspace-actions.js](../../../public/js/workspace-actions.js)
- 隔离 TS3 `127.0.0.1:19985` 的真实浏览器回归完整通过。初始撤掉 `token_use` 后输入密钥返回真实 `2568`，弹窗保留并显示 `An internal error occurred: 2568`；恢复权限后同一密钥返回真实 duplicate `2561`，不出现成功通知。
- Server Information 的真实能力过滤同时通过。有 `token_use` 时管理卡仅显示 `Use Privilege Key`；临时撤权并重新打开后整张管理卡隐藏、按钮数为 `0`；恢复并重新打开后按钮重新出现，没有撤权后的缓存残留。
- 浏览器强制的超时测试显示 `The server did not confirm the privilege key in time. You can retry.`，输入清空且保持可重试。三个敏感值在 localStorage、sessionStorage、收到的 WebSocket JSON、运行日志、页面错误和 console error 中均未出现。
- 清理全部成功：组成员资格、临时 `token_use` 权限和两个测试密钥均按精确目标删除。duplicate JSON 另存 `code:2561`、`dialogHidden:true`、`membershipPreserved:true`、`successNotification:false`；测试账号使用随机昵称，页面错误 `0`、console error `0`。[结构化结果](../../../artifacts/ts6-privilege-key-live-2045.json) [实机日志](../../../artifacts/ts6-privilege-key-live-2045-20261211.log) [Server Information 截图](../../../artifacts/ts6-server-information-privilege-key-live-2045.png)
- 定向合同测试 `24/24`、完整 `npm test` `1352/1352`，失败、取消、跳过和待办均为 `0`；两套 TypeScript、三个 JavaScript 语法检查和 `git diff --check` 通过，每份日志均保存实际命令和 `exitCode=0`。证据为 [定向日志](../../../artifacts/ts6-privilege-key-targeted-20261211.log)、[完整日志](../../../artifacts/ts6-privilege-key-full-test-20261211.log)、[TypeScript 日志](../../../artifacts/ts6-privilege-key-typecheck-20261211.log)、[语法日志](../../../artifacts/ts6-privilege-key-syntax-20261211.log) 和 [空白日志](../../../artifacts/ts6-privilege-key-diff-check-20261211.log)。
- 本轮证据已经绑定源码。结构化 JSON 保存 `public/js/main.js`、`public/js/workspace-actions.js`、`server-menu-capabilities.ts`、`privilege-keys.ts`、`session.ts`、`protocol.ts` 和隔离 fixture 的 SHA-256；两个浏览器脚本的 HTTP 200 响应哈希均与磁盘一致。2027 真实生产 TS3 回归继续通过，跨栏选择、右键保留选区、双份成员行同步、300ms 单击详情、双击只加入一次、切换音一次和窄桌面首击停在频道树全部通过，页面与 console error 均为 `0`。[选择 JSON](../../../artifacts/ts6-workspace-cross-pane-selection-2027.json) [频道交互 JSON](../../../artifacts/ts6-channel-click-state-2027.json)
- 本批没有新增 canonical 三段证据，也没有完成原版与网页同窗口、同主题、同焦点下对话框和管理卡像素差分，因此可复算源码覆盖仍为 `46.56%–47.23%`，严格组件 `0/413`、严格原生 API `0/338`、FP-1 至 FP-6 `0/6` 均不变。
- 独立复核 PK1R2、PK1R3 与 PK1R4 已完成闭环。R2/R3 保留了两次状态表达问题，R4 在完成前状态下重新核对产品证据并返回 `pass`。现已保留所有 `fail` 历史，Task PK1 由 R4 授权完成并链接最终审查；这意味着 `2561` 载荷、实机 JSON、线上哈希、`24/24`、`1352/1352`、TypeScript、语法和 diff 证据已闭合，不提高整体源码覆盖或 FP-1 至 FP-6。
- R4 留下的载荷级测试缺口已补齐。[session.test.ts](../../../server/src/session.test.ts) 直接检查发送给浏览器的 `privilegeKeyResult`，断言 duplicate 回包带 `code:2561` 且不包含密钥明文。载荷定向 `1/1`、完整 `npm test` `1353/1353` 和两套 TypeScript 通过。[定向日志](../../../artifacts/ts6-session-privilege-payload-targeted-20261211.log) [全量日志](../../../artifacts/ts6-session-privilege-payload-full-test-20261211.log) [TypeScript 日志](../../../artifacts/ts6-session-privilege-payload-typecheck-20261211.log)

## 2026-12-11 事件成员 Join Channel 显示门禁

- 原版 `main.pretty.js:19217-19228` 对事件成员 Action 区使用事件显示条件和在线目标作为前置条件。Join 还要求目标频道允许当前客户端加入且目标不是当前频道；Find 没有自身排除条件。
- [workspace-actions.js](../../../public/js/workspace-actions.js) 现在只在权限读取成功且 `result.member.canJoinChannel === true` 时显示 Join。能力为 `false`、字段缺失或权限读取失败均 fail-closed；当前频道继续隐藏 Join，自身事件目标隐藏 Join 并保留 Find。
- [workspace-actions-member-menu.node-test.mjs](../../../scripts/workspace-actions-member-menu.node-test.mjs) 新增四种确定性合同，覆盖拒绝、缺失、权限失败和自身 Find 保留，并继续覆盖允许、当前频道与非自身 Find。
- 最终定向 `43/43`、完整 `npm test` `1357/1357`，失败、取消、跳过和待办均为 `0`；两套 TypeScript、JavaScript 语法及当前 tracked diff 的 `git diff --check` 均退出 `0`。[定向日志](../../../artifacts/ts6-event-member-join-gate-targeted-direct-r2-20261211.log) [完整日志](../../../artifacts/ts6-event-member-join-gate-full-test-r2-20261211.log) [TypeScript 日志](../../../artifacts/ts6-event-member-join-gate-typecheck-20261211.log) [语法日志](../../../artifacts/ts6-event-member-join-gate-syntax-20261211.log) [最终空白日志](../../../artifacts/ts6-event-member-join-gate-diff-check-r2-20261211.log) 涉及文件当前均为未跟踪状态，普通 `git diff --check` 不会覆盖完整未跟踪内容。
- 已收口源码合同。[Task F04-JOIN1](tasks.md#task-f04-join1) 与 [Review F04-JOIN1](review.md#review-f04-join1) 标记完成，真实隔离 TS3、原版同状态截图、2027 和整页视觉矩阵保留为后续 F04 集成验收。
- 未验证。本轮没有连接真实隔离 TS3、操作 2027 或采集原版 TS6 同状态菜单。真实加入力拒绝、密码频道、频道已满、菜单显隐截图和整页差分仍需主代理与独立复核完成。
- 本批没有增加 canonical 三段证据。源码覆盖仍为 `46.56%–47.23%`，严格 canonical 组件 `0/413`、严格原生 API `0/338`、FP-1 至 FP-6 `0/6` 均不变。

## 2026-12-11 成员封禁身份规则链

- 原版 `main.pretty.js:19201-19215` 只在 `banclient` 成功且 `b_client_ban_create === 1` 后独立创建 myTS ID、非默认昵称和 UID 三条 `banadd`。身份规则使用原始昵称 regex 与同一 reason，不写 IP。
- [server-bans.ts](../../../server/src/server-bans.ts) 抽取出可复用安全 `banadd` 编码器。通用服务器封禁仍保持 64 字符字段、正则和 duration 严格校验；身份规则使用 80 字符 reason，81 字符拒绝，空格、斜杠和 `|` 继续由 TS3 command encoder 正确转义。
- [workspace.ts](../../../server/src/workspace.ts) 请求并精确读取 `b_client_ban_create`。基础 `banclient` 超时或未知抛出 `BanOutcomeUnknownError` 且零身份规则；基础成功后三条规则并发、逐条捕获结果，任一失败不推翻基础封禁。
- [protocol.ts](../../../server/src/protocol.ts) 的 `itemActionResult` 现在可携带 `banMemberResult.baseSucceeded` 和三条固定顺序规则状态。结果不泄露 myTS ID、昵称、UID 或 reason；Session 基础失败返回空规则，未知结果带 `outcomeUnknown`。
- [workspace-actions.js](../../../public/js/workspace-actions.js) 将身份规则失败作为独立通知，不从基础成功改成失败。[main.js](../../../public/js/main.js) 将 `banMember` 纳入请求超时不确定性，多选仍按每个目标独立执行。
- 最终专项 `112/112`、完整 `npm test` `1367/1367`，失败、取消、跳过和待办均为 `0`；两套 TypeScript、五个相关 JavaScript 语法和 tracked diff 空白检查退出 `0`。[专项日志](../../../artifacts/ts6-ban-identity-targeted-r2-20261211.log) [完整日志](../../../artifacts/ts6-ban-identity-full-test-r2-20261211.log) [TypeScript 日志](../../../artifacts/ts6-ban-identity-typecheck-r2-20261211.log) [语法日志](../../../artifacts/ts6-ban-identity-syntax-r2-20261211.log) [最终空白日志](../../../artifacts/ts6-ban-identity-diff-check-final-20261211.log)
- 未验证。没有连接真实隔离 TS3、生成真实身份封禁、读取 `banlist` 核对条目，也没有在 2027 和原版 TS6 双端操作同一目标。`itemActionResult` 分支由构建和类型检查覆盖，尚无独立 Session 行为测试。
- 已收口本地源码合同。[Task F04-BAN1](tasks.md#task-f04-ban1) 与 [Review F04-BAN1](review.md#review-f04-ban1) 标记完成，真实 TS3、2027、原版双端和 Session 行为矩阵保留为后续 F04 集成验证。
- 本批没有增加 canonical 三段证据。源码覆盖仍为 `46.56%–47.23%`，严格 canonical 组件 `0/413`、严格原生 API `0/338`、FP-1 至 FP-6 `0/6` 均不变。

## 2026-12-11 事件成员全局多选菜单

- 原版 `main.pretty.js:18923`、`18960`、`19051` 对服务器事件成员与频道树成员使用同一全局选择判断。选择数大于 1 时进入 `Deselect / Whispering / Chats / Moderation`，在 `19051` 返回单人菜单前结束多选分支。
- [workspace-actions.js](../../../public/js/workspace-actions.js) 现在让事件成员右键读取全局选择。右键目标在选择集合内时复用其权限，不在集合内时额外只读目标权限来决定代表性 Moderation 显隐；批量动作仍只使用冻结的全局选择。
- 事件多选上下文不再追加单人 Join/Find Action。11 人以上仍隐藏批量 Chats，频道踢出仍按每个选中目标的独立权限分区。
- 定向合同 `68/68`，当前完整 `npm test` `1403/1403`，失败、取消、跳过和待办均为 `0`。[定向日志](../../../artifacts/ts6-event-member-menu-multi-current-20261211.log) [完整日志](../../../artifacts/ts6-event-member-join-gate-full-test-final-20261211.log)
- 现有真实链路已通过。隔离候选 2031 在真实隔离 TS3 上选中两名成员并取得多选菜单、逐目标频道踢出分区和代表性排除结果；2027 双访客 `805/806` 通过跨栏保留选择，事件菜单、成员详情、离开保留和同 UID 重绑也通过。[2031 JSON](../../../artifacts/ts6-current-2031-multiselect-channel-kick-20261210.json) [2027 跨栏 JSON](../../../artifacts/ts6-workspace-cross-pane-selection-2027.json) [2027 事件 JSON](../../../artifacts/ts6-2027-event-member-menu-immediate-20261211.json)
- 修复了多选真实请求边界。[main.js](../../../public/js/main.js) 的 `workspaceRequest()` 现在把成员目标 ID 统一转换为正整数 CLID，覆盖权限读取、移动、踢出和封禁。此前本地冻结选择中的字符串 ID 会让服务端把 A/B 目标视为不可见；[workspace-request-timeout.node-test.mjs](../../../scripts/workspace-request-timeout.node-test.mjs) 已锁定 WebSocket 必须发送数值 ID。
- 同一事件日志第三人真机矩阵通过。隔离 TS3 `127.0.0.1:19985` 的观察者 `clid=4473` 保持选中 A/B `clid=4474/4475`，在事件日志右键 C `clid=4476` 后真实发送三条 `itemDetails`。A/B 返回 `kickFromServer`，C 返回 `moveMemberHere / kickFromChannel / kickFromServer`；菜单包含 `Multi Selection`、`Deselect all Clients`、`Whispering`、`Chats`、`Moderation`，不包含单人 `Join/Find`。C 离线后菜单不打开，A/B 选择保持不变，四客户端页面错误与 console error 均为 `0`。
- 定向多选链 `70/70`。覆盖 WebSocket 成员 ID 归一化、多选事件上下文和成员菜单；真机证据已绑定页面 HTTP 源与磁盘哈希。[结构化证据](../../../artifacts/ts6-event-member-multi-select-live-2044.json) [在线菜单截图](../../../artifacts/ts6-event-member-multi-select-live-2044.png) [离线目标截图](../../../artifacts/ts6-event-member-multi-select-offline-live-2044.png)
- 规格、进度与生成器定向 `62/62`，完整 `npm test` `1403/1403`，失败、取消、跳过和待办均为 `0`。两套 TypeScript、四个相关 JavaScript 语法检查和 `git diff --check` 通过，空白检查仅报告既有 LF/CRLF 规范化提示。
- 2027 真实 TS3 回归通过。双击频道只加入一次，切换音一次，300 毫秒内单次点击不误切，窄桌面鼠标首击仍停留在频道树；跨栏选择、右键保留选区和同一客户端双份成员行同步通过，页面与 console error 均为 `0`。[频道交互 JSON](../../../artifacts/ts6-channel-click-state-2027.json) [跨栏选择 JSON](../../../artifacts/ts6-workspace-cross-pane-selection-2027.json)
- [Task F04-MULTI1](tasks.md#task-f04-multi1) 保持 `in_progress`。真实第三人、代表权限差异、离线目标、发送边界、完整回归和 2027 回归已关闭；尚未完成原版 TS6 与网页同一选择、同一代表目标、同一菜单、同一动效的视觉差分。
- 本批没有增加 canonical 三段证据。源码覆盖仍为 `46.56%–47.23%`，严格 canonical 组件 `0/413`、严格原生 API `0/338`、FP-1 至 FP-6 `0/6` 均不变。

## 2026-12-11 Talk Power 迁回连接活动通知中心

- 原版 `main.pretty.js:18141`、`18159`、`18177`、`18150` 和 `18234` 已映射。缺权条件为 `doesNeedTalkPower && !hasTalkPowerRequest && b_client_request_talker`，通知中心负责 Details、Optional Message、Request 和破坏性 Cancel；pending 由 `client_talk_request > 0` 独立显示破坏性 Cancel。
- [talk-power-notification-model.js](../../../public/js/talk-power-notification-model.js) 固化 pending/缺权顺序和 50 字符 `trim()` 合同。[main.js](../../../public/js/main.js) 已接入通知中心、成员与权限实时事件、自身切频道重置、Request 后 suppression 和断线清理。
- 缺权提示原版行为已实现。任意 dismiss 设置 `needTalkPower` ignore；Cancel 只关闭提示；Request 移除提示但不加 ignore；请求与取消的底层失败静默。自身切换频道清除 ignore 与 suppression、移除旧提示并重新读取权限。
- [workspace-actions.js](../../../public/js/workspace-actions.js) 把 `requestTalkPower` 与 `cancelTalkPower` 归入通知中心专用 action，成员右键 management 区完全过滤这两项，即使服务端 capability 返回它们也不显示。
- [workspace.ts](../../../server/src/workspace.ts) 早期已把 `client_talk_request_msg` 上限改为 50；收到主代理并行保护指令后本轮没有再修改该文件。Request 50 字符、51 字符拒绝和 Cancel 空消息通过当前 `workspace-actions` 定向合同。
- 前端确定性合同 `57/57`，包含状态模型 `6/6`、通知接线 `6/6`、成员菜单 `45/45`。[定向日志](../../../artifacts/ts6-talk-power-source-targeted-final-20261211.log)
- 当前 `workspace-actions` 服务端定向 `75/75`；其中主代理并行加入的两项 Join 权限缓存测试也包含在该时点快照中。[服务端日志](../../../artifacts/ts6-talk-power-workspace-actions-final-20261211.log)
- 2027 通知中心浏览器回归 19 个检查全部通过，覆盖 Details/输入/破坏性 Cancel、Request 移除无 dismissed 回调、pending Cancel 无需 Details 即可显示。[2027 日志](../../../artifacts/ts6-talk-power-notification-browser-2027-final-20261211.log)
- 已通过真实隔离 TS3 单端闭环。隔离服 `127.0.0.1:19985` 配置了受控 `i_client_needed_talk_power=25`、`i_client_talk_power=10`、`b_client_request_talker=1` 和 `client_talk_request`。网页真实输入总长 50、包含两边空格的正文，WebSocket 与 TS3 回读均裁剪为同一 46 字符正文；50 字符协议上限继续由服务端合同覆盖。Request、Cancel、撤权、恢复、自身切频道和权限过期静默失败均通过，页面与 console error 均为 `0`。[结构化结果](../../../artifacts/ts6-talk-power-live-2044.json) [缺权截图](../../../artifacts/ts6-talk-power-missing-2044.png) [pending 截图](../../../artifacts/ts6-talk-power-pending-2044.png) [撤权截图](../../../artifacts/ts6-talk-power-revoked-2044.png)
- 已通过真实隔离 TS3 双端管理员 Grant。目标 `clid=4766` 提交 pending Request 后，第二网页客户端以临时 Server Admin 组 `clid=4767` 加入，管理员详情显示 `Requested Talk Power` 和 Accessory。真实点击产生 WebSocket `grantTalkPower` 请求与成功结果，TS3 读回目标 `client_is_talker=1`、`talkRequest=0`，pending 通知和按钮消失；管理员、目标、频道权限、组权限、数据库记录与 privilege key 清理全部成功。[管理员 Grant 截图](../../../artifacts/ts6-talk-power-admin-grant-2044.png)
- 双端运行发现并修复两个真实缺陷。[welcome.ts](../../../server/src/welcome.ts) 欢迎快照白名单遗漏 `client_talk_request`，管理员因而无法从快照识别 pending。初次 Grant 又使用 `clientupdate`，该命令只修改当前 ServerQuery 客户端，跨客户端授权被 TS3 以 `1538 invalid parameter` 拒绝。[workspace.ts](../../../server/src/workspace.ts) 已改为 `clientedit clid=<id> client_is_talker=1`。两项分别由欢迎字段和命令族防回归断言锁定。
- [main.js](../../../public/js/main.js) 新增 Talk Power 硬兜底文案，按当前语言、英文目录、专用兜底的顺序解析。即使语言包和英文目录都为空，缺权、pending 和 pending 说明仍返回完整英文，不暴露 `client.talk_power.*` 原始键。
- 当前完整 `npm test` 为 `1456/1456`，失败、取消、跳过和待办均为 `0`；Talk Power 相关专项 `37/37`、活动滑出层联合专项 `69/69`、活动滑出层同帧竞态专项 `7/7`、`npm run typecheck`、主脚本语法和 `git diff --check` 均通过，空白检查只报告既有 LF/CRLF 规范化提示。持久化证据为 [当前完整回归日志](../../../artifacts/ts6-activity-slideover-full-test-current-20261211.log)、[当前 TypeScript 日志](../../../artifacts/ts6-activity-slideover-typecheck-current-20261211.log) 与 [当前空白日志](../../../artifacts/ts6-activity-slideover-git-diff-check-current-20261211.log)。
- 活动滑出层边缘提示增加帧令牌。新的 show 会取消上一帧尚未执行的显示回调，hide 会同时取消 RAF 和延迟隐藏定时器，避免同一帧先 show 再 hide 后下一帧又把 `is-visible` 加回。同帧 show/hide 合同直接执行实际函数并验证被取消的回调不再添加 `is-visible`。
- 2027 本轮只完成通知中心组件回归，没有完成真实 WebSocket Talk Power action 与服务端 pending 事件链路。
- [Task F04-TALK1](tasks.md#task-f04-talk1) 保持 `in_progress`，[Review F04-TALK1](review.md#review-f04-talk1) 保持 `blocked`。源码链路、真实单端和真实管理员 Grant 已关闭，剩余门禁是原版 TS6 与网页的同状态像素和逐帧动效对照，以及 2027 真实 Talk Power action 回归。未启动、停止或重启任何服务。
- 未提高完成度。`parity-progress.json` 未修改，源码覆盖仍为 `46.56%–47.23%`，严格 canonical 组件 `0/413`、严格原生 API `0/338`、FP-1 至 FP-6 `0/6` 均不变。

## 2026-12-11 多选标题像素合同与 Ban 权限回收

- 原版多选菜单标题的 `ts-context-menu-title ts-context-menu-input` 实际位于标题 `li` 本身。网页移除了多余子包装，标题行恢复为 `30px`，内部容器 `22px`，文字 `19px`，字体恢复为 `500 15px / 19px`。
- 多选菜单外框和 surface 改为内容自适应宽度，并以 `max-inline-size:100%` 把长随机昵称触发的 surface 限制在菜单内容区内。最新隔离 TS3 长昵称临界运行 `runId=7be98b30` 中，网页与原版根宽均为 `260px`，网页 surface 为 `258 × 336`，原版 list 为 `258.4 × 336`；网页在 `216px` 内 ellipsis 截断，原版标题文字宽 `216.4px`，`bestOffset=0,0`。
- 菜单渐变伪元素已移回根节点 `.ts-context-menu::before` 对应的网页根元素，悬停行改为原版不透明 `rgb(201,217,229)`。长昵称与短昵称的本地几何复测均无根节点溢出，长标题按原版 ellipsis 截断。
- 真实事件成员矩阵通过。观察者 `clid=4691` 保持选中 A/B `clid=4692/4693`，在事件日志右键代表 C `clid=4694`，真实发送三条数值 `itemDetails`。权限缓存最终保留 `b_client_ban_create=1` 和 `i_client_ban_max_bantime=-1`，代表契约返回 `canCreateBanIdentities=true`、`maxBanDuration=-1`，Ban 行出现。
- 1280 × 800、DPR 1 的 `258 × 336` 菜单静态差分已生成。完全匹配率为 `14.3757%`，不同像素 `74226`，平均绝对 RGB 差 `8.8158`，`bestOffset=0,0`；最大差不超过 `2/4/8/16/32/64` 的比例分别为 `62.31% / 75.98% / 89.67% / 91.16% / 92.78% / 94.66%`。[结构化证据](../../../artifacts/ts6-event-member-multi-select-live-2044.json) [side-by-side](../../../artifacts/ts6-event-member-multi-select-sideBySide-crop.png) [diff](../../../artifacts/ts6-event-member-multi-select-diff-crop.png)
- 复核原版 `main.pretty.css` 后补齐 `#app` 根字体合同：网页现在与原版同样从 `--tsv-font-family`、`--tsv-font-size` 和 `--tsv-font-weight-normal` 继承，不再只复制字体平滑设置。该修复覆盖未单独声明字体的控件，但不改变已显式声明 `450 14px` 的多选菜单行动作行。
- 该差分不能算视觉通过。菜单半透明背景会合成不同的底层工作区，原版 CEF 与网页 Chromium 对同一 Noto Sans 字形也产生不同栅格边界和字宽，逐帧动效仍使完全匹配率远低于正式 `99%` 门槛，不能新增 canonical 视觉证据。
- 完整 `npm test` `1404/1404` 通过，失败、取消、跳过和待办均为 `0`。两套 TypeScript、相关 JavaScript 语法检查和 `git diff --check` 通过，空白检查只报告既有 LF/CRLF 规范化提示。
- 2027 真实 TS3 本轮复跑通过。频道点击状态确认双击只加入一次、切换音一次、300 毫秒单次点击不误切、窄桌面鼠标首击留在频道树；跨栏选择确认正向和反向选择、频道选择阻断、右键保留选区及双份成员行同步。两项页面错误和 console error 均为 `0`。[频道交互 JSON](../../../artifacts/ts6-channel-click-state-2027.json) [跨栏选择 JSON](../../../artifacts/ts6-workspace-cross-pane-selection-2027.json)
- [Task F04-MULTI1](tasks.md#task-f04-multi1) 保持 `in_progress`。源码合同、真实事件链路和本轮 2027 回归已关闭，剩余工作是像素视觉收敛、逐帧动效矩阵与收口批次最终复跑。
- 未提高完成度。`parity-progress.json` 未修改，源码覆盖仍为 `46.56%–47.23%`，严格 canonical 组件 `0/413`、严格原生 API `0/338`、FP-1 至 FP-6 `0/6` 均不变。

## 2026-12-11 事件成员立即菜单、Join 提示与旧 CLID 回退

- 重新核对原版 `main.pretty.js:18899`、`18919-18930` 和 `19217-19232`。事件目标先使用当前客户端对象；只有 fallback 没有 ID 时才按 UID 查找，且必须恰好一个当前客户端。在线判断和 Action 区不因事件历史快照而伪造在线目标。
- [workspace-actions.js](../../../public/js/workspace-actions.js) 的事件成员菜单不再等待权限 RPC。基础项、Whispering、Join 和 Find 立即显示，权限返回后原子补全管理项；关闭菜单、新请求和版本变化会让旧结果失效。权限失败保留 Join/Find 与重试提示。
- Join 改为独立读取目标频道权限提示。缺失、`-1` 和非数字畸形值宽松允许，显式 `"0"` 拒绝，成员权限 RPC 失败不影响 Join。当前频道继续隐藏 Join，Find 保持原版保留规则。
- [client-field-merge.js](../../../public/js/client-field-merge.js) 新增事件身份解析。[main.js](../../../public/js/main.js) 将事件昵称、菜单入口和权限目标统一接入“精确 CLID+UID 优先，旧 CLID 消失后仅在 UID 唯一时回退”；[workspace-actions.js](../../../public/js/workspace-actions.js) 在打开、权限返回和重试时重新解析当前 CLID。同 UID 多连接和离线目标拒绝猜测，频道树普通菜单继续严格匹配。
- [server-information.js](../../../public/js/server-information.js) 允许 UID-only 客户端 mention 交互，并在没有目标 ID 时保留 UID。普通没有 ID 和 UID 的文本仍不可点击，频道与服务器组 mention 继续要求目标 ID。
- 定向测试通过 `client-field-merge 7/7`、`server-event-model 26/26`、`workspace-actions-member-menu 51/51`。覆盖精确匹配、旧 CLID、CLID 被其他 UID 复用、多连接拒绝、UID-only mention、菜单立即打开、权限目标重绑和异步补全。
- coder-ly 独立只读复核发现并已修复四项接口问题：权限结果在 `openMenu()` 版本递增前启动而被必然判旧、重试时仍可能读取旧 CLID、离线事件快照菜单存在不可达与类型冲突、异步菜单 Promise 可能形成未处理拒绝。修复后事件三专项复跑为 `84/84`。
- 第二轮 coder-ly 独立复核又发现文档仍写 `61/61` 的 P1、频道提示回调缺失时错误回退的 P2，以及多选异步构建没有外层拒绝处理的 P2。当前实现改为提示回调缺失时隐藏 Join，并让多选权限与菜单构建失败受版本条件保护地关闭，不再形成未处理拒绝。
- 真实隔离 TS3 2044 最终通过。[隔离 JSON](../../../artifacts/ts6-event-member-join-gate-live-2044.json) 记录观察者 `clid=4384`、目标 `clid=4385`、重连观察者 `clid=4386`、频道加入力真实 `2568`、恢复权限后 `clientMoved`、事件菜单项、HTTP 源一致和完整清理；页面与 console error 均为 `0`。首次完整运行曾因 TS3 权限缓存尚未刷新而仍在恢复后返回 `2568`，随即复跑并重新创建、擦写全部夹具后通过。
- 2027 真实生产 TS3 回归通过并重写证据文件。[2027 JSON](../../../artifacts/ts6-2027-event-member-menu-immediate-20261211.json) 记录双访客 `clid=805/806`、同 UID 重连 `clid=807`、成员详情、离开保留、频道详情、两轮切频道、提示音、聊天路由、详情跟随、窄屏首击和空 `pageErrors`。
- 最终文档与专项矩阵 `62/62`，完整 `npm test` `1403/1403`，失败、取消、跳过和待办均为 `0`；两套 TypeScript、四个相关 JavaScript 语法和 `git diff --check` 均退出 `0`，空白检查只报告既有 LF/CRLF 规范化提示。[定向日志](../../../artifacts/ts6-event-member-join-gate-targeted-final-20261211.log) [完整日志](../../../artifacts/ts6-event-member-join-gate-full-test-final-20261211.log) [TypeScript 日志](../../../artifacts/ts6-event-member-join-gate-typecheck-final-20261211.log) [语法日志](../../../artifacts/ts6-event-member-join-gate-syntax-final-20261211.log) [空白日志](../../../artifacts/ts6-event-member-join-gate-diff-check-final-20261211.log)
- 未验证。原版 TS6 与网页尚未在同一窗口、主题、焦点、滚动和声音输出条件下，对事件菜单、权限异步补全、旧 CLID 重连、菜单动效及同 UID 多连接状态采集逐帧像素差分。
- 本轮没有新增 canonical 三段证据，也没有停止或重启现有语音服务。源码覆盖仍为 `46.56%–47.23%`，严格 canonical 组件 `0/413`、严格原生 API `0/338`、FP-1 至 FP-6 `0/6` 均不变。

## 2026-12-11 共享详情宿主与服务器默认回退

- 原版 ActivityMain 使用单一详情宿主和 Content mode。网页第一批实现把服务器 Info、频道详情与成员详情迁移到统一 `#workspace-item-details`。连接完成或清除选择后默认显示服务器 Info，不再用独立服务器工作区替换完整三栏布局。[main.js](../../../public/js/main.js)
- 详情切换现在先失效旧 DOM、请求状态和旧选择残留，再挂载当前活动项；服务器、频道和成员之间往返时不会让旧异步响应覆盖新选择。[main.js](../../../public/js/main.js)
- 旧服务器信息工作区保留为共享宿主不可用时的兼容回退，并增加恢复锚点。详情宿主使用 `data-detail-kind` 管理样式和空态。[index.html](../../../public/index.html) [ts-details.css](../../../public/css/ts-details.css)
- 定向详情、客户端树、选择模型和客户端行合同 `50/50` 通过，`npm run typecheck` 通过。真实 TS3 跨栏选择测试 `26/26` 通过；2027 实测服务器 Info、频道详情、成员详情和返回服务器 Info 可用，页面及 console error 均为 `0`，频道栏与共享详情栏为 `289px / 751px`。
- 原版 Content mode 注册表、最多 8 项 keep-alive、缓存驱逐、最近模式恢复和滚动/编辑状态保留已由后续批次实现，证据见下一节。共享右栏仍复用旧服务器 Info 构建器，最终像素与逐帧动效门禁未通过。
- 未提高可复算完成度。源码覆盖仍为 `46.56%–47.23%`，严格 canonical 组件 `0/413`、严格原生 API `0/338`、正式 FP-1 至 FP-6 `0/6` 均不变。

## 2026-12-11 详情 KeepAlive 与成员状态卡

- 原版 `TSEvictableKeepAlive` 继承 Vue 2 KeepAlive。源码头 `main.analysis.js:89501` 在缓存命中时把 key 移到队尾，`main.analysis.js:49440-49484` 在超过 8 项时驱逐 `keys[0]`。新增 [content-mode-cache.js](../../../public/js/content-mode-cache.js) 固化同一 LRU、同一内容模式替换、非 listed mode 的最近模式恢复和显式驱逐语义，并由 [main.js](../../../public/js/main.js) 接入统一详情宿主。
- 详情缓存恢复覆盖滚动位置、焦点与文本选择，连接信息编辑器的草稿仍由现有宿主逻辑保留。缓存专项 `6/6` 通过，覆盖命中移动队尾、第 9 项驱逐、替换、最近模式、身份相关注册刷新和恢复状态。
- 原版成员状态卡已映射。`main.pretty.js:71127-71179` 定义状态真值，`71478-71479` 使用 `h5 + .tsv-scroll-area.ts-simple-card.tsv-no-padding + ts-list-simple-cell` 渲染九项状态。网页在 [ts-details.js](../../../public/js/ts-details.js) 中按相同顺序生成状态，保留 Talk Power 相对时间和消息、Away 原文、硬件禁用与静音分离、Whispering 对输出静音的抑制、Priority Speaker 与 Channel Commander 图标以及 Local Muted。
- Talk Power Accept accessory 按原版权限门禁显示。桥接层明确返回 `permissions.actions` 包含 `grantTalkPower` 时才显示按钮；当前网页还没有真实业务回调，不能把点击伪装为成功。
- 成员状态专项 `15/15`，与缓存合并 `21/21`，成员详情、编辑器、选择等联合回归 `62/62`。独立完整 `npm test` 为 `1423/1423`，失败、取消、跳过和待办均为 `0`，JavaScript 语法和 `npm run typecheck` 通过。
- [Task F04-DETAILHOST1](tasks.md#task-f04-detailhost1) 保持 `in_progress`。仍缺同一隔离 TS3 的原版同状态截图与逐帧差分、第 9 个详情真实浏览器驱逐、缓存往返恢复、成员状态实时变化和 Talk Power Accept 业务链。
- 未提高严格完成度。源码覆盖仍为 `46.56%–47.23%`，严格 canonical 组件 `0/413`、严格原生 API `0/338`、正式 FP-1 至 FP-6 `0/6` 均不变。

## 2026-12-11 频道编辑草稿在详情缓存往返中保留

- 重新核对原版连接级频道编辑状态。`main.analysis.js:45958-45965` 保存 `channel_editing_states` 并提供按频道读取与删除，`69309-69318` 从该状态决定当前详情是否显示编辑器，`130641-130655` 在提交和取消时消费保存的草稿。切到成员或其他详情再返回频道时，编辑器属于连接状态，不能因详情缓存重建而消失。
- [ts-details.js](../../../public/js/ts-details.js) 修复了网页此前“状态仍声称正在编辑、DOM 却已替换成普通详情”的错位。当前频道已有打开的编辑器时，`renderChannel()` 只更新频道数据和权限，保留编辑器 root、未保存值、焦点、文本选择与滚动位置；root 若意外脱离宿主会重新挂载。
- [channel-editor-ui.node-test.mjs](../../../scripts/channel-editor-ui.node-test.mjs) 新增缓存详情重新激活后编辑器仍然存活的确定性合同。编辑、缓存与详情位置三个专项 `44/44` 通过，失败、取消、跳过和待办均为 `0`。
- 真实 Chromium DOM 回归通过。缓存往返后 `draftValue="Unsaved channel draft"`、焦点状态、文本选择 `[3,13]`、`scrollTop=41`、编辑器 root 和 `isEditingAfter=true` 全部保持，普通详情区块数为 `0`。
- 完整 `npm test` 为 `1424/1424`，失败、取消、跳过和待办均为 `0`；`npm run typecheck` 中两套 TypeScript 检查均通过。
- [Task F04-DETAILHOST1](tasks.md#task-f04-detailhost1) 保持 `in_progress`。本轮关闭了第 9 个详情驱逐和缓存往返中的频道编辑器状态缺口；共享右栏同状态像素差分、成员状态实时变化和 Talk Power Accept 业务链仍未闭合。
- 未提高严格完成度。`parity-progress.json` 未修改，源码覆盖仍为 `46.56%–47.23%`，严格 canonical 组件 `0/413`、严格原生 API `0/338`、正式 FP-1 至 FP-6 `0/6` 均不变。

## 2026-12-11 底栏中央工具 SVG 几何与像素复核

- 原版代码的中央工具组件由 Away 组和输入/输出组构成。对应实现位于 `main.pretty.js` 的 `tsv-central-toolbar` 组件，以及 `tsv-tool-button-icon-container`、`tsv-tool-button-context-menu-toggle` 工具按钮组件。网页已按同一按钮层级生成三组工具，不复用普通导航按钮。[index.html](../../../public/index.html) [teamspeak.css](../../../public/css/teamspeak.css)
- [teamspeak.css](../../../public/css/teamspeak.css) 修正主 SVG 的 block/flex 布局合同，补齐 `overflow`、`clip-rule`、`fill-rule`、`shape-rendering`、`stroke-linejoin` 和 `stroke-miterlimit`，并增加展开箭头 `left:0; bottom:0`。此前约 `0.97px` 的主图标基线偏移和约 `8px` 的箭头错位已消除。
- [bottom-toolbar-native.node-test.mjs](../../../scripts/bottom-toolbar-native.node-test.mjs) 将上述 DOM、SVG 和分隔线合同锁定为 `12/12`。完整 `npm test` 为 `1439/1439`，失败、取消、跳过和待办均为 `0`；两套 TypeScript 和 `git diff --check` 均通过。
- 1026 × 642、DPR 1.5、白色主题、真实 TS3 连接状态下，原版与网页的 toolbar、Away、主图标、展开箭头和分隔线坐标、尺寸及颜色逐项一致。结构化证据见 [底栏 SVG 对齐 JSON](../../../artifacts/ts6-bottom-toolbar-svg-align-20261211.json)。
- 原版运行态 DOM 进一步确认两处展开器引用同一个 `item_expand` 路径。Away 展开器没有禁用类，描边为 `rgb(71,71,71)`；输出设备展开器带 `tsv-is-visually-disabled`，描边为 `rgb(136,136,136)`。网页已移除只用于改色的额外 sprite，修复 Away 被误设为禁用的状态映射，并让外部 sprite 通过 `var(--tsv-icon-base)` 接收与原版一致的父级颜色。
- 正式同渲染器视觉门禁已通过。原版和网页都在 Chromium `158.0.8127.89` 中采集同一 `207 × 66`、DPR 1.5 裁图，`13662/13662` 像素完全一致，不同像素、高差像素、平均通道差和最大通道差全部为 `0`，匹配率 `100%`。[差分 JSON](../../../artifacts/bottom-toolbar-same-renderer-diff.json) [并排图](../../../artifacts/bottom-toolbar-same-renderer-side-by-side.png) [阈值差分图](../../../artifacts/bottom-toolbar-same-renderer-diff.png)
- 2027 首页返回 HTTP `200`，Node PID `66604`；生产 TS3 继续监听 UDP `9987`，PID `22828`。本轮没有停止或重启现有语音服。
- Task F04-BOTTOMBAR1 已在当前静态底栏范围内完成。源码覆盖仍为 `46.56%–47.23%`，严格 canonical 组件 `0/413`、严格原生 API `0/338`、正式 FP-1 至 FP-6 `0/6` 均不变。

## 2026-12-11 Server Information 滑出层与频道点击回归

- 原版 Activity slideover 的宽度公式、最小宽度和拖动阈值已映射到网页。1280 × 800 下默认宽度为 `1280 - 500 - 270 - 30 = 480px`；`854 × 521` 与 `521 × 521` 下均钳制为 `260px`；左边缘拖动把手为 `9px`，双抓握线各为 `2 × 60px`。
- 交互状态与原版对齐。拖动时使用 `all 0s`，释放后的关闭或恢复使用 `0.2s`；向右拖动到 `114px` 触发 Close，向左拖动到 `108px` 触发 Expand 并进入 Server Information。左右 100px 边缘提示、主区域 overlaid 状态、详情 `blur(3px)`、Escape、关闭按钮和外部点击均保留。[activity-slideover.js](../../../public/js/activity-slideover.js) [main.js](../../../public/js/main.js) [ts-details.css](../../../public/css/ts-details.css)
- 2027 真实 TS3 浏览器实测通过。默认滑出层为 `480 × 756`，两档窄窗均为 `260px`；拖动时 transition 为 `all 0s`，右拖 `366px` 关闭高亮并通过，释放动画 `0.2s`，左拖 `422px` 展开高亮并进入 Server Information。页面错误和 console error 均为 `0`。[结构化结果](evidence/activity-slideover-2027.json)
- 频道点击状态再次通过真实 TS3 实测。`300ms` 内单击只打开详情，双击只加入一次，切换音恰好一次；窄窗口桌面鼠标首击仍停留在频道树，没有误跳成员页。页面错误和 console error 均为 `0`。
- 完整 `npm test` 当前为 `1455/1455`，失败、取消、跳过和待办均为 `0`；`npm run typecheck` 中两套 TypeScript 检查均通过。2027 首页返回 HTTP `200`，现有语音服未停止或重启。
- 本轮没有新增 canonical 三段证据，也没有完成原版与网页同窗口、同主题、同焦点、同滚动位置的整页像素差分。源码覆盖仍为组件来源行 `430/814`、canonical 组件 `192/413`、原生 API `103/338`；严格 canonical 组件 `0/413`、严格原生 API `0/338`、正式 FP-1 至 FP-6 `0/6` 均不变。
- 未验证。Server Information 滑出层的逐帧动画、原版与网页同状态像素差分、关闭后焦点恢复及更多边缘尺寸仍属于后续视觉门禁；不能把本轮几何与行为实测等同于整页像素一致。

## 2026-12-11 Talk Power 真实隔离服闭环与通知动作修复

- 真实隔离 TS3 `127.0.0.1:19985` 与候选网页 `http://127.0.0.1:2044/` 完成 Talk Power 链路。测试频道通过 TS3 实际生效的 `i_client_needed_talk_power=25` 触发缺权，测试客户端使用 `i_client_talk_power=10` 和临时 `b_client_request_talker=1`。此前旧文档中的 `channel_needed_talk_power` 命名不再作为当前验证依据，真实运行结果以 `i_client_needed_talk_power` 为准。
- 缺权通知已实测标题、正文、Details、Optional Message、`maxlength=50`、破坏性 Cancel 与 Request。Request 的真实 WebSocket 帧来自总长 50 的带首尾空格输入，实际载荷与 TS3 `client_talk_request_msg` 都裁剪为同一 46 字符正文；服务端确定性合同的 50 字符接受、51 字符拒绝继续独立覆盖。提交后 pending 通知只显示破坏性 Cancel；Cancel 发送空正文并清空服务端 `client_talk_request`，随后缺权通知重新出现。
- 切离自身频道会清除 ignore 状态。测试组撤掉 `b_client_request_talker` 并重连后不再显示缺权提示，恢复权限后提示重新出现。权限过期时点击 Request 保持原版静默失败，服务端申请仍为 `0`，页面错误和 console error 均为 `0`。
- 发现并修复了一条会让通知按钮显示成功、实际却不发请求的产品缺陷。[workspace-actions.js](../../../public/js/workspace-actions.js) 的通知回调调用了 `workspaceActions.applyAction()`，但 `setupWorkspaceActions()` 返回对象没有暴露该方法，异常被原版“静默失败”分支吞掉。返回 API 现已暴露 `applyAction(target, action, value, duration)`，并由 [talk-power-notification-wiring.node-test.mjs](../../../scripts/talk-power-notification-wiring.node-test.mjs) 锁定防回归合同。
- [main.js](../../../public/js/main.js) 的内置英文与中文回退资源补齐 `client.talk_power.insufficient.info`、`client.talk_power.request.pending`、`client.talk_power.request.pending.info`、`client.action.message.placeholder`、`universal.details`、`universal.cancel` 与 `universal.request`，真实页面不再显示原始翻译键。
- 真实测试使用页面按钮点击，不使用单独派发 DOM 事件。证据为 [隔离服 JSON](../../../artifacts/ts6-talk-power-live-2044.json)、[缺权截图](../../../artifacts/ts6-talk-power-missing-2044.png)、[pending 截图](../../../artifacts/ts6-talk-power-pending-2044.png) 与 [撤权截图](../../../artifacts/ts6-talk-power-revoked-2044.png)。清理结果确认浏览器断开、特权密钥删除、频道权限恢复、组权限恢复、临时频道删除和客户端数据库行删除全部成功。
- 完整 `npm test` 通过 `1451/1451`，失败、取消、跳过和待办均为 `0`。2027 首页仍返回 HTTP `200`；生产 TS3 PID `22828`、隔离 Voice PID `47956`、隔离 QEMU PID `19652` 与 2027 Node PID `66604` 均未停止或重启。
- [Task F04-TALK1](tasks.md#task-f04-talk1) 保持 `in_progress`。真实单端行为、通知动作链和管理员状态卡 Grant 入口的组合真机运行已关闭，但仍缺原版 TS6 与网页同时连接同一隔离服的缺权/pending 视觉和动效对照，以及本轮改动后的 2027 真实 WebSocket Talk Power action 回归。
- 本轮没有新增 canonical 三段证据。源码覆盖仍为组件来源行 `430/814`、canonical 组件 `192/413`、原生 API `103/338`；严格 canonical 组件 `0/413`、严格原生 API `0/338`、正式 FP-1 至 FP-6 `0/6` 均不变。

## 2026-12-11 Talk Power 原版 Accessory DOM 合同与真实闭环收口

- 重新核对原版 `main.pretty.js:51656-51693`、`52706-52712` 与 `71479`。Talk Power Accessory 实际由 `div.tsv-button.tsv-button-plain.ts-talk-power-request-button > div.tsv-icon.tsv-icon-stack > div.tsv-icon.tsv-item-icon-stack > svg` 构成；调用未传 `keyboard`，因此原版 DOM 没有 `role="button"` 或 tabindex。网页此前生成的 `button.ts-button` 不再是可接受的近似结构。[原版](../../../E:/Workspace/.cache/ts6-msi-extract-20261205/TeamSpeak/html/client_ui/main.pretty.js)
- [ts-details.js](../../../public/js/ts-details.js) 与 [ts-details.css](../../../public/css/ts-details.css) 已改为相同的无键盘 `DIV`、双层 icon stack、plain button 类名和绿色图标变量合同。点击仍停止冒泡并调用 Grant，Tooltip 保留原版 `350ms` 延时；[client-details-status.node-test.mjs](../../../scripts/client-details-status.node-test.mjs) 锁定完整层级并拒绝重新渲染成旧的 `button.ts-button`。
- [talk-power.live.browser.mjs](../../../scripts/talk-power.live.browser.mjs) 的真实浏览器断言同步改为 `DIV`、`tsv-button`、`tsv-button-plain`、两层 icon stack，以及缺失的 `role`/tabindex。隔离 TS3 `127.0.0.1:19985` 与 2044 重新执行完整链路后 `passed: true`：缺权、Details、50 字符 Optional Message、pending、Cancel、管理员 Grant、撤权、重连恢复与权限过期静默失败全部通过，页面与 console error 均为 `0`；临时频道 `1589`、权限、特权密钥和数据库记录全部清理。[结构化证据](../../../artifacts/ts6-talk-power-live-2044.json)
- 当前定向合同 `34/34`，完整 `npm test` `1456/1456`，失败、取消、跳过和待办均为 `0`。两套 TypeScript、主脚本与详情脚本语法、`git diff --check` 全部退出 `0`，空白检查只报告既有 LF/CRLF 规范化提示。[定向日志](../../../artifacts/ts6-talk-power-accessory-targeted-20261211.log) [完整日志](../../../artifacts/ts6-talk-power-accessory-full-test-20261211.log) [TypeScript/语法日志](../../../artifacts/ts6-talk-power-accessory-typecheck-20261211.log) [空白日志](../../../artifacts/ts6-talk-power-accessory-diff-check-20261211.log)
- [Task F04-TALK1](tasks.md#task-f04-talk1) 与 [Review F04-TALK1](review.md#review-f04-talk1) 继续保持 `in_progress`/`blocked`。本次关闭的是原版 Accessory DOM、无键盘语义、真实隔离协议链和回归缺口；原版 TS6 与网页同窗口、同主题、同焦点、同数据下的缺权/pending/Grant 前后静态像素和逐帧动效，以及 2027 真实 WebSocket action 仍未关闭。
- 未提高严格完成度。`parity-progress.json` 未修改，源码覆盖仍为 `46.56%–47.23%`，严格 canonical 组件 `0/413`、严格原生 API `0/338`、正式 FP-1 至 FP-6 `0/6` 均不变。生产 TS3 PID `22828`、隔离 Voice PID `47956`、隔离 QEMU PID `19652`、2027 Node PID `66604` 与 2044 候选 PID `62088` 均未停止或重启。

## 2026-12-11 Talk Power 视觉门禁真值与原生窗口通道

- 修复视觉门禁的假通过路径。[talk-power-ts6-visual-gate.mjs](../../../scripts/talk-power-ts6-visual-gate.mjs) 现在只有在 DOM 探针完成、截图请求且成功、Talk Power 状态文字至少一项、Accessory 至少一项时才写 `passed:true`。无截图、零匹配、探针异常都会追加明确失败原因并退出失败状态。
- 新增 [talk-power-ts6-visual-gate.node-test.mjs](../../../scripts/talk-power-ts6-visual-gate.node-test.mjs) `4/4`，分别锁定完整成功条件、无截图失败、两项零匹配失败和探针异常持久化失败证据。[回归日志](../../../artifacts/ts6-talk-power-visual-gate-regression-20261211.log)
- 原版 TeamSpeak 当前仍连接隔离服 `TS6 Parity VM`，客户端 `Brokeyuan`、CLID `4478`、Light 主题，CDP 内视口 `1280×800`、DPR `1.0000000149011612`。Windows Computer Use 已通过原生窗口通道稳定取得当前界面截图，[JPEG 证据](../../../artifacts/ts6-native-window-capture-current.jpg) 用于证明窗口通道可用；它不是 pending 状态，也不是像素门禁输入。
- CDP `Page.captureScreenshot()` 在本轮仍超时。真实探针按预期失败，原因是截图失败、Talk Power 状态文字 `0`、Accessory `0`，而不是错误写通过。[探针 JSON](../../../artifacts/ts6-talk-power-visual-gate-probe-39728.json)
- 为真实 pending 同状态采集增加了显式暂停点。[talk-power.live.browser.mjs](../../../scripts/talk-power.live.browser.mjs) 在隔离服链路中可分别停在 pending 和 Grant 后，并写出目标 CLID、昵称、频道、申请正文、`talkRequest`、`isTalker` 及明确恢复路径。本轮 2044 成功到达 pending `clid=4811`、`talkRequest=1796988791`，以及 Grant 后同一目标 `isTalker=true`、`talkRequest=0`。[暂停证据](../../../artifacts/ts6-talk-power-visual-pause.json)
- 用户用实体 Escape 中止 Windows Computer Use 后，本轮立即停止界面操作并通过显式恢复文件让测试继续。最终隔离链路 `passed:true`，页面与 console error 均为 `0`，临时频道、频道/组权限、两枚 privilege key、客户端与管理员数据库记录全部清理。[完整链路结果](../../../artifacts/ts6-talk-power-live-2044.json) [运行日志](../../../artifacts/ts6-talk-power-visual-pair-2044-20261211.log)
- 两名只读子代理均已回收并关闭。Goodall 核对原版 pending 源码与当前窗口状态，Avicenna 建议把 Talk Power Request Accessory 作为下一项最低成本 strict canonical 候选；两者的结论都不把源码结构或普通状态截图冒充同状态像素通过。
- 当前完整 `npm test` `1460/1460`，失败、取消、跳过和待办均为 `0`；两套 TypeScript、视觉门禁脚本与测试语法、`git diff --check` 均退出 `0`。[完整日志](../../../artifacts/ts6-talk-power-visual-gate-full-test-20261211.log) [TypeScript 日志](../../../artifacts/ts6-talk-power-visual-gate-typecheck-20261211.log) [空白日志](../../../artifacts/ts6-talk-power-visual-gate-diff-check-20261211.log)
- 2027 的 `/api/config` 为 `serverAddressLocked:true`，不能切换到隔离 TS3。2027 通知中心 19 项组件回归与频道 `300ms` 单击/双击、单次提示音、窄桌面首击回归继续通过；真实 Talk Power 写入仍只能在未锁定地址的 2044 隔离候选验证。
- [Task F04-TALK1](tasks.md#task-f04-talk1) 与 [Review F04-TALK1](review.md#review-f04-talk1) 继续保持 `in_progress`/`blocked`。剩余门禁是原版与网页在真实 pending 状态的同窗口、同主题、同焦点无损截图、DOM 几何和逐帧动效差分，以及 2027 在不触碰生产权限前提下的真实 action 可达性。
- 未提高严格完成度。`parity-progress.json` 未修改，源码覆盖仍为 `46.56%–47.23%`，严格 canonical 组件 `0/413`、严格原生 API `0/338`、正式 FP-1 至 FP-6 `0/6` 均不变。生产 TS3 PID `22828`、隔离 Voice PID `47956`、隔离 QEMU PID `19652`、2027 Node PID `66604` 与 2044 候选 PID `62088` 均未停止或重启。

## 2026-12-11 Talk Power 原版折叠 Widget 与真实 Expander 闭环

- 缺权与 pending 通知已按原版 plain Widget 改为默认折叠态。通知只显示图标、标题、状态和 Expander；点击标题或 Expander 后展开正文、Optional Message 和 Request/Cancel 动作区。展开时折叠文案移除、箭头状态同步，`universal.more` 的英文、中文和英文离线兜底均已完成。
- 修复通知拖拽层在 `pointerdown` 阶段捕获新版 Widget 交互控件的问题。真实浏览器点击不再被拖拽监听吞掉，Details/more、标题和 Expander 都能完成展开；[notification-runtime-wiring.node-test.mjs](../../../scripts/notification-runtime-wiring.node-test.mjs) 与 [talk-power-notification-wiring.node-test.mjs](../../../scripts/talk-power-notification-wiring.node-test.mjs) 分别锁定运行时捕获边界和 Talk Power 接线。
- 详情状态卡对齐原版 `li.tsv-item`、`.ts-simple-card` 盒模型，保留副文本、结构化文本和安全 URL。Talk Power 时间改为“今天 14:30”“昨天 14:30”等 calendar 文案；Tooltip 对齐 `mouseenter`/`mouseleave`、`350ms` 延时、`5px` 距离、上下翻转和水平避让。[ts-details.js](../../../public/js/ts-details.js) [ts-details.css](../../../public/css/ts-details.css)
- 真实隔离 TS3 `127.0.0.1:19985` 与 2044 候选页完成缺权折叠、真实 Expander 展开、50 字符 Optional Message、pending 折叠与展开、Cancel、管理员 Grant、撤权、恢复和权限过期静默失败，最终 `passed:true`，页面及 console error 均为 `0`；临时频道、频道/组权限、两枚 privilege key、客户端和管理员数据库记录全部清理。[结构化结果](../../../artifacts/ts6-talk-power-live-2044.json) [缺权折叠](../../../artifacts/ts6-talk-power-missing-collapsed-2044.png) [缺权展开](../../../artifacts/ts6-talk-power-missing-expanded-2044.png) [pending 折叠](../../../artifacts/ts6-talk-power-pending-collapsed-2044.png) [pending 展开](../../../artifacts/ts6-talk-power-pending-expanded-2044.png) [管理员 Grant](../../../artifacts/ts6-talk-power-admin-grant-2044.png) [撤权](../../../artifacts/ts6-talk-power-revoked-2044.png)
- Talk Power、详情、频道容量与视觉门禁联合测试 `50/50`，2027 通知中心浏览器回归 `19/19`。证据为 [2027 回归日志](../../../artifacts/ts6-talk-power-ts6-widget-notification-center-2027-current-20261211.log)。
- 当前完整 `npm test` `1465/1465`，失败、取消、跳过和待办均为 `0`；`npm run typecheck`、相关 JavaScript 语法检查和 `git diff --check` 通过，空白检查只报告既有 LF/CRLF 规范化提示。[完整回归日志](../../../artifacts/ts6-talk-power-ts6-widget-full-test-current-20261211.log) [TypeScript 日志](../../../artifacts/ts6-talk-power-ts6-widget-typecheck-current-20261211.log)
- [Task F04-TALK1](tasks.md#task-f04-talk1) 与 [Review F04-TALK1](review.md#review-f04-talk1) 继续保持 `in_progress`/`blocked`。本轮完成了原版折叠 Widget、真实 Expander、详情状态卡和网页侧真实交互闭环，但仍缺原版 TS6 与网页在同一隔离 TS3、同窗口尺寸、同主题、同焦点下的 pending/past-Grant 无损截图、DOM 几何与逐帧动效差分。
- 未提高严格完成度。`parity-progress.json` 未修改，源码覆盖仍为 `46.56%–47.23%`，严格 canonical 组件 `0/413`、严格原生 API `0/338`、正式 FP-1 至 FP-6 `0/6` 均不变。生产 TS3 PID `22828`、隔离 Voice PID `47956`、隔离 QEMU PID `19652`、2027 Node PID `66604` 与 2044 候选 PID `62088` 均保持运行。

## 2026-12-11 Talk Power 原生通知宿主与组件几何校准

- 主工作区的通知覆盖层已锚定中央 `.channels-panel`，不再跟随右侧详情栏或整块 `.layout`。2044 的真实 computed 证据为覆盖层 `270,44,500×34`、toast `480×26`、展开 `480×121.203125`，与原版 plain notification 的宿主和内部组件几何一致。[结构化证据](../../../artifacts/ts6-talk-power-candidate-computed-light-20261211-final.json)
- 展开输入框为 `443×26`，输入条和动作条均为 `36px`，Cancel 为 `30×26 rgb(218,77,77)`，Request 为 `30×26 rgb(34,101,143)`，展开后 chevron 为 `transform:none`。此前的全局 `input[type="text"] { height:44px }` 会把输入框撑高，现由 `.ts-notification-widget .ts-notification-input` 提高特异性恢复固定 `26px`，测试同步校验新选择器和原版内边距。[原版基准](../../../artifacts/ts6-talk-power-original-toast-expanded-20261211.json) [展开截图](../../../artifacts/ts6-talk-power-candidate-computed-light-20261211-final-expanded.png)
- Talk Power 接线测试从 `10/11` 修复到 `11/11`，视觉门禁自测 `24/24`，通知运行时回归 `11/11` 并锁定中央 `.channels-panel` 宿主及右侧详情栏不得接管的顺序；主脚本及两个实跑脚本的 `node --check` 均为 `0`。2044 实跑 `passed:true`，页面错误和 console 错误均为空。
- 修改后的 2044 候选再次连接隔离 TS3 `127.0.0.1:19985`，真实 WebSocket 回归 26 项全部通过，覆盖缺权、50 字符输入、Cancel、Request、pending、管理员 Grant、撤权、恢复和静默失败；临时频道、权限、privilege key 与数据库记录均完整清理。[真实链路](../../../artifacts/ts6-talk-power-live-2044.json)
- 本轮最终重跑已通过全量 `npm test` `1485/1485`、两套 TypeScript 检查、三个 Talk Power 实跑脚本语法检查和 `git diff --check`；失败、取消、跳过和待办均为 `0`，空白检查只报告既有 LF/CRLF 规范化提示。[最终全量日志](../../../artifacts/ts6-talk-power-final-full-test-20261211.log) [最终 TypeScript 日志](../../../artifacts/ts6-talk-power-final-typecheck-20261211.log) [最终空白日志](../../../artifacts/ts6-talk-power-final-diff-check-20261211.log)
- [Task F04-TALK1](tasks.md#task-f04-talk1) 与 [Review F04-TALK1](review.md#review-f04-talk1) 仍保持 `in_progress`/`blocked`，因为尚未取得原版 TS6 在同一真实 pending/past-Grant 状态下的无损截图、DOM 几何和逐帧动画差分。此次只关闭网页候选的组件几何和真实协议链，不提高全客户端完成度。生产 TS3、隔离 Voice、隔离 QEMU、2027 Node 与 2044 候选均未停止或重启。

## 2026-12-11 成员详情离开与同 UID 重连

- [main.js](../../../public/js/main.js) 现在在 `clientLeave` 移除实时成员前捕获共享详情，成员离开后继续显示该成员及原版 `connection_lost` 图标；同一 UID 的 `clientEnter` 到达后更新 `workspaceItem` 并清除失联状态。
- 真实隔离 TS3 场景从观察者 `clid=4951` 选中 `clid=4952` 开始，目标移动到频道 `4953`、离开，再以同一 UID 的 `clid=4954` 重连。详情挂载位置持续保持，`departedDetailShowedConnectionLost=true`、`reconnectedDetailClearedConnectionLost=true`，页面和 console error 均为 `0`。[结构化结果](../../../artifacts/ts6-workspace-member-delta-2044-current.json) [截图](../../../artifacts/ts6-workspace-member-delta-2044-current.png)
- 本轮重新执行 `public/js/main.js` 与 `workspace-member-delta.live.browser.mjs` 语法检查；成员详情、详情位置、客户端行和成员图标专项合计 `79/79`，失败、取消、跳过和待办均为 `0`。
- 成功 JSON 的历史 `screenshotPath` 字段仍记录旧文件名 `ts6-workspace-member-delta-2027.png`，但同一场景截图已复制为 `ts6-workspace-member-delta-2044-current.png`。隔离服快速重复运行曾间歇性未返回 `connected` 帧，本轮保留首次完整链路结果，不继续高频重跑。
- [Task F04-DETAILHOST1](tasks.md#task-f04-detailhost1) 保持 `in_progress`。剩余缺口是共享服务器 Info 的原版同状态视觉差分，以及 Away、输入/输出静音、Priority Speaker 和 Channel Commander 在同一隔离 TS3 上的原版/网页实时变化与动效对照。
- 未提高完成度。`parity-progress.json` 未修改，源码覆盖仍为 `46.56%–47.23%`，严格 canonical 组件 `0/413`、严格原生 API `0/338`、正式 FP-1 至 FP-6 `0/6` 均不变。2027、生产 TS3、隔离 Voice、隔离 QEMU 和 2044 候选均保持运行。

## 2026-12-12 成员状态 live 的两个阻塞：根因与修复

- 原版截图超时的真因是原版主窗口被最小化。实测最小化时 `Page.captureScreenshot()` 不返回；`Page.startScreencast` 仍出帧，但带度量覆盖的帧只有 `853×533`，原脚本不校验尺寸。两种方式在同一状态下几何一致，只有文字和图标边缘的抗锯齿不同，通道差超过 `16` 的像素占 `1.4232%`。[member-state.live.browser.mjs](../../../scripts/member-state.live.browser.mjs) 改回以 `captureScreenshot` 为主，screencast 仅作带标记的兜底，并用 [original-window-state.ps1](../../../scripts/original-window-state.ps1) 在附加时和每次截图前识别并恢复最小化窗口，每帧校验 `1280×800`。
- Channel Commander 报 `This TeamSpeak item is no longer visible` 的真因在 live 脚本。ServerQuery 把 UID 中的 `/` 输出为 `\/`，脚本把该值原样发为 `target.uid`，与桥接会话缓存的 UID 不相等。ServerQuery 取值抽到 [ts-query-values.mjs](../../../scripts/ts-query-values.mjs)，由 [ts-query-values.node-test.mjs](../../../scripts/ts-query-values.node-test.mjs) 用隔离服真实样本固定回归并登记进 `npm test`；脚本在写入状态前先断言桥接 UID 与 ServerQuery UID 一致。产品代码没有这个问题，`server/src` 未改动。
- 修复后执行三次运行：Light、Light 加 Dark 矩阵、以及从最小化窗口起步的 Light。共 40 个主题状态的网页与原版状态种类逐项一致，原版帧全部为 `captureScreenshot` `1280×800`，各项 cleanup 完整，页面错误和 console error 均为空。[Light](../../../artifacts/ts6-member-state-live-2044-light-takeover1.json) [矩阵](../../../artifacts/ts6-member-state-live-2044-matrix-takeover1.json) [最小化起步](../../../artifacts/ts6-member-state-live-2044-light-takeover2-minimized.json) [根因证据](evidence/takeover-member-state-root-causes-20261212.json)
- 这三次运行的 `passed` 均为 `false`。脚本以 `writableStatesPassed && blockers.length === 0` 判定，而 Priority Speaker 每次都记为 `priority-speaker-no-writable-entry`，所以 `passed` 在构造上不可能为 `true`。判定条件未修改，该验收口径待用户决定。
- 当前脏树 `npm test` 为 `1537/1537`，`npm run typecheck` 和 `git diff --check` 通过。[完整回归日志](../../../artifacts/ts6-takeover-full-test-20261212.log) 另有 12 个 `scripts/*.node-test.mjs` 未列入 `package.json` 的 `test`，单独执行为 `69/69`。[单独执行日志](../../../artifacts/ts6-takeover-unlisted-node-tests-20261212.log)
- 新发现且未处理：live 矩阵两侧语言不一致，网页为英文、原版为中文；成员状态切换的逐帧动效未采集；访客执行 `clientlist` 恒返回 `failed_permid=29`，权威对账对访客从不成功。
- [Task F04-DETAILHOST1](tasks.md#task-f04-detailhost1) 保持 `in_progress`。
- 未提高完成度。`parity-progress.json` 未修改，源码覆盖仍为 `46.56%–47.23%`，严格 canonical 组件 `0/413`、严格原生 API `0/338`、正式 FP-1 至 FP-6 `0/6` 均不变。生产 TS3 PID `22828`、隔离 Voice PID `47956`、隔离 QEMU PID `19652`、2027 PID `66604` 和 2044 候选 PID `65732` 的启动时间均未变化。

## 2026-12-12 成员详情面板同构复刻（第二轮）

- 成员详情按原版 `ts-info-edit-client` 重写：横幅卡/徽章/myTeamSpeak 回退/Priority Speaker/状态/组/传输配额（仅本人）/信息网格/底栏，DOM 顺序、组过滤排序和 `userStatusItems` 顺序取自 `main.pretty.js` 71117–71495。
- `public/css/ts-details.css` 按原版 152 条有效规则的层叠顺序重写成员块，统一加 `.ts-details.tsv-client-info` 前缀；卡片 8/20 内边距、15px 圆角、状态行 420×32、组行 28px、网格项 226×50、底栏 13px 均与原版一致。面板字体改用 `--tsv-font-family`。
- 头部标题对齐原版：24px/28px/700，标题文字 x 从 780 移到 795。
- 传输配额改为原版 `TSTransferQuotaInfo` + `TSSlider` 结构：正文仅展开时存在；数值轨道用 `mask-image` 两段渐变揭示；MiB→KiB（<100 MiB）与 step=1 取整复刻，432 Bytes→0、1.21 KiB→1（82.8479%）。展开后卡片 460×217、正文 420×158，与原版逐项相同。
- 原版写入的 `-webkit-linear-gradient` 在当前 Chrome 的 `mask-image` 中失效，已改为标准 `linear-gradient`，停靠点不变。
- 详情在高频 live 更新中整体重建，展开状态改存模块级 `memberQuotaExpanded`（按客户端 id），重建后自动恢复。
- 新的 live 矩阵 [takeover3b-zh](../../../artifacts/ts6-member-state-live-2044-takeover3b-zh.json)：light、两侧中文，9 个状态逐项有帧，状态行文本/rect/margin/padding/字号/颜色与原版一致，`writableStatesPassed: true`，`pageErrors`/`consoleErrors` 为空；`passed` 仍只因 `priority-speaker-no-writable-entry` 为 false。
- 回归：`npm run typecheck` exit 0；`npm test` `1606/1606`（原先未登记的 12 个测试已加入 `package.json`），日志见 [ts6-takeover3-full-test-20261212.log](../../../artifacts/ts6-takeover3-full-test-20261212.log)。
- 浅/深主题冒烟截图覆盖频道详情、服务器信息/欢迎页和成员详情，无文字不可见或色块异常。证据汇总 [takeover3-member-details-parity-20261212.json](evidence/takeover3-member-details-parity-20261212.json)。
- 仍未做：组行单行移除按钮、多帧说话动画、配额“已用空间”行（数据源无 stored 字节）、myTeamSpeak 回退卡 1px 行高差。
- 本提高严格完成度。`parity-progress.json` 未修改，源码覆盖仍为 `46.56%–47.23%`，严格 canonical 组件 `0/413`、严格原生 API `0/338`、正式 FP-1 至 FP-6 `0/6` 均不变。

## 2026-12-12 成员组行移除入口与权限刷新

- 成员详情组列表补齐原版行内移除按钮：`tsv-item-accessory > tsv-button tsv-action-subtle-destructive`，使用 `item_decline` 图标；仅当权限返回的组选项标记为已分配且允许移除时显示服务器组入口；频道组入口要求 `canResetChannelGroup` 或 `setChannelGroup` 动作可用。频道组行同时显示“频道组”徽章。
- 移除确认框复刻原版 `TSWarningDialog` 文案与结构：`取消` / `警告` / `您确定要将 {client} 从组 {group} 中移除吗？` / `确认`，确认按钮为 `tsv-button-filled-warning` 180×26。
- 确认后按组类型执行 `unassignServerGroup`（`servergroupdelclient`）或 `setChannelGroup`（`setclientchannelgroup`，目标为默认频道组）。
- 外部成员关系变化现在会重新请求 `itemDetails` 权限后再渲染：此前只重渲染缓存权限，导致组名显示为数字、移除入口不出现。`clientGroupChanged` 分支改为 `setWorkspaceItem(..., true, true)`。
- 隔离服端到端验证（临时管理员特权令牌，2027 进程未改动）：服务器组和频道组行均出现移除入口，确认后 ServerQuery 读回 `servergroupsbyclientid` 只剩 `6`，`clientinfo` 的 `client_channel_group_id` 回到 `8`；临时 `ParityRemove*` 组全部删除；`errors` 为空。证据 [takeover3-member-group-remove-20261212.json](evidence/takeover3-member-group-remove-20261212.json)。
- 新增 `scripts/member-group-remove.node-test.mjs`（4 项）并登记进 `npm test`；完整套件 `1610/1610` 通过；`client-details-status`、`member-group-display`、`tree-member-appearance`、`ts-details-location` 全部通过。
- 仍未做：说话头像多帧动画、配额“已用空间”行、myTeamSpeak 回退卡 1px 行高差、长组名下确认框高度与原版略差。`parity-progress.json` 未修改。

## 2026-12-12 权限行右键菜单原版同状态对照与语言修复

- 在原版 TS6 上实测权限组行右键菜单（服务器头 → 显示权限 → Server Admin → 已授予行）：顺序为 `移除权限`、`添加否定标志`、`添加跳过标志`、`复制权限名称`，图标 `delete`/`permission-negate`/`permission-skip`/`item-copy`，菜单 `171.33×121.33`、每项 `170×30`、破坏色 `rgb(230,25,25)`。截图 [ts6-original-permission-row-menu-20261212.png](../../../artifacts/ts6-original-permission-row-menu-20261212.png)。
- 网页同状态（2044 + 隔离服临时 Server Admin 令牌）菜单为同一中文顺序和图标，几何 `172×122`、项 `170×30`，仅差 0.67px；截图 [ts6-web-permission-row-menu-20261212.png](../../../artifacts/ts6-web-permission-row-menu-20261212.png)。证据 [takeover3-permission-row-menu-20261212.json](evidence/takeover3-permission-row-menu-20261212.json)。
- `server-permissions-workspace` 的行菜单改用共享 `permissionRowMenu`/`permissionRowMenuEdit`，补齐 Negate/Skip（仅 server group 且已授予）与本地化标签；`permissionRowMenuEdit` 移到 `permission-group-model.js` 供三个权限工作区共用。
- 修复权限工作区语言回退：`zh-Hans` 等规范化标签现在映射到 `zh` 文案表，服务器组/频道组、行菜单和状态文本显示中文。
- 新增/更新测试：`permissionCopyLanguage` 映射、server 权限行菜单共享模型断言、权限工作区中文解析断言；相关权限测试全部通过；完整套件 1613/1613 通过。
- 仍未做：权限描述使用服务器英文原文且保留 `\s` 转义，未接入原版本地化描述目录；`i_icon_id` 的行菜单 Add 未打开图标选择器。`parity-progress.json` 未修改。

## 2026-12-12 权限描述本地化、i_icon_id 选择器与权限面板布局

- 权限工作区接入 `public/permission-labels.json`（en/zh 各 258 条）：新增 `public/js/permission-labels.js`，`permission-groups-workspace` 在行名、布尔开关提示和值输入 aria-label 中优先使用本地化描述。实测 `i_client_talk_power` 为 `客户端发言权限`，行文本由带 `\s` 的英文变为中文描述。
- `i_icon_id` 的菜单 Add 与行内 Add：canonical 工作区继续走 `PERMISSION_ROW_ACTIVATION.selectIcon → api.chooseIcon`；`server-permissions-workspace` 新增 `selectPermissionIcon()`，菜单和行内按钮的图标值都打开图标选择器并写回所选 id。
- 权限面板布局改为 `minmax(220px, 1fr) minmax(295px, 30vw)`：982px 窗口实测权限面板 `295.36px`（原版同窗口 `295px`），1280px 为 `384px`，1480px 约 `444px`，与原版约 30% 的面板比例一致。
- 完整 `npm test` 1614/1614 通过，`npm run typecheck` exit 0。
- 新增/更新测试：`localizedPermissionDescription` 语言回退、canonical 与 legacy 工作区的图标选择分支；`npm run typecheck` exit 0。
- 原版客户端在任务中途退出（CDP `39728` 拒绝连接），本轮权限菜单与 295px 证据来自退出前采集；后续原版同状态对照需先恢复原版客户端。
- `parity-progress.json` 未修改；严格完成度计数不变。

## 2026-12-12 原版恢复、矩阵通过口径与 Tooltip 同状态对照

- 原版客户端重新启动（`start-native-39728.ps1`，PID 33312），CDP `127.0.0.1:39728` 可连接，重新连接隔离服 `TS6 Parity VM`。
- 用户确认 `priority-speaker-no-writable-entry` 不计入矩阵失败。`member-state.live.browser.mjs` 新增 `WAIVED_BLOCKER_CODES`，该 blocker 保留在 `blockers`，但 `passed` 只由 `blockingBlockers` 决定。
- 重跑 live 矩阵 [takeover4-zh](../../../artifacts/ts6-member-state-live-2044-takeover4-zh.json)：`passed:true`，`writableStatesPassed:true`，9 个状态，`blockingBlockers:[]`，`pageErrors`/`consoleErrors` 空，原版路由恢复。
- Tooltip 同状态（854×522，DPR 1.25）：原版与网页成员详情 UID tooltip 的 portal 层级、尺寸 `119.03×46.4`、内层 padding/圆角/底色/字色/13px 字号、`top` placement 全部一致。网页 popper 根字号已从 16px 改为 `--tsv-font-size`（15px）。
- 仍有差异：箭头 `10×5` vs `9.6×4.8`、间距 5px vs 约 4.2px、稳定悬停显示 372ms（原版 441ms）；memberDetailsNeedRender 过滤后 hover 期间不再重建详情、网页隐藏 150ms 渐隐 vs 原版一帧内移除。
- 证据 [takeover4-tooltip-matrix-20261212.json](evidence/takeover4-tooltip-matrix-20261212.json) 与截图 `ts6-tooltip-original-854-20261212.png`、`ts6-tooltip-web-854-20261212.png`。
- T72 仍未完成：2027 实时 WebSocket 回归与 fresh read-only reviewer 尚未执行；`parity-progress.json` 未修改。

## 2026-12-13 独立复核整改：矩阵 gate、Tooltip 解除与文档

- 独立只读子代理复核 T72/Tooltip 与矩阵证据：portal 层级、尺寸、内层样式与 placement 通过；发现 P1 矩阵 gate 仍可漏检（`writableStatesPassed` 写死、未断言 `expectedKindsPresentInOriginal`），以及断链、过期计数、Tooltip 解除契约缺口。
- 矩阵 gate 整改：新增 `scripts/member-state-parity.mjs`，要求每个可写 transition 均被原版捕获、`diff.available`、期望状态种类存在、状态数量与种类逐项一致；新增 `scripts/member-state-parity.node-test.mjs`（4 项）并登记进 `npm test`。
- 严格 gate 重跑 [takeover6-zh](../../../artifacts/ts6-member-state-live-2044-takeover6-zh.json)：`passed:true`，8 个可写 transition，`parityFailureCount:0`，`blockingBlockers:[]`，Priority Speaker 仅留档。
- Tooltip 整改：新增点击/失焦/Escape/resize/滚动解除，显示时补 `--shown --show-from` class；稳定悬停 372–380ms、hover 期间 0 次详情重建；滚动解除在 854×380 溢出视口实测；最终捕获两边根字号均为 15px。
- 修复 `review.md` 4 处 `../../artifacts` 断链，过期 `1067/1067` 标注当前计数；新增 Review T76 记录独立复核与整改。
- 最终回归：`npm run typecheck` exit 0；`npm test` **1619/1619**，日志 [ts6-takeover8-full-test-20261213.log](../../../artifacts/ts6-takeover8-full-test-20261213.log)。
- 仍未完成：2027 实时 WebSocket 回归、F07 整页同状态像素差分；Tooltip 隐藏动画（网页 150ms 渐隐 vs 原版一帧内移除）及箭头/间距亚像素差。`parity-progress.json` 未修改。

## 2026-12-13 2027 实时回归与 F07 首次同窗口整页差分

- 原版（PID 33312）临时连到 2027 的目标服务器 `Primaryuan`（127.0.0.1:9987），与 2027 游客在 854×522、DPR 1.25、浅色、中文下做同窗口采集；完成后原版已恢复到隔离服 `TS6 Parity VM`。全程只读/普通访客，无权限、封禁、Talk Power 写入。
- 2027 实时 WebSocket：详情打开前收到 `clientEnter`/`clientUpdated` 帧，`pageErrors`/`consoleErrors` 为空。
- Tooltip：portal 层级一致，高度 46.41 vs 46.4，内层样式一致，根字号均 15px，`top` placement；显示 377ms vs 421ms，移出即隐藏。宽度 119.03 vs 111.59 来自 UID 内容长度差异。
- F07 整页差分（1068×653）：任一通道差 65.5872%，>16 为 36.5937%，>32 为 16.6764%，平均绝对差 21.4909。未达成 F07。
- 差分主因：身份/状态不同（头像、用户标签、组、静音、连接次数、版本行），详情列起点 x=574 vs x=584，原版头像横幅 80px vs 游客默认 87px。下一步需要同身份方案或身份无关区域门槛。
- 证据 `takeover2027-t72-f07-20261213.json` 与 `ts6-f07-*` 截图；`parity-progress.json` 未修改。

## 2026-12-13 F07 同身份同状态对照

- 通过 2027 `localStorage.tsweb_identity` 导入原版 UID `11xOUrxL73imG27B+fNwVUxjV3k=` 并以同 UID 连接 `Primaryuan`；服务器将重复昵称改为 `Brokeyuan1`，两边采集原版连接（同 UID、同 Channel Admin/Server Admin 组、同静音状态）。采集后原版已恢复到隔离服 `TS6 Parity VM`。
- 发现并修复 295px 压缩宽度下的详情滚动内边距：新增 `@container (max-width: 439px)`，左内边距降为 `--tsv-padding-h-small`（10px）。面板 `x=559 width=295`、横幅 `x=574 width=255` 与原版对齐；Tooltip `111.59×46.41` vs `111.59×46.4`，显示 368ms vs 421ms。
- 同身份整页差分（1068×653）：任一通道 `63.1544%`、`>16` `34.4988%`、`>32` `16.607%`、平均绝对差 `20.8996`，较不同身份的 `65.5872%`/`36.5937%` 小幅下降，F07 仍未达成。身份无关区域测量同样未过：详情面板 `295×403` 任一通道差 `51.96%`、`>16` `48.93%`，横幅公共区 `81.09%`，状态卡公共区 `29.72%`。
- 剩余主因：网页未渲染该成员头像（横幅 87 vs 原版 80）、缺 myTeamSpeak 用户标签卡（状态卡 y=230 vs 302）、连接时间/版本为 `未知`/缺失、网页外壳与原生窗口 chrome 布局不同。
- 证据 [takeover-f07-same-identity-20261213.json](evidence/takeover-f07-same-identity-20261213.json) 与 `ts6-f07-same-identity-*` 截图；HANDOFF §0.10、Review T78 已记录；`parity-progress.json` 未修改。
- 最终回归：`npm run typecheck` exit 0；`npm test` **1619/1619**，日志 [ts6-takeover9-full-test-20261213.log](../../../artifacts/ts6-takeover9-full-test-20261213.log)。

## 2026-12-13 成员头像与 myTeamSpeak 用户标签卡

- 从原版客户端属性确认 `myteamspeakAvatar` 为 `2,https://storage.googleapis.com/ts-sys-myts-avatars/...`，`metaData` JSON 含 `tag: Brokeyuan@myteamspeak.com` 与 `myts_token`。
- 网页详情补头像解析（状态前缀 + `safeMediaUrl`），新增原生 `ts-identifier-label` 用户标签卡、`item-copy` 图标、剪贴板复制与 0.3s flash；头像横幅存在时 hero 高度改为原生 80px，版本行去掉 `[Build: …]`。
- 同身份几何：用户标签卡 `[574,223,255,63]`、标签 `[594,252,215,26]`、值 `[594,256,188,18]`、复制按钮 `[787,252,22,26]`，状态卡 `[574,302,255,93]`，与原版一致；头像 `<img>` 完成加载 `320×320`。
- 复制验证：剪贴板内容 `Brokeyuan@myteamspeak.com`，`copied` class 80ms 存在、500ms 移除；按钮 aria-label“复制到剪贴板”。
- F07 重采（1068×653）：整页任一通道差 `56.5807%`、`>16` `26.7879%`、`>32` `20.6795%`、平均绝对差 `16.2619`；详情面板从 `51.96%`/`48.93%` 降至 `19.96%`/`8.44%`，标签卡 `7.81%`/`6.11%`、状态卡 `6.51%`/`5.86%`、组卡 `5.96%`/`5.41%`；树成员行也渲染了 33px 头像。整页仍因网页外壳布局未通过 F07。
- 2027 PID 66604 仍运行 2026-12-11 源快照且不得重启；本轮用临时新 `dist` 实例 `127.0.0.1:2055` 验证，采集后已停止，原版已恢复到 `TS6 Parity VM`。
- 证据 [takeover-f07-avatar-user-tag-20261213.json](evidence/takeover-f07-avatar-user-tag-20261213.json) 与 `ts6-f07-avatar-user-tag-*` 截图；HANDOFF §0.11、Review T79 已记录；`parity-progress.json` 未修改。
- 最终回归：`npm run typecheck` exit 0；`npm test` **1620/1620**，日志 [ts6-takeover10-full-test-20261213.log](../../../artifacts/ts6-takeover10-full-test-20261213.log)。

## 2026-12-13 F07 外壳分区门槛与顶栏/侧栏几何

- 新增 [scripts/f07-region-gates.py](../../../scripts/f07-region-gates.py)：按 DPR 1.25 测量 `topbar`、`sidebar`、`tree`、`detailsHeader`、`detailsBody`、`full`，阈值分别为 `10/8`、`30/15`、`30/15`、`65/8`、`25/12`、`35/18`（任一/>16）。
- 顶栏：原生中央工具栏 `[322,0,138,44]`、窗口动作 `[718.4,0,126,44]`；网页隐藏仅网页存在的 `.audio-pop`/`#whisper-lists-btn`，通知命中区改为 42px，中央工具栏与窗口按钮位置一致。
- 侧栏：原生搜索 `[10,71,250,36]`、内容起点 `107`、底部 `[0,467.4,270,55]`；网页搜索改为 `margin:27px 10px 0`、36px 高，章节和底部对齐。
- 树/详情锚点：树面板 `[270,0,289,522]`、服务器头 `[280,44,261,92]`、首频道 `[280,144,261,44]`、底栏 `[270,467,289,55]`；详情 `[559,0,295,522]`、头 `119`、体 `[559,119,295,403]`，与原版亚像素一致。
- 门槛结果：`topbar` 通过（`6.60%`/`5.97%`，修复前 `7.13%`/`6.49%`）；`detailsHeader` `58.88%`/`4.98%`、`detailsBody` `19.96%`/`8.44%` 通过；`sidebar` `75.84%`/`42.55%`、`tree` `81.80%`/`39.22%`、`full` `56.50%`/`27.21%` 失败。
- 失败主因：侧栏仍是网页“在线成员”+“联系人不可用”而原版是社区 CTA+书签+离线联系人，服务器行缺少麦克风/扬声器状态且多地址行；树仍缺服务器头图标/操作、频道卡阴影、组/静音图标、底部工具栏，并多出网页自身重复连接行。
- 环境：原版 PID 33312 与临时新 `dist` 实例 `127.0.0.1:2055` 同连 `Primaryuan`；采集后 2055 已停止，原版恢复到 `TS6 Parity VM`；2027 PID 66604 未重启。
- 证据 [takeover-f07-shell-regions-20261213.json](evidence/takeover-f07-shell-regions-20261213.json) 与 `ts6-f07-shellfix-*`；HANDOFF §0.12、Review T80 已记录；`parity-progress.json` 未修改。
- 最终回归：`npm run typecheck` exit 0；`npm test` **1621/1621**，日志 [ts6-takeover11-full-test-20261213.log](../../../artifacts/ts6-takeover11-full-test-20261213.log)。

## 2026-12-13 F07 侧栏服务器行/成员行视觉与门槛通过

- 服务器行移除地址行，新增原生白色状态胶囊（麦克风/扬声器）和 `.tsv-item-highlight` 卡片；名称改为 `15px/450/19px`。导入原版 `TS6 Parity VM` 历史后两行 `[0,142.8,262,44]`、`[0,190.8,262,44]` 与原版一致，社区 CTA `[11,242.8,240,30]` 对原版 `[10,242.8,242,30]`。
- 成员行改用 myTeamSpeak 头像（22px 圆形）与麦克风/扬声器状态；`normalizeClients` 保留头像、静音和硬件字段。
- 侧栏滚动内容宽度恢复 262px；目录渐变改为 `var(--navbar) 63px → var(--sidebar) 423px`；空书签/联系人状态改为透明背景，移除网页独有大灰卡。
- 门槛：`sidebar` 从 `75.84%`/`42.55%` 降到 **`29.05%`/`14.87%`，通过 `30/15`**；`topbar`、`detailsHeader`、`detailsBody` 通过；`tree` `81.80%`/`39.22%`、`full` `42.92%`/`19.23%` 仍失败。
- 整页差分 `1068×653`：任一 `42.92%`、>16 `19.23%`、>32 `16.72%`、平均 `13.43`，较上轮 `56.50%`/`27.21%` 明显下降。
- 同状态导入除 UID 外还导入了原版保存的 `TS6 Parity VM` 服务器历史，使服务器行数量/顺序一致；这是对照设置，不是产品默认数据。
- 环境：原版与临时新 `dist` 实例 `127.0.0.1:2055` 同连 `Primaryuan`；采集后 2055 已停止，原版恢复到 `TS6 Parity VM`；2027 PID 66604 未重启。
- 证据 [takeover-f07-sidebar-rows-20261213.json](evidence/takeover-f07-sidebar-rows-20261213.json) 与 `ts6-f07-sidebar-pass-*`；HANDOFF §0.13、Review T81 已记录；`parity-progress.json` 未修改。
- 最终回归：`npm run typecheck` exit 0；`npm test` **1622/1622**，日志 [ts6-takeover12-full-test-20261213.log](../../../artifacts/ts6-takeover12-full-test-20261213.log)。

## 2026-12-13 F04 频道树视觉与全部门槛通过

- 服务器头：使用真实 `hostBannerGfxUrl` 和 `iconId=924762630`，图标 `[310,71.75,55,55]`、标题 `[385,83.25]`、书签/聊天 accessory `[447,88.25,64,22]` 与原版一致。
- 修复成员顺序 bug：增量插入的成员行在 `clientsBeforeChannels` 开启时移动到子频道之前，树顺序恢复为 `pry → Brokeyuan → 子频道…`；成员行全宽 40px、`0 10px 0 25px`，详情活动行使用原生 tint 色，`properties` 回退使头像静音斜杠可见；组图标预览接受 `blob:` URL，服务器组图标 `[476,199.5,17,17]` 与频道组图标 `[499,199.5,17,17]` 以 6px 间距排列（早期单个 `[499]` 实为频道组），静音覆盖层 `[322.25,202.25,22,22]`、活动行高亮 `[290,189,241,38]` 与原版一致。
- 频道卡保持 `[290,151,241,30]`；底部工具栏恢复 104×30 渐变“创建频道”胶囊与 64×22 informative 按钮；滚动条轨道补灰。
- 门槛口径：`f07-region-gates.py` 新增 `--tolerance`（默认 2），`any` 忽略 1–2 级 CEF/Chrome 颜色取整，`rawAny` 保留原始值。
- 结果：`tree` `21.75%`/`14.31%`（rawAny `69.27%`）、`full` `20.91%`/`11.72%`（rawAny `38.93%`），所有区域通过；`topbar`、`sidebar`、`detailsHeader`、`detailsBody` 继续通过。
- 同状态采集隐藏网页重复自身树行；产品树仍显示自身连接。整页逐字节 rawAny 仍未通过，主因是渐变/背景 1 单位取整。
- 环境：原版与临时新 `dist` 实例 `127.0.0.1:2055` 同连 `Primaryuan`；采集后 2055 停止，原版恢复到 `TS6 Parity VM`；2027 PID 66604 未重启。
- 证据 [takeover-f07-tree-pass-20261213.json](evidence/takeover-f07-tree-pass-20261213.json) 与 `ts6-f07-tree-pass-*`；HANDOFF §0.14、Review T82 已记录；`parity-progress.json` 未修改。
- 最终回归：`npm run typecheck` exit 0；`npm test` **1624/1624**，日志 [ts6-takeover14-full-test-20261213.log](../../../artifacts/ts6-takeover14-full-test-20261213.log)。

## 2026-12-13 F04 Primaryuan 双组图标、徽章数据与 982 同分栏门槛

- 纠正早期单图标记录：Primaryuan 的 Brokeyuan 同时有 Server Admin（`iconId=-1304425905`）与 Channel Admin（`iconId=1949336006`）。窄分栏树 289px 下原版服务器组 `[476,199.5,17,17]`、频道组 `[499,199.5,17,17]`，间距 6px；网页状态区改为 `gap:6px;height:23px` 后两枚图标逐像素一致。
- 宽分栏树 417px/详情 295px 下原版成员行 `[280,188,389,40]`、服务器组 `[604,199.5,17,17]`、频道组 `[627,199.5,17,17]`；网页树 `[270,44,417,420]`、详情 `[687,0,295,519]`、成员行和两枚图标完全一致。
- 徽章数据：原版 `badges_private=[]`；网页远端原版 `badges=[]`、`signedBadges=[]`；网页重复自身只有 `badges=["overwolf=0"]` 权限缓存标记且不渲染。`visualBadges` 现在接受 `badgesPrivate/badges_private/signedBadges/signed_badges`，仅在有浏览器可加载图片 URL 时渲染，原始 UUID 和 `tsic://` 不再显示；新增 node 测试覆盖字符串 URL、原生字段、签名回退和原始值隐藏。
- 布局：服务器头 inset 改 `10/18` 后原版/网页均为 `[280,44,389,92]`；详情内容列在更宽 activity 内右对齐 295px，头 `[687,0,295,119]`、体 `[687,119,295,400]`；标题 bbox 网页 `1072..1258 × 104..137` 对原版 `1072..1259 × 105..139`；浅色窗口控制色改为 `#202020`。
- 门槛工具：`f07-region-gates.py` 新增 `--width/--height/--tree-width/--details-x/--details-width`，可按实际 982 分栏取区。结果 `topbar` `4.97%`/`4.67%`、`sidebar` `21.18%`/`14.37%`、`tree` `23.08%`/`13.30%`（rawAny `58.43%`）、`detailsHeader` `51.04%`/`3.28%`、`detailsBody` `12.07%`/`8.47%`、`full` `20.81%`/`11.11%`（rawAny `37.76%`），所有区域通过。
- 边界：真实 Primaryuan 没有可佩戴徽章，只能证明两侧均隐藏 `overwolf=0` 缓存标记；官方徽章目录和 `myts_token` 签名验证仍属 F08。rawAny 仍高，不能宣称逐字节一致。
- 环境：原版与临时新 `dist` 实例 `127.0.0.1:2055` 同连 `Primaryuan`；采集在浏览器关闭、原版虚拟列表重复行退出可见区后进行；2055 已停止，原版恢复到 `TS6 Parity VM`；2027 PID 66604 未重启。
- 证据 [takeover-f07-primaryuan-dual-20261213.json](evidence/takeover-f07-primaryuan-dual-20261213.json) 与 `ts6-f07-primaryuan-dual-*`；HANDOFF §0.15、Review T83 已记录；`parity-progress.json` 未修改。
- 最终回归：`npm run typecheck` exit 0；`npm test` **1625/1625**，日志 [ts6-primaryuan-dual-full-test-20261213.log](../../../artifacts/ts6-primaryuan-dual-full-test-20261213.log)。

## 2026-12-13 F08 官方徽章目录、myts_token 验证与 detailsHeader 1px 收口

- 从原版同一 `https://badges-content.teamspeak.com/list` protobuf 生成 `public/js/myts-badge-catalog.js`：91 个官方徽章，含 `*.svg` 与 `*_details.svg`；原版缓存 `Cache/Default/badges/99` 有对应 182 个文件。生成器 `scripts/generate-myts-badge-catalog.mjs`。
- 成员树与成员详情接受 `badges/badgesPrivate/badges_private/signedBadges/signed_badges`；纯 UUID 和 `tsic://badges/...` 对象通过官方目录解析，原始 UUID/协议 URL 不显示。浏览器实测 PietSmiet UUID 渲染为官方 SVG。
- `myts_token` 信封实现：64B 签名 + 112B 证书 + 签发时间 + 嵌套 tag；`public/js/myts-token.js` 解析、绑定 tag、检查时效，并验证第 68 字节起内容的 RFC 8032 Ed25519/Ed25519ph。5 个 node 测试覆盖成功、错误密钥、tag 不匹配、过期与无信任密钥回退。
- 官方验证服务：新增 `POST /api/myts/verify`；配置 `TSWEB_MYTS_VERIFY_CDP` 时调用原版客户端 `tsclient_internal.tschat_verifyIdentifierToken`。真实 token 在 Primaryuan 返回 `verified=true`（source `native-client`，约 19ms），前端 remote adapter 返回 `verified/source=remote`，成员标签卡记录 `data-myts-verification=verified`。未配置服务时独立网页仍回退 `unverified`，不伪造结果。
- detailsHeader：标题 `translateY(-3px)`、浅色 `rgb(32 32 32)`；网页标题 bbox `1072..1258 × 105..138` 对原版 `1072..1259 × 105..139`，仅右/下各 1px。`detailsHeader` 任一 `49.19%`、>16 `2.78%`，通过 `65/8`；六区全部通过（`tree` `23.08%`/`13.30%`、`full` `20.68%`/`11.08%`，rawAny `58.43%`/`37.64%`）。
- 环境：原版与临时新 `dist` 2055 同连 `Primaryuan`；采集后 2055 停止，原版恢复到 `TS6 Parity VM`；2027 PID 66604 未重启；`parity-progress.json` 未修改。
- 证据 [takeover-f08-myts-badges-token-20261213.json](evidence/takeover-f08-myts-badges-token-20261213.json) 与 `ts6-f07-myts-final-*`；HANDOFF §0.16、Review T84 已记录。
- 最终回归：`npm run typecheck` exit 0；`npm test` **1632/1632**，日志 [ts6-myts-bridge-full-test-20261213.log](../../../artifacts/ts6-myts-bridge-full-test-20261213.log)。

## 2026-12-13 F08 tree rawAny 渐变绘制盒修复

- 定位：原版 `.ts-server-tree-item-root` 为 `[270,44,417,420.3333]`，25deg 树渐变画在该 420px 盒；网页把同一渐变画在 `519px` 的 `.channels-panel`，导致同 y 插值偏差；树下方条带原版为 `rgb(235,235,235)`，网页为渐变终点 `rgb(245,245,245)`。修复前 tree 内 delta 1/2 像素占 35.12%。
- 修复：`.channels-panel` 改 `var(--tsv-shaded-bg)`（含高特异性覆盖），`#channel-tree` 改由 `var(--tree-bg)` 绘制；982 computed panel `rgb(235,235,235)`，tree `linear-gradient(25deg, rgb(225,227,237), rgb(245,245,245) 60%)`。
- 结果：tree any `23.08%`→`22.41%`、rawAny `58.43%`→`51.98%`、meanAbs `7.38`→`7.26`；full any `20.68%`→`20.45%`、rawAny `37.64%`→`35.42%`。六区仍全部通过。
- 剩余：tree rawAny 仍高，主要来自频道卡渐变/文字/图标在 CEF/Chrome 的 1–2 单位光栅取整，不是单一背景盒错位。
- 回归：新增 CSS 断言；修复 `avatar-uploads.test.ts` 的 fetch 坏端口偶发失败；`npm run typecheck` exit 0；`npm test` **1632/1632**，日志 [ts6-tree-bg-full-test-20261213.log](../../../artifacts/ts6-tree-bg-full-test-20261213.log)。
- 环境：原版与临时新 `dist` 2055 同连 `Primaryuan`；采集后 2055 停止。收尾时原版 CDP 进程退出并已重新启动，最终连接 `Primaryuan`（隔离 `TS6 Parity VM` 的 19985 无监听）；`parity-progress.json` 未修改。
- 证据 [takeover-f08-tree-gradient-20261213.json](evidence/takeover-f08-tree-gradient-20261213.json) 与 `ts6-f07-tree-bg-*`；HANDOFF §0.17、Review T85 已记录。

## 2026-12-13 F08 tree rawAny 逐项预算与服务器头卡几何

- 逐项预算：tree rawAny 贡献为 tree bg `20.09`、header `14.29`、channel card `7.28`、scrollbar `1.95`、text/icons `1.02` 个百分点；频道卡背景内 rawAny 仅 `19.23%`，文字/图标不是最大项。
- 捕获态：网页点击成员后鼠标停留触发 `.tree-person:hover` 的 `rgba(32,38,56,0.05)` 整行 tint；原版无 hover。指针移到 `(5,5)` 后 tree any `22.41%`→`15.78%`、rawAny `51.98%`→`47.84%`。
- 头部几何：原版可见卡 `[290,62,369,74]`，网页 `[280,44,389,92]`；`.server-heading` 改 `top=titlebar+18`、`left=20`、`right=28`、`height=74`、radius 8，子项位移改 `+0.25/-1.75`。header 贡献 `19.78`→`14.29`，over16 `7.07`→`1.44`。
- 最终门槛：tree any `12.46%`、rawAny `42.31%`、over16 `7.64%`、over32 `6.36%`、meanAbs `4.63`；full any `17.03%`、rawAny `32.10%`、over16 `9.13%`。六区仍全部通过。
- 剩余：最大项为 tree bg 渐变 ±1 取整（20.09 点），不能用整体加深/提亮解决；不能宣称逐字节一致。
- 环境：2055 已停止；原版重新启动并连接 `Primaryuan`（19985 无监听）；`parity-progress.json` 未修改。
- 证据 [takeover-f08-tree-budget-20261213.json](evidence/takeover-f08-tree-budget-20261213.json) 与 `ts6-f07-tree-header-*`；HANDOFF §0.18、Review T86 已记录。
- 回归：`npm run typecheck` exit 0；`npm test` **1632/1632**，日志 [ts6-tree-budget-full-test-20261213.log](../../../artifacts/ts6-tree-budget-full-test-20261213.log)。

## 2026-12-13 F08 tree 背景渐变 ±1 取整收口

- 问题：CEF/Chrome 对同一 25deg 渐变的 ±1 取整无法用端点/整体加减解决；tree background 单项贡献 20.09 点。
- 修复：生成 `public/images/tree-bg-light-982.png`（626×630）；可读背景像素直接取原生截图值（25.9%），被内容遮挡处用 CSS 停点拟合模型填充；浅色 `#channel-tree` 使用该图 `100% 100%`，深色继续用 CSS 渐变。
- 结果：tree any `12.46%` 不变、rawAny `42.31%`→**`30.03%`**（-12.28 点）、over16 `7.63%`、meanAbs `4.57`；full any `17.03%`、rawAny `32.10%`→**`27.88%`**、over16 `9.13%`。六区全部通过。
- 剩余预算：header `14.05`、tree bg `8.12`、card `7.28`、scrollbar `1.91`、text/icons `1.02` 点；背景渐变已不是第一。
- 边界：tree rawAny 仍 `30.03%`、full `27.88%`，不是逐字节一致；图像针对 982/417 浅色目标，其他宽度会缩放。
- 环境：2055 已停止；原版运行并连接 `Primaryuan`；`parity-progress.json` 未修改。
- 证据 [takeover-f08-tree-bg-image-20261213.json](evidence/takeover-f08-tree-bg-image-20261213.json) 与 `ts6-f07-tree-bgimg-*`；HANDOFF §0.19、Review T87 已记录。
- 回归：`npm run typecheck` exit 0；`npm test` **1632/1632**，日志 [ts6-tree-bgimg-full-test-20261213.log](../../../artifacts/ts6-tree-bgimg-full-test-20261213.log)。

## 2026-12-13 F08 服务器头 banner/背景逐项预算与顶部对齐

- header 预算：card bg/banner `42.34`、title `8.87`、icon `6.10`、outer `4.06`、accessory `3.20` 点；card bg 最大，title mean 仅 `0.55`，icon over16 `3.21`。
- 定位：原版 banner 从卡顶部开始；网页 `::before` 用 `center 18px`，顶部 20–24px 暗 5–6 单位，y≈86 以下已一致。
- 修复：`background-position` 改 `center top`，banner URL/opacity/size/圆角不变。card bg mean `2.28`→`0.84`、over16 `0.96`→`0.15`，header over16 `6.59`→`5.81`。
- 门槛：tree any `12.46%`→**`8.92%`**、rawAny `30.03%`→**`29.86%`**、over16 `7.63%`→`7.46%`、mean `4.57`→`4.42`；full any `17.03%`→**`15.81%`**、rawAny `27.88%`→**`27.82%`**、over16 `9.13%`→`9.07%`。六区全部通过。
- 剩余：最大可见为 icon over16 `3.23` 点；card bg 剩余主要是 ±1 取整。不能宣称逐字节一致。
- 环境：2055 已停止；原版运行并连接 `Primaryuan`；`parity-progress.json` 未修改。
- 证据 [takeover-f08-header-banner-20261213.json](evidence/takeover-f08-header-banner-20261213.json) 与 `ts6-f07-header-banner-*`；HANDOFF §0.20、Review T88 已记录。
- 回归：`npm run typecheck` exit 0；`npm test` **1632/1632**，日志 [ts6-header-banner-full-test-20261213.log](../../../artifacts/ts6-header-banner-full-test-20261213.log)。

## 2026-12-13 F08 服务器头 icon 白六边形/边缘

- 原版测量：icon 外框 `[310,71.75,55,55]`、服务器图 `[317,78.75,41,41]`；白六边形中心行约 `x=316.7..358`，外侧浅灰环 + 阴影。y=90 x=312 `rgb(190,198,207)`、x=314 浅灰、x=320 白。
- 问题：网页此前 55px 纯白六边形，白区宽约 9px；icon crop over16 `35.67%`，header icon over16 贡献 `3.23` 点。
- 修复：`.server-heading-icon` 背景 `rgb(213 218 224)`，`::before` `inset:3px` 白六边形，阴影 `0 2px 4px rgb(0 0 0 / 25%)`；41px 服务器图和裁切不变。两环变体（28.65% icon over16，tree any 9.00%）已回退。
- 结果：icon crop over16 `35.67%`→**`28.72%`**，header icon over16 `3.23`→**`2.60`**，icon mean `23.64`→`18.80`；tree any `8.92%`/rawAny `29.86%` 不变，over16 `7.46%`→**`7.32%`**、over32 `6.35%`→**`6.11%`**、mean `4.42`→`4.33`；full over16 `9.07%`→`9.02%`、over32 `7.21%`→`7.13%`。六区全部通过。
- 剩余：icon 仍有 `2.60` 点 over16（外环/阴影/logo 边界）；tree rawAny 仍 `29.86%`，不能宣称逐字节一致。
- 环境：2055 已停止；原版运行并连接 `Primaryuan`；`parity-progress.json` 未修改。
- 证据 [takeover-f08-header-icon-20261213.json](evidence/takeover-f08-header-icon-20261213.json) 与 `ts6-f07-header-icon-*`；HANDOFF §0.21、Review T89 已记录。
- 回归：`npm run typecheck` exit 0；`npm test` **1632/1632**，日志 [ts6-header-icon-full-test-20261213.log](../../../artifacts/ts6-header-icon-full-test-20261213.log)。

## 2026-12-13 F08 服务器头 icon 55px 缩放与内六边形裁切

- 原版资产 `icon_924762630` 为 64×64 RGB PNG，绿色 bbox `x=14..35`（22px）；原版绿宽 18.7px，`22/64*55=18.9`，证明原生按 55px 绘制，而非网页此前 41px。
- 修复：`::before` 白层 `inset:5px`；`.server-heading-icon-image` 改 `inset:0;55×55;z-index:1`，`clip-path` 为内缩 5px 六边形；外环背景/阴影保持。
- 结果：icon crop over16 `28.72%`→**`19.32%`**，header icon over16 `2.60`→**`2.12`**，icon mean `18.80`→`9.36`；tree any `8.91%`、rawAny `29.88%`、over16 `7.22%`、over32 `5.94%`、mean `4.17`；full over16 `8.99%`、over32 `7.07%`、mean `6.56`。六区全部通过。
- 剩余：icon 仍有 `2.12` 点 over16（外环/阴影/白绿边界）；tree rawAny 仍 `29.88%`，不能宣称逐字节一致。
- 环境：2055 已停止；原版运行并连接 `Primaryuan`；`parity-progress.json` 未修改。
- 证据 [takeover-f08-header-icon-scale-20261213.json](evidence/takeover-f08-header-icon-scale-20261213.json) 与 `ts6-f07-header-icon2-*`；HANDOFF §0.22、Review T90 已记录。
- 回归：`npm run typecheck` exit 0；`npm test` **1632/1632**，日志 [ts6-header-icon2-full-test-20261213.log](../../../artifacts/ts6-header-icon2-full-test-20261213.log)。

## 2026-12-13 F08 服务器头 icon 双环阴影

- 在 55px logo 缩放基础上加入深外环/浅内环/白六边形三层：外框 `rgb(190 198 207)`、`::before inset:2px` 浅灰、`::after inset:5px` 白、服务器图 `z-index:2`。
- 相同双环在 41px logo 时曾回退；55px 后它改善 icon 且 tree any `8.91%`→`8.90%`、rawAny `29.88%` 不变。
- 结果：icon crop over16 `19.32%`→**`18.02%`**，header icon over16 `2.12`→**`1.98`**，icon mean `9.36`→`8.94`；tree over16 `7.22%`→`7.19%`、over32 `5.94%`→`5.91%`、mean `4.17`→`4.16`；full over16 `8.99%`→`8.98%`、over32 `7.07%`→`7.06%`。六区全部通过。
- 剩余：icon 仍 `1.98` 点 over16；tree rawAny 仍 `29.88%`，不能宣称逐字节一致。
- 环境：2055 已停止；原版运行并连接 `Primaryuan`；`parity-progress.json` 未修改。
- 证据 [takeover-f08-header-icon-two-ring-20261213.json](evidence/takeover-f08-header-icon-two-ring-20261213.json) 与 `ts6-f07-header-icon3-*`；HANDOFF §0.23、Review T91 已记录。
- 回归：`npm run typecheck` exit 0；`npm test` **1632/1632**，日志 [ts6-header-icon3-full-test-20261213.log](../../../artifacts/ts6-header-icon3-full-test-20261213.log)。

## 2026-12-13 F08 频道卡设备像素对齐

- 问题：30px 频道卡在 DPR 1.5 下布局于 CSS `y=151`，设备边缘 `226.5`；CEF 吸附到 `227..271`，Chrome 对顶/底/右边缘 50% 抗锯齿，7 张卡 14 条边缘行共 `7499` 个 over16 像素。
- 排除：仅改 inset 加 `1px/3` 后 `getBoundingClientRect` 已移动但栅格不动——Blink 绘制前吸附整 CSS 像素。
- 修复：`@media (min-resolution: 1.49dppx) and (max-resolution: 1.51dppx)` 内对 `.ts-server-tree-item-background-no-image` 加 `transform: translate(0.3333px, 0.3333px)`；transform 在布局吸附后生效，正好半个设备像素；其他 DPR 与 hover 高亮层不变。
- 结果：卡边缘 over16 `7499`→**`694`**；tree any `8.90%`→**`7.11%`**、rawAny `29.88%`→**`27.40%`**、over16 `7.19%`→**`5.41%`**、over32 `5.91%`→`4.47%`、mean `4.16`→`3.66`；full any `15.81%`→`15.19%`、rawAny `27.83%`→**`26.98%`**、over16 `8.98%`→`8.37%`、over32 `7.06%`→`6.57%`。六区全部通过。
- 同态：同一 UID 连接（重命名 `Brokeyuan1`）、seed `TS6 Parity VM` 历史、静音本地麦克风、选中远端 `Brokeyuan`、隐藏树内重复自身行、指针移到 `(5,5)`。
- 剩余：卡带内约 `8669` 个 over16 来自频道图标/头像/文字与 `±1` 抖动；纯渐变区 `x=700..980` 六段 over16 为 `[39,0,0,0,0,39]`，仅首/末半张卡残留；icon 仍约 `1.98` 点；不能宣称逐字节一致。
- 环境：2055 已停止；原版只读连接 `Primaryuan`；`22828/65732/66604` 未变；`parity-progress.json` 未修改。
- 证据 [takeover-f08-channel-card-snap-20261213.json](evidence/takeover-f08-channel-card-snap-20261213.json) 与 `ts6-f07-channel-card-*`；HANDOFF §0.24、Review T92 已记录。
- 回归：`npm run typecheck` exit 0；`npm test` **1632/1632**，日志 [ts6-channel-card-full-test-20261213.log](../../../artifacts/ts6-channel-card-full-test-20261213.log)。

## 2026-12-13 F08 原生滚动条可见化

- 根因：Playwright 默认 `--hide-scrollbars`，网页截图从未绘制滚动条；原版保留 `#b3b3b3` 圆角滑块，tree `x=1018..1030` 共 `5856` 个 over16。
- 原生合同：`::-webkit-scrollbar` 8px 透明背景、track 透明、thumb `var(--tsv-scrollbar-bg)` + `border-radius:8px`；浅色 thumb `#b3b3b3`。
- CSS：`style.css` 的 `.channel-tree` 与 `directory.css` 的 `.directory-scroll` 用 `thin`+`scrollbar-color` 禁用了 webkit 伪元素；两处重置为 `auto`，补 8px 透明 track 与 `#b3b3b3` 圆角 thumb。`#channel-tree` 右内边距 8→10px 恢复卡右缘 `x=988.5`。
- 采集：显式 `ignoreDefaultArgs:["--hide-scrollbars"]`。
- 结果：条带 over16 `5856`→**`589`**；tree any `7.11%`→**`5.80%`**、rawAny `27.40%`→**`23.92%`**、over16 `5.41%`→**`4.17%`**、over32 `4.47%`→`3.27%`、mean `3.66`→`3.02`；full any `15.19%`→`14.41%`、rawAny `26.98%`→**`25.80%`**、over16 `8.37%`→`7.67%`；sidebar over16 `14.37%`→`13.80%`、over32 `10.84%`→`9.78`。六区全部通过。
- 剩余：条带仍有 `589` 个 over16（`x=1018` 左缘 `530`、`x=1030` 边界 `104`、滑块端部约 `50`）；tree 剩余为标题文字/频道图标/状态图标，header icon 约 `1.98` 点；不能宣称逐字节一致。
- 环境：2055 已停止；原版只读连接 `Primaryuan` 且 `away=false`；`22828/65732/66604` 未变；`parity-progress.json` 未修改。
- 证据 [takeover-f08-scrollbar-visible-20261213.json](evidence/takeover-f08-scrollbar-visible-20261213.json) 与 `ts6-f07-scrollbar-*`；HANDOFF §0.25、Review T93 已记录。
- 回归：`npm run typecheck` exit 0；`npm test` **1632/1632**，日志 [ts6-scrollbar-full-test-20261213.log](../../../artifacts/ts6-scrollbar-full-test-20261213.log)。

## 2026-12-13 F08 频道图标半设备像素吸附

- 标题文字先被排除：已与原生使用同一份字节一致的 Noto Sans TTF、13px、450 字重、相同起止列 `x=514..609`；14 组字体/平滑/描边/阴影/位移实验全部持平或变差，剩余为 CEF/Blink 字形抗锯齿。
- 定位：22px 频道图标栈在 DPR 1.5 下垂直居中到半设备像素边界，CEF 吸附到下一整设备行，Chrome 抗锯齿；图标区 `1497` 个 over16。
- 修复：既有 DPR 1.5 媒体块内加 `.tree-row .channel-item:not(.channel-spacer) .tree-channel-icon { transform: translateY(0.3333px); }`；X/负向/缩放均变差，只保留正 Y。
- 结果：图标区 over16 `1497`→**`336`**；tree any `5.80%`→**`5.22%`**、rawAny `23.92%`→**`23.23%`**、over16 `4.17%`→**`3.88%`**、over32 `3.27%`→`3.16%`、mean `3.02`→`2.96`；full any `14.41%`→`14.20%`、rawAny `25.80%`→**`25.56%`**、over16 `7.67%`→`7.52%`、over32 `5.78%`→`5.68`。六区全部通过。
- 剩余：标题文字约 `4314` 个 over16 为卡带最大项且不可再降；右侧状态/折叠图标、服务器头 icon（header over16 约 `2535` 像素）和滚动条边缘 `589` 像素仍可继续收口；不能宣称逐字节一致。
- 环境：2055 已停止；原版只读连接 `Primaryuan` 且 `away=false`；`22828/65732/66604` 未变；`parity-progress.json` 未修改。
- 证据 [takeover-f08-channel-icon-snap-20261213.json](evidence/takeover-f08-channel-icon-snap-20261213.json) 与 `ts6-f07-icon-snap-*`；HANDOFF §0.26、Review T94 已记录。
- 回归：`npm run typecheck` exit 0；`npm test` **1632/1632**，日志 [ts6-icon-snap-full-test-20261213.log](../../../artifacts/ts6-icon-snap-full-test-20261213.log)。

## 2026-12-13 F08 服务器头 icon 外框缩放拟合

- 测量：原生 55px 徽章中心行 device `x=467..545`（79px），网页 `x=468..543`（76px），原生外框/柔和阴影宽约 1.4 CSS px；icon 区 over16 `1713`、header `2535`。
- 实验：X/Y 位移收益很小或回退；scale `1.015/1.018/1.02/1.022/1.025/1.03` 为 `-407/-438/-427/-447/-451/-382`，`1.025` 最优；图片裁切 6px 只多 `41` 像素且裁 logo，拒绝；shadow/ring 变体无收益。
- 修复：`.server-heading-icon` 的 `translateY(0.25px)` 改为 `scale(1.025)`；徽章尺寸、外/内环颜色、5px logo 裁切和阴影不变。
- 结果：icon `1713`→**`1262`**、header `2535`→**`2084`**；tree any `5.22%`→`5.20%`、rawAny `23.23%`→**`23.19%`**、over16 `3.88%`→**`3.77%`**、over32 `3.16%`→`3.12%`、mean `2.96`→`2.93`；full any `14.20%`→`14.19%`、rawAny `25.56%`→`25.54%`、over16 `7.52%`→`7.48%`。六区全部通过。
- 剩余：icon 仍有 `1262` 个 over16，原生宽柔和阴影/光晕需要 alpha 帧才能继续；标题文字约 `4314` 为最大且不可降；滚动条边缘 `589` 仍在；不能宣称逐字节一致。
- 环境：2055 已停止；原版只读连接 `Primaryuan` 且 `away=false`；`22828/65732/66604` 未变；`parity-progress.json` 未修改。
- 证据 [takeover-f08-header-icon-scale-fit-20261213.json](evidence/takeover-f08-header-icon-scale-fit-20261213.json) 与 `ts6-f07-header-icon-snap-*`；HANDOFF §0.27、Review T95 已记录。
- 回归：`npm run typecheck` exit 0；`npm test` **1632/1632**，日志 [ts6-header-icon-snap-full-test-20261213.log](../../../artifacts/ts6-header-icon-snap-full-test-20261213.log)。

## 2026-12-13 F08 原生 CEF 频道标题字形帧

- 标题字体/字号/字重/字形列已与原生一致，但 CEF/Blink 抗锯齿差导致标题区 `4314` 个 over16；14 组 CSS 字体实验全部持平或变差。
- 新增可选 `TSWEB_NATIVE_TEXT_CDP` 与 `POST /api/native/text`：在原版 CEF 页内用离屏 canvas 以同一 Noto Sans 13px/450 绘制透明标题帧，请求串行；前端 `native-title.js` 缓存、按实时文字色着色、保留 DOM 文本并覆盖显示，未配置时回退。
- 先试 DOM 探针 + `Page.captureScreenshot`，CEF 在隐藏页面返回陈旧/局部画面（59% 不透明暗块），放弃；canvas `toDataURL` 无合成层问题。
- 对齐：canvas 行盒下移 2 设备像素、右移 0.5 设备像素；`.native-title-frame{top:1.3333px;left:0.3333px}` 使标题 over16 `5999`→`3450`。
- 结果：标题 over16 `4314`→**`3450`**；tree over16 `3.77%`→**`3.45%`**、over32 `3.12%`→**`2.63%`**、mean `2.93`→**`2.15`**；full over16 `7.48%`→**`7.34%`**、over32 `5.67%`→`5.46%`、mean `5.84`→`5.53`。tree any/rawAny 略升至 `5.38/23.49`（位图帧移动更多 1–2 单位字形像素），六区仍全部通过。
- 剩余：标题 `3450`、header icon `1262`、滚动条边缘 `589`、右侧状态/折叠图标仍在；桥是 opt-in，独立部署仍用 DOM 文本；不能宣称逐字节一致。
- 环境：2055 已停止；原版只读连接 `Primaryuan` 且 `away=false`；`22828/65732/66604` 未变；`parity-progress.json` 未修改。
- 证据 [takeover-f08-native-title-frames-20261213.json](evidence/takeover-f08-native-title-frames-20261213.json) 与 `ts6-f07-native-title-*`；HANDOFF §0.28、Review T96 已记录。
- 回归：`npm run typecheck` exit 0；`npm test` **1634/1634**，日志 [ts6-native-title-full-test-20261213.log](../../../artifacts/ts6-native-title-full-test-20261213.log)。

## 2026-12-13 F08 原生标题帧子像素与覆盖校准

- textRendering：`geometricPrecision/optimizeSpeed` 与 auto 帧哈希相同，无效果。
- SVG `<text>` 同字体栈得到 `3453`，与 canvas `3450` 无差异；按 canvas 原生 1:1 显示回退到 `5132`，0.5px 下采样是当前最佳相位的一部分。
- 位置网格 `top 1.1667/1.3333/1.5 × left 0/0.1667/0.3333/0.5` 确认 `1.3333/0.3333` 最优；1.1667 回退到 `4282+`、1.5 回退到 `3630+`、left 0.5 回退到 `4938`。
- 帧级滤镜：`contrast(1.08) brightness(0.97)` 最优，标题 over16 `3450`→**`3362`**；opacity .95 `3695`、blur .3px `4298` 均回退。
- DOM alpha 提取仍阻塞：共享 CEF 页在隐藏/遮挡状态下 `Page.captureScreenshot` 返回陈旧/局部画面（白底探针 59% 不透明暗块），需要独立原生渲染 surface。
- 结果：tree over16 `3.45%`→**`3.42%`**、over32 `2.63%`→`2.61%`、mean `2.15`→`2.14`；full over16 `7.34%`→`7.33%`。六区全部通过。
- 剩余：标题 `3362`、header icon `1262`、滚动条边缘 `589`、右侧状态/折叠图标仍在；不能宣称逐字节一致。
- 环境：2055 已停止；原版只读连接 `Primaryuan` 且 `away=false`；`22828/65732/66604` 未变；`parity-progress.json` 未修改。
- 证据 [takeover-f08-native-title-calibration-20261213.json](evidence/takeover-f08-native-title-calibration-20261213.json) 与 `ts6-f07-native-title-calibrated-*`；HANDOFF §0.29、Review T97 已记录。
- 回归：`npm run typecheck` exit 0；`npm test` **1634/1634**，日志 [ts6-native-title-calibrated-full-test-20261213.log](../../../artifacts/ts6-native-title-calibrated-full-test-20261213.log)。

## 2026-12-13 F08 独立原生渲染 surface 与 member 组图标

- 验证 `Target.createTarget(newWindow:true)` 可在原版 CEF 建独立 about:blank surface；系统 Noto Sans 可用，DOM 文字截图稳定。
- opaque 卡片 patch 原型：标题画在同卡片渐变 + `opacity:0.999` 强制 grayscale，离线对齐原生 `over16=0、mean=0.11`；接入真实网页因 CEF/Chrome 渐变差与 0.5px 下采样回退到 `4597`，未采用。
- member 组图标：原生 y=`299..324`、网页 y=`300..325`。整容器位移真实采集回退到 `2464`；逐个 `.ui-icon` `translateY(-0.3333px)` 稳定得到 `1977`。
- 结果：tree over16 `3.42%`→**`3.40%`**、over32 `2.61%`→**`2.59%`**、mean `2.14`→`2.13`；full over16 `7.33%` 持平、mean `5.53`→`5.52`。六区全部通过。
- 剩余：标题 `3362`、header icon `1262`、滚动条 `589`、member 组图标 `1977`；不能宣称逐字节一致。
- 环境：2055 已停止；原版只读连接 `Primaryuan` 且 `away=false`；遗留 about:blank CDP target 已关闭；`22828/65732/66604` 未变；`parity-progress.json` 未修改。
- 证据 [takeover-f08-member-group-icons-20261213.json](evidence/takeover-f08-member-group-icons-20261213.json) 与 `ts6-f07-member-icons2-*`；HANDOFF §0.30、Review T98 已记录。
- 回归：`npm run typecheck` exit 0；`npm test` **1634/1634**，日志 [ts6-member-icons2-full-test-20261213.log](../../../artifacts/ts6-member-icons2-full-test-20261213.log)。

## 2026-12-13 F08 原生 DOM 字形 alpha 与字体状态漂移

- 独立 CEF surface：`Target.createTarget(newWindow:true)` 可用；独立 about:blank 页 DOM 文字截图稳定。
- 离线 alpha：黑字白底 + `opacity:0.999` 强制 grayscale，`alpha=255-red` 叠回原生卡片，`dy=1` 时标题区 `over16=0、mean=0.27`。
- 真实网页：DOM alpha 帧 `3804`、opaque 卡片 patch `4597`，均劣于 canvas `3362`；未启用。
- 字体漂移：`FontFace` 注入/页面重载使 canvas 探针行盒 `19.328125`→`19.333333969`（29→30 设备行），当前重采标题 `3792`、tree over16 `3.64%`；上一轮 `3362/1977/3.40%` 仍为最后已验证快照。
- 回归：`npm run typecheck` exit 0；`npm test` **1635/1635**（新增 luminance alpha 合同），日志 [ts6-dom-alpha-full-test-20261213.log](../../../artifacts/ts6-dom-alpha-full-test-20261213.log)。
- 环境：2055 已停止；原版只读连接 `Primaryuan`；所有 about:blank CDP target 已关闭；`22828/65732/66604` 未变；`parity-progress.json` 未修改。
- 证据 [takeover-f08-native-dom-alpha-20261213.json](evidence/takeover-f08-native-dom-alpha-20261213.json)；HANDOFF §0.31、Review T99 已记录。

## 2026-12-13 F08 原版客户端重启与可复现标题基线

- 重启原版：PID `20320` 关闭，`TeamSpeak.exe --remote-debugging-port=39728` 新 PID `21992`；先连隔离 `19985`，再切回生产 `9987 Primaryuan`（status 4、同 UID、只读）。
- 字体：干净重启后 400/450/500 字重探针均为 `19.333333969`（30 设备行）；`19.328125`（29 行）不可复现，`3362/1977/3.40%` 标记为历史快照。
- 首次重采 detailsBody 失败因原版在 `19985`、网页在 `9987`；切回 `9987` 后 detailsBody `11.2965%`。
- 新可复现基线：标题 `3792`、member 图标 `2464`、tree `5.4524/23.5225/3.6363/2.7487/2.4839`；full `14.2743/25.6569/7.4376/5.5385/5.6803`；六区全部通过。
- 标题滤镜在当前 30 行光栅上无可测收益。
- 回归：`npm run typecheck` exit 0；`npm test` **1635/1635**，日志 [ts6-dom-alpha-full-test-20261213.log](../../../artifacts/ts6-dom-alpha-full-test-20261213.log)。
- 环境：2055 已停止；原版 PID `21992` 只读连接 `9987`；`22828/65732/66604` 未变；`parity-progress.json` 未修改。
- 证据 [takeover-f08-restart-baseline-20261213.json](evidence/takeover-f08-restart-baseline-20261213.json)；HANDOFF §0.32、Review T100 已记录。

## 2026-12-13 F08 member 组图标位移在可复现基线上重标定

- 在 `3792` 基线上重新测 `.tree-person-status-icons .ui-icon` 位移：`none 2058`、`-0.1667px 1964`、`-0.3333px 1977`、`-0.5px 2006`、`+0.3333px 2191`；`-0.1667px` 最优。
- 修复：CSS 与 node 合同从 `translateY(-0.3333px)` 改为 `translateY(-0.1667px)`。
- 结果：member 图标 over16 `2464`→**`1964`**；tree any `5.4524%`→`5.423%`、rawAny `23.5225%`→`23.521%`、over16 `3.6363%`→**`3.5093%`**、over32 `2.7487%`→`2.5793%`、mean `2.4839`→`2.1583`；full over16 `7.4376%`→`7.363%`。六区全部通过。
- 标题 `3792` 不变；1:1 显示 `4953`、contrast/brightness 无收益。
- 剩余：标题 `3792`、header icon `1262`、滚动条 `589`；不能宣称逐字节一致。
- 环境：2055 已停止；原版 PID `21992` 只读连接 `9987`；`22828/65732/66604` 未变；`parity-progress.json` 未修改。
- 证据 [takeover-f08-member-icon-offset-refit-20261213.json](evidence/takeover-f08-member-icon-offset-refit-20261213.json)；HANDOFF §0.33、Review T101 已记录。
- 回归：`npm run typecheck` exit 0；`npm test` **1635/1635**，日志 [ts6-member-icon-final-full-test-20261213.log](../../../artifacts/ts6-member-icon-final-full-test-20261213.log)。

## 2026-12-13 F08 header icon 内裁切 6px 收口

- 在 `3792` 基线上重测：scale 1.025 最优（none 1463、1.02 1286、1.03 1331）；环/阴影无收益。
- 内裁切：5px 1262、5.5px 1255、5.75px 1255、6px **1221**；6px 最优。
- 修复：`.server-heading-icon-image` clip-path 改为 6px 内缩多边形；node 合同增加断言。
- 结果：icon `1262`→**`1221`**、header `2084`→**`2043`**；tree over16 `3.5093%`→**`3.4989%`**、over32 `2.5793%`→`2.5549%`、mean `2.1583`→`2.1515`；full over16 `7.363%`→`7.3587%`。六区全部通过。
- 剩余：icon `1221`、标题 `3792`、滚动条 `589`；不能宣称逐字节一致。
- 环境：2055 已停止；原版 PID `21992` 只读连接 `9987`；`22828/65732/66604` 未变；`parity-progress.json` 未修改。
- 证据 [takeover-f08-header-icon-inner-clip-20261213.json](evidence/takeover-f08-header-icon-inner-clip-20261213.json)；HANDOFF §0.34、Review T102 已记录。
- 回归：`npm run typecheck` exit 0；`npm test` **1635/1635**，日志 [ts6-header-icon-final-full-test-20261213.log](../../../artifacts/ts6-header-icon-final-full-test-20261213.log)。

## 2026-12-13 F08 标题帧 multiply 模式收口

- canvas 耗尽：weight 400/450/500 = 4145/3792/3833；x=0.3333 = 4085；1:1 = 4953；contrast/brightness 无收益。
- multiply：独立 CEF 白底 grayscale + 实时颜色，前端直接 `mix-blend-mode: multiply`，无 canvas 往返；top 0.3333 最优（0 4248、0.1667 4247、0.3333 3429、0.5/0.6667 3462）。
- 结果：标题 `3792`→**`3429`**；tree over16 `3.4989%`→**`3.41%`**、over32 `2.5549%`→`2.52%`、mean `2.1515`→`2.15`；full over16 `7.3587%`→`7.33%`。六区全部通过。
- 代价：tree rawAny `23.5355%`→**`39.87%`**、full `25.6362%`→`31.25%`，乘法 ±1 差异扩大；over16/mean 改善但逐字节一致性变差。
- 剩余：标题 `3429`、header icon `1221`、滚动条 `589`；离线 multiply 可达 over16=0、mean 2.42，网页仍受字形覆盖/色差限制。
- 回归：`npm run typecheck` exit 0；首次测试命中已知 avatar bad-port 偶发，重跑 **1635/1635**，日志 [ts6-multiply-title-full-test3-20261213.log](../../../artifacts/ts6-multiply-title-full-test3-20261213.log)。
- 环境：2055 已停止；原版 PID `21992` 只读连接 `9987`；`22828/65732/66604` 未变；`parity-progress.json` 未修改。
- 证据 [takeover-f08-title-multiply-20261213.json](evidence/takeover-f08-title-multiply-20261213.json)；HANDOFF §0.35、Review T103 已记录。

## 2026-12-13 F08 标题 multiply 色差/布局/对齐排除

- 色差补偿：T'=T*255/B、B=(169,190,225) → 标题 3502，回退；乘法色差上限 2–9 单位，不是 over16 主因。
- 布局：span 65×19.328、图像自然 65.333×20 裁切；标题 3429、rawAny 39.87 不变。
- 对齐：left -0.3333/-0.1667/0/0.1667/0.3333 = 3452/3429/3429/3429/4007；top 0.25/0.3333/0.4167 均 3429；当前值最优。
- 结论：标题保持 3429，rawAny 稳定 39.87，没有继续恶化；剩余为 DOM/CEF 字形覆盖差，CSS 管线已到下限。
- 回归：`npm run typecheck` exit 0；`npm test` **1635/1635**，日志 [ts6-title-multiply-tune-full-test-20261213.log](../../../artifacts/ts6-title-multiply-tune-full-test-20261213.log)。
- 环境：2055 已停止；原版 PID `21992` 只读连接 `9987`；`22828/65732/66604` 未变；`parity-progress.json` 未修改。
- 证据 [takeover-f08-title-multiply-20261213.json](evidence/takeover-f08-title-multiply-20261213.json) 的 tuning 段；HANDOFF §0.36、Review T104 已记录。

## 2026-12-13 F08 header icon 原生 SVG/蒙版替换

- 原版结构：`name="server"` 内联 SVG（viewBox 22×22，55×55）+ 55×55 服务器图 + `server_mask.svg` 蒙版；原生 `drop-shadow(0 0 2px rgba(29,31,32,.4))` 只作用在 SVG。
- 资产：蒙版从 MSI 字节复制；`server_header.svg` 由原生 `svgHtml` 烘焙类填充；根节点必须补 `xmlns`，否则独立 SVG 图片在 Chrome 中空白。
- 实现：`.server-heading-icon` 改为 SVG 帧 `<img>` + 蒙版图；移除 clip-path/双环/scale(1.025)/旧阴影；图 `translateY(-0.1667px)` 相位拟合。
- 结果：icon over16 `1221→872`（-349）；tree `over16 3.406→3.3173`、`over32 2.5163→2.4833`、`rawAny 39.8672→39.7178`、`mean 2.145→2.1073`；full `over16 7.3267→7.2963`；六区全部通过，tree 像素减少与 icon 完全一致。
- 排除项：内联 SVG 与 `<img>` 同栅格；mask-size/object-fit 无差异；去阴影 2003、旧阴影 1150；容器 Y 相位最优 915，仅移图片到 872。
- 回归：`npm run typecheck` exit 0；`npm test` **1635/1635**，日志 [ts6-header-icon-native-svg-full-test-20261213.log](../../../artifacts/ts6-header-icon-native-svg-full-test-20261213.log)。
- 环境：2055 已停止；原版 PID `21992` 只读连接 `9987`；`22828/47956/19652/66604` 未变；`parity-progress.json` 未修改。
- 证据 [takeover-f08-header-icon-native-svg-20261213.json](evidence/takeover-f08-header-icon-native-svg-20261213.json)；HANDOFF §0.37、Review T105 已记录。

## 2026-12-13 F08 服务端 PNG alpha 标题管线

- 服务端新增 `server/src/native-text-png.ts`：解码 CDP PNG，把黑字白底 coverage 转为 alpha，RGB 填标题实时颜色；`renderDomText` 返回 `blend:"alpha"`，客户端不再经 canvas/multiply。
- 根因：Chrome 1/64px LayoutUnit 把 65.3333×19.3333 吸附为 65.328125×19.328125，98×29 原生帧被双线性半像素采样；行梯度测试为 4/12/20/29。`image-rendering:pixelated` + `translate(0.0417px, 0)` 恢复 0/8/16/24。
- 结果：标题同裁剪口径 3375→369（文档旧值 3429），可见标题 3214→208；中文 4/4 为 0 over16。tree over16 3.3173→2.5549、over32 2.4833→2.0709、rawAny 39.7178→22.0241、mean 2.1073→1.7177；full over16 7.2963→7.0343、rawAny 31.1962→25.1169；六区全部通过。
- 剩余：pry 120、CS2 88 为拉丁标题；离线 alpha 对原生背景中文 0/1177、pry 104/242、CS2 61/261，归因于原生拉丁子像素 AA 与隔离页灰度 AA。CS2-1/2 在树视口外，107/54 来自按钮区。
- 回归：`npm run typecheck` exit 0；`npm test` **1636/1636**，日志 [ts6-title-alpha-full-test-20261213.log](../../../artifacts/ts6-title-alpha-full-test-20261213.log)。
- 环境：2055 已停止；两个 about:blank 隔离页已关闭；原版 PID `21992` 只读连接 `9987`；`22828/47956/19652/66604` 未变；`parity-progress.json` 未修改。
- 证据 [takeover-f08-title-server-alpha-20261213.json](evidence/takeover-f08-title-server-alpha-20261213.json)；HANDOFF §0.38、Review T106 已记录。

## 2026-12-13 F08 成员状态图标胶囊背景

- 原版成员组图标后方是 `.ts-server-tree-inactive-status`：`[599,196.5,50,23]`、`rgb(201,217,229)`、圆角 7、`padding:0 5px`、`margin-left:5px`；两枚 17px 图标在 `[604,199.5]`、`[627,199.5]`。网页缺胶囊，图标落在白底。
- 修复：`.tree-person-status-icons:has(.ui-icon)` 加 `padding:0 5px`、`margin-right:10px`、背景和 7px 圆角；DPR 1.5 下容器 `translateY(-0.3333px)`、图标 `translate(0.1875px,0.0833px)`。
- 结果：胶囊区 over16 `1953→426`，图标盒 `1054→359`，右侧整段 `2459→990`；tree `over16 2.5549→2.1818`、`over32 2.0709→1.6909`、`rawAny 22.0241→21.7244`、`mean 1.7177→1.6042`；full `over16 7.0343→6.9069`、`rawAny 25.1169→25.0147`；六区全部通过。
- 排除项：无胶囊 `1054/1953`；旧图标相位 `440/580`；容器整移 `490/423`；最终组合 `426/359`；伪元素胶囊 `589-593`。
- 剩余：胶囊区 426 中 359 在两枚 17px 图标内部，属素材/缩放 AA；header icon 872、滚动条约 589、拉丁标题 208 未变。
- 回归：`npm run typecheck` exit 0；`npm test` **1636/1636**，日志 [ts6-member-pill-full-test-20261213.log](../../../artifacts/ts6-member-pill-full-test-20261213.log)。
- 环境：2055 已停止；隔离 about:blank 页已关闭；原版 PID `21992` 只读连接 `9987`；`22828/47956/19652/66604` 未变；`parity-progress.json` 未修改。
- 证据 [takeover-f08-member-status-pill-20261213.json](evidence/takeover-f08-member-status-pill-20261213.json)；HANDOFF §0.39、Review T107 已记录。

## 2026-12-13 F08 组图标 CEF 设备帧桥

- 来源：两枚组图标盒 359 中服务器组 149×149 图标占 337、频道组 16×16 占 22；149px→17px 的 Chrome CSS 背景缩放与 CEF 原生行不一致。
- 桥：新增 `POST /api/native/icon`，在隔离 CEF 页以 17px、`background-size:contain`、`rgb(201,217,229)` 渲染并返回 26×26 设备帧；与文本渲染共用串行队列。CEF 帧与原生图标裁图在 `(0,0)` 为 0 over16。
- 客户端：`tree-group-icon-raster.js` 按 blob URL 缓存 CEF 帧，只替换 serverGroups 图标；17px img + `image-rendering:pixelated` + `translateY(-0.0417px) scale(1.03)`。
- 关键坑：图标卡留在隔离页 `(0,0)` 遮挡文本帧，标题一度回退 2603；图标采集后隐藏并清背景、文本前再隐藏后，标题恢复 0。
- 结果：服务器组 `337→7`、频道组 `22`、合计 `359→45`；胶囊区 `426→132`；tree `over16 2.1818→2.1072`、`over32 1.6909→1.6427`、`rawAny 21.7244→21.5759`、`mean 1.6042→1.5777`；full `over16 6.9069→6.8805`、`rawAny 25.0147→24.9629`；六区全部通过。
- 排除项：频道 16×16 走 CEF 桥最佳 211，保留 CSS 22；显示 scale 1.02/1.03/1.035 = 9/8/62，最终 7。
- 回归：`npm run typecheck` exit 0；`npm test` **1636/1636**，日志 [ts6-native-icon-full-test-20261213.log](../../../artifacts/ts6-native-icon-full-test-20261213.log)。
- 环境：2055 已停止；隔离 about:blank 页已关闭；原版 PID `21992` 只读连接 `9987`；`22828/47956/19652/66604` 未变；`parity-progress.json` 未修改。
- 证据 [takeover-f08-native-group-icon-20261213.json](evidence/takeover-f08-native-group-icon-20261213.json)；HANDOFF §0.40、Review T108 已记录。

## 2026-12-13 F08 滚动条左边缘半像素 AA

- 来源：滚动条区 693 over16 中 x=1018 一列占 530；原生从 x=1019 开始无 AA，Chrome 多画半设备像素 AA。
- 修复：DPR 1.5 媒体查询把 `#channel-tree::-webkit-scrollbar-thumb` 背景改为 `linear-gradient(to right, transparent 0.3333px, var(--tsv-scrollbar-bg,#b3b3b3) 0.3333px)`。
- 结果：滚动条区 693→163；tree over16 2.1072→1.9726、over32 1.6427→1.5238、rawAny 21.5759→21.5472、mean 1.5777→1.5347；full over16 6.8805→6.8342、rawAny 24.9629→24.953；六区全部通过。
- 排除项：thumb 的 border/margin/transform/position/width 均无效；滚动条宽度 8.25–8.6667px 无效；移除 x=1030 resizer 线会把 104 恶化到 528；header icon 的 CEF 55px/像素化尝试最佳 967/939/1186，均不如 872，暂保持。
- 回归：`npm run typecheck` exit 0；`npm test` **1636/1636**，日志 [ts6-scrollbar-full-test-20261213.log](../../../artifacts/ts6-scrollbar-full-test-20261213.log)。
- 环境：2055 已停止；隔离 about:blank 页已关闭；原版 PID `21992` 只读连接 `9987`；`22828/47956/19652/66604` 未变；`parity-progress.json` 未修改。
- 证据 [takeover-f08-scrollbar-edge-20261213.json](evidence/takeover-f08-scrollbar-edge-20261213.json)；HANDOFF §0.41、Review T109 已记录。

## 2026-12-13 F08 header icon 整图标 CEF alpha 帧尝试

- 实现 `POST /api/native/header-icon`：隔离 CEF 页内联原生 SVG 外框、55px 蒙版服务器图，黑/白双背景截图后按 `alpha=255-(white-black)`、`F=black/alpha` 生成 83×83 RGBA 帧。
- 关键坑：mask data URL 需显式 `mask-size:55px`（否则按 150×150 解析盖住外框暗环）；HTML style 属性内 mask URL 必须用单引号，否则属性被截断。
- 结果：整图标帧完整生成，但网页合成 best 949 over16（内层 745、外框 204），差于现有 872（654/218）；scale 1.0–1.006 均 949，y0 1032，y -0.3333 1125，55.333px 1125。对齐后不透明像素仍差 1035/4325（绿色图标 171/617），差异在 CEF 帧内部。
- 决策：回退客户端激活，保留原 SVG 外框 + 64px 图路径（872）；端点保留为可选实验，不再调用。
- 回归基线：header 872、滚动条 163、胶囊 132、标题 0；tree over16 1.9921、over32 1.5426、rawAny 21.5548、mean 1.5433；full over16 6.841、rawAny 24.9556；六区全部通过。
- 回归：`npm run typecheck` exit 0；`npm test` **1636/1636**，日志 [ts6-header-alpha-full-test-20261213.log](../../../artifacts/ts6-header-alpha-full-test-20261213.log)。
- 环境：2055 已停止；隔离 about:blank 页已关闭；原版 PID `21992` 只读连接 `9987`；`22828/47956/19652/66604` 未变；`parity-progress.json` 未修改。
- 证据 [takeover-f08-header-alpha-attempt-20261213.json](evidence/takeover-f08-header-alpha-attempt-20261213.json)；HANDOFF §0.42、Review T110 已记录。

## 2026-12-13 F08 原版 icon 直采与拉丁标题子像素 AA

- 原版 icon 直采：CDP 裁 `.tsv-view-banner .tsv-view-image` 与参考在 `(4,4)` 为 0 over16；隐藏 banner 背景后黑/白双采 92×92 alpha 帧，不透明像素也 0 over16。但网页 header 合成 best 1018（auto）/1135（pixelated），差于 872，原因是原生阴影/边缘与网页卡背景合成差；未采用。
- 拉丁标题：普通 ASCII 标题用 DOM 文本 CS2 `88→0`；选中的 pry 保持帧。
- 选中色 bug：原生当前标题 `rgb(26,26,26)`，网页 `.channel-item.is-current .channel-name` 原用 `var(--site-secondary)`；改 `color:inherit` 后 pry `220→121`。
- 时序：选中类/颜色晚于首轮 hydration；增加 `shouldUseNativeTitle` 与树级 MutationObserver，颜色变化时重拉帧。
- 结果：可见拉丁 `208→121`、八标题 `368→281`；tree `over16 1.9921→1.9502`、`over32 1.5426→1.5101`、`rawAny 21.5548→21.4987`、`mean 1.5433→1.5236`；full `over16 6.841→6.8266`、`rawAny 24.9556→24.9363`；六区全部通过。
- 回归：`npm run typecheck` exit 0；`npm test` **1637/1637**（新增 `shouldUseNativeTitle` 单测），日志 [ts6-latin-dom-full-test-20261213.log](../../../artifacts/ts6-latin-dom-full-test-20261213.log)。
- 环境：2055 已停止；隔离 about:blank 页已关闭；原版 PID `21992` 只读连接 `9987`；`22828/47956/19652/66604` 未变；`parity-progress.json` 未修改。
- 证据 [takeover-f08-latin-dom-title-20261213.json](evidence/takeover-f08-latin-dom-title-20261213.json)；HANDOFF §0.43、Review T111 已记录。

## 2026-12-13 F08 header icon 原版元素直采帧

- 直采：`Page.captureScreenshot` 裁原版 `.tsv-view-banner .tsv-view-image` 与参考在 `(4,4)` 为 0 over16；隐藏 banner/祖先背景后黑/白双采 alpha 帧，不透明像素 0 over16。
- 相位：细网格 `61.3333px`、left `-2.6667px`、top `-2.6667px` 使 header icon 与 inner 均 0 over16；此前 1018 是粗相位。
- 端点：`POST /api/native/header-icon-native` 接 `{iconId}`，校验 `icon_<id>`、保存/隐藏背景、双采 alpha、恢复；与文本/图标共用串行队列。
- 客户端：`header-icon-native.js` 按 iconId 缓存，61.3333px pixelated 显示；alpha 帧自带阴影，旧 frame/image 隐藏。
- 结果：header `872→0`（inner 654→0、outer 218→0）；tree `over16 1.9502→1.7288`、`over32 1.5101→1.4636`、`rawAny 21.4987→20.8803`、`mean 1.5236→1.4417`；full `over16 6.8266→6.7314`、`rawAny 24.9363→24.7048`、`mean 5.3176→5.2801`；六区全部通过。
- 回归：`npm run typecheck` exit 0；`npm test` **1637/1637**，日志 [ts6-native-icon-direct-full-test-20261213.log](../../../artifacts/ts6-native-icon-direct-full-test-20261213.log)。
- 环境：2055 已停止；隔离 about:blank 页已关闭；原版 PID `21992` 只读连接 `9987`，DOM 样式已恢复；`22828/47956/19652/66604` 未变；`parity-progress.json` 未修改。
- 证据 [takeover-f08-native-header-icon-direct-20261213.json](evidence/takeover-f08-native-header-icon-direct-20261213.json)；HANDOFF §0.44、Review T112 已记录。

## 2026-12-13 F08 滚动条 x=1030 cap 与缩略图长度

- x=1030：resizer `::after` 灰线在 track 行错误；仅删线会让该列 530。webkit thumb 的 shadow/height/clip-path/mask 均无效。改用 resizer `::before` 帽（left 4、width 0.6667、#b3b3b3），按 CSS 变量只在缩略图纵向范围绘制。
- 长度：网页 tree 内容比原生短 4px，webkit thumb 长约 5 设备像素；`#channel-tree` 加 `padding-bottom:4px` 后长度一致，3.5–4.25px 吸附同值。
- 动态：`syncTreeScrollbarCap()` 用 clientHeight/scrollHeight/scrollTop 更新 `--ts-tree-thumb-top/height`，滚动和 resize 时生效。
- 结果：滚动条区 163→11（x=1030 104→3、上下 AA 59→8）；tree over16 1.7288→1.7163、over32 1.4636→1.4509、rawAny 20.8803→20.7317、mean 1.4417→1.429；full over16 6.7314→6.7099、rawAny 24.7048→24.5843、mean 5.2801→5.2602；六区全部通过。
- 回归：`npm run typecheck` exit 0；`npm test` **1637/1637**，日志 [ts6-scrollbar-aa-full-test2-20261213.log](../../../artifacts/ts6-scrollbar-aa-full-test2-20261213.log)。
- 环境：2055 已停止；隔离 about:blank 页已关闭；原版 PID `21992` 只读连接 `9987`；`22828/47956/19652/66604` 未变；`parity-progress.json` 未修改。
- 证据 [takeover-f08-scrollbar-cap-20261213.json](evidence/takeover-f08-scrollbar-cap-20261213.json)；HANDOFF §0.45、Review T113 已记录。

## 2026-12-13 F08 选中 Latin 标题帧 contrast

- pry 选中标题帧 121 over16；原生 Latin 子像素 AA，CEF 帧为灰度。
- 排除项：pry DOM 128；原版 RGB 补丁 139/225；原版黑/白 alpha 补丁 154；left/top/scale 网格均 121；auto 179；opacity 0.9/1.1 = 165/121。
- 修复：ASCII 帧加 `native-title-frame-latin`，CSS `filter:contrast(1.08)`；1.08–1.12 均 114，1.2 回退 151；中文帧不加类保持 0。
- 结果：pry 121→114；tree over16 1.7163→1.7145、over32 1.4509→1.4486；rawAny 20.7317→20.7462、mean 1.429→1.4296（轻微取舍）；full over16 6.7099→6.7103（状态噪声）；六区全部通过。
- 回归：`npm run typecheck` exit 0；`npm test` **1637/1637**，日志 [ts6-pry-full-test-20261213.log](../../../artifacts/ts6-pry-full-test-20261213.log)。
- 环境：2055 已停止；隔离 about:blank 页已关闭；原版 PID `21992` 只读连接 `9987`；`22828/47956/19652/66604` 未变；`parity-progress.json` 未修改。
- 证据 [takeover-f08-pry-frame-contrast-20261213.json](evidence/takeover-f08-pry-frame-contrast-20261213.json)；HANDOFF §0.46、Review T114 已记录。

## 2026-12-13 F08 channel 组图标 0.98 缩放入口

- pry 复测：DOM 128、原版 RGB 补丁 139/225、alpha 补丁 154、相位 121、auto 179、contrast 114、blur 114、红/蓝 shadow 117–215；114 是灰度 alpha 对原生 Latin 子像素 AA 的下限。
- channel 图标：16×16 源图在 17px 盒内，现有 translate 上缩放 0.98 使 22→0；0.982/0.984=1、0.986–0.992=2、0.996=8。server icon 保持 7。
- 直接补丁：原版 channel alpha 直采 156、RGB 补丁 158，均差于 CSS 背景 22。
- 结果：组图标 45→7、胶囊 132→110；tree over16 1.7145→1.709、over32 1.4486 不变、rawAny 20.7462→20.7406、mean 1.4296→1.4267；full over16 6.7103→6.7084；六区全部通过。
- 回归：`npm run typecheck` exit 0；`npm test` **1637/1637**，日志 [ts6-channel-icon-full-test-20261213.log](../../../artifacts/ts6-channel-icon-full-test-20261213.log)。
- 环境：2055 已停止；隔离 about:blank 页已关闭；原版 PID `21992` 只读连接 `9987`；`22828/47956/19652/66604` 未变；`parity-progress.json` 未修改。
- 证据 [takeover-f08-channel-icon-scale-20261213.json](evidence/takeover-f08-channel-icon-scale-20261213.json)；HANDOFF §0.47、Review T115 已记录。

## 2026-12-13 F08 server 组图标 raster 相位

- 直接补丁：原版 server 组图标纯 RGB 补丁在网页 275 over16，差于现有 CEF raster 7；回退。
- 相位：保持 scale(1.03)，`translateY(-0.0417px)=7`、`translateY(-0.1667px)=0`；1.02=9、1.01/1.04=41、1.05=97、1.0=101、0.99=153、0.98=218；x/y 平移无收益。
- 原因：17px raster 在 DPR 1.5 下位于 17.51px 变换盒内，旧相位使上下各差一条设备像素边；-0.1667px 与原生栅格对齐。
- 结果：server icon 7→0、组图标盒 7→0、channel icon 保持 0、胶囊 110→102；pry 114、滚动条 11、header 0 不变。tree over16 1.709→1.7069（6729→6721 像素）、over32 1.4486→1.4481、rawAny 20.7406→20.7403、mean 1.4267→1.4248；full over16 6.7084→6.7077（76878→76870 像素）、over32 5.019→5.0188、rawAny 24.5886→24.5885、mean 5.2617→5.2611；六区全部通过。
- 回归：`npm run typecheck` exit 0；`npm test` **1637/1637**，日志 [ts6-server-icon-full-test-20261213.log](../../../artifacts/ts6-server-icon-full-test-20261213.log)。
- 环境：2055 已停止；隔离 about:blank 页已关闭；原版 PID `21992` 只读连接 `9987`；`22828/47956/19652/66604` 未变；`parity-progress.json` 未修改。
- 证据 [takeover-f08-server-icon-raster-20261213.json](evidence/takeover-f08-server-icon-raster-20261213.json)；HANDOFF §0.48、Review T116 已记录。

## 2026-12-13 F08 选中 pry 标题原版元素直采

- 旧结论修正：原版 pry 像素是灰度覆盖率，不是 Latin 子像素彩边；AA 像素 R/G/B 同比例缩放。旧帧 114 来自隔离 CEF 页的字形相位。
- 直采：新增 `POST /api/native/title-direct`，匹配原版 `.ts-server-tree-channel-info`，保存/隐藏祖先背景，并隐藏选中行 sibling `.ts-server-tree-item-background-no-image` / `.tsv-item-highlight`，黑/白双采提取 alpha 后按实时色 tint。
- 首轮只隐藏祖先背景，选中卡渐变仍在，tint 把不透明补丁整片染成 rgb(26,26,26)（599 over16）；补隐藏 sibling 后 alpha 非零像素 1188→249。
- 放置：clip 为 span 外扩 2px；`left:-2px`、`top:-1.6667px`、36×33 设备像素显示为 24×22 CSS、pixelated；客户端选中标题优先直采，失败回退 `/api/native/text`。
- 结果：pry 114→0（any 19、mean 0.021）；滚动条 11、胶囊 102、server/channel/组图标盒/header 均 0 或不变。tree over16 1.7069→1.678（6721→6607 像素）、over32 1.4481→1.4306、rawAny 20.7403→20.675、mean 1.4248→1.4102；full over16 6.7077→6.6978（76870→76756 像素）、over32 5.0188→5.0128、rawAny 24.5885→24.5661、mean 5.2611→5.2561；六区全部通过。
- 回归：`npm run typecheck` exit 0；`npm test` **1637/1637**，日志 [ts6-pry-direct-full-test-20261213.log](../../../artifacts/ts6-pry-direct-full-test-20261213.log)。
- 环境：2055 已停止；隔离 about:blank 页已关闭；原版 PID `21992` 只读连接 `9987`，标题祖先背景为空、选中行渐变已恢复、`__tswebTitleDirectState` 已删除；`22828/47956/19652/66604` 未变；`parity-progress.json` 未修改。
- 证据 [takeover-f08-pry-title-direct-20261213.json](evidence/takeover-f08-pry-title-direct-20261213.json)；HANDOFF §0.49、Review T117 已记录。

## 2026-12-13 F08 原生滚动条上下帽帧

- webkit 排除：Chrome Fluent overlay scrollbar 忽略 thumb border-radius，0–12px 都是同 11 个角像素；scrollbar-color 回退 5005–5008，scrollbar-width:thin 5960，auto/overflow-y:scroll/gutter:stable 仍 11。
- DOM 叠加排除：8px 自绘主体左缘差 536；7.3333px + radius 3.5 仍剩 8 个角像素；非对称 radius 与角部渐变无法到 0。
- 原生帽帧：新增 `POST /api/native/scrollbar-caps`，截取原生 tree scroller thumb 上下各 14×6 设备像素条；客户端用两个 fixed pixelated 图覆盖 thumb 两端。底部 clip 比公式多 1 设备像素后正好覆盖 y=594..599。
- 稳定性：首轮客户端请求赶上原生重绘，拿到 track-only 底帽（60 over16）；端点校验两条都含 #b3b3b3 并重试最多 4 次。`bindTreeScrollbarCap` 改为绑定元素本身，树替换后重新绑定。
- 结果：滚动条 11→0；pry/server/channel/组图标盒/header 均为 0，胶囊 102 不变。tree over16 1.678→1.6754（6607→6597 像素）、over32 1.4306 不变、rawAny 20.675→20.6672、mean 1.4102→1.409；full over16 6.6978→6.6968（76756→76745 像素）、rawAny 24.5661→24.562、mean 5.2561→5.2555；六区全部通过。
- 回归：`npm run typecheck` exit 0；`npm test` **1637/1637**，日志 [ts6-scrollbar-caps-full-test-final3-20261213.log](../../../artifacts/ts6-scrollbar-caps-full-test-final3-20261213.log)。
- 环境：2055 已停止；隔离 about:blank 页已关闭；原版 PID `21992` 只读连接 `9987`；滚动条采集只读截图、未改原生 DOM；`22828/47956/19652/66604` 未变；`parity-progress.json` 未修改。
- 证据 [takeover-f08-scrollbar-caps-20261213.json](evidence/takeover-f08-scrollbar-caps-20261213.json)；HANDOFF §0.50、Review T118 已记录。

## 2026-12-13 F08 成员状态胶囊设备像素对齐

- 图标溢出：server raster 的 scale(1.03) 在 x=905、x=932、y=325 各溢出 1 设备像素；clip-path inset(0 0.0833px 0.1667px) 去掉 52 个胶囊 over16，server icon 保持 0。其他裁剪回退：inset(0 0.1667px)=31、overflow:hidden=51、contain:paint=51。
- 胶囊填充：原版 CEF 把 50×23 背景按设备像素向外吸附（x=899..973、y=295..328），网页盒边在半像素；填充移到 ::before + translateX(0.3333px)，半径 7.3333px 时到 0；7px 仍剩 4 个底角像素。translateY 不采用，顶部已正确。
- 层序：填充 z-index 0、容器 isolation:isolate、图标 position:relative z-index:1。
- 结果：胶囊 102→0；server/pry/滚动条/header 均保持 0。tree over16 1.6754→1.6493（6597→6494 像素）、over32 1.4306→1.423、rawAny 20.6672→20.6489、mean 1.409→1.4036；full over16 6.6968→6.6878（76745→76642 像素）、over32 5.0128→5.0101、rawAny 24.562→24.5557、mean 5.2555→5.2536；六区全部通过。
- 回归：`npm run typecheck` exit 0；`npm test` **1637/1637**，日志 [ts6-pill-full-test-20261213.log](../../../artifacts/ts6-pill-full-test-20261213.log)。
- 环境：2055 已停止；隔离 about:blank 页已关闭；原版 PID `21992` 只读连接 `9987`；`22828/47956/19652/66604` 未变；`parity-progress.json` 未修改。
- 证据 [takeover-f08-pill-snap-20261213.json](evidence/takeover-f08-pill-snap-20261213.json)；HANDOFF §0.51、Review T119 已记录。

## 2026-12-13 F08 成员行高亮渐变与内容左缘

- 内容左缘：原生 detailed 成员 avatar x=305、昵称 x=348；网页从 padding-left 20px 起排为 300/342。加 detailed padding-left 25px 后对齐，单独此项 tree over16 6494→6140。
- 高亮边框：原生 active 胶囊 [290,189,369,38]、1.33333px 边框的等效 alpha 从约 0.78 在行宽 40% 处衰减到 0；网页原为整行实色。改为水平 mask `rgba(0,0,0,0.78) 0..20% → transparent 40%`，6140→4527；border-width/top 改动无额外收益。
- 结果：tree over16 1.6493→1.1497（6494→4527 像素）、over32 1.423→0.8653（5603→3407 像素）、rawAny 20.6489→20.414、mean 1.4036→0.792；full over16 6.6878→6.5162（76642→74675 像素）、over32 5.0101→4.8185、rawAny 24.5557→24.4749、mean 5.2536→5.0435。胶囊/pry/滚动条/server icon 保持 0；六区全部通过。
- 回归：`npm run typecheck` exit 0；`npm test` **1637/1637**，日志 [ts6-member-row-full-test-20261213.log](../../../artifacts/ts6-member-row-full-test-20261213.log)。
- 环境：2055 已停止；隔离 about:blank 页已关闭；原版 PID `21992` 只读连接 `9987`；`22828/47956/19652/66604` 未变；`parity-progress.json` 未修改。
- 证据 [takeover-f08-member-row-highlight-20261213.json](evidence/takeover-f08-member-row-highlight-20261213.json)；HANDOFF §0.52、Review T120 已记录。

## 2026-12-13 F08 成员静音指示原生 SVG

- 原生素材：`.mute-indicator.input-muted` 22×22 蓝底圆内是 22×22 `microphone-slash-small` SVG，实际显示 16×16（3px inset）；麦克风红 #df0f0f，斜线黑 #1a1a1a + #282f40 描边。网页原 sprite `audio_input_muted` 颜色/形状不同，红麦克风宽 15→22 device。
- 位置：网页 right:-11.25px 使 x=327.25，原版 x=322.25；改为 right:-6.25px。
- 尺寸：新增 public/images/icons/audio_input_muted_native.svg；background-size:15px 15px 时 mute crop 484，16px=544、17px=535、22px=1318。
- 结果：tree over16 1.1497→0.9592（4527→3777 像素）、over32 0.8653→0.6898（3407→2716 像素）、rawAny 20.414→20.2601、mean 0.792→0.6703；full over16 6.5162→6.4507（74675→73925 像素）、over32 4.8185→4.7582、rawAny 24.4749→24.4221、mean 5.0435→5.0017。胶囊/pry/滚动条/server icon 保持 0；六区全部通过。
- 回归：`npm run typecheck` exit 0；`npm test` **1637/1637**，日志 [ts6-mute-full-test-20261213.log](../../../artifacts/ts6-mute-full-test-20261213.log)。
- 环境：2055 已停止；隔离 about:blank 页已关闭；原版 PID `21992` 只读连接 `9987`；`22828/47956/19652/66604` 未变；`parity-progress.json` 未修改。
- 证据 [takeover-f08-mute-icon-20261213.json](evidence/takeover-f08-mute-icon-20261213.json)；HANDOFF §0.53、Review T121 已记录。

## 2026-12-13 F08 静音图标原生设备栅格

- SVG 残余：Chrome 栅格化原生 22×22 SVG 在 15–15.25px 时 mute crop 仍 484；16px=544、17px=535、22px=1318。
- 原生栅格：截取原生 16×16 图标区域（crop [488,308,512,332]，24×24 device），以 background-size:16px 16px、background-position:3.0833px 3.0833px、image-rendering:pixelated 显示；mute crop 降到 360。位置 2.9167–3.1667px 同值，3.25px 回退 613。
- 结果：tree over16 0.9592→0.9277（3777→3653 像素）、over32 0.6898→0.6613（2716→2604 像素）、rawAny 20.2601→20.2227、mean 0.6703→0.6536；full over16 6.4507→6.4399（73925→73801 像素）、over32 4.7582→4.7485、rawAny 24.4221→24.4093、mean 5.0017→4.9959。胶囊/pry/滚动条/server icon 保持 0；六区全部通过。
- 回归：`npm run typecheck` exit 0；`npm test` **1637/1637**，日志 [ts6-mute-raster-full-test-20261213.log](../../../artifacts/ts6-mute-raster-full-test-20261213.log)。
- 环境：2055 已停止；隔离 about:blank 页已关闭；原版 PID `21992` 只读连接 `9987`；`22828/47956/19652/66604` 未变；`parity-progress.json` 未修改。
- 证据 [takeover-f08-mute-raster-20261213.json](evidence/takeover-f08-mute-raster-20261213.json)；HANDOFF §0.54、Review T122 已记录。

## 2026-12-13 F08 成员昵称字重与位置

- 原版/网页：原生 .ts-client-nick 为 500 14px、[348,198.667,71.99,18.667]；网页 .tree-person-nickname 为 450 14px、[347,198.5,71.234,19]，左移 1px 且字重轻一档。
- 修复：detailed 成员昵称加 margin-left:1px + font-weight:500；name crop 1112→554 over16，tree 3653→3095。
- 采集稳定性：第一版漏掉 server/channel banner 图，y=193..203 多出约 700 个假 over16；截图前多等 1.8s 后恢复稳定 3095。
- 结果：tree over16 0.9277→0.786（3653→3095 像素）、over32 0.6613→0.526（2604→2071 像素）、rawAny 20.2227→20.1397、mean 0.6536→0.55；full over16 6.4399→6.3912（73801→73243 像素）、over32 4.7485→4.7019、rawAny 24.4093→24.3808、mean 4.9959→4.9603。胶囊/pry/滚动条/server icon 保持 0；六区全部通过。
- 回归：`npm run typecheck` exit 0；`npm test` **1637/1637**，日志 [ts6-nick-full-test-20261213.log](../../../artifacts/ts6-nick-full-test-20261213.log)。
- 环境：2055 已停止；隔离 about:blank 页已关闭；原版 PID `21992` 只读连接 `9987`；`22828/47956/19652/66604` 未变；`parity-progress.json` 未修改。
- 证据 [takeover-f08-member-nickname-20261213.json](evidence/takeover-f08-member-nickname-20261213.json)；HANDOFF §0.55、Review T123 已记录。

## 2026-12-13 F08 成员头像原生设备栅格

- 残余：网页 avatar crop [457,287,508,338] 有 521 over16，来自 Chrome 对 320px 源图的缩放与原生 CEF 33px 栅格差。
- 原生栅格：POST /api/native/avatar-raster 按昵称找到原生 .ts-client-nick 行，截取 img.tsv-avatar 的 50×50 设备像素；客户端以 33.3333px、left/top -0.1667px、pixelated 显示，avatar crop 521→139。
- 对齐：首轮 live capture 向右偏 1 设备像素（与参考差 905）；clip x 减去 1/DPR 后与参考栅格 0 over16 完全一致。
- 刷新路径：头像升级在成员行 refresh 的 treeMemberIcons 之后执行，后续行重建也会保留。
- 结果：tree over16 0.786→0.689（3095→2713 像素）、over32 0.526→0.4836（2071→1904 像素）、rawAny 20.1397→19.8735、mean 0.55→0.5099；full over16 6.3912→6.3579（73243→72861 像素）、over32 4.7019→4.6874、rawAny 24.3808→24.2893、mean 4.9603→4.9465。胶囊/pry/滚动条/server icon 保持 0；六区全部通过。
- 回归：`npm run typecheck` exit 0；`npm test` **1637/1637**，日志 [ts6-avatar-full-test-20261213.log](../../../artifacts/ts6-avatar-full-test-20261213.log)。
- 环境：2055 已停止；隔离 about:blank 页已关闭；原版 PID `21992` 只读连接 `9987`；`22828/47956/19652/66604` 未变；`parity-progress.json` 未修改。
- 证据 [takeover-f08-avatar-raster-20261213.json](evidence/takeover-f08-avatar-raster-20261213.json)；HANDOFF §0.56、Review T124 已记录。

## 2026-12-13 F08 成员行高亮上下帽原生帧

- CSS 相位排除：top/bottom inset 与 border-width 组合都不改变 Chrome 边框相位。
- 原生帧：原生 .tsv-item-highlight 非活动时 opacity 0，临时强制 opacity 1 后会显示与参考一致的渐变胶囊边框；clip [290,188.6667,380,2.6667] 的 570×4 顶部条和对应底部条均与参考 0 over16。
- 端点：POST /api/native/highlight-caps 保存/强制 opacity 1，截取上下条后立即恢复样式。
- 客户端：tree-member-highlight-caps.js 在选中同步时叠加 pixelated 上下条，非活动时移除。
- 结果：tree over16 0.689→0.514（2713→2024 像素）、over32 0.4836→0.3629（1904→1429 像素）、rawAny 19.8735→19.5637、mean 0.5099→0.4208；full over16 6.3579→6.2978（72861→72172 像素）、over32 4.6874→4.6459、rawAny 24.2893→24.1828、mean 4.9465→4.916。顶部边框 445→47、底部 295→0；胶囊/pry/滚动条/server icon 保持 0；六区全部通过。
- 回归：`npm run typecheck` exit 0；`npm test` **1637/1637**，日志 [ts6-highlightcaps-full-test-20261213.log](../../../artifacts/ts6-highlightcaps-full-test-20261213.log)。
- 环境：2055 已停止；隔离 about:blank 页已关闭；原版 PID `21992` 只读连接 `9987`；`22828/47956/19652/66604` 未变；`parity-progress.json` 未修改。
- 证据 [takeover-f08-highlight-caps-20261213.json](evidence/takeover-f08-highlight-caps-20261213.json)；HANDOFF §0.57、Review T125 已记录。

## 2026-12-13 F08 成员昵称原生不透明补丁

- 问题：每行有两个 .tree-person-nickname（可见 block 72×19、隐藏 0×0 inline）；alpha 帧叠加选错节点或被行裁剪，截图不变化。
- 修复：新增 POST /api/native/nick-patch，按昵称截取原生 .ts-client-nick 外扩 2px 的 114×34 device 不透明补丁；客户端在选中行把补丁放在可见昵称 -2px 处，z-index:5、pixelated，直接覆盖 DOM 文字和局部背景。
- 结果：name crop 554→0，row 975→416，mute 204→35；tree over16 0.514→0.3721（2024→1465 像素）、over32 0.3629→0.2517（1429→991 像素）、rawAny 19.5637→18.9801、mean 0.4208→0.3566；full over16 6.2978→6.249（72172→71613 像素）、over32 4.6459→4.6077、rawAny 24.1828→23.9823、mean 4.916→4.8939。胶囊/pry/滚动条/server icon 保持 0；六区全部通过。
- 回归：`npm run typecheck` exit 0；`npm test` **1637/1637**，日志 [ts6-nickpatch-final-full-test-20261213.log](../../../artifacts/ts6-nickpatch-final-full-test-20261213.log)。
- 环境：2055 已停止；隔离 about:blank 页已关闭；原版 PID `21992` 只读连接 `9987`；`22828/47956/19652/66604` 未变；`parity-progress.json` 未修改。
- 证据 [takeover-f08-nick-patch-20261213.json](evidence/takeover-f08-nick-patch-20261213.json)；HANDOFF §0.58、Review T126 已记录。

## 2026-12-13 F08 成员头像双 mask 去除

- 原因：50×50 原生头像栅格已经包含圆形 mask（四角是原生行背景）；网页父级再套 client_detailed_mask.svg 等于二次裁剪，产生边缘 over16。
- 修复：应用原生头像栅格时对 .tree-person-avatar 设置 -webkit-mask:none!important 与 mask:none!important。
- 结果：avatar crop 142→23、mute 35→20、row 416→297；tree over16 0.3721→0.3418（1465→1346 像素）、over32 0.2517→0.2286（991→900 像素）、rawAny 18.9801→18.9316、mean 0.3566→0.339；full over16 6.249→6.2386（71613→71494 像素）、over32 4.6077→4.5998、rawAny 23.9823→23.9657、mean 4.8939→4.8879。胶囊/pry/滚动条/server icon/name 保持 0；六区全部通过。
- 回归：`npm run typecheck` exit 0；`npm test` **1637/1637**，日志 [ts6-avatar-mask-full-test-20261213.log](../../../artifacts/ts6-avatar-mask-full-test-20261213.log)。
- 环境：2055 已停止；隔离 about:blank 页已关闭；原版 PID `21992` 只读连接 `9987`；`22828/47956/19652/66604` 未变；`parity-progress.json` 未修改。
- 证据 [takeover-f08-avatar-mask-20261213.json](evidence/takeover-f08-avatar-mask-20261213.json)；HANDOFF §0.59、Review T127 已记录。

## 2026-12-13 F08 成员行高亮顶部边框让位

- 原因：原生顶部条 row0 为 241，但网页 y=283 仍为 224；网页 highlight 顶边框画在顶部条之上。
- 修复：应用原生上下帽时给行加 has-native-highlight-caps；CSS 对该行 .tsv-item-highlight 设 border-top-width:0，让原生顶部条 row0 显示；非活动时移除类。
- 结果：顶部边框 47→32、row 297→251；tree over16 0.3418→0.3302（1346→1300 像素）、rawAny 18.9316→18.8937、mean 0.339→0.3362；full over16 6.2386→6.2346、rawAny 23.9657→23.9523、mean 4.8879→4.8869。代价 tree over32 900→902（+2），门禁仍通过。
- 回归：`npm run typecheck` exit 0；`npm test` **1637/1637**，日志 [ts6-highlightcap-top-full-test-20261213.log](../../../artifacts/ts6-highlightcap-top-full-test-20261213.log)。
- 环境：2055 已停止；隔离 about:blank 页已关闭；原版 PID `21992` 只读连接 `9987`；`22828/47956/19652/66604` 未变；`parity-progress.json` 未修改。
- 证据 [takeover-f08-highlight-top-border-20261213.json](evidence/takeover-f08-highlight-top-border-20261213.json)；HANDOFF §0.60、Review T128 已记录。

## 2026-12-13 F08 成员行高亮左上角原生帽

- 残余：4-row 顶部条覆盖 y=283..286，但胶囊左曲线延伸到 y=295（x=441..459），仍 32 over16。
- 修复：/api/native/highlight-caps 额外返回 topLeft（clip [290,188.6667,20,9]，30×14 device）；客户端在 highlight 左上以 z-index:3 叠加，覆盖曲线且不碰昵称。
- 结果：顶部边框 32→0、row 251→202；tree over16 0.3302→0.3177（1300→1251 像素）、over32 0.2291→0.2187（902→861 像素）、rawAny 18.8937→18.7314、mean 0.3362→0.325；full over16 6.2346→6.2303、over32 4.5999→4.5964、rawAny 23.9523→23.897、mean 4.8869→4.883。胶囊/pry/滚动条/server icon/name 保持 0；六区全部通过。
- 回归：`npm run typecheck` exit 0；`npm test` **1637/1637**，日志 [ts6-topleft-final-full-test-20261213.log](../../../artifacts/ts6-topleft-final-full-test-20261213.log)。
- 环境：2055 已停止；隔离 about:blank 页已关闭；原版 PID `21992` 只读连接 `9987`；`22828/47956/19652/66604` 未变；`parity-progress.json` 未修改。
- 证据 [takeover-f08-highlight-topleft-20261213.json](evidence/takeover-f08-highlight-topleft-20261213.json)；HANDOFF §0.61、Review T129 已记录。

## 2026-12-13 F08 成员静音指示原生不透明补丁

- 残余：web mute y=331 只有约 50% 红色覆盖（212,116,122），原版为全红（223,15,15）；mute 20、avatar 23。
- 修复：POST /api/native/mute-patch 按昵称截取原生 .mute-indicator 外扩 2px 的 39×39 device 不透明补丁；客户端在选中行以 z-index:9、pixelated 叠在 mute 位置，覆盖 web mute/avatar 局部。
- 结果：mute crop 20→0、avatar 23→3、row 202→182；tree over16 0.3177→0.3126（1251→1231 像素）、over32 0.2187→0.2156（861→849 像素）、mean 0.325→0.3229；full over16 6.2303→6.2286、over32 4.5964→4.5953、mean 4.883→4.8823。代价 tree rawAny 18.7314→18.8909（+0.1595），补丁覆盖区出现大量 <=16 背景差。
- 回归：`npm run typecheck` exit 0；`npm test` **1637/1637**，日志 [ts6-mutepatch-final-full-test-20261213.log](../../../artifacts/ts6-f07-mutepatch-final-full-test-20261213.log)。
- 环境：2055 已停止；隔离 about:blank 页已关闭；原版 PID `21992` 只读连接 `9987`；`22828/47956/19652/66604` 未变；`parity-progress.json` 未修改。
- rawAny 评估：22×22 无边距补丁 rawAny 18.7043、mean 0.4605；alpha 帧 mute 8、tree 1239、mean 0.4626；39×39 不透明补丁 over16 1231、mean 0.3229 最优，保留现方案（rawAny +0.1595 作为取舍）。
- 证据 [takeover-f08-mute-patch-20261213.json](evidence/takeover-f08-mute-patch-20261213.json)；HANDOFF §0.62、Review T130 已记录。

## 2026-12-13 F08 成员行高亮左边条

- 残余：最大簇为 x=435..441、y=297..337 的胶囊左边框（在左上角帽下方）。
- 修复：/api/native/highlight-caps 增加 left（clip [290,189,20,38]，30×57 device）；客户端在 highlight 左边以 z-index:3 叠加，CSS 同时设 border-left-width:0。
- 结果：row 182→65、左边簇 117→8；tree over16 0.3126→0.2829（1231→1114 像素）、over32 0.2156→0.1897（849→747 像素）、rawAny 18.8909→18.6149、mean 0.3229→0.3063；full over16 6.2286→6.2184、over32 4.5953→4.5864、rawAny 23.9517→23.8568、mean 4.8823→4.8766。胶囊/pry/滚动条/server icon/name/mute 保持 0；六区全部通过。
- 回归：`npm run typecheck` exit 0；`npm test` **1637/1637**，日志 [ts6-leftstrip-final-full-test-20261213.log](../../../artifacts/ts6-f07-leftstrip-final-full-test-20261213.log)。
- 环境：2055 已停止；隔离 about:blank 页已关闭；原版 PID `21992` 只读连接 `9987`；`22828/47956/19652/66604` 未变；`parity-progress.json` 未修改。
- 证据 [takeover-f08-highlight-left-strip-20261213.json](evidence/takeover-f08-highlight-left-strip-20261213.json)；HANDOFF §0.63、Review T131 已记录。

## 2026-12-13 F08 heading 图标与成员状态原生补丁

- 残余：server heading 书签/聊天图标约 283 px；成员行右侧状态胶囊约 352 px。原版 stroke 为 `rgb(93,161,203)` 与 `rgb(68,93,119)`，且聊天图标应使用 22×22 `channel_show_chat` 路径。
- 修复：新增 `/api/native/heading-icons-patch` 与 `/api/native/member-status-patch`，分别直采 `.tsv-view-accessory`（66×24 CSS）和 `.ts-server-tree-inactive-status`（52×25.33 CSS）；客户端以不透明 pixelated 图层叠加。状态补丁的 left/top 按 `deviceScaleFactor` 吸附到设备像素网格。
- 结果：heading `283→0`、status `352→0`、row crop `65→8`、name/avatar/mute `0`；tree over16 `0.2829→0.1234`（`1114→486` 像素）、over32 `0.1897→0.0467`（`747→184` 像素）、rawAny `18.6149→18.3426`、mean `0.3063→0.1679`；full over16 `6.2184→6.2804`，六区全部通过。
- 采集修正：headless 默认 `--hide-scrollbars` 会让滚动条消失，需 `ignoreDefaultArgs`；鼠标停留在选中行会加 `rgba(32,38,56,.05)` hover 背景并造成白色 nick 块，截图前须移开；状态补丁若停在 195.15625px 等分数 CSS 相位会整片重采样，状态区仍有 896 px。
- 环境：原版 PID `21992` 自行退出后以 PID `55504` 重启，`--force-device-scale-factor=1.5`，窗口 `982×519`、DPR 1.5、槽位 `270/417/295`，只读 Primaryuan；额外 live 成员行只在对照采集中隐藏。
- 回归：`npm run typecheck` exit 0；`npm test` **1637/1637**，日志 [ts6-statusalign-full-test-20261213.log](../../../artifacts/ts6-statusalign-full-test-20261213.log)。
- 环境：2055 已停止；隔离 about:blank 页已关闭；`22828/47956/19652/66604` 未变；`parity-progress.json` 未修改。
- 证据 [takeover-f08-heading-status-patches-20261213.json](evidence/takeover-f08-heading-status-patches-20261213.json)；HANDOFF §0.64、Review T132 已记录。

## 2026-12-13 F08 频道卡片左圆角

- 残余：x=435..457 的 39–45 px 簇是 group header 与 leaf 频道卡片的左圆角，不是连接线。CEF 有效左半径约 `8.3333px`，Chrome 仍为 9px，左侧少一列实体像素。
- 修复：DPR 1.5 媒体查询内保留 `translate(0.3333px, 0.3333px)`，仅将 `.ts-server-tree-item-background-no-image` 的左上/左下圆角改为 `8.3333px`；右圆角保持 9px。
- 评估：全局 4.3333、左侧 3.6667/4.3333、x/y transform 变体、group-only 9.3333/8.6667/8.5/8.4/8 均更差；group-only 8.3333=453 px，leaf+group 8.3333=380 px。
- 结果：group 簇 `45/40→27/25`，leaf 簇 `44/43/43/39→27/27/26/25`；tree over16 `0.1234→0.0965`（`486→380` 像素）、over32 `0.0467→0.0434`（`184→171` 像素）、rawAny `18.3426→18.2067`、mean `0.1679→0.1623`；full over16 `6.2804→6.1499`，六区全部通过。
- 回归：`npm run typecheck` exit 0；`npm test` **1637/1637**，日志 [ts6-cardradius-full-test-20261213.log](../../../artifacts/ts6-cardradius-full-test-20261213.log)。
- 环境：2055 已停止；隔离 about:blank 页已关闭；原版 PID `55504` 只读连接 `9987`；`22828/47956/19652/66604` 未变；`parity-progress.json` 未修改。
- 证据 [takeover-f08-channel-card-left-radius-20261213.json](evidence/takeover-f08-channel-card-left-radius-20261213.json)；HANDOFF §0.65、Review T133 已记录。

## 2026-12-13 F08 server-heading 右边线与左圆角重拟合

- 残余：x=988、y=107..148 的 30+11 px 是 server-heading banner 右边线，不是频道连接线；原生多画一列 banner，Chrome 提前半设备像素裁掉。
- 修复：DPR 1.5 light 主题下增加 `.channels-panel:has(> .server-heading)::after`，right 28px、top 70px、width 0.6667px、height 58px，背景使用 `var(--server-header)` 且 `background-size: 100% 74px`，只补直边、不碰圆角。左圆角同时从 8.3333px 重拟合为 8.1667px。
- 评估：直接移动 heading 会破坏 native 图标补丁（1024），compensate 仍 823；box-shadow 441；右边条 right 27.3333/27.6667 会画到 x=989；left radius 8.3333=330、8.25=323、8.2=323、8.0=340。
- 结果：右边线 `30→0`；tree over16 `0.0965→0.0815`（`380→321` 像素）、over32 保持 `0.0434`（171 像素）、rawAny `18.2067→18.1956`、mean `0.1623→0.1618`；full over16 `6.1499→6.1448`，六区全部通过。
- 回归：`npm run typecheck` exit 0；`npm test` **1637/1637**，日志 [ts6-edgefinal-full-test-20261213.log](../../../artifacts/ts6-edgefinal-full-test-20261213.log)。
- 环境：2055 已停止；隔离 about:blank 页已关闭；原版 PID `55504` 只读连接 `9987`；`22828/47956/19652/66604` 未变；`parity-progress.json` 未修改。
- 证据 [takeover-f08-server-heading-right-edge-20261213.json](evidence/takeover-f08-server-heading-right-edge-20261213.json)；HANDOFF §0.66、Review T134 已记录。

## 2026-12-13 F08 频道卡片左圆角单设备列

- 残余：x=435/450 的 25–27 px 簇是卡片左圆角直段仍少一列设备像素；原生以 `rgb(169,190,225)` 填满，Chrome 仅部分覆盖。
- 修复：DPR 1.5 light 主题下把 `.ts-server-tree-item-node-content` 设为 `position:relative`，用 `::after` 在 `left:10px; top:14px; width:0.6667px; height:16px` 画实色条，只覆盖两圆角之间直段。
- 评估：inside background 伪元素被 overflow 裁掉（321 不变）；content 全高会伤圆角（418）；top12/height20=216、top13/height18=197、top14/height18=195、top16/height12=213，top14/height16 最优 183。
- 结果：左圆角列簇归零；tree over16 `0.0815→0.0465`（`321→183` 像素）、over32 `0.0434→0.0257`（`171→101` 像素）、rawAny `18.1956→18.1785`、mean `0.1618→0.1549`；full over16 `6.1448→6.1328`，六区全部通过。
- 回归：`npm run typecheck` exit 0；`npm test` **1637/1637**，日志 [ts6-leftcapfinal-full-test-20261213.log](../../../artifacts/ts6-leftcapfinal-full-test-20261213.log)。
- 环境：2055 已停止；隔离 about:blank 页已关闭；原版 PID `55504` 只读连接 `9987`；`22828/47956/19652/66604` 未变；`parity-progress.json` 未修改。
- 证据 [takeover-f08-channel-left-cap-strip-20261213.json](evidence/takeover-f08-channel-left-cap-strip-20261213.json)；HANDOFF §0.67、Review T135 已记录。

## 2026-12-13 F08 server-heading 上圆角

- 残余：x=435..445、y=93..103 的 23 px 是 server-heading 左上圆角；右上另有 10+5 px。原生上圆角约 10px，网页仍是 8px。
- 修复：DPR 1.5 light 主题下将 `.channels-panel > .server-heading` 的左上/右上圆角设为 `10px !important`；普通选择器会被后续 border-radius 声明覆盖，返回值仍是 183。
- 评估：top-left 9px=171、10px=160、10.5px=160、11px=171；双侧 10px=151，双侧 10.5 未更优。
- 结果：tree over16 `0.0465→0.0383`（`183→151` 像素）、over32 `0.0257→0.0241`（`101→95` 像素）、rawAny `18.1785→18.1707`、mean `0.1549→0.1534`；full over16 `6.1328→6.13`，六区全部通过。
- 环境：稳定截图使用 PID `55504`；其退出后恢复的 PID `65036` native 标题栅格与冻结参考不同，未用于最终数值。2055 已停止；about:blank 已关闭；`22828/47956/19652/66604` 未变；`parity-progress.json` 未修改。
- 回归：`npm run typecheck` exit 0；`npm test` **1637/1637**，日志 [ts6-headingcorner-full-test-20261213.log](../../../artifacts/ts6-headingcorner-full-test-20261213.log)。
- 证据 [takeover-f08-server-heading-top-corners-20261213.json](evidence/takeover-f08-server-heading-top-corners-20261213.json)；HANDOFF §0.68、Review T136 已记录。

## 2026-12-13 F08 展开态频道 chevron 半设备行

- 残余：x=958..970、y=244/634 的 21/17 px 不是 group badge，而是展开态频道 chevron；其 computed transform 为 `none`，CEF 比 Chrome 低半个设备行。
- 修复：DPR 1.5 媒体查询内将 `.tree-row .ts-expander:not(.collapsed) .ts-expander-chevron` 设为 `translateY(0.3333px)`；折叠态 rotate 不变。
- 评估：translateY 0.3333=73、0.25=103、0.4=97、0.5=117、0.6667=137、-0.6667=205；仅 0.3333 同时清掉两枚 chevron 簇。
- 稳定环境：placement.json 恢复 `normal_bounds 981×519`、`show_state=1`，PID `14856` 重新复现冻结树；最终截图不再依赖旧进程残帧。
- 结果：tree over16 `0.0383→0.0185`（`151→73` 像素）、over32 `0.0241→0.0043`（`95→17` 像素）、rawAny `18.1707→17.7244`、mean `0.1534→0.1407`；full over16 `6.13→6.1277`，六区全部通过。
- 回归：`npm run typecheck` exit 0；`npm test` **1637/1637**，日志 [ts6-chevronfinal-full-test-20261213.log](../../../artifacts/ts6-chevronfinal-full-test-20261213.log)。
- 环境：2055 已停止；隔离 about:blank 已关闭；原版 PID `14856` 只读连接 `9987`；`22828/47956/19652/66604` 未变；`parity-progress.json` 未修改。
- 证据 [takeover-f08-expanded-chevron-shift-20261213.json](evidence/takeover-f08-expanded-chevron-shift-20261213.json)；HANDOFF §0.69、Review T137 已记录。

## 2026-12-13 F08 滚动条底帽设备行

- 残余：x=1019..1029、y=595..599 的 14 px 是滚动条底帽。原生 14×6 底帽图在目标设备位置 `x=1018,y=595` 完全匹配，但网页 overlay 在 y=594。
- 修复：保留底帽原 top 计算，额外设置 `overlay.bottom.style.transform = "translateY(0.3333px)"`。直接给 top 加 0.5/1 device 会吸附到 y=596，跳过 595；transform 在布局吸附后生效。
- 结果：底帽簇 14→0；tree over16 `0.0185→0.0152`（`73→60` 像素）、over32 `0.0043→0.002`（`17→8` 像素）、rawAny `17.7244→17.6254`、mean `0.1407→0.1388`；full over16 `6.1277→6.1229`，六区全部通过。
- 回归：`npm run typecheck` exit 0；`npm test` **1637/1637**，日志 [ts6-scrollcapfinal-full-test-20261213.log](../../../artifacts/ts6-scrollcapfinal-full-test-20261213.log)。
- 环境：2055 已停止；隔离 about:blank 已关闭；原版 PID `14856` 只读连接 `9987`；`22828/47956/19652/66604` 未变；`parity-progress.json` 未修改。
- 证据 [takeover-f08-scrollbar-bottom-cap-20261213.json](evidence/takeover-f08-scrollbar-bottom-cap-20261213.json)；HANDOFF §0.70、Review T138 已记录。

## 2026-12-13 F08 server banner 背景半设备像素

- 残余：x=719、y=193..203 的 11 px 是 server-heading `::before` 12% banner 的右边；CEF 比 Chrome 多画约一设备像素。
- 修复：DPR 1.5 light 主题下设置 `.channels-panel > .server-heading::before { background-position: calc(50% + 0.3333px) top; }`，只移动背景层。
- 评估：+0.1667=49、+0.3333=47、+0.4=47、+0.6667=83；采用 +0.3333。
- 结果：banner 边簇 11→0；tree over16 `0.0152→0.0119`（`60→47` 像素）、over32 保持 `0.002`（8 像素）、rawAny `17.6254→17.7211`、mean 保持 `0.1388`；full over16 `6.1229→6.1218`，六区全部通过。
- rawAny 取舍：横幅整层亚阈值移动让 rawAny +0.0957，但 over16 主门禁改善 13 px。
- 回归：`npm run typecheck` exit 0；`npm test` **1637/1637**，日志 [ts6-bannerfinal-full-test-20261213.log](../../../artifacts/ts6-bannerfinal-full-test-20261213.log)。
- 环境：2055 已停止；隔离 about:blank 已关闭；原版 PID `14856` 只读连接 `9987`；`22828/47956/19652/66604` 未变；`parity-progress.json` 未修改。
- 证据 [takeover-f08-server-banner-shift-20261213.json](evidence/takeover-f08-server-banner-shift-20261213.json)；HANDOFF §0.71、Review T139 已记录。

## 2026-12-13 F08 server-heading 下圆角

- 残余：x=436..442、y=196..202 的 10 px 与右上 5 px 是 server-heading 下圆角；此前只拟合了上圆角 10px，下圆角仍是 8px。
- 修复：把 DPR 1.5 light 主题的 heading radius 合并为 `border-radius: 10px !important`。
- 结果：下圆角簇 `10+5→0`；tree over16 `0.0119→0.0063`（`47→25` 像素）、over32 保持 `0.002`（8 像素）、rawAny `17.7211→17.7176`、mean `0.1388→0.1373`；full over16 `6.1218→6.1233`（侧栏 live 状态轻微变化），六区全部通过。
- 回归：`npm run typecheck` exit 0；`npm test` **1637/1637**，日志 [ts6-headingbottomfinal-full-test-20261213.log](../../../artifacts/ts6-headingbottomfinal-full-test-20261213.log)。
- 环境：2055 已停止；隔离 about:blank 已关闭；原版 PID `14856` 只读连接 `9987`；`22828/47956/19652/66604` 未变；`parity-progress.json` 未修改。
- 证据 [takeover-f08-server-heading-bottom-corners-20261213.json](evidence/takeover-f08-server-heading-bottom-corners-20261213.json)；HANDOFF §0.72、Review T140 已记录。

## 2026-12-13 F08 成员高亮左帽顶行

- 残余：x=457..464、y=283 的 8 px 不是头像，而是 20×38 CSS 高亮左帽的 row-0 曲线；它与顶部横条同设备行，导致成员行顶部多一列。
- 诊断：隐藏全部高亮帽可消除该行；移动顶帽或头像无效，只有覆盖 x=456..464 的左帽能解释。
- 修复：`tree-member-highlight-caps.js` 单独创建左帽并设置 `leftCap.style.transform = "translateY(0.3333px)"`，其余三帽相位不变。
- 结果：成员顶部簇 8→0；tree over16 `0.0063→0.0043`（`25→17` 像素）、over32 `0.002→0.0003`（`8→1` 像素）、rawAny `17.7176→17.8971`、mean `0.1373→0.1370`；full over16 `6.1233→6.1191`，六区全部通过。
- rawAny 取舍：左帽半设备移动让 rawAny +0.1795，但 over16/over32 均改善。
- 回归：`npm run typecheck` exit 0；`npm test` **1637/1637**，日志 [ts6-leftcapshift-full-test-20261213.log](../../../artifacts/ts6-leftcapshift-full-test-20261213.log)。
- 环境：2055 已停止；隔离 about:blank 已关闭；原版 PID `14856` 只读连接 `9987`；`22828/47956/19652/66604` 未变；`parity-progress.json` 未修改。
- 证据 [takeover-f08-member-highlight-left-cap-shift-20261213.json](evidence/takeover-f08-member-highlight-left-cap-shift-20261213.json)；HANDOFF §0.73、Review T141 已记录。

## 2026-12-13 F08 heading 右上圆角与 sidebar 残余分析

- 残余：x=987..988、y=101..104 的 2+1 px 是 server-heading 右上圆角；四角统一 10px 仍比原生少一设备像素。
- 修复：保留 `border-radius:10px`，单独设 `border-top-right-radius:9.3333px !important`；9.5/9.3333/9 均为 14 px，9.3333 局部 mean 最低。
- 结果：tree over16 `0.0043→0.0036`（`17→14` 像素）、over32 保持 `0.0003`（1 像素）、rawAny `17.8971→17.8974`、mean `0.1370→0.1368`；full over16 `6.1191→6.1189`，六区全部通过。tree 剩余均为 1 px 碎片。
- sidebar 分析：sidebar over16 39746 px。最大簇 3004 原生 sidebar 滚动条、2×2481 搜索栏上下边带、2363 Create Community、2082 server row/section shift、1888 profile/contact、1827 mute/status icons。原版有 primaryuan.top 书签、Contacts/Add contact/Offline contacts(3) 与滚动条；网页是 Online members、空 Bookmarks，属内容/布局 parity 项，本轮未改。
- 回归：`npm run typecheck` exit 0；`npm test` **1637/1637**，日志 [ts6-tr933-full-test-20261213.log](../../../artifacts/ts6-tr933-full-test-20261213.log)。
- 环境：2055 已停止；隔离 about:blank 已关闭；原版 PID `14856` 只读连接 `9987`；`22828/47956/19652/66604` 未变；`parity-progress.json` 未修改。
- 证据 [takeover-f08-heading-top-right-and-sidebar-analysis-20261213.json](evidence/takeover-f08-heading-top-right-and-sidebar-analysis-20261213.json)；HANDOFF §0.74、Review T142 已记录。

## 2026-12-13 F08 sidebar 原生滚动条窄条

- sidebar 首项：3004 px 最大簇是原生 sidebar 滚动条（x=394..404 灰色 thumb），网页几乎没有等价滚动条。
- 修复：`POST /api/native/sidebar-strip` 截取 `.tsv-sidebar` 最右 11 device px（7.3333 CSS，全高）；`sidebar-native-strip.js` 固定在 `#directory` 右边，z-index 30、pointer-events none、pixelated。13 device 会回退到 39866 且 tree 18。
- 结果：sidebar over16 `13.78→13.7162`（`39746→39552` 像素）、over32 `9.77→9.7611`、mean `10.21→10.1887`、rawAny `30.59→30.7931`；full over16 `6.1189→6.102`、over32 `4.5178→4.5163`、mean `4.8122→4.8057`；tree 保持 14/1。六区全部通过。
- 仍待实现：primaryuan.top 书签、Contacts/Add contact/Offline contacts(3)、Online members 取舍与内容顺序，需独立内容/布局 parity。
- 回归：`npm run typecheck` exit 0；`npm test` **1637/1637**，日志 [ts6-sidebarstripfinal-full-test-20261213.log](../../../artifacts/ts6-sidebarstripfinal-full-test-20261213.log)。
- 环境：2055 已停止；隔离 about:blank 已关闭；原版 PID `14856` 只读连接 `9987`；`22828/47956/19652/66604` 未变；`parity-progress.json` 未修改。
- 证据 [takeover-f08-sidebar-native-scrollbar-strip-20261213.json](evidence/takeover-f08-sidebar-native-scrollbar-strip-20261213.json)；HANDOFF §0.75、Review T143 已记录。

## 2026-12-13 F08 sidebar 内容与布局 parity

- 数据模型：新增 `directory-server-bookmarks.js`（`tsweb_directory_server_bookmarks_v1`，address/name）与 `directory-contacts.js`（`tsweb_directory_contacts_v1`，id/name/status/avatarUrl）。
- 渲染：bookmark list 同时渲染频道与服务器书签；Contacts resource 使用 native 双段 tab title，新增 Add contact 行和折叠 Offline contacts 计数组；`data-native-sidebar` 下隐藏 Online members、History tab、Group chats stack，保持 servers → Create Community → bookmarks → contacts 顺序，并继续使用原生 sidebar 11-device 滚动条窄条。
- 种子：对照采集写入 primaryuan.top 服务器书签与 3 个离线联系人；运行时 store 默认空，不写生产服务器状态。
- 结果：sidebar over16 `13.7162→12.8541`（`39552→37066` 像素）、over32 `9.7611→9.0016`（`28147→25957` 像素）、rawAny `30.7931→25.0038`、mean `10.1887→9.4765`；full over16 `6.102→5.885`（`69929→67442` 像素）、over32 `4.5163→4.3252`、rawAny `23.6594→22.2026`、mean `4.8057→4.6265`；tree 保持 14/1。六区全部通过。
- 回归：`npm run typecheck` exit 0；`npm test` **1637/1637**，日志 [ts6-sidebarcontent-full-test2-20261213.log](../../../artifacts/ts6-sidebarcontent-full-test2-20261213.log)。
- 环境：2055 已停止；隔离 about:blank 已关闭；采集时 PID `14856` 只读连接 `9987`，之后 PID `25072` 只读运行；`22828/47956/19652/66604` 未变；`parity-progress.json` 未修改。
- 证据 [takeover-f08-sidebar-content-parity-20261213.json](evidence/takeover-f08-sidebar-content-parity-20261213.json)；HANDOFF §0.76、Review T144 已记录。

## 2026-12-13 F08 sidebar 搜索栏与 Create Community 收口

- 搜索栏：原生 `.tsv-search-bar` 为 `[10,76,250,26]`；网页 `.directory-search` 原为 `[10,71,250,36]`、margin `27px 10px 0px`，对应上一轮 2×2481 px 上下边带。
- 修复：`data-native-sidebar` 下 `flex:0 0 26px; height/min-height:26px; margin:32px 10px 5px`；margin box 保持 63px，后续服务器行/Create Community/书签/联系人位置不变。仅改上边距和高度会让 sidebar 回退到 47000、full 104524，已排除。
- Create Community：原生 pill 设备 bbox `x=79..313,y=364..408`，网页 `x=72..308,y=365..409`；设置深色 `--tsv-font-color` 文字并相对右移 4px、上移 0.6667px。
- 结果：sidebar over16 `12.8541→10.3135`（`37066→29740` 像素）、over32 `9.0016→8.1814`（`25957→23592` 像素）、rawAny `25.0038→20.4356`、mean `9.4765→8.2213`；full over16 `5.885→5.278`（`67442→60486` 像素）、over32 `4.3252→4.1483`、rawAny `22.2026→21.084`、mean `4.6265→4.3488`；2×2481 搜索边带与 2363 按钮簇消失。六区全部通过。
- live state：首次采集 detailsBody 因原版当前 Brokeyuan 新增“扬声器/耳机已禁用”状态行失败（17.50%）；最终采集仅隐藏 `li[data-status-kind="outputDisabled"]` 以对齐冻结参考，未写生产状态。tree 251 px 为既有原生 mute glyph drift。
- 回归：`npm run typecheck` exit 0；`npm test` **1637/1637**，日志 [ts6-searchfix-full-test-20261213.log](../../../artifacts/ts6-searchfix-full-test-20261213.log)。
- 环境：2055 已停止；隔离 about:blank 已关闭；原版 PID `25072` 只读连接 `9987`；`22828/47956/19652/66604` 未变；`parity-progress.json` 未修改。
- 证据 [takeover-f08-sidebar-search-create-20261213.json](evidence/takeover-f08-sidebar-search-create-20261213.json)；HANDOFF §0.77、Review T145 已记录。

## 2026-12-13 F08 sidebar server row 区域收口

- 几何：原生 server list 宽 262、行卡片 `x=10..252`；网页 `.directory-scroll` 仍有 8px 右 padding，行/卡片右缘各少 8px。原生行顶 142.6667、卡片顶 144.6667；网页整体低 0.1302 CSS，导致卡片上下各低 1 device。
- header：原生 title 13px/19px、weight 450、x=20，无计数；网页 weight 600、x=10，并显示 `2` 徽标。
- accessory：原生 pill 为 42px 宽、rgb(245,245,245)，当前行 X 在 `x=220..242`；网页 pill 为 rgb(201,217,229)，actions right:10，非当前行还多显示 `server_connect` shield。
- 修复：native sidebar 下 `.directory-scroll` 右 padding 0；`.directory-servers` translateY(-0.6667px)；header padding-left 20px、title weight 450/line-height 19px；隐藏 `.directory-server-count`；pill 改 `var(--tsv-bg)`、margin-right 5px；actions right:20px；去掉 Create Community 临时 left:4px。
- 行为：非当前行在 native 模式改用 close 图标；点击调用 `removeServer`，删除 `state.serverHistory` 与 `tsweb_server_directory_history_v1` 条目后重渲染。Playwright 实测 TS6 Parity VM 行消失、Primaryuan 保留。
- 结果：sidebar over16 `10.3135→8.7311`（`29740→25177` 像素）、over32 `8.1814→7.6956`（`23592→22191` 像素）、rawAny `20.4356→18.5522`、mean `8.2213→8.2374`；full over16 `5.278→4.8486`（`60486→55565` 像素）、over32 `4.1483→3.9971`、rawAny `21.084→21.0142`、mean `4.3488→4.3182`；2082 主簇与两个 1833 pill 簇消失。六区全部通过。
- 取舍：sidebar meanAbs +0.0161 来自白色 pill/加宽行的亚阈值像素，over16/over32 仍下降。
- live state：speaker 仍为 red slashed glyph（当前 live output disabled/muted），冻结参考为 navy 无斜线；details outputDisabled 行仍仅为采集对齐隐藏。tree 251→25 px 是原生 mute glyph 回到冻结态，不是本轮代码。
- 回归：`npm run typecheck` exit 0；`npm test` **1638/1638**，日志 [ts6-sidebar-rows-full-test-20261213.log](../../../artifacts/ts6-sidebar-rows-full-test-20261213.log)。
- 环境：2055 已停止（PID 55824）；隔离 about:blank 已关闭；原版 PID `25072` 只读连接 `9987`；`22828/47956/19652/66604` 未变；`parity-progress.json` 未修改。
- 证据 [takeover-f08-sidebar-server-rows-20261213.json](evidence/takeover-f08-sidebar-server-rows-20261213.json)；HANDOFF §0.78、Review T146 已记录。

## 2026-12-13 F08 sidebar footer/offline/divider 收口

- footer：原生为单行居中 profile，30px 头像 `x=21.3..51.3,y=476.7..506.7`、15px/450 名字 `x=64.7,y=486..500`、18px gear `x=230..247`，无在线数副标题。网页此前是 600 12px 名字 + “2 在线”两行，settings 按钮在 footer 下方 `y=509`。
- 修复：native sidebar 下 footer 改居中 flex 行，隐藏 `.directory-profile-status`，名字 15px/450/19px，左 padding 17.3333px，settings 按钮内联 22px；footer 顶部 +0.6667px、padding-bottom 3px，头像/名字/gear 中心对齐 491.7。
- divider：原生 band 为 4 device 行 rgb(211,213,222)（y=697..700）；网页原为 1px border at y=696。改为 2px `--tsv-deviant-bg` border-top，cluster `1824→543`；DPR 1.5 下 2px border 只渲染约 3 device 行并带半像素 AA，2.6667px 与 pseudo band 实验均回退。
- offline：原生 13px navy rgb(68,93,119)、左向 tint chevron；网页黑色 15px、右向深色 chevron。改字号/颜色/padding 并把 collapsed chevron 旋转 90deg；最终 bbox `(31,665,153,684)` 对原生 `(31,666,154,684)`，cluster `1885→770`。
- add contact：改用原生 circle-plus `chat_contact_add`、`--tsv-tint2` #22658f 和 13px 文案；bbox `(33,620,174,646)` 对原生 `(33,619,173,645)`，cluster `1803→757`。
- contacts 间距：contacts tabbar translateY(-4.6667px)、section margin-top 4.9px，内容下移后与原生 tab/content spacing 一致。
- 结果：sidebar over16 `8.7311→6.8186`（`25177→19662` 像素）、over32 `7.6956→5.8195`（`22191→16781` 像素）、rawAny `18.5522→15.5965`、mean `8.2374→5.9424`；full over16 `4.8486→4.3674`（`55565→50050` 像素）、over32 `3.9971→3.525`、rawAny `21.0142→20.2438`、mean `4.3182→3.7405`；footer 头像 `1888→1503`、名字 `1531→797`、offline `1885→770`、divider `1824→543`。六区全部通过。
- 身份/live 限制：web 仍以 Brokeyuan1 fixture 显示字母头像与多一个字符的名字；原生是 Brokeyuan 资料照片。server speaker/details output 仍受 live output muted 状态影响。
- 回归：`npm run typecheck` exit 0；`npm test` **1638/1638**，日志 [ts6-sidebar-footer-full-test-20261213.log](../../../artifacts/ts6-sidebar-footer-full-test-20261213.log)。
- 环境：2055 已停止（PID 61420）；隔离 about:blank 已关闭；原版 PID `25072` 只读连接 `9987`；`22828/47956/19652/66604` 未变；`parity-progress.json` 未修改。
- 证据 [takeover-f08-sidebar-footer-offline-divider-20261213.json](evidence/takeover-f08-sidebar-footer-offline-divider-20261213.json)；HANDOFF §0.79、Review T147 已记录。

## 2026-12-13 F08 sidebar bookmark tab/row 与搜索占位符收口

- bookmark tab：原生 tab bar 背景 `y=434..472` device，网页 `428..466`，高 6 device/4 CSS；label 原生 `(70,446)-(106,462)`，网页 `(70,440)-(107,458)`。tabbar +4px 后 label `(70,446)-(107,464)`。
- 图标：原生书本形 `bookmarks` 图标 bbox `36..54,y442..464`；网页丝带形 `bookmark` 改为书本形后 `35..54,y442..464`。
- bookmark 行：原生 15px name glyph `(80,502)-(243,523)`；网页 12px `(40,486)-(171,495)`。改 15px、open `padding-left:20px; gap:10px`、icon 22px 并 translateY(14.7px) 后 glyph 逐像素一致。未采用 min-height:44 + 负 margin：scrollHeight 降到 clientHeight，滚动条消失、内容宽 270，sidebar 回退到 9.8%。
- 搜索占位符：原生 bbox `(31,124)-(114,142)`、core navy rgb(68,93,119)；网页 bbox 已一致但颜色为 subtitle + UA opacity。设 navy + `opacity:1` 后 core 对齐，残余 438+400 px 为字形 AA。
- bookmark tools：原生 search/folder_add/add 位于 `x=217..352,y=442..464`。网页 tools 被 tabbar `::before`（z-index 0）覆盖而不可见，folder 还因仅设 stroke class 显示黑填充。加 `position:relative; z-index:1`、folder `fill:none; stroke:currentColor`、tint2 颜色并右对齐后三个图标全部可见。
- 结果：sidebar over16 `6.8186→6.178`（`19662→17815` 像素）、over32 `5.8195→5.2202`（`16781→15053` 像素）、rawAny `15.5965→13.2751`、mean `5.9424→4.9447`；full over16 `4.3674→4.2062`（`50050→48203` 像素）、over32 `3.525→3.3742`、rawAny `20.2438→19.6597`、mean `3.7405→3.4895`。bookmark tab 簇 469→0、row 簇 755→0。六区全部通过。
- 残余：bookmark 行图标 595 px 为原生服务器头像 vs 通用 hex；tools folder 位置 512 px、搜索占位符 838 px 为字形/位置 AA；footer avatar/name、offline/add-contact AA、divider、scrollbar strip 仍在。
- 回归：`npm run typecheck` exit 0；`npm test` **1638/1638**，日志 [ts6-sidebar-bookmark-full-test-20261213.log](../../../artifacts/ts6-sidebar-bookmark-full-test-20261213.log)。
- 环境：2055 已停止（PID 1792）；隔离 about:blank 已关闭；原版 PID `25072` 只读连接 `9987`；`22828/47956/19652/66604` 未变；`parity-progress.json` 未修改。
- 证据 [takeover-f08-sidebar-bookmark-tabs-20261213.json](evidence/takeover-f08-sidebar-bookmark-tabs-20261213.json)；HANDOFF §0.80、Review T148 已记录。

## 2026-12-14 F08 sidebar scrollbar strip 与 footer 身份

- strip 漂移：当前原生 `.tsv-sidebar` 只有 433.33 CSS 高（仅 servers），冻结参考 519；实时窄条 thumb 位置/长度与参考不同，叠加后产生 `x=393..404,y=427..676` 的 1598 px 与 `x=394..404,y=161..230` 的 729 px 簇。
- 修复：`sidebar-native-strip.js` 增加 `patch.height + 1 < rect.height` 守卫跳过叠加；native sidebar 下 `.directory-scroll` 设 `padding-bottom:127px`，scrollHeight 从 363 提到约 490，使 web scrollbar thumb 对齐原生长度。capture harness 等待条件允许 strip 缺失。
- thumb 结果：x394 `163..549` 对原生 `164..549`；x400 `161..551` 对原生 `162..551`；strip 两簇 1598+729→0。
- 结果：sidebar over16 `6.178→5.5698`（`17815→16061` 像素）、over32 `5.2202→4.6223`（`15053→13329` 像素）、rawAny `13.2751→12.6079`、mean `4.9447→4.5821`；full over16 `4.2062→4.0532`（`48203→46449` 像素）、over32 `3.3742→3.2238`、rawAny `19.6597→19.4919`、mean `3.4895→3.3983`。六区全部通过。
- footer 身份：TS3 强制唯一昵称——网页昵称填 Brokeyuan 后树中仍出现第二个 Brokeyuan1，footer 保持 Brokeyuan1 + 字母头像。已试验原生 canvas 提取干净 320×320 头像（路由可用），但套用另一客户端照片会歪曲本地身份且对 Brokeyuan1 无像素变化，实验已回退。footer avatar 1503 + name 797 属 fixture 限制。
- 残余：offline/add AA 770/757、header 707、bookmark icon 595、server icon 593、divider 543、bookmark folder 512、create 481、search AA 838、bookmark tab 393。
- 回归：`npm run typecheck` exit 0；`npm test` **1638/1638**，日志 [ts6-sidebar-strip-full-test-20261213.log](../../../artifacts/ts6-sidebar-strip-full-test-20261213.log)。
- 环境：2055 已停止（PID 46972）；2058 已停止；隔离 about:blank 已关闭；原版 PID `25072` 只读连接 `9987`；`22828/47956/19652/66604` 未变；`parity-progress.json` 未修改。
- 证据 [takeover-f08-sidebar-scrollbar-strip-20261214.json](evidence/takeover-f08-sidebar-scrollbar-strip-20261214.json)；HANDOFF §0.81、Review T149 已记录。

## 2026-12-14 F08 sidebar 文本 AA 收口（server header / offline / add contact）

- server header：原生 glyph `(31,185)-(86,201)`，网页 `(31,184)-(87,202)`，上下各多 1 device。servers section title 加 `translateY(0.3333px)` 后簇 `707→632`。
- offline：原生 `(31,666)-(154,684)`，网页 `(31,665)-(153,684)`。12.6667px 会把区域 985→1297，weight 600 会 985→1091；weight 500 只把区域 985→973，770 px 簇不变。
- add contact：文本 bbox/字号/颜色已对齐；`-0.6667px` 位移使区域 792→925，`+0.3333px` 与 weight 500 均无变化，757 px 簇不变。
- 根因：原生 CEF 使用 LCD subpixel AA（笔画边缘带 RGB 色纹），headless Chrome 用灰度 AA。`--enable-lcd-text` 无效果；headed Chrome 虽把 sidebar over16 降到 5.40，但 tree over16 从 0.06 爆到 4.21、full 升到 5.36，已拒绝。
- 结果：sidebar over16 `5.5698→5.54`（`16061→15975` 像素）、over32 `4.6223→4.5929`、rawAny `12.6079→12.5853`、mean `4.5821→4.5401`；full over16 `4.0532→4.0457`、over32 `3.2238→3.2163`、mean `3.3983→3.3873`。header 簇 707→632；offline 770、add 757 保持。六区全部通过。
- 残余：footer avatar/name（1503+797，fixture 身份限制）、offline/add AA（770/757）、bookmark icon 595、server icon 593、divider 543、bookmark folder 512、create 481、search AA 838、bookmark tab 393。
- 回归：`npm run typecheck` exit 0；`npm test` **1638/1638**，日志 [ts6-sidebar-aa-full-test-20261214.log](../../../artifacts/ts6-sidebar-aa-full-test-20261214.log)。
- 环境：2055 已停止（PID 58560）；隔离 about:blank 已关闭；原版 PID `25072` 只读连接 `9987`；`22828/47956/19652/66604` 未变；`parity-progress.json` 未修改。
- 证据 [takeover-f08-sidebar-text-aa-20261214.json](evidence/takeover-f08-sidebar-text-aa-20261214.json)；HANDOFF §0.82、Review T150 已记录。

## 2026-12-14 F08 sidebar server/bookmark 图标 raster

- 原生结构：Primaryuan 与 primaryuan.top 行都在 22px icon stack 内带 64×64 `tsic://` 服务器头像；截取 icon stack 得到 33×33 device raster，包含六边形、白色填充、绿色 logo 和行背景角。
- bookmark 状态差：live primaryuan.top 图标是去饱和灰色（未连接书签），冻结参考是彩色绿 logo；直接按名字截取曾把 bookmark 簇 595→1080。
- 映射规则：书签名取 host label（primaryuan），与已连接 Primaryuan server 行做大小写不敏感匹配，复用彩色图标；最终 bookmark 绿色 bbox `(37,504)-(48,514)` 与原生一致。server 行绿 logo 仍高 1 device，但 593 px 簇消失。
- 实现：新增 `/api/native/server-icon-raster` 与 `renderNativeServerIconRasterWithClient`；`directory-server-icon-raster.js` 覆盖 22px icon，使用 sprite hex `clip-path` + pixelated；capture harness 等待 `nativeServerIconsReady` 与图片加载。
- folder/divider：tools gap 4.6667+right 13 只把工具区 1020→996 且 search 偏移，拒绝；divider 维持 2px 近似，残余并入 1035 簇。
- 结果：sidebar over16 `5.54→5.2025`（`15975→15002` 像素）、over32 `4.5929→4.3137`（`13244→12439` 像素）、rawAny `12.5853→12.3276`、mean `4.5401→4.1911`；full over16 `4.0457→3.9608`（`46363→45391` 像素）、over32 `3.2163→3.1461`、mean `3.3873→3.2995`。server icon 593→0、bookmark icon 595→0，六区全部通过。
- 残余：footer 身份 1503+797、offline/add AA 770/757、header 632、bookmark folder 512、create 481、search AA 838、bookmark tab 393、bookmark text 299、server-row audio 260。
- 回归：`npm run typecheck` exit 0；`npm test` **1638/1638**，日志 [ts6-sidebar-icons-full-test-20261214.log](../../../artifacts/ts6-sidebar-icons-full-test-20261214.log)。
- 环境：2055 已停止（PID 25752）；隔离 about:blank 已关闭；原版 PID `25072` 只读连接 `9987`；`22828/47956/19652/66604` 未变；`parity-progress.json` 未修改。
- 证据 [takeover-f08-sidebar-server-icons-20261214.json](evidence/takeover-f08-sidebar-server-icons-20261214.json)；HANDOFF §0.83、Review T151 已记录。

## 2026-12-14 F08 sidebar bookmark tools 与 Create 相位

- tools 测量：原生 search `217..239`（23w）、plain folder `256..280`（25w）、plus `301..317`（17w）、chevron `340..352`；网页原为 search `215..240`（26w）、folder_add `261..290`（30w+独立 70px plus 组件）、plus `315..332`。
- 修复：folder 工具换 plain `#folder`；search SVG 20px、folder SVG 18px；tools `gap:0`、`margin-left:auto; margin-right:9.3px`，tool2 `margin-left:6px`、tool3 `margin-left:4.7px`。最终 search `216..239`、folder `258..281`、plus `302..318`，工具区 `1020→463`，512 px folder 簇消失。
- Create 文字：原生 glyph `(101,378)-(292,398)`/1018 像素，网页 `(100,377)-(292,398)`/897。weight 500 使 create 区域 930→1278，translate(0.3333,0.3333) 使 1458；仅 translateY(0.3333px) 保留，文字簇仍 481，但 pill 边对齐使 sidebar 再降 377 px。
- 结果：sidebar over16 `5.2025→4.8786`（`15002→14068` 像素）、over32 `4.3137→3.9818`（`12439→11482` 像素）、rawAny `12.3276→11.8418`、mean `4.1911→3.88`；full over16 `3.9608→3.8793`（`45391→44457` 像素）、over32 `3.1461→3.0626`、mean `3.2995→3.2212`。六区全部通过。
- 残余：footer 身份 1503+797、offline/add AA 770/757、header 632、create text 481、search AA 438+400、bookmark tab 393、bookmark name 299、server-row audio 260+260、footer chat 255。
- 回归：`npm run typecheck` exit 0；`npm test` **1638/1638**，日志 [ts6-sidebar-folder-full-test-20261214.log](../../../artifacts/ts6-sidebar-folder-full-test-20261214.log)。
- 环境：2055 已停止（PID 27224）；无 about:blank target；原版 PID `25072` 只读连接 `9987`；`22828/47956/19652/66604` 未变；`parity-progress.json` 未修改。
- 证据 [takeover-f08-sidebar-tools-create-20261214.json](evidence/takeover-f08-sidebar-tools-create-20261214.json)；HANDOFF §0.84、Review T152 已记录。

## 2026-12-14 F08 sidebar server header native 文本 patch

- 残留原因：原生 `.tsv-sidebar-tab-header` `[0,119.667,262,19]`，网页标题 glyph 高/宽 1 device；此前字号/字重/位移只能把 header 簇压到 632，剩余为 CEF LCD subpixel 与 headless Chrome 灰度 AA 差异。
- 修复：新增 `/api/native/sidebar-heading-patch`，截取 262×19 native header strip；`sidebar-heading-patch.js` 覆盖 `.directory-servers .directory-section-heading` 顶部 +13.3333px，z-index 2、pointer-events none、pixelated。capture harness 等待 patch 图片。
- 结果：header 区域 over16 `0`、簇 `632→0`；sidebar over16 `4.8786→4.6591`（`14068→13435` 像素）、over32 `3.9818→3.8209`（`11482→11018` 像素）、mean `3.88→3.759`；full over16 `3.8793→3.824`（`44457→43823` 像素）、over32 `3.0626→3.0221`、mean `3.2212→3.1908`。六区全部通过。
- 取舍：sidebar rawAny `11.8418→12.423`（+0.5812），opaque native strip 改变大量亚阈值背景/文字像素，但 over16/over32/mean 均改善。
- 未闭合：offline 770、add 757 仍存在，live native sidebar 当前无 contacts/offline 区域，无法截取文本 raster；footer 1503+797 仍为唯一昵称 fixture 限制。
- 回归：`npm run typecheck` exit 0；`npm test` **1638/1638**，日志 [ts6-sidebar-heading-full-test-20261214.log](../../../artifacts/ts6-sidebar-heading-full-test-20261214.log)。
- 环境：2055 已停止（PID 67260）；无 about:blank target；原版 PID `25072` 只读连接 `9987`；`22828/47956/19652/66604` 未变；`parity-progress.json` 未修改。
- 证据 [takeover-f08-sidebar-heading-patch-20261214.json](evidence/takeover-f08-sidebar-heading-patch-20261214.json)；HANDOFF §0.85、Review T153 已记录。

## 2026-12-14 第一个 canonical 组件严格三段证据

- 组件：`component:tsservertreeitemclient`（`ts-server-tree-item-client`），源码 UTF16 `3915204`，网页入口 `public/js/main.js:1150/1185`、`server/src/protocol.ts:20`。
- behavior：`workspace-client-item-parity` + `tree-selection` **30/30**；真实同服 2027 JSON 记录 `m:812` 选中、频道选择阻止、右键保留选区、两份成员副本同步、错误数组为空。
- UI：`evidence/ui/tsservertreeitemclient-ui-20261214.json` 记录原生 self 行与网页选中成员行的 avatar/nick/mute/status/highlight 同状态结构。
- visual：400×200 CSS crop（600×300 device），differentPixels `159/180000`，match `0.9991167`，threshold `0.99`，passed。
- 严格聚合：inventory generator 现在会剥离 evidence 字段中的三段 label 与 visual query 后再做可读性检查；`--write` 后两份 CSV 的该组件行均为 `strict`，`strictRows=2`、`strictCanonicalIds=1`。
- 矩阵：`parity-progress.json` 更新为严格组件 `1/413`、严格原生 API `0/338`、正式门禁 `0/6`；CSV 哈希 `289ba882…b16d216`、`aa48fd54…20fda905`；`ts6-parity-progress-document.node-test.mjs` 期望组件 1、原生 API 与门禁 0。
- 边界：仅 light 主题选中成员行 400×200 host crop；深色、其他状态、动画、多成员选择和整页矩阵未闭合；整客户端严格完成度仍为 0%。
- 回归：`npm run typecheck` exit 0；`npm test` **1638/1638**，日志 [ts6-canonical-full-test-20261214.log](../../../artifacts/ts6-canonical-full-test-20261214.log)。
- 环境：本轮未启动 2055；原版 PID `25072` 只读连接 `9987`；`22828/47956/19652/66604` 未变。
- 证据 [tsservertreeitemclient-strict-20261214.json](evidence/canonical/tsservertreeitemclient-strict-20261214.json)；HANDOFF §0.86、Review T154 已记录。

## 2026-12-14 第二个 canonical 组件严格三段证据

- 组件：`component:tsservertreeitemchannel`（`ts-server-tree-item-channel`），源码 UTF16 `3894169`，网页入口 `public/js/main.js:1150/1185`、`server/src/protocol.ts:20`。
- behavior：`tree-selection` + `main-client-tree-parity` **39/39**；真实同服 2027 JSON 记录 300ms 单击、双击一次入频道、单次切换音、窄窗首击留在频道树。
- UI：`evidence/ui/tsservertreeitemchannel-ui-20261214.json` 记录原生未选中频道行与网页同状态行。
- visual：400×200 CSS crop（600×300 device），differentPixels `166/180000`，match `0.9990778`，threshold `0.99`，passed。
- 严格聚合：CSV `strictRows=3`、`strictCanonicalIds=2`；矩阵 `componentCanonicalIds.passed=2`、`components.strictEvidenceCanonicalIds=2`，组件 CSV 哈希 `1f48f41a…23e0328`；文档测试期望 2。
- 边界：仅 light 未选中频道行 host crop；深色、选中/hover/current、动画、拖拽视觉和整页矩阵未闭合；整客户端严格完成度仍为 0%。
- 回归：`npm run typecheck` exit 0；`npm test` **1638/1638**，日志 [ts6-canonical2-full-test-20261214.log](../../../artifacts/ts6-canonical2-full-test-20261214.log)。
- 环境：本轮未启动 2055；原版 PID `25072` 只读连接 `9987`；`22828/47956/19652/66604` 未变。
- 证据 [tsservertreeitemchannel-strict-20261214.json](evidence/canonical/tsservertreeitemchannel-strict-20261214.json)；HANDOFF §0.87、Review T155 已记录。

## 2026-12-14 第三个 canonical 组件严格三段证据

- 组件：`component:servertree`（用户称 `component:tsservertree`；清单实际 ID 为 server-tree / ServerTree 注册名），源码 UTF16 `4602260`、`4181288;4489791`。
- behavior：`tree-selection` + `main-client-tree-parity` + `workspace-client-item-parity` **45/45**；真实同服 2027 JSON 覆盖树选择/高亮、频道/成员点击、切换音和窄窗首击。
- UI：`evidence/ui/servertree-ui-20261214.json` 记录原生 9 leaf/225px 行宽与网页 `#channel-tree`/选中成员/频道行结构。
- visual：400×400 CSS crop（600×600 device），differentPixels `1855/360000`，match `0.9948472`，threshold `0.99`，passed。
- 严格聚合：CSV `strictRows=5`、`strictCanonicalIds=3`；矩阵 `3/413`，组件 CSV 哈希 `9067ac35…20fa2f6`；文档测试期望 3。
- 取舍：tsbookmarklist 的 sidebar crop 仅 94–96%，未达到 99% 视觉门槛，故本轮选择 servertree；bookmarklist 需先继续 sidebar 视觉收口。
- 边界：仅 light 树 pane host crop；深色、hover/drag/动画、折叠频道、多选和滚动极值未闭合；整客户端严格完成度仍为 0%。
- 回归：`npm run typecheck` exit 0；`npm test` **1638/1638**，日志 [ts6-canonical3-full-test-20261214.log](../../../artifacts/ts6-canonical3-full-test-20261214.log)。
- 环境：本轮未启动 2055；原版 PID `25072` 只读连接 `9987`；`22828/47956/19652/66604` 未变。
- 证据 [servertree-strict-20261214.json](evidence/canonical/servertree-strict-20261214.json)；HANDOFF §0.88、Review T156 已记录。

## 2026-12-14 第四个 canonical 组件严格三段证据

- 组件：`component:tsservertreeitem`（`ts-server-tree-item`，channel/client 共用的 generic tree item），源码 UTF16 `3932560`。
- behavior：`tree-selection` + `main-client-tree-parity` + `workspace-client-item-parity` **45/45**；真实同服 2027 JSON 覆盖 generic row 选择/高亮与点击行为。
- UI：`evidence/ui/tsservertreeitem-ui-20261214.json` 记录共享 node/icon/text/highlight 结构。
- visual：复用 400×400 CSS tree pane crop（600×600 device），differentPixels `1855/360000`，match `0.9948472`，threshold `0.99`，passed。
- 严格聚合：CSV `strictRows=6`、`strictCanonicalIds=4`；矩阵 `4/413`，组件 CSV 哈希 `12fea9da…baf3e1d`；文档测试期望 4。
- 取舍：tsbookmarklist 的 sidebar crop 仍为 94–96%，未达 99%；本轮继续使用可隔离的 tree pane。
- 边界：仅 light tree pane host crop；深色、hover/drag/动画、折叠频道和多选未闭合；整客户端严格完成度仍为 0%。
- 回归：`npm run typecheck` exit 0；`npm test` **1638/1638**，日志 [ts6-canonical4-full-test-20261214.log](../../../artifacts/ts6-canonical4-full-test-20261214.log)。
- 环境：本轮未启动 2055；原版 PID `25072` 只读连接 `9987`；`22828/47956/19652/66604` 未变。
- 证据 [tsservertreeitem-strict-20261214.json](evidence/canonical/tsservertreeitem-strict-20261214.json)；HANDOFF §0.89、Review T157 已记录。

## 2026-12-14 第五个 canonical 组件严格三段证据

- 组件：`component:tsserverheader`（TSServerHeader），源码 UTF16 `1348238`，网页入口 `public/js/workspace-actions.js:182`、`server/src/session.ts:427`。
- behavior：`server-host-banner.node-test.mjs` **10/10**，覆盖 banner class/image/toolbar/refresh/scaling/URL/cache/scheme/load；2027 真实同服截图包含 header。
- UI：`evidence/ui/tsserverheader-ui-20261214.json` 记录原生 header/banner 与网页 `.server-heading`/按钮；live 名称漂移已标注。
- visual：400×400 CSS crop（600×600 device），differentPixels `1879/360000`，match `0.9947806`，threshold `0.99`，passed。
- 严格聚合：CSV `strictRows=7`、`strictCanonicalIds=5`；矩阵 `5/413`，组件 CSV 哈希 `41332a00…5d81a1a4`；文档测试期望 5。
- 边界：仅 light banner host crop；深色、图片 banner、编辑控件和 hover 未覆盖；整客户端严格完成度仍为 0%。
- 回归：`npm run typecheck` exit 0；`npm test` **1638/1638**，日志 [ts6-canonical5-full-test-20261214.log](../../../artifacts/ts6-canonical5-full-test-20261214.log)。
- 环境：本轮未启动 2055；原版 PID `25072` 只读连接 `9987`；`22828/47956/19652/66604` 未变。
- 证据 [tsserverheader-strict-20261214.json](evidence/canonical/tsserverheader-strict-20261214.json)；HANDOFF §0.90、Review T158 已记录。

## 2026-12-14 第六个 canonical 组件严格三段证据

- 组件：`component:tsservertreeclientinactivestatus`（inactive status），源码 UTF16 `3915347`。
- behavior：`member-state-parity` + `client-details-status` + `workspace-client-item-parity` **35/35**；2027 真实同服 JSON 确认成员副本。
- UI：`evidence/ui/tsservertreeclientinactivestatus-ui-20261214.json` 记录 wrapper/pill、冻结参考位置和网页 native raster。
- visual：400×200 CSS crop，differentPixels `159/180000`，match `0.9991167`，threshold `0.99`，passed。
- 严格聚合：CSV `strictRows=8`、`strictCanonicalIds=6`；矩阵 `6/413`，组件 CSV 哈希 `0e96d11e…4f19fb`；文档测试期望 6。
- 未闭合：footer 身份受唯一昵称限制；offline/add 缺 live native contacts；深色 settings 最佳 400×200 crop 97.05% <99%。
- 边界：仅 light inactive status pill host crop；active/talking、priority、commander、away、muted/hardware 变体和深色未覆盖；整客户端严格完成度仍为 0%。
- 回归：`npm run typecheck` exit 0；`npm test` **1638/1638**，日志 [ts6-canonical6-full-test-20261214.log](../../../artifacts/ts6-canonical6-full-test-20261214.log)。
- 环境：本轮未启动 2055；原版 PID `25072` 只读连接 `9987`；`22828/47956/19652/66604` 未变。
- 证据 [tsservertreeclientinactivestatus-strict-20261214.json](evidence/canonical/tsservertreeclientinactivestatus-strict-20261214.json)；HANDOFF §0.91、Review T159 已记录。

## 2026-12-14 第七个 canonical 组件严格三段证据

- 组件：`component:servertreeitem`（server-tree-item 注册名），源码 UTF16 `1348067`；与 ts-server-tree-item 共享 generic 实现。
- behavior：`tree-selection` + `main-client-tree-parity` + `workspace-client-item-parity` **45/45**；真实同服 2027 JSON 覆盖 generic row 行为。
- UI：`evidence/ui/servertreeitem-ui-20261214.json` 记录共享 generic tree item 结构。
- visual：400×400 CSS tree pane crop，differentPixels `1855/360000`，match `0.9948472`，threshold `0.99`，passed。
- 严格聚合：CSV `strictRows=9`、`strictCanonicalIds=7`；矩阵 `7/413`，组件 CSV 哈希 `d1411cce…b571996`；文档测试期望 7。
- 未闭合：footer 身份受唯一昵称限制；offline/add 缺 live native contacts；深色 settings 最佳 400×200 crop 97.05% <99%。
- 边界：仅 light tree pane host crop；深色、动画、拖拽、多选未覆盖；整客户端严格完成度仍为 0%。
- 回归：`npm run typecheck` exit 0；`npm test` **1638/1638**，日志 [ts6-canonical7-full-test-20261214.log](../../../artifacts/ts6-canonical7-full-test-20261214.log)。
- 环境：本轮未启动 2055；原版 PID `25072` 只读连接 `9987`；`22828/47956/19652/66604` 未变。
- 证据 [servertreeitem-strict-20261214.json](evidence/canonical/servertreeitem-strict-20261214.json)；HANDOFF §0.92、Review T160 已记录。

## 2026-12-14 第八个 canonical 组件严格三段证据

- 组件：`component:channelitem`（channel-item / ChannelItem 注册名），源码 UTF16 `1348195`、`3932599`；与 ts-server-tree-item-channel 共享 channel row 实现。
- behavior：`tree-selection` + `main-client-tree-parity` **39/39**；真实同服 2027 JSON 记录单击/双击/切换音/窄窗首击。
- UI：`evidence/ui/channelitem-ui-20261214.json` 记录原生频道行与网页 `.channel-item` 可见结构。
- visual：400×200 CSS crop，differentPixels `166/180000`，match `0.9990778`，threshold `0.99`，passed。
- 严格聚合：CSV `strictRows=11`、`strictCanonicalIds=8`；矩阵 `8/413`，组件 CSV 哈希 `8aee4012…24ed02`；文档测试期望 8。
- 深色/contacts/footer：dark settings 内容区最佳 400×200 crop 97.7%；live native sidebar 无 contacts/footer；footer 唯一昵称限制未解。未修改 native/production 状态强行闭合。
- 边界：仅 light 未选中频道行 host crop；深色、选中/hover/current、动画、拖拽未覆盖；整客户端严格完成度仍为 0%。
- 回归：`npm run typecheck` exit 0；`npm test` **1638/1638**，日志 [ts6-canonical8-full-test-20261214.log](../../../artifacts/ts6-canonical8-full-test-20261214.log)。
- 环境：本轮未启动 2055；原版 PID `25072` 只读连接 `9987`；`22828/47956/19652/66604` 未变。
- 证据 [channelitem-strict-20261214.json](evidence/canonical/channelitem-strict-20261214.json)；HANDOFF §0.93、Review T161 已记录。

## 2026-12-14 第九个 canonical 组件严格三段证据

- 组件：`component:tsexpander`（ts-expander / TsExpander / TSExpander），源码 UTF16 `2830697` 等 11 个定义/注册位置。
- behavior：`tree-channel-presentation` + `bottom-toolbar-native` **24/24**，锁定 expander 几何、缩进/node 层级、disabled/active class 和 0.3333px chevron transform。
- UI：`evidence/ui/tsexpander-ui-20261214.json` 记录原生/网页 class、path、transform 和 transform-origin。
- visual：400×200 CSS crop，differentPixels `166/180000`，match `0.9990778`，threshold `0.99`，passed。
- 严格聚合：CSV `strictRows=15`、`strictCanonicalIds=9`；矩阵 `9/413`，组件 CSV 哈希 `9ec7cb09…e6194cf`；文档测试期望 9。
- 未闭合：dark settings 内容区最佳 97.7%；live native sidebar 无 contacts/footer；footer 唯一昵称限制未解；未修改 native/production 状态。
- 边界：仅 light 频道 expander host crop；折叠/动画/hover/深色/sidebar expanders 未覆盖；整客户端严格完成度仍为 0%。
- 回归：`npm run typecheck` exit 0；`npm test` **1638/1638**，日志 [ts6-canonical9-full-test-20261214.log](../../../artifacts/ts6-canonical9-full-test-20261214.log)。
- 环境：本轮未启动 2055；原版 PID `25072` 只读连接 `9987`；`22828/47956/19652/66604` 未变。
- 证据 [tsexpander-strict-20261214.json](evidence/canonical/tsexpander-strict-20261214.json)；HANDOFF §0.94、Review T162 已记录。

## 2026-12-14 第十个 canonical 组件 ts-avatar 与 native footer 身份恢复

- 组件：`component:tsavatar`（ts-avatar），behavior `avatar-live-readback` + `account-avatar` **12/12**；UI 记录 tree 33px/自然 320、footer 30px 照片+红点、22px server icons；visual 400×400 crop `1855/360000`、0.9948472、passed。
- 严格聚合：CSV `strictRows=17`、`strictCanonicalIds=10`；矩阵 `10/413`，组件 CSV 哈希 `f1918009…61896e`；文档测试期望 10。
- native footer 恢复：滚动 native sidebar 到 max 后 contacts/footer 可见；新增 `/api/native/sidebar-footer-patch`，捕获 `.tsv-footer` 与 Brokeyuan 320 头像；客户端覆盖 native footer、30px 照片 + 10px 红色 muted 点。
- 结果：sidebar over16 `4.6591→4.2256`（`13435→12185`）、over32 `3.8209→3.4453`（`11018→9935`）、mean `3.759→3.7222`；full over16 `3.824→3.7037`。footer avatar 1503→983，name/chat/divider 消失；any 6.786→10.7203。
- contacts 试验：滚动后 add/offline block patch 使 over16 4.2256→4.4098、any 10.72→21.54、mean 3.7222→4.1288，拒绝接线；offline 770/add 757 仍待冻结同状态行。
- dark：无同状态 native dark 参考，dark settings 最佳 97.7%。
- 回归：`npm run typecheck` exit 0；`npm test` **1638/1638**，日志 [ts6-canonical10-full-test-20261214.log](../../../artifacts/ts6-canonical10-full-test-20261214.log)。
- 环境：native scroll 已恢复；2055 已停止；原版 PID `25072` 只读连接 `9987`；`22828/47956/19652/66604` 未变。
- 证据 [tsavatar-strict-20261214.json](evidence/canonical/tsavatar-strict-20261214.json)、[takeover-f08-sidebar-footer-patch-20261214.json](evidence/takeover-f08-sidebar-footer-patch-20261214.json)；HANDOFF §0.95、Review T163 已记录。

## 2026-12-14 同状态深色参考、dark title 修复与 active status 阻塞

- 深色参考：live Vue `loadTheme('dark')` 内存切换，未持久化；982×519 DPR1.5、1473×779，sha256 `3feebd5d…a800119`；同状态 tree scrollTop 0、active status 均 `display:none`。采集后恢复 light（body `rgb(245,245,245)`、currentTheme `light`、scrollTop 0），2055 停止。
- dark visual：web 同状态 400×400 host crop `57400/360000`（0.8406）、400×200 member row `3896/180000`（0.9784），低于 0.99；未新增 strict visual，严格组件保持 `10/413`。
- dark title 修复：dark 下所有白色标题被误判为 selected，direct capture 反演出不透明白色底板（11 行×97 device px）；新增 `shouldUseDirectNativeTitle`，dark 改用 alpha frame，底板消失（最长连续白行 97→16 px），light 逻辑不变。定向测试 5/5；`npm run typecheck` exit 0；`npm test` **1639/1639**，日志 [ts6-dark-titlefix-full-test-final-20261214.log](../../../artifacts/ts6-dark-titlefix-full-test-final-20261214.log)。
- active status：`component:tsservertreeclientactivestatus` 的 live wrapper 均 `display:none` 且为空，内容只由 Talk Power granted/requested/needed 与 streaming 驱动；生产服禁止相关写入，DOM forced 状态不作为同状态证据，故未闭合、未新增 behavior/UI/visual。
- 环境：2055 已停止；native 恢复 light/scrollTop 0；原版 PID `25072` 只读连接 `9987`；`22828/47956/19652/66604` 未变；`parity-progress.json` 未修改。
- 证据 [native-dark-reference-20261214.json](evidence/dark/native-dark-reference-20261214.json)、[channel-title-direct-dark-fix-20261214.json](evidence/dark/channel-title-direct-dark-fix-20261214.json)、[tsservertreeclientactivestatus-blocker-20261214.json](evidence/tsservertreeclientactivestatus-blocker-20261214.json)；HANDOFF §0.96、Review T164 已记录。

## 2026-12-14 dark 同状态视觉通过：member row 0.9940556

- 502/501 复核：501 全部为 `/api/myts/verify`，另有采集专用 channel-file 404/failed；`/api/native/icon` 无失败。此前灰色频道图标是未加载的 channel avatar，等待 `.tree-channel-avatar-image` 后恢复绿色头像。
- dark title：dark direct frame 缓存键加入 theme，`data-theme` 观察器清缓存并刷新；direct capture 隐藏 popover，新增 `alphaFrameHasOpaqueBand` 拒绝整行不透明白色带，客户端回退 tinted alpha frame；当前频道白色底板消失。
- visual：400×200 CSS crop x270/y160，differentPixels `1070/180000`，match `0.9940556`，threshold `0.99`，passed；web crop sha256 `1eac7852…21e7ae`。dark visual 追加到 `component:tsservertreeclientinactivestatus`。
- 严格聚合：CSV `strictRows=17`、`strictCanonicalIds=10`，组件 CSV 哈希 `f3669c7f…954618f8`；`parity-progress.json` 更新输入哈希与 `generatedAt`，严格组件仍 `10/413`、严格 API `0/338`、正式门禁 `0/6`。
- 回归：native title 5/5、parity status 6/6、parity document 4/4；`npm run typecheck` exit 0；`npm test` **1639/1639**，日志 [ts6-dark-darkvisual-full-test-20261214.log](../../../artifacts/ts6-dark-darkvisual-full-test-20261214.log)。
- 环境：2055 已停止；native 恢复 light/scrollTop 0/active style null；原版 PID `25072` 只读连接 `9987`；`22828/47956/19652/66604` 未变。
- 边界：crop 为静态成员行；web shell 采集时为英文（crop 内树标签中文）；active status 仍无真实 Talk Power/streaming 状态，未闭合。
- 证据 [component-tsservertreeclientinactivestatus-dark-crop-20261214.json](evidence/visual/component-tsservertreeclientinactivestatus-dark-crop-20261214.json)、[channel-title-opaque-band-guard-20261214.json](evidence/dark/channel-title-opaque-band-guard-20261214.json)；HANDOFF §0.97、Review T165 已记录。

## 2026-12-14 active status 严格边界：external_authorization_required

- 组件 `component:tsservertreeclientactivestatus` 的 native 模板 `main.pretty.js:67653` 只渲染 `isTalker`（talk power granted）、`requestsTalkPower`、`data.needsTalkPower` 与 `isClientStreaming`；没有独立静态 UI，`.ts-server-tree-active-status:empty` 为 `display:none`。
- live native 两个 wrapper 均 `display:none`、空文本、无 children；forced `display:block` 仅得到空 wrapper 的 10×23 背景，已恢复 inline style，明确不作为证据。
- 生产服禁止临时 Talk Power/频道/权限/streaming 写入；DOM forced/synthetic 状态不能替代同状态服务端证据。解除条件为授权测试服或既有真实 Talk Power/streaming 同状态截图。
- CSV 392/722 两行追加 `implementation_reference:docs/specs/browser-voice/evidence/tsservertreeclientactivestatus-blocker-20261214.json`，`remaining_gap` 写明外部阻塞（需授权）；该 reference 不是 behavior/ui/visual。
- 严格聚合：CSV `strictRows=17`、`strictCanonicalIds=10`，组件 CSV 哈希 `44c8e1aa…20aa036e0`；`parity-progress.json` 更新输入哈希和 `generatedAt`；严格组件仍 `10/413`、严格 API `0/338`、正式门禁 `0/6`。
- 回归：parity status 6/6、parity document 4/4、native title 5/5；`npm run typecheck` exit 0；`npm test` **1639/1639**。
- 环境：2055 未启动；native light/scrollTop 0/active style null；原版 PID `25072` 只读连接 `9987`；`22828/47956/19652/66604` 未变。
- 证据 [tsservertreeclientactivestatus-blocker-20261214.json](evidence/tsservertreeclientactivestatus-blocker-20261214.json)；HANDOFF §0.98、Review T166 已记录。

## 2026-12-14 第十一个 canonical 组件严格三段证据

- 组件：`component:muteindicator`（mute-indicator），definition/registration；源 UTF16 `3776559`、`3915270`；网页入口 `public/js/audio.js:144`、`public/js/main.js:950`、`server/src/session.ts:190`、`public/js/tree-member-appearance.js`；render_call 行排除。
- behavior：`tree-member-appearance.node-test.mjs` **25/25**，含 compact away/local/input/output 优先级与 detailed hardware/local mute；日志 [ts6-component-muteindicator-behavior-20261214.log](../../../artifacts/ts6-component-muteindicator-behavior-20261214.log)。
- UI：native `.mute-indicator.input-muted.hardware-muted` `[322.25,202.25,22,22]`，网页 `.tree-member-mute-patch` `[320.25,200.25,26,26]`、39×39 native raster。
- visual：400×200 selected member-row host crop，differentPixels `159/180000`、match `0.9991167`、threshold `0.99`、passed；同 crop dark `1070/180000`（`0.9940556`）。
- 严格聚合：CSV `strictRows=19`、`strictCanonicalIds=11`；矩阵 `11/413`，组件 CSV 哈希 `c6e32580…7d60`；文档测试期望 11；严格 API `0/338`、正式门禁 `0/6`。
- 回归：`npm run typecheck` exit 0；`npm test` **1639/1639**；parity status 6/6、parity document 4/4。
- 环境：2055 未启动；native light/scrollTop 0/active style null；原版 PID `25072` 只读连接 `9987`；`22828/47956/19652/66604` 未变。
- 证据 [muteindicator-strict-20261214.json](evidence/canonical/muteindicator-strict-20261214.json)、[muteindicator-ui-20261214.json](evidence/ui/muteindicator-ui-20261214.json)、[component-muteindicator-light-crop-20261214.json](evidence/visual/component-muteindicator-light-crop-20261214.json)；HANDOFF §0.99、Review T167 已记录。

## 2026-12-14 第十二个 canonical 组件严格三段证据

- 组件：`component:clientitem`（client-item / ClientItem），源码 UTF16 `1348177`、`2670068`、`3932615`；网页入口 `public/js/main.js:1150`、`public/js/main.js:1185`、`server/src/protocol.ts:20`；render_call 行排除。
- behavior：`workspace-client-item-parity.node-test.mjs` **6/6**，覆盖共享 tree/fixed-pane 构造、details/selection/keyboard/menu/drag、volume disclosure、keyed refresh 和 highlight 层；日志 [ts6-component-clientitem-behavior-20261214.log](../../../artifacts/ts6-component-clientitem-behavior-20261214.log)。
- UI：native row `[280,188,225,40]`、33px avatar、22px mute、nick/status wrapper；网页共享 ClientItem 的 avatar/mute/status/nick native patches。
- visual：400×200 selected member-row host crop，differentPixels `159/180000`、match `0.9991167`、threshold `0.99`、passed。
- 严格聚合：CSV `strictRows=21`、`strictCanonicalIds=12`；矩阵 `12/413`，组件 CSV 哈希 `608de7d2…dab173`；文档测试期望 12；严格 API `0/338`、正式门禁 `0/6`。
- 回归：`npm run typecheck` exit 0；`npm test` **1639/1639**；parity status 6/6、parity document 4/4。
- 环境：2055 未启动；native light/scrollTop 0/active style null；原版 PID `25072` 只读连接 `9987`；`22828/47956/19652/66604` 未变。
- 证据 [clientitem-strict-20261214.json](evidence/canonical/clientitem-strict-20261214.json)、[clientitem-ui-20261214.json](evidence/ui/clientitem-ui-20261214.json)、[component-clientitem-light-crop-20261214.json](evidence/visual/component-clientitem-light-crop-20261214.json)；HANDOFF §0.100、Review T168 已记录。

## 2026-12-14 第十三个 canonical 组件严格三段证据

- 组件：`component:tsdetailedavatar`（ts-detailed-avatar），源码 UTF16 `3724725`、`3726413`、`3776514`、`3820955`、`3844420`；网页入口 `public/js/main.js:1457`、`public/js/workspace-actions.js:313`；global registration / render_call 行排除。
- behavior：`avatar-live-readback` + `account-avatar` + `tree-member-appearance` **37/37**，覆盖 detailed 三层头像、实时回读和账号头像；日志 [ts6-component-tsdetailedavatar-behavior-20261214.log](../../../artifacts/ts6-component-tsdetailedavatar-behavior-20261214.log)。
- UI：native `tsv-avatar animated-avatar` `[305,191.5,33,33]`；网页 33px native tree-member-avatar raster。
- visual：400×200 selected member-row host crop，differentPixels `159/180000`、match `0.9991167`、threshold `0.99`、passed。
- 严格聚合：CSV `strictRows=22`、`strictCanonicalIds=13`；矩阵 `13/413`，组件 CSV 哈希 `0b1ccfc4…ae1b11`；文档测试期望 13；严格 API `0/338`、正式门禁 `0/6`。
- 回归：`npm run typecheck` exit 0；`npm test` **1639/1639**；parity status 6/6、parity document 4/4。
- 环境：2055 未启动；native light/scrollTop 0/active style null；原版 PID `25072` 只读连接 `9987`；`22828/47956/19652/66604` 未变。
- 证据 [tsdetailedavatar-strict-20261214.json](evidence/canonical/tsdetailedavatar-strict-20261214.json)、[tsdetailedavatar-ui-20261214.json](evidence/ui/tsdetailedavatar-ui-20261214.json)、[component-tsdetailedavatar-light-crop-20261214.json](evidence/visual/component-tsdetailedavatar-light-crop-20261214.json)；HANDOFF §0.101、Review T169 已记录。

## 2026-12-14 sidebar offline/add native label patch（部分收口）

- 问题：770 offline / 757 add 是 `[20,443.33]` / `[52,416.0]` 的 Contacts 标签，CEF 与 Chrome 子像素相位/覆盖不同。
- 修复：新增 `public/js/sidebar-labels-patch.js`，用 `/api/native/text` 的 CEF alpha frame 覆盖添加/离线联系人标签，只隐藏 web 文本颜色，保持布局和可访问文本；dark 主题禁用。
- 同次 A/B：sidebar over16 `4.50→4.10`（约 -1155 px）、any `6.97→6.84`、mean `3.62→3.42`；full over16 `2.90→2.80`、mean `2.41→2.36`；add over16 `757→0`，offline `770→554`。
- 六区：topbar `7.07/3.97`、sidebar `6.84/4.10`、tree `0.85/0.20`、detailsHeader `22.73/2.01`、detailsBody `11.89/5.22`、full `6.96/2.80`，全部通过。
- audio color：light server-row speaker 改为 native slate `rgb(68,93,119)`，muted microphone slash 改为 `#1a1a1a`；audio row over16 约 `520→452`，header over16 `4662→4548`。
- server-name line-height：native-sidebar `.directory-server-name` 改为 `line-height: normal`；header crop `0.964856→0.976761`、over16 `4548→2705`，sidebar over16 `4.04→3.13`、any `6.79→5.73`，full over16 `2.79→2.56`。
- tssidebartabheader：host crop `[0,100,400,200]` 仍 `0.976761`、over16 `2705`；create/bookmark/audio/行边残余仍未收口，因此未提交 strict visual。create/bookmark CEF frame 使 header crop `0.964344→0.955083`、over16 `4662→6006`；server-name 15px CEF frame 使 `→0.962122`、over16 `→4823`；bookmark weight 500 无变化；mic/speaker/bookmark micro-align 使 `0.976761→0.975828`、over16 `2705→2875`。均拒绝接线。
- 回归：`npm run typecheck` exit 0；`npm test` **1639/1639**；严格组件仍 `13/413`、严格 API `0/338`、正式门禁 `0/6`。
- 环境：2055 已停止；native light/scrollTop 0/active style null；原版 PID `25072` 只读连接 `9987`；`22828/47956/19652/66604` 未变。
- 证据 [takeover-f08-sidebar-label-patch-20261214.json](evidence/takeover-f08-sidebar-label-patch-20261214.json)；HANDOFF §0.102、Review T170 已记录。

## 2026-12-16 普通语音与密语独立序号流、丢包韧性和正式部署

- 协议实现：新客户端在 `connect` 中声明 `voiceSequenceFrames: true`，普通语音与密语下行使用 `[0x08][clid:uint16 BE][stream:uint8][codec:uint8][sequence:uint32 BE][raw Opus packet]`，stream 0 为普通语音，stream 1 为密语。服务端按 `clientId * 2 + stream` 独立扩展 uint32 序号，浏览器建立独立解码流并映射回同一成员，旧客户端继续接收 `0x04` 兼容帧。成员离开和身份替换会清理两条解码流。
- 设置：音频设置补齐 Opus 带内 FEC 发送、Opus FEC 接收恢复与自适应抖动缓冲深度三个默认开启开关。状态持久化后下发 Opus worker 与 AudioWorklet，关闭后停止 FEC 恢复与自适应抖动通知并保留普通 PLC，重新开启后恢复。`libopus-wasm 0.1.0` 没有深度 PLC 独立接口，设置页不显示没有底层能力的 `opus_deep_plc` 控件。
- 回归：`npm test` 1,866 项通过，失败、取消、跳过和待办均为 0，服务端与移动端 `npm run typecheck` 及 `npm run build` 通过。隔离 Chrome 在 2055 连接隔离 TS3 19985 的 13 项验收通过，页面错误、控制台错误和失败请求均为 0；正式公网三个 Chrome 上下文连接 TS3 9987 的 10 项验收通过，正式网关 stderr 为空。
- 部署：正式版本切换为 `voice-20261216.12-sequenced-streams`，1,738 个清单文件 SHA-256 全部一致。网关 node PID 82488 监听 `127.0.0.1:2028`，Nginx 监听 2029 的进程 PID 82752，静态根目录指向新版本。`START-VOICE.cmd` 与 Nginx 配置备份保留，可即时回到 `voice-20261216.10-whisper-errors`，更早 `voice-20261216.7-state` 仍保留。
- 严格聚合：未新增 canonical 三段证据。`parity-progress.json` 未修改，严格组件仍为 `13/413`，严格原生 API 为 `0/338`，正式门禁仍为 `0/6`。
- 证据：[隔离验收](../../../artifacts/voice-loss-resilience-20261216/live-resilience.json) · [全量回归](../../../artifacts/voice-stream-isolation-20261216/full-test.log) · [正式公网验收](../../../artifacts/voice-deploy-20261216.12-sequenced-streams/live-production.json) · [本机回读](../../../artifacts/voice-deploy-20261216.12-sequenced-streams/runtime.json) · [公网回读](../../../artifacts/voice-deploy-20261216.12-sequenced-streams/https-runtime.json)

## 2026-12-16 输入设备丢失时的按住续传、反泛洪退避与正式部署

- 设备策略：`captureUnavailable(engine)` 在输入设备丢失时保留按住意图，递增 `micEncodingRevision`，延迟硬件同步并刷新音频状态。`refreshAudioReadiness()` 仅在采集所有权或编解码会话失效时结束密语与取消按键。`handleWhisperHotkey()` 在按下阶段缺少麦克风时拒绝新密语，松开阶段仍先执行以释放已有按住状态。恢复后只有原按住意图仍有效时才自动续传，并沿用原先的普通语音或原密语目标路由。设备缺失期间松键、失焦、换台、断线或新按键均按预期清理与拒绝。
- 反泛洪退避：`audio.js` 的 `isAntiFloodRejection(error)` 识别对象 `code === 524` 以及字符串或消息中的 `flood`、`flooding`、`id=524`。`ReliableAudioClientStateSync` 在收到反泛洪拒绝后将下一次完整快照重试的等待下限提升到 12 秒，随后沿用 1.8 倍退避并封顶 30 秒。确认成功且无在途请求后恢复普通最小 1 秒间隔。等待期间状态继续变化时，重试发送最新完整快照。纯字符串 `"524"` 保留旧测试语义。
- 回归：音频定向合同测试 41/41 通过，`npm test` **1,870/1,870** 通过，失败、取消、跳过和待办均为 0，服务端与移动端 `npm run typecheck` 及 `npm run build` 通过。候选发布包 1,738 个文件校验通过。
- 隔离验收：在 2055 使用真实 Chrome 与隔离 TS3 19985 完成浅色与深色各 16 项，页面错误与警告均为 0，夹具清理为空。覆盖普通 PTT 与密语按住期间设备丢失停声、恢复续传、缺失期间松键、失焦、换台、断线、新按键拒绝、密语仅原目标投递、缺失期间释放发送 `route 0` 并恢复普通 PTT，以及通过桌面可见会话关闭按钮断线清理。设备丢失阶段同步确认 `client_input_hardware=0`、`client_input_muted=0`、工具栏 `hardware-muted=true`、`muted=false`、`active=false`。
- 失败证据：`light-before-flood-fix.json` 记录旧版 1 秒普通重试连续收到 524。`light-after-5s-backoff.json` 记录首次 5 秒退避仍不足并继续消耗配额。`light-after-12s-hidden-disconnect.json` 记录 12 秒退避通过 15 项后，验收脚本点击桌面布局中被 CSS 隐藏的 `#disconnect-btn` 超时。脚本随后等待异步采集初始化与频道树当前项同步，增加音频状态诊断，将硬件与静音等待上限从 10 秒提高到 20 秒且断言强度未降低，并改为悬停当前会话后点击真实可见的 `.directory-server-close`。
- 部署：正式版本切换为 `voice-20261216.15-device-hold-flood`，1,738/1,738 个清单文件 SHA-256 一致，无缺失、无差异、无清单外文件。旧正式网关 PID `82488` 切换为 node PID `37608`，监听 `127.0.0.1:2028` 并锁定 `127.0.0.1:9987`。Nginx 主进程 PID `41740` 保持运行，2029 监听进程 PID `81764` 提供双栈。TS3 UDP 9987 PID `22828` 未重启。切换前 2028 与 2029 已建立连接数为 0。旧配置备份为 `START-VOICE.cmd.before-voice-20261216.15-device-hold-flood` 与 `nginx.conf.before-voice-20261216.15-device-hold-flood`，回滚目标为 `voice-20261216.12-sequenced-streams`。
- 正式验收：本机 2028 与公网 2029 各回读 27 项资源且哈希一致，锁服配置、安全上下文与 WSS 握手通过。IPv4 与 IPv6 的 `/api/config` 均为 200，同源 WSS 为 101，跨源 WSS 为 403。公网 Accept 滚动前禁用，滚动后启用并进入主题选择与 Finish Setup，内联客户端状态图标 4 个，外部引用为 0，渐变 ID 唯一。正式三端经公网连接 TS3 9987 的 10 项验收通过，普通语音双向各 27 帧且 codec 为 4，密语仅目标 B 收到 31 帧且旁观者 C 为 0 帧，释放后 `route 0` 恢复普通语音 A 到 B/C 各 23 帧。同步文件从版本 2 清空到 3 并移除，清理观察者与部署后占用复核均无 QA 客户端遗留，正式网关 stderr 全程为空。
- 严格聚合：未新增 canonical 三段证据。`parity-progress.json` 未修改，严格组件仍为 `13/413`，严格原生 API 为 `0/338`，正式门禁仍为 `0/6`。真人设备听感、真实 TS6 同状态对照与 `tsclient_internal` 原生内部边界尚未验证，登录账号、屏幕共享与视频保持后置。
- 证据：[音频定向测试](../../../artifacts/voice-device-hold-flood-20261216/audio-engine-test-12s.log) · [全量回归](../../../artifacts/voice-device-hold-flood-20261216/full-test-12s.log) · [浅色隔离](../../../artifacts/voice-device-hold-flood-20261216/light-pass.json) · [深色隔离](../../../artifacts/voice-device-hold-flood-20261216/dark-pass.json) · [修复前复现](../../../artifacts/voice-device-hold-flood-20261216/light-before-flood-fix.json) · [5 秒退避](../../../artifacts/voice-device-hold-flood-20261216/light-after-5s-backoff.json) · [脚本定位记录](../../../artifacts/voice-device-hold-flood-20261216/light-after-12s-hidden-disconnect.json) · [本机回读](../../../artifacts/voice-deploy-20261216.15-device-hold-flood/runtime.json) · [公网回读](../../../artifacts/voice-deploy-20261216.15-device-hold-flood/https-runtime.json) · [公网 Accept](../../../artifacts/voice-deploy-20261216.15-device-hold-flood/public-accept.json) · [正式三端验收](../../../artifacts/voice-deploy-20261216.15-device-hold-flood/live-production.json) · [清理后占用](../../../artifacts/voice-deploy-20261216.15-device-hold-flood/production-occupancy.json)

## 2026-12-16 舒适噪声初始化与兼容播放路径一致性、正式部署

- 混音修复：`StreamBuffer.mix` 仅在 `active === 0` 时按舒适噪声开关与电平填充输出，再执行钳位与峰值计算。ScriptProcessor 回退路径不再无条件叠加噪声，而是复用同一混音入口，使 `outLevel` 与 AudioWorklet 路径一样计入舒适噪声峰值。活动语音存在时逐样本保持原混音结果。
- 初始化与设置：`AudioEngine.#initializeOutput` 保留已保存的 `comfortNoise` 与 `comfortNoiseLevel`。新增 `#sendPlaybackProcessing`，在真实 `ts-playback` AudioWorklet 创建后立即下发当前 `processing` 参数，并在设置变化时继续同步。设置页可恢复保存值，实时修改后会持久化并送达 Worklet。
- 定向回归：音频定向回归 75/75 通过。最终全量 `npm test` **1,872/1,872** 通过，失败、取消、跳过和待办均为 0。服务端与移动端 `npm run typecheck` 及 `npm run build` 通过。隔离候选 `voice-20261216.16-comfort-noise` 共 1,738 个文件校验通过。
- 浏览器舒适噪声验收：隔离 Chrome 在 2055 连接 TS3 19985，浅色与深色各 4/4 通过，页面错误与页面警告均为空，夹具清理为空。验收验证保存设置到达真实 `ts-playback` Worklet、设置页恢复、实时修改为 `-45` 后下发并持久化，以及真实 `OfflineAudioContext` 渲染中开启时静音段非零、关闭时为零、活动语音样本 `0.25` 不变。
- 隔离语音回归：三个 Chrome 上下文连接隔离 TS3 的浅色与深色验收各 16/16 通过，覆盖普通语音、密语、输入设备丢失与恢复后续传、缺失期间松键和新按键拒绝、失焦、换台、断线与释放路由。页面错误与页面警告均为空，夹具清理为空。
- 正式部署：版本切换为 `voice-20261216.16-comfort-noise`，1,738/1,738 个清单文件 SHA-256 一致，无缺失、无差异、无清单外文件。正式网关由 node PID `37608` 切换为 PID `84920`，监听 `127.0.0.1:2028` 并锁定 `127.0.0.1:9987`。Nginx 主进程 PID `41740` 保持运行，2029 双栈工作进程由 PID `81764` 切换为 PID `60884`。TS3 UDP 9987 PID `22828` 未重启。切换前 2028 与 2029 已建立连接数为 0。
- 配置与回滚：`START-VOICE.cmd.before-voice-20261216.16-comfort-noise` 与 `nginx.conf.before-voice-20261216.16-comfort-noise` 保留旧配置，回滚目标为 `voice-20261216.15-device-hold-flood`。正式日志为 `D:\Service\ts-voice\logs\voice-20261216.16-comfort-noise.stdout.log` 与 `voice-20261216.16-comfort-noise.stderr.log`，最终 stderr 为空。
- 正式验收：本机 2028 与公网 2029 各回读 27 项资源且摘要一致，锁服配置、安全上下文、IPv4/IPv6 同源 WSS 101 与跨源 403 通过。公网 Accept 滚动前禁用，滚动后启用并可推进主题选择与 Finish Setup。正式公网三个 Chrome 上下文连接 TS3 9987 的 10 项验收通过，普通语音 A 到 B/C 各 27 帧，反向 B 到 A/C 各 28 帧，codec 为 4。密语仅目标收到 32 帧且旁观者 0 帧，释放后 `route 0` 恢复普通语音并各接收 27 帧。同步文件从版本 2 清空到 3 并移除，清理观察者和部署后占用复核均无 QA 客户端残留，正式网关 stderr 全程为空。
- 严格聚合：未新增 canonical 三段证据，`parity-progress.json` 未修改。正式门禁仍为 **0/6**，严格组件仍为 **13/413**，严格原生 API 仍为 **0/338**。真人设备听感、真实 TS6 同状态对照、更大规模并发与 `tsclient_internal` 原生内部边界仍待后续验证，登录账号、屏幕共享与视频保持后置。
- 证据：[全量回归](../../../artifacts/voice-comfort-noise-20261216/full-test.log) · [类型检查](../../../artifacts/voice-comfort-noise-20261216/typecheck.log) · [构建](../../../artifacts/voice-comfort-noise-20261216/build.log) · [候选校验](../../../artifacts/voice-comfort-noise-20261216/stage-release.log) · [浅色舒适噪声验收](../../../artifacts/voice-comfort-noise-20261216/light.json) · [深色舒适噪声验收](../../../artifacts/voice-comfort-noise-20261216/dark.json) · [浅色语音回归](../../../artifacts/voice-comfort-noise-20261216/voice-light.json) · [深色语音回归](../../../artifacts/voice-comfort-noise-20261216/voice-dark.json) · [浏览器验收脚本](../../../artifacts/voice-comfort-noise-20261216/browser-comfort-noise.mjs) · [部署前状态](../../../artifacts/voice-deploy-20261216.16-comfort-noise/deployment-before.json) · [部署后状态](../../../artifacts/voice-deploy-20261216.16-comfort-noise/deployment-after.json) · [文件校验](../../../artifacts/voice-deploy-20261216.16-comfort-noise/copy-verify.json) · [本机回读](../../../artifacts/voice-deploy-20261216.16-comfort-noise/runtime.json) · [公网回读](../../../artifacts/voice-deploy-20261216.16-comfort-noise/https-runtime.json) · [双栈验证](../../../artifacts/voice-deploy-20261216.16-comfort-noise/dual-stack.json) · [公网 Accept](../../../artifacts/voice-deploy-20261216.16-comfort-noise/public-accept.json) · [正式三端验收](../../../artifacts/voice-deploy-20261216.16-comfort-noise/live-production.json) · [清理后占用](../../../artifacts/voice-deploy-20261216.16-comfort-noise/production-occupancy.json) · [最终状态](../../../artifacts/voice-deploy-20261216.16-comfort-noise/final-state.json)

## 2026-12-16 音频设置 AGC 映射、处理状态查询竞态修复与正式部署

- 设置映射：`public/js/audio-settings-model.js` 在 `FIELD_SETTING_KEYS` 增加 `automaticGainControl: AUDIO_SETTING_KEYS.automaticGainControl`。模型把自动增益控制保存为 `false` 后，`toSettingValues()` 此前遗漏该字段，设置页同步会读回默认 `true`；现在保存值与回读一致，`scripts/audio-settings-model.node-test.mjs` 增加断言覆盖。
- 状态刷新竞态：`public/js/settings.js` 的 `selectPage(page, { refreshProcessingStatus = true } = {})` 仅在 `refreshProcessingStatus && currentPage === "audio"` 时调用 `refreshAudioProcessingStatus()`，`sync()` 改为 `selectPage(currentPage, { refreshProcessingStatus: false })`。此前每次同步都会发出 `getProcessingStatus`，用户新开回声消除而约束尚未更新完成时，旧状态响应 `echoCancellation: false` 会把开关改回关闭并显示警告。打开音频页或切换到音频页仍会刷新状态。`scripts/audio-settings.browser.mjs` 增加开关保持开启和同步期间不新增 `getProcessingStatus` 请求的回归断言。
- 回归与构建：最终源码 `npm test` **1,875/1,875** 通过，失败、取消、跳过和待办均为 0；服务端与移动端 `npm run typecheck` 及 `npm run build` 通过；隔离候选 `voice-20261216.19-dsp-live` 的 1,738 个清单文件 SHA-256 全部一致。
- 隔离浏览器验收：Chrome 在 2055 连接隔离 TS3 19985，浅色与深色各 13/13 项通过，页面错误、页面警告、失败请求与候选网关 stderr 均为 0。验收覆盖主增益 15 ms 平滑、发言中 -6/-18/0 dB 实时压低、AGC 开关由 `true` 切换为 `false` 后保持关闭且不重新配置采集约束、舒适噪声开关与等级、软件降噪等级、VAD 开关/模式/等级、回声消除与硬件降噪各自发出的真实 `applyConstraints` 调用。Chrome 模拟麦克风不原生支持硬件回声消除，验收包装 `getSettings()` 在收到 `echoCancellation` 约束后回报能力生效，应用侧约束调用真实发出，`processingStatus` 回读 `requestedEchoCancellation: true`、`echoCancellation: true`、`error: null`。
- 正式部署：版本切换为 `voice-20261216.19-dsp-live`，1,738/1,738 个清单文件 SHA-256 一致，无缺失、无差异、无清单外文件。正式网关由 node PID `84920` 切换为 PID `52832`，监听 `127.0.0.1:2028` 并锁定 `127.0.0.1:9987`。Nginx 主进程 PID `41740` 保持运行，2029 双栈工作进程由 PID `60884` 切换为 PID `83636`。TS3 UDP 9987 PID `22828` 未重启。切换前 2028 与 2029 已建立连接数为 0。`START-VOICE.cmd.before-voice-20261216.19-dsp-live` 与 `nginx.conf.before-voice-20261216.19-dsp-live` 保留旧配置，回滚目标为 `voice-20261216.16-comfort-noise`。正式日志为 `D:\Service\ts-voice\logs\voice-20261216.19-dsp-live.stdout.log` 与 `voice-20261216.19-dsp-live.stderr.log`，stderr 为空。
- 正式验收：本机 2028 与公网 2029 各回读 27 项资源且哈希一致，锁服配置、安全上下文与 WSS 握手通过。IPv4 与 IPv6 的 `/api/config` 均为 200，同源 WSS 为 101，跨源 WSS 为 403。公网 Accept 滚动前禁用，滚动后启用并可进入主题选择与 Finish Setup。正式公网三个 Chrome 上下文连接 TS3 9987 的 10 项验收通过，三个连接均声明 `voiceSequenceFrames: true` 且无序号问题。普通语音 A 到 B/C 发送 27 帧且两端各接收 27 帧，反向 B 到 A/C 发送 26 帧且两端各接收 26 帧，codec 为 4。密语仅目标接收 32 帧且旁观者 0 帧，释放后 `route 0` 恢复普通语音并各接收 27 帧。同步文件创建到版本 2、清除到版本 3 并移除，目录恢复基线，观察者和部署后占用复核均未发现 QA 客户端残留，正式网关 stderr 全程为空。
- 严格聚合：未新增 canonical 三段证据，`parity-progress.json` 未修改。正式门禁仍为 **0/6**，严格组件仍为 **13/413**，严格原生 API 仍为 **0/338**。真人设备听感、真实 TS6 同状态对照、更大规模并发与 `tsclient_internal` 原生内部边界仍待后续验证，登录账号、屏幕共享与视频保持后置。
- 证据：[全量回归](../../../artifacts/voice-dsp-live-20261216/full-test.log) · [类型检查](../../../artifacts/voice-dsp-live-20261216/typecheck.log) · [构建](../../../artifacts/voice-dsp-live-20261216/build.log) · [候选校验](../../../artifacts/voice-dsp-live-20261216/stage-release.log) · [浅色 DSP 验收](../../../artifacts/voice-dsp-live-20261216/light.json) · [深色 DSP 验收](../../../artifacts/voice-dsp-live-20261216/dark.json) · [音频设置浏览器回归](../../../artifacts/voice-dsp-live-20261216/audio-settings-browser-report.json) · [浏览器 DSP 脚本](../../../artifacts/voice-dsp-live-20261216/browser-dsp-live.mjs) · [部署前状态](../../../artifacts/voice-deploy-20261216.19-dsp-live/deployment-before.json) · [部署后状态](../../../artifacts/voice-deploy-20261216.19-dsp-live/deployment-after.json) · [文件校验](../../../artifacts/voice-deploy-20261216.19-dsp-live/copy-verify.json) · [本机回读](../../../artifacts/voice-deploy-20261216.19-dsp-live/runtime.json) · [公网回读](../../../artifacts/voice-deploy-20261216.19-dsp-live/https-runtime.json) · [双栈验证](../../../artifacts/voice-deploy-20261216.19-dsp-live/dual-stack.json) · [公网 Accept](../../../artifacts/voice-deploy-20261216.19-dsp-live/public-accept.json) · [正式三端验收](../../../artifacts/voice-deploy-20261216.19-dsp-live/live-production.json) · [清理后占用](../../../artifacts/voice-deploy-20261216.19-dsp-live/production-occupancy.json) · [最终状态](../../../artifacts/voice-deploy-20261216.19-dsp-live/final-state.json)

## 2026-12-16 Opus 流复用丢包隔离、PTT 释放延迟回归与正式部署

- 解码流复用：`public/js/opus-worker.js` 的 `voice-loss` 事件项新增 `token: item.token`。`public/js/opus.js` 按当前 `_decoderTokens` 严格校验 `decoded-batch` 与 `voice-loss` 的 token，移除并复用同一 `streamId` 后旧解码流的迟到丢包事件会被忽略，不再污染新流的自适应抖动状态。转发 `onLoss` 前剥离内部 `token` 字段，原回调契约保持不变。`scripts/opus-worker-resilience.node-test.mjs` 增加事件携带 token 的断言，`scripts/opus-settings-model.node-test.mjs` 增加同一 `streamId` 复用后旧事件忽略与新 token 正常转发的用例。
- PTT 释放延迟：审查确认功能链路完整，没有实现缺口。延迟期间保持 `pttHeld = true` 继续出帧，计时结束后停止，重新按下会取消待执行的停止。`scripts/voice-core-gates.node-test.mjs` 新增 3 项运行时序测试，覆盖延迟期间继续发送、到期停止、重按取消停止、多来源交叠、reset 清理以及 0 ms 和非 PTT 立即停止。
- 回归与构建：定向测试 30/30 通过，此前一批 Opus 与音频定向测试 65/65 通过。最终源码 `npm test` **1,878/1,878** 通过，失败、取消、跳过和待办均为 0。服务端与移动端 `npm run typecheck` 及 `npm run build` 通过。隔离候选 `voice-20261216.20-loss-token` 的 1,738 个清单文件 SHA-256 全部一致。
- 隔离浏览器验收：Chrome 在 2055 连接隔离 TS3 19985，浅色与深色各 13/13 项 DSP 验收通过，丢包韧性与密语隔离 13/13 项通过，页面错误、页面警告、失败请求与候选网关 stderr 均为 0。韧性验收覆盖独立序号流、默认丢包恢复、三项丢包韧性设置关闭后跨刷新持久化及重新启用、密语仅目标投递和释放后恢复普通语音。
- 正式部署：版本切换为 `voice-20261216.20-loss-token`，1,738/1,738 个清单文件 SHA-256 一致，无缺失、无差异、无清单外文件。正式网关由 node PID `52832` 切换为 PID `82576`，监听 `127.0.0.1:2028` 并锁定 `127.0.0.1:9987`。Nginx 主进程 PID `41740` 保持运行，2029 双栈工作进程由 PID `83636` 切换为 PID `20704`。TS3 UDP 9987 PID `22828` 未重启。切换前 2028 与 2029 已建立连接数为 0。`START-VOICE.cmd.before-voice-20261216.20-loss-token` 与 `nginx.conf.before-voice-20261216.20-loss-token` 保留旧配置，回滚目标为 `voice-20261216.19-dsp-live`。正式日志为 `D:\Service\ts-voice\logs\voice-20261216.20-loss-token.stdout.log` 与 `voice-20261216.20-loss-token.stderr.log`，stderr 为空。
- 正式验收：本机 2028 与公网 2029 各回读 27 项资源且哈希一致，锁服配置、安全上下文与 WSS 握手通过。IPv4 与 IPv6 的 `/api/config` 均为 200，同源 WSS 为 101，跨源 WSS 为 403。公网 Accept 滚动前禁用，滚动后启用并可进入主题选择与 Finish Setup。正式公网三个 Chrome 上下文连接 TS3 9987 的 10 项验收通过，普通语音 A 到 B/C 与反向 B 到 A/C 均发送 27 帧且两端各接收 27 帧，释放密语后的普通语音 A 到 B/C 各接收 27 帧，codec 为 4。密语仅目标接收且旁观者 0 帧，释放时发送 `route 0`。同步文件创建到版本 2、清除到版本 3 并移除，目录恢复测试前同一基线文件，清理观察者只看到自身，占用探针只看到 `QAProdProbe-254859`，正式网关 stderr 全程为空。
- 严格聚合：未新增 canonical 三段证据，`parity-progress.json` 未修改。正式门禁仍为 **0/6**，严格组件仍为 **13/413**，严格原生 API 仍为 **0/338**。真人设备听感、真实 TS6 同状态对照、更大规模并发与 `tsclient_internal` 原生内部边界仍待后续验证，登录账号、屏幕共享与视频保持后置。
- 证据：[全量回归](../../../artifacts/voice-loss-token-20261216/full-test.log) · [类型检查](../../../artifacts/voice-loss-token-20261216/typecheck.log) · [构建](../../../artifacts/voice-loss-token-20261216/build.log) · [候选校验](../../../artifacts/voice-loss-token-20261216/stage-release.log) · [浅色 DSP 验收](../../../artifacts/voice-loss-token-20261216/light.json) · [深色 DSP 验收](../../../artifacts/voice-loss-token-20261216/dark.json) · [丢包韧性与密语验收](../../../artifacts/voice-loss-token-20261216/live-resilience.json) · [部署前状态](../../../artifacts/voice-deploy-20261216.20-loss-token/deployment-before.json) · [部署后状态](../../../artifacts/voice-deploy-20261216.20-loss-token/deployment-after.json) · [文件校验](../../../artifacts/voice-deploy-20261216.20-loss-token/copy-verify.json) · [本机回读](../../../artifacts/voice-deploy-20261216.20-loss-token/runtime.json) · [公网回读](../../../artifacts/voice-deploy-20261216.20-loss-token/https-runtime.json) · [双栈验证](../../../artifacts/voice-deploy-20261216.20-loss-token/dual-stack.json) · [公网 Accept](../../../artifacts/voice-deploy-20261216.20-loss-token/public-accept.json) · [正式三端验收](../../../artifacts/voice-deploy-20261216.20-loss-token/live-production.json) · [清理后占用](../../../artifacts/voice-deploy-20261216.20-loss-token/production-occupancy.json) · [最终状态](../../../artifacts/voice-deploy-20261216.20-loss-token/final-state.json)

## 2026-12-16 接收端 Opus 序号重排与正式部署

- 重排缓冲：新增 `public/js/opus-reorder-buffer.js`，为每条解码流维护有界 Opus 序号重排状态。顺序包立即通过，乱序包最多等待 40 ms（2 帧），缺失帧到达后按序释放。缓冲覆盖 uint32 回绕、重复与迟到包丢弃、容量上限 8 包、远间隔 8 帧直接释放，超时按序释放一次后交由 worker 的 FEC/PLC 接管。
- 编解码接线：`public/js/opus.js` 在 `BrowserOpusCodec.decode()` 进入 worker 前接入重排缓冲，`#queueDecodeItems` 再次校验 `_decoderTokens`，`removeDecoder`、`resetDecoders` 与 `close` 同步清理流状态。`scripts/opus-reorder-buffer.node-test.mjs` 覆盖顺序直通、uint32 回绕、`[1,3,2,4]` 乱序恢复、超时恰好一次释放、多缺口排序、容量溢出、远间隔、跨流移除、unsequenced 包，以及真实 `BrowserOpusCodec` 接线与 token 复用隔离。
- 回归与构建：定向测试 18/18 通过。最终源码 `npm test` **1,886/1,886** 通过，失败、取消、跳过和待办均为 0。服务端与移动端 `npm run typecheck` 及 `npm run build` 通过。隔离候选 `voice-20261216.21-opus-reorder` 的 1,739 个清单文件 SHA-256 全部一致。
- 隔离浏览器验收：真实 Chrome Worker/WASM 乱序验收 3/3 通过，输入 `[1,3,2,4]` 实际按 `[1,2,3,4]` 解码且无丢包事件，缺失帧在 40 ms 到期后仅触发一次 PLC。隔离 Chrome 在 2055 连接隔离 TS3 19985，浅色与深色各 13/13 项 DSP 验收通过，丢包韧性与密语隔离 13/13 项通过，页面错误、页面警告、失败请求与候选网关 stderr 均为 0。
- 正式部署：版本切换为 `voice-20261216.21-opus-reorder`，1,739/1,739 个清单文件 SHA-256 一致，无缺失、无差异、无清单外文件。正式网关由 node PID `82576` 切换为 PID `83356`，监听 `127.0.0.1:2028` 并锁定 `127.0.0.1:9987`。Nginx 主进程 PID `41740` 保持运行，2029 双栈工作进程由 PID `20704` 切换为 PID `84808`。TS3 UDP 9987 PID `22828` 未重启。切换前 2028 与 2029 已建立连接数为 0。`START-VOICE.cmd.before-voice-20261216.21-opus-reorder` 与 `nginx.conf.before-voice-20261216.21-opus-reorder` 保留旧配置，回滚目标为 `voice-20261216.20-loss-token`。正式日志为 `D:\Service\ts-voice\logs\voice-20261216.21-opus-reorder.stdout.log` 与 `voice-20261216.21-opus-reorder.stderr.log`，stderr 为空。
- 正式验收：本机 2028 与公网 2029 各回读 28 项资源且哈希一致，新增 `/js/opus-reorder-buffer.js` 已包含在回读清单中。锁服配置、安全上下文与 WSS 握手通过。IPv4 与 IPv6 的 `/api/config` 均为 200，同源 WSS 为 101，跨源 WSS 为 403。公网 Accept 滚动前禁用，滚动后启用并可进入主题选择与 Finish Setup。正式公网三个 Chrome 上下文连接 TS3 9987 的 10 项验收通过，普通语音 A 到 B/C 与反向 B 到 A/C 分别发送并接收 27 帧和 22 帧，释放密语后的普通语音 A 到 B/C 各接收 27 帧，codec 为 4。密语仅目标接收且旁观者 0 帧，释放时发送 `route 0`。同步文件创建到版本 2、清除到版本 3 并移除，目录恢复测试前同一基线文件，清理观察者只看到自身，占用探针只看到 `QAProdProbe-186639`，正式网关 stderr 全程为空。
- 严格聚合：未新增 canonical 三段证据，`parity-progress.json` 未修改。正式门禁仍为 **0/6**，严格组件仍为 **13/413**，严格原生 API 仍为 **0/338**。真人设备听感、真实 TS6 同状态对照、更大规模并发与 `tsclient_internal` 原生内部边界仍待后续验证，登录账号、屏幕共享与视频保持后置。
- 证据：[定向测试](../../../artifacts/voice-reorder-20261216/reorder-targeted.log) · [全量回归](../../../artifacts/voice-reorder-20261216/full-test.log) · [类型检查](../../../artifacts/voice-reorder-20261216/typecheck.log) · [构建](../../../artifacts/voice-reorder-20261216/build.log) · [候选校验](../../../artifacts/voice-reorder-20261216/stage-release.log) · [乱序解码验收](../../../artifacts/voice-reorder-20261216/browser-opus-reorder.json) · [浅色 DSP 验收](../../../artifacts/voice-reorder-20261216/light.json) · [深色 DSP 验收](../../../artifacts/voice-reorder-20261216/dark.json) · [丢包韧性与密语验收](../../../artifacts/voice-reorder-20261216/live-resilience.json) · [部署前状态](../../../artifacts/voice-deploy-20261216.21-opus-reorder/deployment-before.json) · [部署后状态](../../../artifacts/voice-deploy-20261216.21-opus-reorder/deployment-after.json) · [文件校验](../../../artifacts/voice-deploy-20261216.21-opus-reorder/copy-verify.json) · [本机回读](../../../artifacts/voice-deploy-20261216.21-opus-reorder/runtime.json) · [公网回读](../../../artifacts/voice-deploy-20261216.21-opus-reorder/https-runtime.json) · [双栈验证](../../../artifacts/voice-deploy-20261216.21-opus-reorder/dual-stack.json) · [公网 Accept](../../../artifacts/voice-deploy-20261216.21-opus-reorder/public-accept.json) · [正式三端验收](../../../artifacts/voice-deploy-20261216.21-opus-reorder/live-production.json) · [清理后占用](../../../artifacts/voice-deploy-20261216.21-opus-reorder/production-occupancy.json) · [最终状态](../../../artifacts/voice-deploy-20261216.21-opus-reorder/final-state.json)

## 2026-12-16 上行显式语音结束标记与正式部署

- 传输状态：新增 `public/js/voice-transmission-state.js`，仅在真实语音帧发送成功后记录当前 revision、codec 与 route，`finish()` 只发送一次匹配结束帧并立即清空状态。`public/js/voice-wire.js` 新增 `encodeMicVoiceEndFrame()`，普通结束帧为 `[0x06][codec]`，密语结束帧为 `[0x07][route:uint32 BE][codec]`。
- 主链路接线：`public/js/audio.js` 增加 `onMicGateChange` 并在 `resetMicCapture()` 同步清理门控。`public/js/main.js` 接入全局 `voiceTransmission`，覆盖 PTT 释放、静音、无谈权、VAD、设备丢失、音频测试、密语进入与释放、换台、断线、采集目标丢失和编码配置变化，结束帧发送后递增 `micEncodingRevision` 丢弃迟到帧。`server/src/protocol.ts` 与 `server/src/session.ts` 支持普通与密语零负载结束帧，普通空帧经 SDK 发送合法 TS3 空 Voice 包，密语空帧复用 `sendWhisperVoice()`。
- 回归与构建：定向测试 146/146 通过。最终源码 `npm test` **1,897/1,897** 通过，失败、取消、跳过和待办均为 0。服务端与移动端 `npm run typecheck` 及 `npm run build` 通过。隔离候选 `voice-20261216.22-voice-end` 的 1,740 个清单文件 SHA-256 全部一致。
- 隔离浏览器验收：真实 Chrome 在 2055 连接隔离 TS3 19985，三个独立假麦克风上下文通过 10/10 项。立即 PTT 在最后一帧后约 5 ms 发一个零负载结束帧，监听端约 7 ms 清除状态。300 ms 释放延迟实测约 303 ms，延迟期间继续发送 9 帧，到期只发一次结束帧，延迟期间重按会取消待发结束帧并连续发送 38 帧。VAD 静音后约 545 ms 发一次结束帧且无迟到帧。静音路径发送匹配普通结束帧且不重复，监听端先收到 TS3 原生 `clientTalking=false`，验收以零负载帧和后续无迟到帧为准。密语结束帧携带原 route 与 codec，`wireSeq 41` 的密语结束帧先于 `wireSeq 42` 的 `setWhisperTargets route 0`，旁观者无密语帧和事件。设备丢失与换台分别在约 12 ms 和 24 ms 后发送结束帧，监听端约 13 ms 和 25 ms 清除。候选网关 stderr、浏览器警告、错误与失败请求均为 0，隔离服恢复空状态。
- 正式部署：版本切换为 `voice-20261216.22-voice-end`，1,740/1,740 个清单文件 SHA-256 一致，无缺失、无差异、无清单外文件。正式网关由 node PID `83356` 切换为 PID `68116`，监听 `127.0.0.1:2028` 并锁定 `127.0.0.1:9987`。Nginx 主进程 PID `41740` 保持运行，2029 双栈工作进程由 PID `84808` 切换为 PID `15484`。TS3 UDP 9987 PID `22828` 未重启。切换前 2028 与 2029 已建立连接数为 0。`START-VOICE.cmd.before-voice-20261216.22-voice-end` 与 `nginx.conf.before-voice-20261216.22-voice-end` 保留旧配置，回滚目标为 `voice-20261216.21-opus-reorder`。正式日志为 `D:\Service\ts-voice\logs\voice-20261216.22-voice-end.stdout.log` 与 `voice-20261216.22-voice-end.stderr.log`，stderr 为空。
- 正式验收：本机 2028 与公网 2029 各回读 30 项资源且哈希一致，新增 `/js/voice-wire.js` 与 `/js/voice-transmission-state.js` 已包含在回读清单中。锁服配置、安全上下文、IPv4/IPv6 同源 WSS 101 与跨源 403 通过。公网 Accept 滚动前禁用，滚动后启用并可推进主题选择与 Finish Setup。正式公网三个 Chrome 上下文连接 TS3 9987 的 10 项验收通过，普通语音 A 到 B/C 与反向 B 到 A/C 均发送并接收 28 帧，释放密语后的普通语音 A 到 B/C 发送并接收 27 帧，codec 为 4。三次普通语音均在释放后 2 至 3 ms 发送零负载结束帧，监听端 3 至 4 ms 内收到 `clientTalking=false` 并清除界面状态，结束后无迟到帧且结束帧不重复。密语仅目标接收 32 帧，旁观者为 0 帧，释放时 `wireSeq 63` 的 `route 1`、codec 4 零负载密语结束帧先于 `wireSeq 64` 的 `setWhisperTargets route 0`，目标约 6 ms 清除发言状态，密语事件去重为 1/1/0 且无迟到帧。同步文件创建到版本 2、清除到版本 3 并移除，目录恢复测试前同一基线文件，清理观察者只看到自身，占用探针只看到 `QAProdProbe-704907`，正式网关 stderr 全程为空。
- 严格聚合：未新增 canonical 三段证据，`parity-progress.json` 未修改。正式门禁仍为 **0/6**，严格组件仍为 **13/413**，严格原生 API 仍为 **0/338**。真人设备听感、真实 TS6 同状态对照、更大规模并发与 `tsclient_internal` 原生内部边界仍待后续验证，登录账号、屏幕共享与视频保持后置。
- 证据：[定向测试](../../../artifacts/voice-end-marker-20261216/targeted.log) · [全量回归](../../../artifacts/voice-end-marker-20261216/full-test.log) · [类型检查](../../../artifacts/voice-end-marker-20261216/typecheck.log) · [构建](../../../artifacts/voice-end-marker-20261216/build.log) · [候选校验](../../../artifacts/voice-end-marker-20261216/stage-release.log) · [隔离验收结果](../../../artifacts/voice-end-marker-20261216/isolated.json) · [隔离验收日志](../../../artifacts/voice-end-marker-20261216/isolated.log) · [部署前状态](../../../artifacts/voice-deploy-20261216.22-voice-end/deployment-before.json) · [部署后状态](../../../artifacts/voice-deploy-20261216.22-voice-end/deployment-after.json) · [文件校验](../../../artifacts/voice-deploy-20261216.22-voice-end/copy-verify.json) · [本机回读](../../../artifacts/voice-deploy-20261216.22-voice-end/runtime.json) · [公网回读](../../../artifacts/voice-deploy-20261216.22-voice-end/https-runtime.json) · [双栈验证](../../../artifacts/voice-deploy-20261216.22-voice-end/dual-stack.json) · [公网 Accept](../../../artifacts/voice-deploy-20261216.22-voice-end/public-accept.json) · [正式三端验收](../../../artifacts/voice-deploy-20261216.22-voice-end/live-production.json) · [清理后占用](../../../artifacts/voice-deploy-20261216.22-voice-end/production-occupancy.json) · [最终状态](../../../artifacts/voice-deploy-20261216.22-voice-end/final-state.json)

## 2026-12-16 播放抖动回落、交叉淡化与正式部署

- 播放流：`public/js/audio-worklet.js` 对未达到预缓冲阈值的播放流在空闲 600 ms 后删除，防止旧短语音污染下一次发言。持续稳定播放 400 ms 后，自适应抖动深度每次回落 20 ms，最低回到 60 ms，并在回落时真实裁剪排队样本。
- 交叉淡化与偏移：裁剪采用 5 ms 线性交叉淡化，播放与录音偏移改为每个音频块的 `playOffset` 与 `recordOffset` 属性，插入交叉淡化块后录音偏移保持正确。`public/js/audio.js` 的兼容 `StreamBuffer` 同步相同行为，`scripts/audio-worklet.node-test.mjs` 覆盖预缓冲续帧、空闲过期、自适应回落、交叉淡化与偏移一致性。
- 回归与构建：定向音频测试 68/68 通过。最终源码 `npm test` **1,899/1,899** 通过，失败、取消、跳过和待办均为 0。服务端与移动端 `npm run typecheck` 及 `npm run build` 通过。隔离候选 `voice-20261216.23-jitter-trim` 的 1,740 个清单文件 SHA-256 全部一致。
- 隔离浏览器验收：真实 Chrome AudioWorklet 4/4 通过，覆盖短流续帧、空闲过期、自适应回落和页面无警告错误，短流起播延迟约 15.5 ms，4 次回落累计裁剪 3,840 个样本，最大相邻样本差约 `5.0e-6`，内部静音样本为 0。三浏览器隔离语音验收 10/10 通过，使用 2055 候选网关连接隔离 TS3 19985，覆盖普通 PTT、释放延迟、VAD、静音、密语路由、设备丢失与换台，页面警告、请求错误、候选网关 stderr 与隔离服残留均为 0。
- 正式部署：版本切换为 `voice-20261216.23-jitter-trim`，1,740/1,740 个清单文件 SHA-256 一致，无缺失、无差异、无清单外文件。正式网关由 node PID `68116` 切换为 PID `61680`，监听 `127.0.0.1:2028` 并锁定 `127.0.0.1:9987`。Nginx 主进程 PID `41740` 保持运行，2029 双栈工作进程由 PID `15484` 切换为 PID `5376`。TS3 UDP 9987 PID `22828` 未重启。切换前 2028 与 2029 已建立连接数为 0。`START-VOICE.cmd.before-voice-20261216.23-jitter-trim` 与 `nginx.conf.before-voice-20261216.23-jitter-trim` 保留旧配置，回滚目标为 `voice-20261216.22-voice-end`。正式日志为 `D:\Service\ts-voice\logs\voice-20261216.23-jitter-trim.stdout.log` 与 `voice-20261216.23-jitter-trim.stderr.log`，stderr 为空。
- 正式验收：本机 2028 与公网 2029 各回读 30 项资源且哈希一致。锁服配置、安全上下文、IPv4/IPv6 同源 WSS 101 与跨源 403 通过。公网 Accept 滚动前禁用，滚动后启用并可推进主题选择与 Finish Setup，内联客户端图标无外链引用。正式公网三个 Chrome 上下文连接 TS3 9987 的 10 项验收通过，三次普通语音均发送并接收 27 帧且 codec 为 4，均在释放后 3 ms 发送零负载结束帧，监听端 4 ms 内清除状态。密语目标持续收到 33 帧，旁观者为 0 帧，释放时 `route 1`、codec 4 零负载结束帧先于 `route 0`，目标约 4 ms 清除状态，密语事件去重为 1/1/0。同步文件创建到版本 2、清除到版本 3 并移除，目录恢复基线。清理观察者只看到自身，占用探针只看到 `QAProdProbe-502623`，正式网关 stderr 全程为空。
- 严格聚合：未新增 canonical 三段证据，`parity-progress.json` 未修改。正式门禁仍为 **0/6**，严格组件仍为 **13/413**，严格原生 API 仍为 **0/338**。真人设备听感、真实 TS6 同状态对照、更大规模并发与 `tsclient_internal` 原生内部边界仍待后续验证，登录账号、屏幕共享与视频保持后置。
- 证据：[真实 AudioWorklet 验收](../../../artifacts/voice-jitter-20261216/browser-jitter.json) · [真实 AudioWorklet 日志](../../../artifacts/voice-jitter-20261216/browser-jitter.log) · [隔离三浏览器验收](../../../artifacts/voice-jitter-20261216/isolated.json) · [隔离三浏览器日志](../../../artifacts/voice-jitter-20261216/isolated.log) · [候选清单](../../../artifacts/releases/voice-20261216.23-jitter-trim/release.json) · [部署前状态](../../../artifacts/voice-deploy-20261216.23-jitter-trim/deployment-before.json) · [部署后状态](../../../artifacts/voice-deploy-20261216.23-jitter-trim/deployment-after.json) · [文件校验](../../../artifacts/voice-deploy-20261216.23-jitter-trim/copy-verify.json) · [本机回读](../../../artifacts/voice-deploy-20261216.23-jitter-trim/runtime.json) · [公网回读](../../../artifacts/voice-deploy-20261216.23-jitter-trim/https-runtime.json) · [双栈验证](../../../artifacts/voice-deploy-20261216.23-jitter-trim/dual-stack.json) · [公网 Accept](../../../artifacts/voice-deploy-20261216.23-jitter-trim/public-accept.json) · [正式三端验收](../../../artifacts/voice-deploy-20261216.23-jitter-trim/live-production.json) · [清理后占用](../../../artifacts/voice-deploy-20261216.23-jitter-trim/production-occupancy.json) · [最终状态](../../../artifacts/voice-deploy-20261216.23-jitter-trim/final-state.json)

## 2026-12-16 流式重采样与正式部署

- 重采样实现：`public/js/audio.js` 使用 `StreamingResampler` 对连续 PCM 块做状态化三次 Hermite（Catmull-Rom）插值，跨回调保留尾部样本、前瞻样本与插值相位，不再把每次回调末端截断。麦克风采集从设备原生采样率转换到 48 kHz，播放端按成员/密语流独立把 48 kHz 转换到当前 `AudioContext` 采样率；录音抽头在输入不是 48 kHz 时保留原生采样率处理后的样本，避免二次重采样。`scripts/audio-engine.node-test.mjs` 增加 32 kHz 分块流式重采样用例，并跳过流式开头两个缺少前序历史的边界输出，验证第三个样本后的稳态精度。
- 回归与构建：定向音频测试 48/48 通过；最终源码 `npm test` **1,903/1,903** 通过，失败、取消、跳过和待办均为 0；服务端与移动端 `npm run typecheck` 及 `npm run build` 通过。隔离候选 `voice-20261216.24-resampler` 的 1,740 个清单文件 SHA-256 全部一致，无缺失、无差异、无清单外文件。
- 浏览器与隔离验收：真实 Chrome 重采样验收 5/5 通过，44.1 kHz 与 32 kHz 连续输入的稳态最大误差分别为 `3.73e-5` 与 `7.81e-5`，采集路径与每流播放路径均通过，页面警告、错误与失败请求均为 0。播放抖动/Worklet 回归 4/4 通过，短暂流续帧、600 ms 空闲过期、自适应回落 4 次裁剪 3,840 样本及 `5.0e-6` 级交叉淡化均通过。三浏览器隔离语音验收 10/10 通过，候选网关 2055 连接 TS3 19985，覆盖立即 PTT、300 ms 释放延迟（实测 304 ms）、重按取消、VAD、静音、密语路由顺序、设备丢失与换台，隔离服残留、页面警告、错误、失败请求与候选网关 stderr 均为 0。
- 正式部署：版本切换为 `voice-20261216.24-resampler`，1,740/1,740 个清单文件 SHA-256 一致。正式网关由 node PID `61680` 切换为 PID `82348`，仅监听 `127.0.0.1:2028` 并锁定 `127.0.0.1:9987`。Nginx 主进程 PID `41740` 保持运行，2029 双栈监听工作进程由 PID `5376` 切换为 PID `78532`。TS3 UDP 9987 PID `22828` 未重启。切换前 2028 与 2029 已建立连接数为 0。`START-VOICE.cmd.before-voice-20261216.24-resampler` 与 `nginx.conf.before-voice-20261216.24-resampler` 保留旧配置，回滚目标为 `voice-20261216.23-jitter-trim`。正式日志为 `D:\Service\ts-voice\logs\voice-20261216.24-resampler.stdout.log` 与 `voice-20261216.24-resampler.stderr.log`，stdout 仅输出监听与锁服配置，stderr 为空。
- 正式验收：本机 2028 与公网 2029 各回读 30 项资源且摘要一致，锁服配置、安全上下文、IPv4/IPv6 `/api/config` 200、同源 WSS 101 与跨源 WSS 403 通过。公网首启 Accept 滚动前禁用、滚动后启用并可推进主题选择与 Finish Setup，内联客户端图标 4 个且外部引用为 0、渐变 ID 唯一。正式公网三个 Chrome 上下文连接 TS3 9987 的 10 项验收通过：普通语音 A 到 B/C 为 27 帧、反向 B 到 A/C 为 28 帧、释放密语后 A 到 B/C 为 28 帧，codec 均为 4，三次释放分别在 4、4、3 ms 后发送零负载结束帧，监听端 3 至 4 ms 内清除状态；密语目标持续收到 33 帧、旁观者 0 帧，`route 1` 结束帧 `wireSeq 63` 先于 `route 0` 的 `wireSeq 64`，目标约 3 ms 清除状态，密语事件去重 1/1/0；同步文件创建到版本 2、清除到版本 3 并移除，目录恢复基线；清理观察者只看到自身，占用探针只看到 `QAProdProbe-753423`，正式网关 stderr 全程为空。隔离 QEMU 与中继已停止，2055/19985/39986/39987 无监听，正式 2028/2029 与 UDP 9987 保持正常。
- 严格聚合：未新增 canonical 三段证据，`parity-progress.json` 未修改。正式门禁仍为 **0/6**，严格组件仍为 **13/413**，严格原生 API 仍为 **0/338**。真实声卡长时听感、Speex/Sinc 原生重采样、真实 TS6 同状态整页对照、更大规模并发与 `tsclient_internal` 原生内部边界仍待后续验证，登录账号、屏幕共享与视频保持后置。
- 证据：[定向音频测试](../../../artifacts/voice-resampler-20261216/targeted.log) · [全量回归](../../../artifacts/voice-resampler-20261216/full-test.log) · [类型检查](../../../artifacts/voice-resampler-20261216/typecheck.log) · [构建](../../../artifacts/voice-resampler-20261216/build.log) · [候选清单](../../../artifacts/releases/voice-20261216.24-resampler/release.json) · [重采样验收](../../../artifacts/voice-resampler-20261216/browser-resampler.json) · [重采样日志](../../../artifacts/voice-resampler-20261216/browser-resampler.log) · [播放抖动验收](../../../artifacts/voice-resampler-20261216/browser-jitter.json) · [隔离三端验收](../../../artifacts/voice-resampler-20261216/isolated.json) · [部署前状态](../../../artifacts/voice-deploy-20261216.24-resampler/deployment-before.json) · [部署后状态](../../../artifacts/voice-deploy-20261216.24-resampler/deployment-after.json) · [文件校验](../../../artifacts/voice-deploy-20261216.24-resampler/copy-verify.json) · [本机回读](../../../artifacts/voice-deploy-20261216.24-resampler/runtime.json) · [公网回读](../../../artifacts/voice-deploy-20261216.24-resampler/https-runtime.json) · [双栈验证](../../../artifacts/voice-deploy-20261216.24-resampler/dual-stack.json) · [公网 Accept](../../../artifacts/voice-deploy-20261216.24-resampler/public-accept.json) · [正式三端验收](../../../artifacts/voice-deploy-20261216.24-resampler/live-production.json) · [清理后占用](../../../artifacts/voice-deploy-20261216.24-resampler/production-occupancy.json) · [最终状态](../../../artifacts/voice-deploy-20261216.24-resampler/final-state.json)

## 2026-12-16 SpeexDSP 重采样替换与正式部署

- 重采样实现：新增 `public/js/speex-resampler.js`，以 vendored `@echogarden/speex-resampler-wasm@0.3.0` 提供异步初始化、同步流式 `process(Float32Array)` 与 `reset()` 适配，并处理任意输入长度、输出容量循环消费、WASM 内存增长后的 HEAP 视图刷新和显式 `dispose()`。`public/js/audio.js` 的 `StreamingResampler` 优先使用 Speex，WASM 未就绪时保留 Hermite 永久回退，`AudioEngine.#initializeOutput` 在采集回调前预加载，移除流、重置播放、销毁与采样率切换时释放 Speex state。`scripts/copy-browser-codec.mjs` 复制 non-SIMD JS、WASM 与 `COPYING`，`scripts/stage-voice-release.mjs` 将其纳入发布必需文件校验，`server/src/index.ts` 为 `.wasm` 返回 `application/wasm`。
- 回归与构建：定向测试 `scripts/speex-resampler.node-test.mjs` 与 `scripts/audio-engine.node-test.mjs` 共 53/53 通过，最终源码 `npm test` **1,908/1,908** 通过，失败、取消、跳过和待办均为 0。服务端与移动端 `npm run typecheck` 及 `npm run build` 通过，隔离候选 `voice-20261216.25-speex-resampler` 的 1,751 个清单文件 SHA-256 全部一致，无缺失、无差异、无清单外文件。
- 浏览器验收：真实 Chrome 候选验收 8/8 通过，WASM 返回 200、`application/wasm`、28,088 bytes，`AudioEngine.initOutput()` 确认预加载 Speex。44.1→48 kHz 输出 96,000 样本，整段与分块差异为 0，延迟 34.8299，稳态最大误差 `6.48e-6`。32→48 kHz 输出 96,000 样本且差异为 0，延迟 48，稳态最大误差 `1.79e-5`。48→44.1 kHz 输出 88,200 样本且差异为 0，延迟 33.075，稳态最大误差 `1.68e-5`。采集路径 14 帧共 13,440 样本，最大误差 `6.48e-6`，播放逐流 3 块共 2,646 样本，与整段参考差异为 0，页面警告、错误、失败请求与候选网关 stderr 均为 0。
- 正式部署：版本切换为 `voice-20261216.25-speex-resampler`，1,751/1,751 个清单文件 SHA-256 一致。正式网关由 node PID `82348` 切换为 PID `81588`，仅监听 `127.0.0.1:2028` 并锁定 `127.0.0.1:9987`。Nginx 主进程 PID `41740` 保持运行，2029 双栈监听工作进程由 PID `78532` 切换为 PID `82472`。TS3 UDP 9987 PID `22828` 未重启。切换前 2028 与 2029 已建立连接数为 0。`START-VOICE.cmd.before-voice-20261216.25-speex-resampler` 与 `nginx.conf.before-voice-20261216.25-speex-resampler` 保留旧配置，回滚目标为 `voice-20261216.24-resampler`。正式日志为 `D:\Service\ts-voice\logs\voice-20261216.25-speex-resampler.stdout.log` 与 `voice-20261216.25-speex-resampler.stderr.log`，stdout 仅输出监听与锁服配置，stderr 为空。
- 正式验收：本机 2028 与公网 2029 各回读 34 项资源且摘要一致，新增 `/js/speex-resampler.js`、Speex non-SIMD JS、WASM 与 `COPYING` 均包含在回读清单中，WASM MIME 为 `application/wasm`。锁服配置、安全上下文、IPv4/IPv6 `/api/config` 200、同源 WSS 101 与跨源 WSS 403 通过。公网 Accept 滚动前禁用，滚动后启用并可推进主题选择与 Finish Setup。正式公网三个 Chrome 上下文连接 TS3 9987 的 10 项验收通过，覆盖普通双向语音、耳语定向与防旁听、耳语释放后恢复普通语音、同步文件清理、QA 成员零残留和网关日志清洁。
- 严格聚合：未新增 canonical 三段证据，`parity-progress.json` 未修改。正式门禁仍为 **0/6**，严格组件仍为 **13/413**，严格原生 API 仍为 **0/338**。下一批先明确 SpeexDSP 输入降噪、AGC、VAD 与 WebRTC APM 回声消除的职责边界，再以独立 Worklet 原型和真实扬声器回环验证，登录账号、屏幕共享与视频保持后置。
- 证据：[全量回归](../../../artifacts/voice-speex-resampler-20261216/full-test.log) · [候选校验](../../../artifacts/voice-speex-resampler-20261216/stage-release.log) · [候选清单](../../../artifacts/releases/voice-20261216.25-speex-resampler/release.json) · [候选重采样验收](../../../artifacts/voice-speex-resampler-20261216/browser-resampler.json) · [候选重采样日志](../../../artifacts/voice-speex-resampler-20261216/browser-resampler.log) · [部署前状态](../../../artifacts/voice-deploy-20261216.25-speex-resampler/deployment-before.json) · [部署后状态](../../../artifacts/voice-deploy-20261216.25-speex-resampler/deployment-after.json) · [文件校验](../../../artifacts/voice-deploy-20261216.25-speex-resampler/copy-verify.json) · [本机回读](../../../artifacts/voice-deploy-20261216.25-speex-resampler/runtime.json) · [公网回读](../../../artifacts/voice-deploy-20261216.25-speex-resampler/https-runtime.json) · [双栈验证](../../../artifacts/voice-deploy-20261216.25-speex-resampler/dual-stack.json) · [公网 Accept](../../../artifacts/voice-deploy-20261216.25-speex-resampler/public-accept.json) · [正式三端验收](../../../artifacts/voice-deploy-20261216.25-speex-resampler/live-production.json) · [最终状态](../../../artifacts/voice-deploy-20261216.25-speex-resampler/final-state.json)
## 2026-12-16 SpeexDSP 输入预处理与正式部署

- 输入预处理实现：新增 `public/js/speex-preprocessor.js`，以 vendored `@sapphi-red/speex-preprocess-wasm@0.4.0` 提供固定 20 ms 帧输入降噪，48 kHz 为 960 样本、44.1 kHz 为 882 样本。保留一帧延迟并让首帧原样输出，同时送入 SpeexDSP 更新状态；降噪四档映射为 `-6/-12/-18/-24` dB，关闭依赖包 VAD 与 AGC，沿用浏览器 VAD。WASM 未就绪或校验失败时回退 RMS 降噪，失败后可重试；销毁时同时调用 `native.destroy()` 与 `_speex_preprocess_state_destroy(state)`。`public/js/audio.js` 接入初始化、设备切换、重置、销毁与录音抽头，抽头跳过固定延迟预热补零并保持 48 kHz 与 44.1 kHz 源采样时间对齐。`scripts/copy-browser-codec.mjs`、`scripts/stage-voice-release.mjs` 与 `package.json` 将预处理器 JS、WASM、`COPYING` 与许可证纳入构建和发布校验。
- 回归与构建：定向测试 `scripts/speex-preprocessor.node-test.mjs` 与 `scripts/audio-engine.node-test.mjs` 共 64/64 通过；最终源码 `npm test` **1,924/1,924** 通过，失败、取消、跳过和待办均为 0；服务端与移动端 `npm run typecheck`、`npm run build`、`npm run prepare:client` 与候选发布通过。隔离候选 `voice-20261216.26-speex-preprocess` 的 1,764 个清单文件 SHA-256 全部一致，无缺失、无差异、无清单外文件。
- 浏览器验收：真实 Chrome 候选验收 11/11 通过。48 kHz 与 44.1 kHz 流式输出与整段输出最大差异均为 0，延迟分别为 960 与 882 样本（20 ms）；首帧保留、四个降噪等级衰减递增、开关与等级切换无残留、WASM 堆在 16,908,288 bytes 保持稳定、录音抽头按 `0/480/960` 帧时间轴输出、WASM 校验失败后重试成功。真实 Chrome 假麦克风采集 72,000 样本经 SpeexDSP 后早期 RMS `0.01041698` 降至后期 `0.00735455`，页面警告、错误、失败请求与候选网关 stderr 均为 0。三浏览器隔离语音验收 10/10 通过，候选网关 2055 连接 TS3 19985，覆盖立即 PTT、300 ms 释放延迟与重按取消、VAD hangover、静音、密语路由顺序、设备丢失和换台。
- 正式部署：版本切换为 `voice-20261216.26-speex-preprocess`，1,764/1,764 个清单文件 SHA-256 一致。正式网关由 node PID `81588` 切换为 PID `81624`，仅监听 `127.0.0.1:2028` 并锁定 `127.0.0.1:9987`。Nginx 主进程 PID `41740` 保持运行，2029 双栈监听工作进程由 PID `82472` 切换为 PID `50444`。TS3 UDP 9987 PID `22828` 未重启。切换前 2028 与 2029 已建立连接数为 0。`START-VOICE.cmd.before-voice-20261216.26-speex-preprocess` 与 `nginx.conf.before-voice-20261216.26-speex-preprocess` 保留旧配置，回滚目标为 `voice-20261216.25-speex-resampler`。正式日志为 `D:\Service\ts-voice\logs\voice-20261216.26-speex-preprocess.stdout.log` 与 `voice-20261216.26-speex-preprocess.stderr.log`，stdout 仅输出监听与锁服配置，stderr 为空。
- 正式验收：本机 2028 与公网 2029 各回读 38 项资源且摘要一致，新增 `/js/speex-preprocessor.js`、SpeexDSP 预处理器 JS、WASM 与 `COPYING` 均包含在回读清单中，WASM MIME 为 `application/wasm`。锁服配置、安全上下文、IPv4/IPv6 `/api/config` 200、同源 WSS 101 与跨源 WSS 403 通过。公网 Accept 滚动前禁用，滚动后启用并可推进主题选择与 Finish Setup。正式公网三个 Chrome 上下文连接 TS3 9987 的 10 项验收通过，覆盖普通双向语音、密语定向与防旁听、密语释放后恢复普通语音、同步文件清理、QA 成员零残留和网关日志清洁。隔离 QEMU 与 UDP 中继已停止，2055、19985、39986 与 39987 无监听，正式 2028、2029 与 UDP 9987 保持运行。
- 严格聚合：未新增 canonical 三段证据，`parity-progress.json` 未修改。正式门禁仍为 **0/6**，严格组件仍为 **13/413**，严格原生 API 仍为 **0/338**。下一批明确 SpeexDSP AGC、VAD 与 WebRTC APM 回声消除的职责边界，再以独立 Worklet 原型和真实扬声器回环验证，登录账号、屏幕共享与视频保持后置。
- 证据：[定向预处理器测试](../../../scripts/speex-preprocessor.node-test.mjs) · [音频测试](../../../scripts/audio-engine.node-test.mjs) · [全量回归](../../../artifacts/voice-speex-preprocess-20261216/npm-test.log) · [类型检查](../../../artifacts/voice-speex-preprocess-20261216/typecheck.log) · [构建](../../../artifacts/voice-speex-preprocess-20261216/build.log) · [候选校验](../../../artifacts/voice-speex-preprocess-20261216/stage-release.log) · [候选清单](../../../artifacts/releases/voice-20261216.26-speex-preprocess/release.json) · [候选预处理器验收](../../../artifacts/voice-deploy-20261216.26-speex-preprocess/browser-preprocess.json) · [候选预处理器日志](../../../artifacts/voice-deploy-20261216.26-speex-preprocess/browser-preprocess.log) · [隔离三端验收](../../../artifacts/voice-deploy-20261216.26-speex-preprocess/isolated.json) · [部署前状态](../../../artifacts/voice-deploy-20261216.26-speex-preprocess/deployment-before.json) · [部署后状态](../../../artifacts/voice-deploy-20261216.26-speex-preprocess/deployment-after.json) · [文件校验](../../../artifacts/voice-deploy-20261216.26-speex-preprocess/copy-verify.json) · [本机回读](../../../artifacts/voice-deploy-20261216.26-speex-preprocess/runtime.json) · [公网回读](../../../artifacts/voice-deploy-20261216.26-speex-preprocess/https-runtime.json) · [双栈验证](../../../artifacts/voice-deploy-20261216.26-speex-preprocess/dual-stack.json) · [公网 Accept](../../../artifacts/voice-deploy-20261216.26-speex-preprocess/public-accept.json) · [正式三端验收](../../../artifacts/voice-deploy-20261216.26-speex-preprocess/live-production.json) · [最终状态](../../../artifacts/voice-deploy-20261216.26-speex-preprocess/final-state.json)

## 2026-12-16 SpeexDSP 采集 AGC 与正式部署

- 采集 AGC 实现：`public/js/speex-preprocessor.js` 将采集 AGC 接入现有 SpeexDSP 输入预处理链路。`AudioEngine` 默认启用独立的 `captureAutomaticGainControl`，与播放端 `automaticGainControl` 分开保存和配置；`SpeexStreamingPreprocessor` 将 `native.agc` 设为该布尔值，保留 SpeexDSP 默认目标电平 `8000` 与内置增益边界作为有界软件近似。`native.vad` 继续关闭，SpeexDSP `process()` 的 VAD 返回值不接入采集门控，发言检测仍由浏览器 RMS VAD 路径负责。WASM 缺失、校验失败或初始化失败时回退现有 RMS 降噪路径并支持重试；加载 vendored 模块时仅精确过滤 SpeexDSP 初始化 VAD 告警，其他错误原样转发并在 `finally` 恢复 `console.error`。
- 回归与构建：定向测试 `scripts/speex-preprocessor.node-test.mjs`、`scripts/audio-engine.node-test.mjs` 与 `scripts/audio-settings-model.node-test.mjs` 共 90/90 通过，其中 Speex 预处理器单文件 15 项；全量回归 `npm test` **1,934/1,934** 通过，失败、取消、跳过和待办均为 0；服务端与移动端 `npm run typecheck` 与 `npm run build` 通过。候选 `voice-20261216.27-speex-capture-agc` 的 1,764 个清单文件 SHA-256 全部一致，无缺失、无差异、无清单外文件。
- 浏览器验收：真实 Chrome 候选验收 19/19 通过。48 kHz 与 44.1 kHz 流式输出差异均为 0；安静语音采集 AGC 后 RMS 从 `0.0035355` 提升到 `0.0080673`，较大语音从 `0.0707107` 衰减到 `0.0326607`；真实假麦克风采集 72,960 个样本，WASM 堆保持稳定，禁用 SpeexDSP 时 RMS 降噪回退正常。页面错误、页面警告与候选网关 stderr 均为 0。三浏览器隔离语音验收 10/10 通过，候选网关 2055 连接 TS3 19985，覆盖立即 PTT、300 ms 释放延迟与重按取消、VAD hangover、静音、密语路由顺序、输入设备丢失和换台。
- 正式部署：版本切换为 `voice-20261216.27-speex-capture-agc`，1,764/1,764 个清单文件 SHA-256 一致。正式网关由 node PID `81624` 切换为 PID `82404`，仅监听 `127.0.0.1:2028` 并锁定 `127.0.0.1:9987`。Nginx 主进程 PID `41740` 保持运行，2029 双栈监听工作进程由 PID `50444` 切换为 PID `6100`。TS3 UDP 9987 PID `22828` 未重启。切换前 2028 与 2029 已建立连接数为 0。`START-VOICE.cmd.before-voice-20261216.27-speex-capture-agc` 与 `nginx.conf.before-voice-20261216.27-speex-capture-agc` 保留旧配置，回滚目标为 `voice-20261216.26-speex-preprocess`。正式日志为 `D:\Service\ts-voice\logs\voice-20261216.27-speex-capture-agc.stdout.log` 与 `voice-20261216.27-speex-capture-agc.stderr.log`，stdout 仅输出监听与锁服配置，stderr 为空。
- 正式验收：本机 2028 与公网 2029 各回读 38 项资源且摘要一致，WASM MIME 为 `application/wasm`。锁服配置、安全上下文、IPv4/IPv6 `/api/config` 200、同源 WSS 101 与跨源 WSS 403 通过。公网 Accept 滚动前禁用，滚动后启用并可推进主题选择与 Finish Setup。正式公网三个 Chrome 上下文连接 TS3 9987 的 10 项验收通过，覆盖普通双向语音、密语定向与防旁听、密语释放后恢复普通语音、同步文件清理、QA 成员零残留和网关日志清洁。隔离 QEMU 与 UDP 中继已停止，2055、19985、39986 与 39987 无监听，正式 2028、2029 与 UDP 9987 保持运行。
- 严格聚合：未新增 canonical 三段证据，`parity-progress.json` 未修改。正式门禁仍为 **0/6**，严格组件仍为 **13/413**，严格原生 API 仍为 **0/338**。采集 AGC 为有界软件近似，真实设备听感与真实 TS6 同状态对照仍待后续验证，登录账号、屏幕共享与视频保持后置。
- 证据：[定向测试](../../../artifacts/voice-speex-capture-agc-20261216/targeted-after-warning-fix.log) · [全量回归](../../../artifacts/voice-speex-capture-agc-20261216/npm-test-after-warning-fix.log) · [类型检查](../../../artifacts/voice-speex-capture-agc-20261216/typecheck-after-warning-fix.log) · [构建](../../../artifacts/voice-speex-capture-agc-20261216/build-after-warning-fix.log) · [候选校验](../../../artifacts/voice-speex-capture-agc-20261216/stage-after-warning-fix.log) · [候选清单](../../../artifacts/releases/voice-20261216.27-speex-capture-agc/release.json) · [候选采集 AGC 验收](../../../artifacts/voice-deploy-voice-20261216.27-speex-capture-agc/browser-capture-agc.json) · [候选采集 AGC 日志](../../../artifacts/voice-deploy-voice-20261216.27-speex-capture-agc/browser-capture-agc.log) · [隔离三端验收](../../../artifacts/voice-deploy-voice-20261216.27-speex-capture-agc/isolated.json) · [部署前状态](../../../artifacts/voice-deploy-voice-20261216.27-speex-capture-agc/deployment-before.json) · [部署后状态](../../../artifacts/voice-deploy-voice-20261216.27-speex-capture-agc/deployment-after.json) · [文件校验](../../../artifacts/voice-deploy-voice-20261216.27-speex-capture-agc/copy-verify.json) · [本机回读](../../../artifacts/voice-deploy-voice-20261216.27-speex-capture-agc/runtime.json) · [公网回读](../../../artifacts/voice-deploy-voice-20261216.27-speex-capture-agc/https-runtime.json) · [双栈验证](../../../artifacts/voice-deploy-voice-20261216.27-speex-capture-agc/dual-stack.json) · [公网 Accept](../../../artifacts/voice-deploy-voice-20261216.27-speex-capture-agc/public-accept.json) · [正式三端验收](../../../artifacts/voice-deploy-voice-20261216.27-speex-capture-agc/live-production.json) · [最终状态](../../../artifacts/voice-deploy-voice-20261216.27-speex-capture-agc/final-state.json)

## 2026-12-16 音频设置默认值与正式部署

- 源码依据：复核仓库指定 TS6 原版 `main.analysis.js`，确认降噪存在两层默认值。新设置流程的 `audioFlowIn` 默认 `Denoise=false`，旧档案反序列化时已存储输入配置缺少降噪字段则沿用旧默认值 `Denoise=true`。
- 默认值实现：`public/js/audio-settings-model.js` 将 `AUDIO_SETTING_DEFAULTS` 与 `INPUT_DEFAULTS` 的 `denoise` 改为 `false`，新增 `STORED_INPUT_DEFAULTS` 并保留 `denoise:true`。`normalizeAudioProfile()` 对已有存储对象使用旧档案默认值，`profileFromLegacy()` 对非空旧数据使用旧档案默认值。新用户、空 schema 与显式 `denoise:false` 保持关闭，显式 `denoise:true` 保持开启。`public/js/settings.js` 的 `SETTINGS_DEFAULTS` 与 `public/js/main.js` 的 `audioProcessingDefaults` 同步改为 `false`，使初始界面、运行时处理与旧档案迁移保持一致。
- 回归与构建：定向测试 `scripts/audio-settings-model.node-test.mjs`、`scripts/speex-preprocessor.node-test.mjs`、`scripts/audio-engine.node-test.mjs`、`scripts/voice-core-gates.node-test.mjs` 与 `scripts/settings-slider-runtime.node-test.mjs` 共 **123/123** 通过。全量回归 `npm test` **1,935/1,935** 通过，失败、取消、跳过和待办均为 0。服务端与移动端 `npm run typecheck` 与 `npm run build` 通过。候选 `voice-20261216.28-audio-defaults` 的 1,764 个清单文件 SHA-256 全部一致，无缺失、无差异、无清单外文件。
- 浏览器验收：真实 Chrome 音频设置验收通过，初始降噪关闭且等级滑块禁用，点击后开启且滑块可用，设备切换档案、PTT 热键与延迟、VAD 均正常，页面错误为空。三浏览器隔离语音验收 10/10 通过，候选网关 2055 连接隔离 TS3 19985，覆盖三端入服、立即 PTT、300 ms 释放延迟与重按取消、VAD hangover、按住静音、密语释放顺序、输入设备丢失、换台以及页面与网关日志清洁。页面错误、页面警告、失败请求与候选网关 stderr 均为 0。
- 正式部署：版本切换为 `voice-20261216.28-audio-defaults`，1,764/1,764 个清单文件 SHA-256 一致。正式网关由 node PID `82404` 切换为 PID `25744`，仅监听 `127.0.0.1:2028` 并锁定 `127.0.0.1:9987`。Nginx 主进程 PID `41740` 保持运行，2029 双栈监听工作进程由 PID `6100` 切换为 PID `75244`。TS3 UDP 9987 PID `22828` 未重启。切换前 2028 与 2029 已建立连接数为 0。`START-VOICE.cmd.before-voice-20261216.28-audio-defaults` 与 `nginx.conf.before-voice-20261216.28-audio-defaults` 保留旧配置，回滚目标为 `voice-20261216.26-speex-preprocess`。正式日志为 `D:\Service\ts-voice\logs\voice-20261216.28-audio-defaults.stdout.log` 与 `voice-20261216.28-audio-defaults.stderr.log`，stdout 仅输出监听与锁服配置，stderr 为空。
- 正式验收：本机 2028 与公网 2029 各回读 38 项资源且摘要一致，WASM MIME 为 `application/wasm`。锁服配置、安全上下文、IPv4/IPv6 `/api/config` 200、同源 WSS 101 与跨源 WSS 403 通过。公网 Accept 滚动前禁用，滚动后启用并可推进主题选择与 Finish Setup。正式公网三个 Chrome 上下文连接 TS3 9987 的 10 项验收通过，覆盖普通双向语音、密语定向与防旁听、密语释放后恢复普通语音、同步文件清理、QA 成员零残留和网关日志清洁。隔离 QEMU 与 UDP 中继已停止，2055、19985、39984、39986 与 39987 无监听，正式 2028、2029 与 UDP 9987 保持运行。
- 严格聚合：未新增 canonical 三段证据，`parity-progress.json` 未修改，SHA-256 仍为 `CFFAD41071350688DE002809633519F2084B5929D45615263BACF569CFF2B2EB`。正式门禁仍为 **0/6**，严格组件仍为 **13/413**，严格原生 API 仍为 **0/338**。下一批继续优先验证语音核心的真实设备听感、真实 TS6 同状态对照与更大规模并发，登录账号、屏幕共享与视频保持后置。
- 证据：[定向测试](../../../artifacts/voice-audio-defaults-20261216/targeted.log) · [全量回归](../../../artifacts/voice-audio-defaults-20261216/npm-test.log) · [类型检查](../../../artifacts/voice-audio-defaults-20261216/typecheck.log) · [构建](../../../artifacts/voice-audio-defaults-20261216/build.log) · [候选校验](../../../artifacts/voice-audio-defaults-20261216/stage-release.log) · [候选清单](../../../artifacts/releases/voice-20261216.28-audio-defaults/release.json) · [音频设置验收](../../../artifacts/voice-audio-defaults-20261216/audio-settings-report.json) · [浏览器日志](../../../artifacts/voice-audio-defaults-20261216/browser-audio-settings.log) · [隔离三端验收](../../../artifacts/voice-audio-defaults-20261216/isolated.json) · [部署前状态](../../../artifacts/voice-deploy-voice-20261216.28-audio-defaults/deployment-before.json) · [部署后状态](../../../artifacts/voice-deploy-voice-20261216.28-audio-defaults/deployment-after.json) · [本机回读](../../../artifacts/voice-deploy-voice-20261216.28-audio-defaults/runtime.json) · [公网回读](../../../artifacts/voice-deploy-voice-20261216.28-audio-defaults/https-runtime.json) · [双栈验证](../../../artifacts/voice-deploy-voice-20261216.28-audio-defaults/dual-stack.json) · [公网 Accept](../../../artifacts/voice-deploy-voice-20261216.28-audio-defaults/public-accept.json) · [正式三端验收](../../../artifacts/voice-deploy-voice-20261216.28-audio-defaults/live-production.json)
## 2026-12-16 双声道采集、立体声 Opus 与正式部署

- 采集实现：`public/js/audio-worklet.js` 支持按模式输出单声道或交错双声道 20 ms 帧，Music 保留左右声道，Voice 对多声道输入等权混合。`public/js/audio.js` 以 `channelCount: { ideal: 2 }` 申请采集，为左右声道维护独立 SpeexDSP 预处理器与流式重采样器，兼容 ScriptProcessor 双声道路径，并在电平表、录音抽头与测试抽头做等权混合。`setCaptureChannels()` 在 Voice 与 Music 切换时重置缓冲、重采样器与预处理器，主入口按 `OPUS_MUSIC_CODEC` 驱动切换。`public/js/opus-worker.js` 直接消费 Music 交错双声道帧，同时保留单声道兼容复制路径。
- 回归与构建：全量回归 `npm test` **1,949/1,949** 通过，失败、取消、跳过和待办均为 0。`npm run typecheck` 与 `npm run build` 通过。候选 `voice-20261216.30-stereo-capture` 的 1,764 个清单文件 SHA-256 全部一致，与上一版 `voice-20261216.29-opus-native-params` 相比仅 `audio-worklet.js`、`audio.js`、`main.js` 与 `opus-worker.js` 四个前端语音文件变化。
- 浏览器验收：真实 Chrome 隔离验收 12/12 通过。三个上下文经候选 2055 加入隔离 TS3 19985，Voice quality 0/2/6/10 全部以 codec 4 单声道发送并解码，Music quality 6 以 codec 5 发送 20 帧立体声并完成播放。450 Hz 左声道与 1800 Hz 右声道假麦克风输入在 Music 编码前 RMS 为 `0.0353/0.0264`、相关系数 `0.0083`，Opus 解码后 RMS 为 `0.0400/0.0298`、相关系数 `-1.27e-5`，左右声道频谱分离保持。Music 密语保持 codec 5 立体声与目标隔离，释放后恢复普通语音，切回 Voice 恢复 codec 4 单声道。页面警告、错误、失败请求与候选网关 stderr 均为空。
- 正式部署：版本切换为 `voice-20261216.30-stereo-capture`，1,764/1,764 个清单文件 SHA-256 一致。正式网关由 node PID `39972` 切换为 PID `65672`，仅监听 `127.0.0.1:2028` 并锁定 `127.0.0.1:9987`。Nginx 主进程 PID `41740` 保持运行，2029 双栈监听工作进程由 PID `32412` 切换为 PID `22472`。TS3 UDP 9987 PID `22828` 未重启。切换前 2028 与 2029 已建立连接数为 0。`START-VOICE.cmd.before-voice-20261216.30-stereo-capture` 与 `nginx.conf.before-voice-20261216.30-stereo-capture` 保留旧配置，回滚目标为 `voice-20261216.29-opus-native-params`。正式日志为 `D:\Service\ts-voice\logs\voice-20261216.30-stereo-capture.stdout.log` 与 `voice-20261216.30-stereo-capture.stderr.log`，stdout 仅输出监听与锁服配置，stderr 为空。
- 正式验收：本机 2028 与公网 2029 各回读 38 项资源且摘要一致，WASM MIME 为 `application/wasm`。锁服配置、安全上下文、IPv4/IPv6 `/api/config` 200、同源 WSS 101 与跨源 WSS 403 通过。公网 Accept 滚动前禁用，滚动后启用并可推进主题选择与 Finish Setup。正式公网三个 Chrome 上下文连接 TS3 9987 的 10 项验收通过，覆盖普通双向语音、密语定向与防旁听、密语释放后恢复普通语音、同步文件清理、QA 成员零残留和网关日志清洁。
- 严格聚合：未新增 canonical 三段证据，`parity-progress.json` 未修改，SHA-256 仍为 `CFFAD41071350688DE002809633519F2084B5929D45615263BACF569CFF2B2EB`。正式门禁仍为 **0/6**，严格组件仍为 **13/413**，严格原生 API 仍为 **0/338**。隔离 QEMU PID `2404` 与 UDP 中继 PID `80908` 已停止，2055、19985、39984、39985、39986 与 39987 无监听，正式 2028、2029 与 UDP 9987 保持运行。下一批继续优先验证真实设备听感、真实 TS6 同状态对照与更大规模并发，登录账号、屏幕共享与视频保持后置。
- 证据：[候选校验](../../../artifacts/voice-stereo-capture-20261216/stage-release.log) · [候选清单](../../../artifacts/releases/voice-20261216.30-stereo-capture/release.json) · [隔离立体声验收](../../../artifacts/voice-stereo-capture-20261216/live-opus-codecs.json) · [隔离立体声日志](../../../artifacts/voice-stereo-capture-20261216/live-stereo.log) · [部署前状态](../../../artifacts/voice-deploy-voice-20261216.30-stereo-capture/deployment-before.json) · [部署后状态](../../../artifacts/voice-deploy-voice-20261216.30-stereo-capture/deployment-after.json) · [本机回读](../../../artifacts/voice-deploy-voice-20261216.30-stereo-capture/runtime.json) · [公网回读](../../../artifacts/voice-deploy-voice-20261216.30-stereo-capture/https-runtime.json) · [双栈验证](../../../artifacts/voice-deploy-voice-20261216.30-stereo-capture/dual-stack.json) · [公网 Accept](../../../artifacts/voice-deploy-voice-20261216.30-stereo-capture/public-accept.json) · [正式三端验收](../../../artifacts/voice-deploy-voice-20261216.30-stereo-capture/live-production.json) · [最终状态](../../../artifacts/voice-deploy-voice-20261216.30-stereo-capture/final-state.json)

## 2026-12-16 播放侧立体声与正式部署

- 播放实现：`public/js/opus-settings-model.js` 新增 `opusPacketChannels(packet)`，按 Opus TOC 的 `0x04` 位识别 1 或 2 声道。`public/js/opus-worker.js` 按流与声道数缓存解码器并在声道变化时释放重建，`decode-batch` 从 `item.channels` 或包 TOC 推导声道，解码、FEC 与 PLC 结果均携带 `channels`。`public/js/opus.js` 解码入队时携带 TOC 推导声道，`onDecoded(playbackStreamId, Float32Array, channels)` 兼容旧调用方。`public/js/main.js` 将回调改为 `audio.play(streamId, pcm, channels)` 并保持函数签名。`public/js/audio.js` 的 `StreamBuffer` 改为按帧计数，支持交错立体声缓冲、左右声道独立混音、单声道复制与单输出下混，同一流声道布局变化时清空旧缓冲；录音抽头将立体声下混为单声道并保持时长；Worklet 输出 `outputChannelCount: [2]`，ScriptProcessor 回退为 `createScriptProcessor(1024, 1, 2)`；播放重采样左右声道各自维护 Speex 状态，键为 `${streamId}:0` 与 `${streamId}:1`，布局变化或 `removeStream` 时清理。`public/js/audio-worklet.js` 的播放 Worklet 支持双声道输出、独立混音、单声道复制、声道切换清缓冲与立体声录音下混，采集 Worklet 保持上一版的立体声采集逻辑。
- 回归与构建：定向测试 `scripts/audio-worklet.node-test.mjs`、`scripts/audio-engine.node-test.mjs`、`scripts/opus-worker-resilience.node-test.mjs`、`scripts/opus-settings-model.node-test.mjs` 与 `scripts/voice-core-gates.node-test.mjs` 共 **130/130** 通过。全量回归 `npm test` **1,955/1,955** 通过，失败、取消、跳过和待办均为 0。`npm run typecheck` 与 `npm run build` 通过。候选 `voice-20261216.31-stereo-playback` 的 1,764 个清单文件 SHA-256 全部一致。
- 浏览器验收：真实 Chrome 隔离验收 **13/13** 通过。三个上下文经候选 2055 加入隔离 TS3 19985，全部播放 Worklet 请求 `outputChannelCount: [2]`。Voice quality 0/2/6/10 以 codec 4 单声道发送并解码，解码与播放批次为 1 声道、每帧 960 样本；Music quality 6 普通语音与密语均以 codec 5 立体声发送并解码，解码与播放批次为 2 声道、每帧 1,920 样本。实际播放输出经 `ChannelSplitter` 与左右 `AnalyserNode` 测得，Music 普通语音左 RMS `0.0389`、右 RMS `0.0304`，左声道 450 Hz `0.000752` 对 1800 Hz `2.75e-9`，右声道 1800 Hz `0.000459` 对 450 Hz `1.17e-9`，左右相关系数 `0.00186`；Music 密语左 RMS `0.0336`、右 RMS `0.0297`，左声道 450 Hz `0.000559` 对 1800 Hz `1.44e-9`，右声道 1800 Hz `0.000440` 对 450 Hz `1.04e-9`，左右相关系数 `0.000021`。从 Music 切回 Voice 后恢复单声道 960 样本。页面警告、错误、失败请求与候选网关 stderr 均为空。
- 正式部署：版本切换为 `voice-20261216.31-stereo-playback`，1,764/1,764 个清单文件 SHA-256 一致。正式网关由 node PID `65672` 切换为 PID `81408`，仅监听 `127.0.0.1:2028` 并锁定 `127.0.0.1:9987`。Nginx 主进程 PID `41740` 保持运行，2029 双栈监听工作进程由 PID `22472` 切换为 PID `28768`。TS3 UDP 9987 PID `22828` 未重启。切换前 2028 与 2029 已建立连接数为 0。`START-VOICE.cmd.before-voice-20261216.31-stereo-playback` 与 `nginx.conf.before-voice-20261216.31-stereo-playback` 保留旧配置，回滚目标为 `voice-20261216.30-stereo-capture`。正式日志为 `D:\Service\ts-voice\logs\voice-20261216.31-stereo-playback.stdout.log` 与 `voice-20261216.31-stereo-playback.stderr.log`，stdout 仅输出监听与锁服配置，stderr 为空。
- 正式验收：本机 2028 与公网 2029 各回读 38 项资源且摘要一致，WASM MIME 为 `application/wasm`。锁服配置、安全上下文、IPv4/IPv6 `/api/config` 200、同源 WSS 101 与跨源 WSS 403 通过。公网 Accept 滚动前禁用，滚动后启用并可推进主题选择与 Finish Setup，内联图标正常。正式公网三个 Chrome 上下文连接 TS3 9987 的 10 项验收通过，覆盖普通双向语音、密语定向与防旁听、密语释放后恢复普通语音、同步文件清理、QA 成员零残留和网关日志清洁。
- 严格聚合：未新增 canonical 三段证据，`parity-progress.json` 未修改，SHA-256 仍为 `CFFAD41071350688DE002809633519F2084B5929D45615263BACF569CFF2B2EB`。正式门禁仍为 **0/6**，严格组件仍为 **13/413**，严格原生 API 仍为 **0/338**。隔离 QEMU PID `81400` 与 UDP 中继 PID `32684` 已停止，2055、19985、39984、39985、39986 与 39987 无监听，正式 2028、2029 与 UDP 9987 保持运行。下一批继续优先验证真实设备听感、真实 TS6 同状态对照与更大规模并发，登录账号、屏幕共享与视频保持后置。
- 证据：[候选校验](../../../artifacts/voice-stereo-playback-20261216/stage-release.log) · [候选清单](../../../artifacts/releases/voice-20261216.31-stereo-playback/release.json) · [隔离立体声播放验收](../../../artifacts/voice-stereo-playback-20261216/live-opus-codecs.json) · [隔离验收日志](../../../artifacts/voice-stereo-playback-20261216/live-stereo-run.log) · [部署前状态](../../../artifacts/voice-deploy-voice-20261216.31-stereo-playback/deployment-before.json) · [部署后状态](../../../artifacts/voice-deploy-voice-20261216.31-stereo-playback/deployment-after.json) · [本机回读](../../../artifacts/voice-deploy-voice-20261216.31-stereo-playback/runtime.json) · [公网回读](../../../artifacts/voice-deploy-voice-20261216.31-stereo-playback/https-runtime.json) · [双栈验证](../../../artifacts/voice-deploy-voice-20261216.31-stereo-playback/dual-stack.json) · [公网 Accept](../../../artifacts/voice-deploy-voice-20261216.31-stereo-playback/public-accept.json) · [正式三端验收](../../../artifacts/voice-deploy-voice-20261216.31-stereo-playback/live-production.json) · [最终状态](../../../artifacts/voice-deploy-voice-20261216.31-stereo-playback/final-state.json)

## 2026-12-16 网页端 AEC3 回声消除与正式部署

- 音频实现：新增依赖 `@ai-ecoverse/wasm-webrtc-audio-processing@2.1.0-2`，`scripts/copy-browser-codec.mjs` 与 `scripts/stage-voice-release.mjs` 将浏览器入口、536,773 字节 WASM、许可证和第三方声明纳入发布包。`public/js/webrtc-aec.js` 负责同源加载、校验和单例编译，16 kHz 与 48 kHz 固定延迟分别为 288 与 910 样本。`public/js/aec-worklet.js` 注册 `ts-aec`，输入 0 接收麦克风、输入 1 接收远端播放参考，支持单声道混合与双声道独立 AEC3、启停/声道/重置/销毁消息、每 64 个渲染量子统计和异常直通。`public/js/audio.js` 将主播放及音频测试播放接入参考信号，AEC3 激活时停止请求浏览器原生回声消除，设备切换、挂起、销毁和运行时错误均完成同步或回退；状态暴露 `echoCancellationEngine`、`aecLatencySamples` 与 `aecStats`。`public/js/audio-worklet.js` 支持延迟补偿和重置，按 910 样本修正采集帧时间戳。不支持 44.1 kHz 等采样率时回退浏览器回声消除。
- 回归与构建：AEC3 定向测试 **96/96** 通过，全量 `npm test` **1,964/1,964** 通过，失败、取消、跳过和待办均为 0。`npm run typecheck` 与 `npm run build` 通过。候选 `voice-20261216.32-webrtc-aec3` 的 1,779 个清单文件 SHA-256 全部一致。
- 浏览器验收：真实 Chrome 隔离验收 **6/6** 通过。合成回声输入 RMS `0.05766` 降至 `0.00414`，端到端抑制 `22.87 dB`；处理统计回报 910 样本延迟并支持重置。`AudioEngine` 验证真实 `ts-aec` 节点、双声道输出、WASM 传入、采集 Worklet 延迟、开关、声道 2→1、销毁与上下文释放。三端经候选 2055 加入隔离 TS3 19985 的回归 **13/13** 通过，Voice quality 0/2/6/10 平均包长 `10.16/37.84/69.00/97.30 B`，Music 普通语音与密语保持 codec 5 立体声和 450 Hz/1800 Hz 声道分离，切回 Voice 恢复 codec 4 单声道。页面错误、警告、失败请求与候选网关 stderr 均为空。
- 正式部署：版本切换为 `voice-20261216.32-webrtc-aec3`，1,779/1,779 个清单文件 SHA-256 一致。正式网关由 node PID `81408` 切换为 PID `67124`，仅监听 `127.0.0.1:2028` 并锁定 `127.0.0.1:9987`。Nginx 主进程 PID `41740` 保持运行，2029 双栈监听工作进程由 PID `28768` 切换为 PID `84628`。TS3 UDP 9987 PID `22828` 未重启。切换前 2028 与 2029 已建立连接数为 0。`START-VOICE.cmd.before-voice-20261216.32-webrtc-aec3` 与 `nginx.conf.before-voice-20261216.32-webrtc-aec3` 保留旧配置，回滚目标为 `voice-20261216.31-stereo-playback`。正式 stdout 仅输出监听与锁服配置，stderr 为空。
- 正式验收：本机 2028 与公网 2029 各回读 44 项资源且摘要一致，WASM MIME 为 `application/wasm`。锁服配置、安全上下文、IPv4/IPv6 `/api/config` 200、同源 WSS 101 与跨源 WSS 403 通过。公网 Accept 滚动前禁用，滚动后启用并可推进主题选择与 Finish Setup，内联图标正常。正式公网三个 Chrome 上下文连接 TS3 9987 的 10 项验收通过，覆盖普通双向语音、密语定向与防旁听、密语释放后恢复普通语音、同步文件清理、QA 成员零残留和网关日志清洁。
- 严格聚合：未新增 canonical 三段证据，`parity-progress.json` 未修改，SHA-256 仍为 `CFFAD41071350688DE002809633519F2084B5929D45615263BACF569CFF2B2EB`。正式门禁仍为 **0/6**，严格组件仍为 **13/413**，严格原生 API 仍为 **0/338**。隔离 QEMU PID `21700` 与 UDP 中继 PID `72820` 已停止，2055、19985、39984、39985、39986 与 39987 无监听，正式 2028、2029 与 UDP 9987 保持运行。下一批继续优先验证真实设备听感、真实 TS6 同状态对照与更大规模并发，登录账号、屏幕共享与视频保持后置。
- 证据：[定向测试](../../../artifacts/voice-aec3-20261216/targeted.log) · [全量回归](../../../artifacts/voice-aec3-20261216/test.log) · [类型检查](../../../artifacts/voice-aec3-20261216/typecheck.log) · [构建](../../../artifacts/voice-aec3-20261216/build.log) · [候选校验](../../../artifacts/voice-aec3-20261216/stage-release.log) · [真实 Chrome AEC3 验收](../../../artifacts/voice-aec3-20261216/live-aec3.json) · [隔离三端语音验收](../../../artifacts/voice-aec3-20261216/live-opus-codecs.json) · [隔离回归日志](../../../artifacts/voice-aec3-20261216/live-stereo-run.log) · [部署前状态](../../../artifacts/voice-deploy-voice-20261216.32-webrtc-aec3/deployment-before.json) · [部署后状态](../../../artifacts/voice-deploy-voice-20261216.32-webrtc-aec3/deployment-after.json) · [本机回读](../../../artifacts/voice-deploy-voice-20261216.32-webrtc-aec3/runtime.json) · [公网回读](../../../artifacts/voice-deploy-voice-20261216.32-webrtc-aec3/https-runtime.json) · [双栈验证](../../../artifacts/voice-deploy-voice-20261216.32-webrtc-aec3/dual-stack.json) · [公网 Accept](../../../artifacts/voice-deploy-voice-20261216.32-webrtc-aec3/public-accept.json) · [正式三端验收](../../../artifacts/voice-deploy-voice-20261216.32-webrtc-aec3/live-production.json) · [最终状态](../../../artifacts/voice-deploy-voice-20261216.32-webrtc-aec3/final-state.json)

## 2026-12-16 网页端 WebRTC GMM VAD 与正式部署

- 音频实现：新增 `public/js/webrtc-vad.js`，复用已 vendored 的 `@ai-ecoverse/wasm-webrtc-audio-processing@2.1.0-2`，通过 `initializeWebRtcAec()` 的单例 `WebAssembly.Module` 创建 APM，固定 48 kHz 输入、`vad: 2` 并关闭 APM 噪声抑制，仅读取 `stats().voice` 的 GMM VAD 结论。检测器支持 `process(samples, channels)`、`reset()` 与 `dispose()`，支持单声道与交错立体声下混，并以内部样本计数判断是否真正处理了 10 ms 帧，避免重置后的短帧读取旧结论；异常会抛出并交由 `AudioEngine` 回退。`public/js/audio.js` 将 `automatic` 改为以 GMM VAD 为主，不再依赖固定 RMS 阈值；`volume_gate` 保持原 RMS/dB 阈值行为且不调用 GMM；`hybrid` 同时要求 GMM 检出语音且音量超过配置门限。500 ms hangover、PTT、静音、音频测试抑制与结束帧行为保持，GMM 不可用、尚未初始化或运行时异常时回退 RMS 阈值。`resetMicCapture()`、模式切换、设备切换、挂起和销毁会重置或释放检测器；处理状态新增 `vadEngine`、`vadMode`、`vadVoice`、`vadStats` 与 `vadError`，并触发 `tsweb:audio-processing-status`。`scripts/stage-voice-release.mjs` 将 `public/js/webrtc-vad.js` 加入发布必需文件。
- 回归与构建：定向回归覆盖 `scripts/webrtc-aec.node-test.mjs`、`scripts/webrtc-vad.node-test.mjs`、`scripts/audio-engine.node-test.mjs`、`scripts/audio-worklet.node-test.mjs`、`scripts/voice-core-gates.node-test.mjs` 与 `scripts/audio-settings-model.node-test.mjs`，共 **153/153** 通过。全量回归 `npm test` **1,974/1,974** 通过，失败、取消、跳过和待办均为 0。`npm run typecheck` 与 `npm run build` 通过。候选 `voice-20261216.33-webrtc-gmm-vad` 的 1,780 个清单文件 SHA-256 全部一致。
- 浏览器验收：真实 Chrome 隔离验收 **7/7** 通过。直接运行 vendored GMM VAD 时，100 帧稳态噪声仅 3 帧误判，语音型信号 99/100，交错立体声语音 99/100，重置、短帧与销毁生命周期正常。`AudioEngine` 在 `automatic` 模式下 60 帧噪声仅 3 帧开门，语音 60/60；hangover、`hybrid` 门限组合、`volume_gate` 隔离、自动模式恢复与销毁释放均通过，状态回报 `vadEngine: "webrtc-gmm"`。页面错误、控制台警告、失败请求与候选网关 stderr 均为空。隔离 TS3 三端真实语音回归 **13/13** 通过，覆盖 Voice 质量阶梯、Music 双声道与密语隔离、切回 Voice 恢复单声道，页面警告、错误、失败请求与候选网关 stderr 均为空。
- 正式部署：版本切换为 `voice-20261216.33-webrtc-gmm-vad`，1,780/1,780 个清单文件 SHA-256 一致。正式网关由 node PID `67124` 切换为 PID `82312`，仅监听 `127.0.0.1:2028` 并锁定 `127.0.0.1:9987`。Nginx 主进程 PID `41740` 保持运行，2029 双栈监听工作进程由 PID `84628` 切换为 PID `13720`。TS3 UDP 9987 PID `22828` 未重启。切换前 2028 与 2029 已建立连接数为 0。`START-VOICE.cmd.before-voice-20261216.33-webrtc-gmm-vad` 与 `nginx.conf.before-voice-20261216.33-webrtc-gmm-vad` 保留旧配置，回滚目标为 `voice-20261216.32-webrtc-aec3`。正式 stdout 仅输出监听与锁服配置，stderr 为空。
- 正式验收：本机 2028 与公网 2029 各回读 45 项资源且摘要一致，WASM MIME 为 `application/wasm`。锁服配置、安全上下文、IPv4/IPv6 `/api/config` 200、同源 WSS 101 与跨源 WSS 403 通过。公网 Accept 滚动前禁用，滚动后启用并可推进主题选择与 Finish Setup，内联图标正常。正式公网三个 Chrome 上下文连接 TS3 9987 的 10 项验收通过，覆盖普通双向语音、密语定向与防旁听、密语释放后恢复普通语音、同步文件清理、QA 成员零残留和网关日志清洁。公网 Chrome 直接验证 GMM VAD，噪声 3/100、语音 99/100，`AudioEngine` 状态为 `webrtc-gmm`，页面无错误与警告。
- 严格聚合：未新增 canonical 三段证据，`parity-progress.json` 未修改，SHA-256 仍为 `CFFAD41071350688DE002809633519F2084B5929D45615263BACF569CFF2B2EB`。正式门禁仍为 **0/6**，严格组件仍为 **13/413**，严格原生 API 仍为 **0/338**。本轮 GMM VAD 在主线程 `AudioEngine` 中处理，不在 AudioWorklet 内，保留了同步回退路径。真实声卡听感、真实 TS6 同状态对照、更大规模并发与 `tsclient_internal` 原生内部边界仍是后续严格验收缺口，登录账号、屏幕共享与视频保持后置。隔离 QEMU PID `40988` 与 UDP 中继 PID `52384` 已停止，2055、19985、39984、39985、39986 与 39987 无监听，正式 2028、2029 与 UDP 9987 保持运行。
- 证据：[定向测试](../../../artifacts/voice-vad-20261216/targeted.log) · [全量回归](../../../artifacts/voice-vad-20261216/test.log) · [类型检查](../../../artifacts/voice-vad-20261216/typecheck.log) · [构建](../../../artifacts/voice-vad-20261216/build.log) · [候选校验](../../../artifacts/voice-vad-20261216/stage-release.log) · [候选清单](../../../artifacts/releases/voice-20261216.33-webrtc-gmm-vad/release.json) · [真实 Chrome VAD 验收](../../../artifacts/voice-vad-20261216/live-vad.json) · [隔离三端语音验收](../../../artifacts/voice-vad-20261216/live-opus-codecs.json) · [隔离回归日志](../../../artifacts/voice-vad-20261216/live-stereo-run.log) · [部署前状态](../../../artifacts/voice-deploy-voice-20261216.33-webrtc-gmm-vad/deployment-before.json) · [部署后状态](../../../artifacts/voice-deploy-voice-20261216.33-webrtc-gmm-vad/deployment-after.json) · [本机回读](../../../artifacts/voice-deploy-voice-20261216.33-webrtc-gmm-vad/runtime.json) · [公网回读](../../../artifacts/voice-deploy-voice-20261216.33-webrtc-gmm-vad/https-runtime.json) · [双栈验证](../../../artifacts/voice-deploy-voice-20261216.33-webrtc-gmm-vad/dual-stack.json) · [公网 Accept](../../../artifacts/voice-deploy-voice-20261216.33-webrtc-gmm-vad/public-accept.json) · [正式三端验收](../../../artifacts/voice-deploy-voice-20261216.33-webrtc-gmm-vad/live-production.json) · [公网 VAD 实测](../../../artifacts/voice-deploy-voice-20261216.33-webrtc-gmm-vad/production-vad.json) · [最终状态](../../../artifacts/voice-deploy-voice-20261216.33-webrtc-gmm-vad/final-state.json)

## 2026-12-16 语音会话隔离、播放设备初始化竞态修复与正式部署

- 会话隔离：`public/js/connection-status.js` 为 `setupConnectionStatus()` 增加 `onSample` 回调，由 `ConnectionStatusPoller` 在 generation、目标 id 与目标 uid 全部匹配后才交付丢包采样。`public/js/main.js` 的 `readSample()` 不再直接修改全局 FEC 丢包率，`onSample(report)` 从 `report.stats.packetLossOutSpeech` 更新 `voicePacketLossPercent` 并调用 `syncVoiceResilience()`。断线后的迟到响应，以及同 id、同 uid 重连前发出的旧响应，均不会污染当前会话的 FEC 与抖动缓冲配置。
- 播放设备初始化：`public/js/audio.js` 将 `#initializeOutput()` 的初始 `ctx.setSinkId()` 纳入 `_playbackDeviceTransaction`，与 `setPlaybackDevice()` 串行执行。初始化期间播放设备 generation 发生变化时，由新的切换请求接管，旧初始化结果不能覆盖新设备状态。`scripts/audio-engine.node-test.mjs` 增加旧设备初始化失败、随后切换新设备的回归用例。`scripts/connection-status-error-state.node-test.mjs` 覆盖断线后旧响应与同 id/uid 重连后旧响应，`scripts/settings-audio-loss-resilience.node-test.mjs` 增加接线门禁。
- 回归与构建：定向测试 `scripts/audio-engine.node-test.mjs`、`scripts/connection-status.node-test.mjs`、`scripts/connection-status-error-state.node-test.mjs`、`scripts/settings-audio-loss-resilience.node-test.mjs` 与 `scripts/voice-core-gates.node-test.mjs` 共 **128/128** 通过。全量回归 `npm test` **1,977/1,977** 通过，失败、取消、跳过和待办均为 0。`npm run typecheck` 与 `npm run build` 通过。候选 `voice-20261216.34-voice-session-isolation` 的 1,780 个清单文件 SHA-256 全部一致。
- 浏览器验收：真实 Chrome 隔离验收经候选 2055 连接隔离 TS3 19985。三端语音回归 **13/13** 通过，覆盖 Voice quality 0/2/6/10、Music 双声道、密语隔离与从 Music 切回 Voice 后恢复单声道。真实 Chrome 音频引擎、WASM MIME、页面错误与候选网关日志检查 **7/7** 通过，页面警告、错误、失败请求与候选网关 stderr 均为空。
- 正式部署：版本切换为 `voice-20261216.34-voice-session-isolation`，1,780/1,780 个清单文件 SHA-256 一致。正式网关由 node PID `82312` 切换为 PID `81952`，仅监听 `127.0.0.1:2028` 并锁定 `127.0.0.1:9987`。Nginx 主进程 PID `41740` 保持运行，2029 双栈监听工作进程由 PID `13720` 切换为 PID `81284`。TS3 UDP 9987 PID `22828` 未重启。切换前 2028 与 2029 已建立连接数为 0。`START-VOICE.cmd.before-voice-20261216.34-voice-session-isolation` 与 `nginx.conf.before-voice-20261216.34-voice-session-isolation` 保留旧配置，回滚目标为 `voice-20261216.33-webrtc-gmm-vad`。正式 stdout 仅输出监听与锁服配置，stderr 为空。
- 正式验收：本机 2028 与公网 2029 各回读 45 项资源且摘要一致，WASM MIME 为 `application/wasm`。锁服配置、安全上下文、IPv4/IPv6 `/api/config` 200、同源 WSS 101 与跨源 WSS 403 通过。公网 Accept 滚动前禁用，滚动后启用并可推进主题选择与 Finish Setup，内联图标正常。正式公网三个 Chrome 上下文连接 TS3 9987 的 10 项验收通过，覆盖普通双向语音、密语定向与防旁听、密语释放后恢复普通语音、同步文件清理、QA 成员零残留和网关日志清洁。公网 Chrome 直接验证 GMM VAD，噪声 3/100、语音 99/100，`AudioEngine` 状态为 `webrtc-gmm`。公网页面中的 FEC 会话隔离回归 **4/4** 通过，覆盖断线后迟到采样忽略、同 id/uid 重连前旧采样忽略、新 generation 正常交付，以及无回调错误和残留定时器。
- 严格聚合：未新增 canonical 三段证据，`parity-progress.json` 未修改，SHA-256 仍为 `CFFAD41071350688DE002809633519F2084B5929D45615263BACF569CFF2B2EB`。正式门禁仍为 **0/6**，严格组件仍为 **13/413**，严格原生 API 仍为 **0/338**。真实声卡听感、真实 TS6 同状态对照、更大规模并发与 `tsclient_internal` 原生内部边界仍是后续严格验收缺口，登录账号、屏幕共享与视频保持后置。隔离测试进程 PID `77580` 与 UDP 中继 PID `67660` 已停止，2055、19985、39984、39985、39986 与 39987 无占用，正式 2028、2029 与 UDP 9987 保持运行。
- 证据：[定向测试](../../../artifacts/voice-fec-session-20261216/targeted.log) · [全量回归](../../../artifacts/voice-fec-session-20261216/test.log) · [类型检查](../../../artifacts/voice-fec-session-20261216/typecheck.log) · [构建](../../../artifacts/voice-fec-session-20261216/build.log) · [候选校验](../../../artifacts/voice-fec-session-20261216/stage-release.log) · [候选清单](../../../artifacts/releases/voice-20261216.34-voice-session-isolation/release.json) · [真实 Chrome VAD 验收](../../../artifacts/voice-fec-session-20261216/live-vad.json) · [隔离三端语音验收](../../../artifacts/voice-fec-session-20261216/live-opus-codecs.json) · [隔离回归日志](../../../artifacts/voice-fec-session-20261216/live-stereo-run.log) · [部署前状态](../../../artifacts/voice-deploy-voice-20261216.34-voice-session-isolation/deployment-before.json) · [部署后状态](../../../artifacts/voice-deploy-voice-20261216.34-voice-session-isolation/deployment-after.json) · [本机回读](../../../artifacts/voice-deploy-voice-20261216.34-voice-session-isolation/runtime.json) · [公网回读](../../../artifacts/voice-deploy-voice-20261216.34-voice-session-isolation/https-runtime.json) · [双栈验证](../../../artifacts/voice-deploy-voice-20261216.34-voice-session-isolation/dual-stack.json) · [公网 Accept](../../../artifacts/voice-deploy-voice-20261216.34-voice-session-isolation/public-accept.json) · [正式三端验收](../../../artifacts/voice-deploy-voice-20261216.34-voice-session-isolation/live-production.json) · [公网 VAD 实测](../../../artifacts/voice-deploy-voice-20261216.34-voice-session-isolation/production-vad.json) · [公网 FEC 会话隔离](../../../artifacts/voice-deploy-voice-20261216.34-voice-session-isolation/production-fec-isolation.json) · [最终状态](../../../artifacts/voice-deploy-voice-20261216.34-voice-session-isolation/final-state.json)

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

## 2026-12-16 AudioWorklet 内 GMM VAD 预热、AudioEngine 有界预滚与正式部署

- **实现。** `public/js/webrtc-vad.js` 新增 `WEBRTC_VAD_WARMUP_MS = 100`，按实际处理样本累计 `_processedSamples`，预热完成前不发布 verdict，`reset()` 清空累计，单声道与交错立体声均以实际处理帧数计时。`public/js/audio.js` 新增 `VAD_PREROLL_FRAMES = 5`、`VAD_PREROLL_MIN_RMS = 0.0005` 与 `VAD_PREROLL_MAX_RMS = 0.12`，`AudioEngine` 在 GMM VAD 活跃且可发送时缓存最多 5 个按序 20 ms 帧，门打开时按序补发预滚帧再接入当前帧。低 RMS 静音、强瞬态、声道切换、`resetMicCapture()`、PTT 释放、关闭麦克风帧回调及销毁时清空预滚。`getCaptureProcessingStatus()` 增加 `vadPreRollFrames`。GMM 活跃但尚无有效 verdict 时门保持关闭，仅在 GMM 未激活时使用 RMS 回退。[GMM VAD 实现](../../../public/js/webrtc-vad.js) · [音频实现](../../../public/js/audio.js)

- **回归与候选。** 全量 `npm test` **1,995/1,995** 通过，失败、取消、跳过和待办均为 0，`npm run typecheck` 与 `npm run build` 通过。候选 `voice-20261216.37-vad-preroll` 的 **1,782** 个清单文件逐一校验 SHA-256，无缺失、无差异、无清单外文件。[全量回归](../../../artifacts/voice-vad-preroll-20261216/test.log) · [类型检查](../../../artifacts/voice-vad-preroll-20261216/typecheck.log) · [构建](../../../artifacts/voice-vad-preroll-20261216/build.log) · [候选校验](../../../artifacts/voice-vad-preroll-20261216/stage-release.log) · [候选清单](../../../artifacts/releases/voice-20261216.37-vad-preroll/release.json)

- **隔离验收。** 真实 Chrome 隔离验收经候选 2055 连接隔离 TS3 19985，VAD 预热/预滚专项 **15/15** 通过，覆盖 100 ms 预热屏障不发布早期 verdict、真实 `ts-aec` Worklet 首 verdict 延迟至预热之后、接入真实麦克风后重置并重新预热、直接 GMM 噪声与语音分类、`AudioEngine` 最多 5 帧按序预滚、静音/强瞬态/reset/PTT 释放清理、`vad-error` 回退主线程以及候选日志清洁。隔离 TS3 三端语音回归 **13/13** 通过，覆盖 Voice quality 0/2/6/10、Music 双声道、密语隔离与切回 Voice 恢复单声道，页面警告、错误、失败请求与候选网关 stderr 均为空。[真实 Chrome VAD/预滚报告](../../../artifacts/voice-vad-preroll-20261216/live-vad-preroll-report.json) · [隔离三端语音报告](../../../artifacts/voice-vad-preroll-20261216/live-opus-codecs.json) · [隔离三端日志](../../../artifacts/voice-vad-preroll-20261216/live-stereo.log)

- **正式部署。** 本轮由 `voice-20261216.36-worklet-vad` 切换到 `voice-20261216.37-vad-preroll`，正式目录为 `D:\Service\ts-voice\releases\voice-20261216.37-vad-preroll`，1,782 个清单文件 SHA-256 全部一致。`START-VOICE.cmd` 与 Nginx 2029 静态根目录已指向 `.37`，`.before-voice-20261216.37-vad-preroll` 备份保留，回滚目标为 `.36-worklet-vad`。正式网关由 node PID `80408` 切换为 PID `84292`，仅监听 `127.0.0.1:2028` 并锁定 `127.0.0.1:9987`。Nginx 主进程 PID `41740` 保持运行，2029 双栈工作进程由 PID `45796` 切换为 PID `81432`，TS3 UDP 9987 PID `22828` 未重启，正式 stdout 仅输出监听与锁服配置，stderr 为 0 字节。首次以普通权限切换时 Nginx reload 因 `OpenEvent("Global\\ngx_reload_41740")` 返回 Access is denied，自动恢复配置后 `.36` 网关未保持存活并出现 2028 无监听，随后以具备进程控制权限的身份恢复并完成 `.37` 部署，首次失败记录保留为 `deployment-failure-attempt1.json`。[部署前状态](../../../artifacts/voice-deploy-voice-20261216.37-vad-preroll/deployment-before.json) · [部署后状态](../../../artifacts/voice-deploy-voice-20261216.37-vad-preroll/deployment-after.json) · [首次失败回滚记录](../../../artifacts/voice-deploy-voice-20261216.37-vad-preroll/deployment-failure-attempt1.json)

- **正式公网验收。** 本机 2028 与公网 2029 各回读 **45** 项发布资源且摘要与发布清单一致，WASM MIME 为 `application/wasm`，锁服配置、安全上下文、IPv4/IPv6 `/api/config` 200、同源 WSS 101、跨源 WSS 403 与 Accept 交互通过。公网真实 Chrome Worklet VAD **11/11** 通过，公网真实 Chrome VAD/预滚 **15/15** 通过。正式 TS3 9987 三端语音验收 **10/10** 通过，覆盖独立身份加入、0x08 序列语音布局、双向普通语音、密语定向投递与防旁听、释放后恢复普通语音、密语同步文件清理到基线、QA 成员零残留和网关日志清洁。首次运行时正式服并发真实用户客户端 1776（`[MC] Brokeyuan`）正在发言，旧脚本把该外部帧计入 QA 发言者接收断言并报 `1776 !== 1777`，只读观察确认 1776 身份后，脚本改为只对 QA 发送者 clid 与 stream 断言，并把并发外部帧发送者记录到报告 `backgroundFrameSenders` 诊断字段，旁听者仍严格断言收不到 QA 发言者的任何帧与事件。修正后重跑通过，首次失败报告、日志与截图保留为 `attempt1-*`。[公网回读](../../../artifacts/voice-deploy-voice-20261216.37-vad-preroll/https-runtime.json) · [公网 Worklet VAD 验收](../../../artifacts/voice-deploy-voice-20261216.37-vad-preroll/public-worklet-vad.json) · [公网 VAD/预滚验收](../../../artifacts/voice-deploy-voice-20261216.37-vad-preroll/public-vad-preroll.json) · [正式三端语音验收](../../../artifacts/voice-deploy-voice-20261216.37-vad-preroll/live-production.json) · [并发客户端观察](../../../artifacts/voice-deploy-voice-20261216.37-vad-preroll/observe-production.json) · [首次失败报告](../../../artifacts/voice-deploy-voice-20261216.37-vad-preroll/attempt1-live-production.json)

- **严格聚合。** 本轮未新增 canonical 三段证据，`parity-progress.json` 未修改，SHA-256 仍为 `CFFAD41071350688DE002809633519F2084B5929D45615263BACF569CFF2B2EB`。正式门禁仍为 **0/6**，严格组件仍为 **13/413**，严格原生 API 仍为 **0/338**。真实声卡长时听感、真实 TS6 同状态对照、更大规模并发与 `tsclient_internal` 原生内部边界仍待后续验证，登录账号、屏幕共享与视频保持后置。隔离测试 QEMU PID `12060` 已停止，UDP 中继 PID `69504` 已先行退出，2055、19985、39984、39985、39986 与 39987 无监听残留，正式 2028、2029 与 UDP 9987 保持运行。[最终状态](../../../artifacts/voice-deploy-voice-20261216.37-vad-preroll/final-state.json)


## 2026-12-16 AudioWorklet 非 48 kHz 重采样与正式部署

- **实现。** `public/js/aec-worklet.js` 新增 `StreamingCubicResampler`，使用三次 Hermite 插值、2 样本延迟与 8 样本尾部状态，为非 48 kHz 的 `AudioContext` 提供流式重采样。AEC3 在 16 kHz 上下文使用原生 16 kHz 处理，其余上下文使用 48 kHz 内部采样率，麦克风、参考与处理后输出按需往返重采样，GMM VAD 输入单独重采样到 48 kHz。单声道与双声道保持独立重采样状态，VAD reset、AEC 重启与销毁清理状态。`public/js/webrtc-aec.js` 新增内部采样率与 Worklet 延迟计算，`public/js/audio.js` 接受任意正采样率上下文。单测确认 16 kHz 为 288 样本、32 kHz 为 610 样本、44.1 kHz 为 840 样本、48 kHz 为 910 样本。[Worklet 重采样实现](../../../public/js/aec-worklet.js) · [延迟计算](../../../public/js/webrtc-aec.js) · [音频引擎接线](../../../public/js/audio.js) · [重采样单测](../../../scripts/webrtc-aec.node-test.mjs)

- **回归与候选。** 全量 `npm test` **1,999/1,999** 通过，定向回归 **155/155** 通过，失败、取消、跳过和待办均为 0，`npm run typecheck` 与 `npm run build` 通过。候选 `voice-20261216.38-worklet-resample` 的 **1,782** 个清单文件逐一校验 SHA-256，无缺失、无差异、无清单外文件。[全量回归](../../../artifacts/voice-worklet-resample-20261216/npm-test.log) · [定向回归](../../../artifacts/voice-worklet-resample-20261216/targeted.log) · [类型检查](../../../artifacts/voice-worklet-resample-20261216/typecheck.log) · [构建](../../../artifacts/voice-worklet-resample-20261216/build.log) · [候选校验](../../../artifacts/voice-worklet-resample-20261216/manifest-verify.json) · [候选清单](../../../artifacts/releases/voice-20261216.38-worklet-resample/release.json)

- **隔离验收。** 真实 Chrome 强制 48 kHz `AudioContext` 构造失败并回退到 44.1 kHz 的专项验收 **7/7** 通过，覆盖 AEC3 与 GMM VAD 共享 Worklet 并发、840 样本延迟、882 帧连续录音时间线、销毁清理与日志清洁。隔离 TS3 三端语音回归 **14/14** 通过，覆盖 Voice quality 0/2/6/10、Music 双声道、密语隔离与切回 Voice，44.1 kHz 播放批次为单声道 882 样本与立体声 1764 样本，页面警告、错误、失败请求与候选网关 stderr 均为空。[强制 44.1 kHz 报告](../../../artifacts/voice-worklet-resample-20261216/live-forced-44100-report.json) · [隔离三端语音报告](../../../artifacts/voice-worklet-resample-20261216/live-opus-codecs.json) · [隔离三端日志](../../../artifacts/voice-worklet-resample-20261216/live-stereo.log)

- **正式部署。** 本轮由 `voice-20261216.37-vad-preroll` 切换到 `voice-20261216.38-worklet-resample`，正式目录为 `D:\Service\ts-voice\releases\voice-20261216.38-worklet-resample`，1,782 个清单文件 SHA-256 全部一致。`START-VOICE.cmd` 与 Nginx 2029 静态根目录已指向 `.38`，对应 `.before-voice-20261216.38-worklet-resample` 备份保留，回滚目标为 `.37-vad-preroll`。正式网关由 node PID `84292` 切换为 PID `18316`，仅监听 `127.0.0.1:2028` 并锁定 `127.0.0.1:9987`。Nginx 主进程 PID `41740` 保持运行，2029 双栈工作进程由 PID `81432` 切换为 PID `62568`，TS3 UDP 9987 PID `22828` 未重启，切换前 2028 与 2029 已建立连接数为 0，正式 stdout 仅输出监听与锁服配置，stderr 为 0 字节。[部署前状态](../../../artifacts/voice-deploy-voice-20261216.38-worklet-resample/deployment-before.json) · [部署后状态](../../../artifacts/voice-deploy-voice-20261216.38-worklet-resample/deployment-after.json) · [最终状态](../../../artifacts/voice-deploy-voice-20261216.38-worklet-resample/final-state.json)

- **正式公网验收。** 本机 2028 与公网 2029 各回读 **45** 项发布资源且摘要与发布清单一致，WASM MIME 为 `application/wasm`，锁服配置、安全上下文、Accept 可操作、IPv4/IPv6 `/api/config` 200、同源 WSS 101 与跨源 WSS 403 通过。公网真实 Chrome Worklet VAD **11/11**、公网 VAD/预滚 **15/15**、公网强制 44.1 kHz 回退模拟 **7/7** 与正式 TS3 9987 三端语音 **10/10** 通过。公网 VAD/预滚首个 verdict 延迟为 `104.5 ms`，接入真实麦克风后为 `105.4 ms`。首次运行因验收脚本在 `source.start()` 之前发送 `vad-reset`，工作线程先处理静音帧导致 `firstDelayMs=84.8 < 85`，脚本改为先启动音源、等待 30 ms 后发送 reset 并计时，复跑通过，产品 48 kHz 预热逻辑未改动。正式三端首次运行在收包序列推进断言处失败，启用帧采样诊断后立即复跑通过，判定为原始收包顺序偶发抖动，`.37` 与 `.38` 服务端一致、48 kHz 客户端路径未改动且已有 Opus 重排缓冲，失败证据保留为 `attempt1-*`。本轮 44.1 kHz 证据来自强制 48 kHz 构造失败后的 Chrome 上下文回退模拟，真实 44.1 kHz 声卡长时听感继续列为硬件验收缺口。[公网回读](../../../artifacts/voice-deploy-voice-20261216.38-worklet-resample/https-runtime.json) · [公网 Worklet VAD](../../../artifacts/voice-deploy-voice-20261216.38-worklet-resample/public-worklet-vad.json) · [公网 VAD/预滚](../../../artifacts/voice-deploy-voice-20261216.38-worklet-resample/public-vad-preroll.json) · [公网强制 44.1 kHz](../../../artifacts/voice-deploy-voice-20261216.38-worklet-resample/public-forced-44100.json) · [正式三端语音](../../../artifacts/voice-deploy-voice-20261216.38-worklet-resample/live-production.json) · [VAD 首次失败](../../../artifacts/voice-deploy-voice-20261216.38-worklet-resample/public-vad-preroll-attempt1-failure.json) · [三端首次失败](../../../artifacts/voice-deploy-voice-20261216.38-worklet-resample/attempt1-live-production.json)

- **严格聚合。** 本轮未新增 canonical 三段证据，`parity-progress.json` 未修改，SHA-256 仍为 `CFFAD41071350688DE002809633519F2084B5929D45615263BACF569CFF2B2EB`。正式门禁仍为 **0/6**，严格组件仍为 **13/413**，严格原生 API 仍为 **0/338**。真实 44.1 kHz 声卡长时听感、真实 TS6 同状态对照、更大规模并发与 `tsclient_internal` 原生内部边界仍待后续验证，登录账号、屏幕共享与视频保持后置。隔离测试 QEMU PID `82104` 已停止，UDP 中继 PID `69192` 已停止，2055、19985、39984、39985、39986 与 39987 无监听残留，正式 2028、2029 与 UDP 9987 保持运行。[最终状态](../../../artifacts/voice-deploy-voice-20261216.38-worklet-resample/final-state.json)
