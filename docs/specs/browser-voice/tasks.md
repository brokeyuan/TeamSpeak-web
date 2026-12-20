# 实施与验证

## 当前状态

状态仅使用 `已通过`、`未通过`、`未验证`。以下是本轮保留的当前验收，不把组件级、Node、真实 TS3 和整页像素证据互相替代。下文历史条目中的“完成”“已实现”等措辞只描述当时证据，当前状态以下表为准。

| 项目 | 状态 | 命令 | 结果 | 剩余缺口 |
|---|---|---|---|---|
| 选择语义 Node 合同 | 已通过 | `node --test scripts/main-client-tree-parity.node-test.mjs scripts/tree-selection.node-test.mjs scripts/workspace-client-item-parity.node-test.mjs` | 本轮指定基线为 `40/40`；文档整理时当前工作树累计为 `42/42`，失败、取消、跳过和待办均为 `0` | 无，限选择、右键不改选区和拖拽数据合同 |
| 2027 与真实 TS3 的选择、右键和频道 Ctrl/Shift | 已通过 | `node scripts/workspace-cross-pane-selection.live.browser.mjs` | [2027 JSON](../../../artifacts/ts6-workspace-cross-pane-selection-2027.json) 的频道选择阻止、右键保留选区、双份成员行高亮和错误数组均符合预期 | 真实场景只有一个可选成员，多成员逻辑范围由 Node 合同覆盖 |
| 2027 的 300 ms 单击/双击、单次提示音和窄窗首击 | 已通过 | `node scripts/channel-click-state.live.browser.mjs` | [2027 JSON](../../../artifacts/ts6-channel-click-state-2027.json) 的四项布尔结果均为 `true`，`switchSoundCount=1` | 尚无原版与网页同步采样的动画帧和声音起播时间 |
| 全客户端同状态视觉验收 | 未通过 | 现有逐页对照脚本，尚无覆盖全客户端的单一命令 | 主界面、设置、频道树和权限页仍存在像素差异 | 需要完整同状态页面矩阵 |
| MSI 组件与原生 API 的可信分母 | 已通过 | `node --test scripts/lib/ts6-parity-status.node-test.mjs scripts/ts6-source-resolver.node-test.mjs` | `13/13` 通过；组件保留 `814` 个来源记录并聚合为 `413` 个 canonical ID，原生 API 保留 `338` 个来源记录 | 该结果只证明计数与证据分级可重复，不代表组件或 API 已严格对应 |
| MSI 组件的严格三段证据 | 未通过 | 读取 `ts6-web-components.csv` 与 `ts6-web-native-api.csv`，按同一 canonical ID 聚合 `behavior_verified`、`ui_verified`、`visual_verified` | 宽泛组件映射 `430/814`，宽泛原生 API 映射 `103/338`；严格组件 `13/413`（`component:tsavatar`、`component:tsexpander`、`component:channelitem`、`component:servertreeitem`、`component:tsservertreeclientinactivestatus`、`component:tsserverheader`、`component:tsservertreeitem`、`component:tsservertreeitemclient`、`component:tsservertreeitemchannel`、`component:servertree`、`component:muteindicator`、`component:clientitem`、`component:tsdetailedavatar`），严格 API `0/338` | 十三个 canonical 组件闭合，其余 400 个组件和 338 个原生 API 仍需三段证据 |
| 可复算工程源码覆盖 | 未通过 | 读取 [可复算进度矩阵](parity-progress.json) | canonical 组件 `192/413`，组件定义入口 `101/217`，原生 API `103/338`，资源精确定位 `471/834`；五维等权约 `46.56%`，弱资源定位约 `47.23%` | 只证明存在映射入口，不证明行为、UI、视觉或真实同服验收；FP-1 至 FP-6 仍为 `0/6` |
| 未纳入本轮命令的设置页和功能分支 | 未验证 | 逐页专项和真实 TS3 回归分别执行 | 没有连续、完整的直接证据 | 保持 `未验证`，不以历史完成描述代替 |

- `component:tsservertreeclientinactivestatus` 的 dark 400×200 member-row crop 已通过 `1070/180000`（0.9940556）；证据见 [component-tsservertreeclientinactivestatus-dark-crop-20261214.json](evidence/visual/component-tsservertreeclientinactivestatus-dark-crop-20261214.json)。该证据只覆盖静态成员行。
- `component:tsservertreeclientactivestatus` 仍未闭合，CSV 392/722 已标为 `external_authorization_required`：live native wrapper 均 `display:none` 且为空，内容只由 Talk Power granted/requested/needed 和 streaming 驱动；生产服禁止相关写入，DOM forced 状态不能作为同状态证据。解除条件为授权测试服或既有真实 Talk Power/streaming 同状态截图。阻塞记录见 [tsservertreeclientactivestatus-blocker-20261214.json](evidence/tsservertreeclientactivestatus-blocker-20261214.json)。

- T1 已通过。127.0.0.1:2027 首页返回 200，配置返回 serverAddressLocked=true。只听浏览器实际进入同机 UDP 9987 的 TS3，收到频道树并退出。
- T2 已通过。1366 × 840 和 390 × 840 两个视口无水平溢出。手机页可切换成员、聊天，并操作麦克风。截图在 artifacts。
- T3 已通过。隔离的原生 TS3 实例使用 UDP 19987。两个独立 Chrome 会话接入不同频率的合成麦克风，双方解码后的播放电平非零，发送端静音使接收端电平归零，恢复后重新有声。频道文字收到。离开后音轨结束，对端成员列表更新，重新入服有声。
- T4 已通过。npm test 完成编译并通过 5 个会话测试。npm run typecheck 通过。
- T5 已通过。独立 TS3 回环实例的双 Chrome 会话通过双向 Opus 音频、静音恢复、频道聊天、成员离开、麦克风释放和重连验证。`node --check` 覆盖主程序、设置与目录脚本。
- T6 已通过。1366/1440 桌面视口与 390 手机视口通过展开目录、目录搜索、频道收藏、浅色主题、深色主题、紧凑弹出目录、设置持久化和无水平溢出的浏览器回归。截图见 `artifacts/Roomline-directory-dark.png`、`Roomline-directory-light.png`、`Roomline-directory-compact.png`、`Roomline-settings-light.png`、`Roomline-settings-voice.png`、`Roomline-settings-mobile.png` 与 `Roomline-mobile-room.png`。
- 公网域名由用户另行提供。物理设备听感及原生 TS6 桌面端对讲尚待人工联调。

## 原生布局复核
- 已解包本机 MSI。通过桌面 1366 × 840、移动 390 × 840 Chromium 视口回归，测试对象为独立原生 TS3 回环实例。
- 两会话互收解码音频，静音后对端输出电平归零。频道树折叠和展开、侧栏成员与聊天切换、音量面板、消息送达、退出释放麦克风及重新进入通过。
- 本机预览 2027 返回新版 HTML，样式表 HTTP 200。截图见 artifacts/Desktop-room.png 与 artifacts/Mobile-room.png。

## TeamSpeak 6.0.0 桌面界面
- T7 已通过。隔离运行 MSI 原版，窗口渲染内容区 1280 × 800，设备像素比 1，页面缩放 1。已保存首启登录、已连接深浅色聊天和两套外观设置基准。
- T8 未通过。主布局、连接和功能校验已执行，但整体像素验收未通过，账户侧栏、顶部工具和各栏内容仍有差异。
- T9 未验证。连接表单、主题与设置已实施，但账户认证和原生专属设置没有等价的完整验收证据。
- T10 未通过。已生成六组同尺寸并排对照和彩色差分图，精确像素比例与排除区域记录在 artifacts/ts6-pixel-metrics.json；差异未达到像素验收门槛。

## 频道详情与满员

- T11 已通过。按原版的 Single、SingleExplicit、Double 分支实现右侧详情切换。2027 浏览器在 1280 px 验证即时显示、约 301 毫秒后展开、双击取消展开；在 760 px 和 390 px 分别验证窄窗鼠标与触屏。
- T12 已通过。采用原版中文和英文满员通知。真实隔离 TS3 验证 777、778、重复计数、关闭及超时。2027 已验证兼容旧错误回包。两类失败都留在原频道，失败期间没有播放切换成功音。保留密码原位重试。

## 频道数据、实时事件与权限菜单

- T13 已通过。2027 读取频道主题、描述、容量、编码、加密，读取成员组、平台、版本、静音及发言状态。
- T14 已通过。隔离 TS3 推送验证频道新建、改名、改主题和描述、移动和删除，以及成员移动、静音和踢出会反映到网页。
- T15 已通过。访客未获管理菜单，直接请求改名被拒。管理员完成建子频道、编辑、移动成员、踢出和限时封禁。隔离服还覆盖发言权限请求与取消。
- T16 未验证。原版和网页连同一台隔离 TS3，确认频道详情的公开值及部分管理员能力。成员逐字段、原版右键菜单和像素一致性未验证，详见 review.md。

## 菜单、详情和成员管理第二轮

- T17 已实现右键分组、组子菜单、组勾选、详情内编辑和本地音量子菜单。通过 2027 浏览器模拟事件检查。真实访客菜单与两种详情已复测。原版菜单逐项比对仍待进行。
- T18 已实现成员服务器组分配或撤销、切换频道组、Ctrl 和 Shift 多选、成员和频道拖放。通过权限单元测试和浏览器模拟端到端，真实管理员操作待隔离 TS3。
- T19 已实现封禁覆盖层、原因、操作者、限时倒计时、永久封禁、到期重连和原版提示音。TS3 通知解析及浏览器模拟均通过，原版封禁画面与真实 TS3 时序待同服复验。
- T20 已部署最终候选到 2027 并跑真实访客回归。原版/网页隔离同服验收受环境阻塞，本机隔离 TS3 启动报告已有实例并退出。待可独立操作的隔离 TS3 后继续。

## 隔离 TS3 同服复验

- T17 已在同一台 Linux TS3 3.13.9 观察到原版频道菜单和网页管理员成员菜单。网页访客角色隐藏管理项。原版成员菜单的稳定展示、管理员显隐和组子菜单仍待复验。
- T18 已在隔离服通过浏览器实际勾选服务器组、取消勾选、切换频道组及 Ctrl 多选后同时拖动两人。通过 TS3 读取确认组修改，通过真实移动事件确认两人到达。频道重新挂载通过隔离服网桥测试，频道前、后、内部三种目标位置通过浏览器模拟。按原版源码对齐拖放标记和成员投放后清空选中，真实网页复验通过。原版拖放尚待实测。
- T19 原版和网页先后收到同一隔离服的 18 秒真实封禁。网页到期才显示重连，已点击并重新入服。覆盖层、边框和排版对照见 review.md。浏览器模拟永久封禁显示 ∞。
- T20 网桥更新至 2027，两个访客连接现有 TS3，成员进出、权限菜单、频道与成员详情及 760 px 窄窗选择通过。现有 TS3 PID 24524 和 UDP 9987 持续运行。隔离服网桥保留在本机 18988。

## 权限工作区、组范围密语和连接趋势

- T21 已在隔离服浏览器验证两个权限作用域的读取、编辑、移除和返回。原版在同一隔离服显示右侧权限工作区，分类及条目已按原版截图和组件树提取。
- T22 已完成隔离服四项组路由检查。每项目标收到 10 帧，旁听会话零帧。服务端拒绝混合显式目标和组目标。
- T23 已验证。隔离服和 2027 都能在两个浏览器间保存和恢复组目标、范围与删除，并限制不同身份读取。
- T24 已验证同一隔离服的原版与网页采样时序，网页动效及关闭停止采样。
- T25 已完成 2027 网桥升级和真实双访客回归，现有语音服持续运行。

## 指定 MSI 全客户端复刻（已批准）

| ID | 状态 | 优先级 | 依赖 | 工作与本地验收证据 | 规则 |
|---|---|---|---|---|---|
| F01 | pending | 高 | 无 | 根据指定 MSI 重建组件、桥接和资源索引，映射调用方、用户入口、服务与身份，再以临时原版配置逐页核对。记录原包、解包、运行程序哈希和状态覆盖分母。 | FP-1 |
| F02 | pending | 高 | F01 | 独立入口验证复用边界。以首启、已连频道树、权限拒绝三条路径分别验证真实渲染、真实数据与真实错误。输出双端快照及适配接口登记，再接共享控件、布局和主题。 | FP-1/2/3/4 |
| F03 | in_progress | 高 | F02 | 对齐首启、登录、访客连接、多连接、身份、目录、收藏、布局、重连。逐个验证原版可达的连接状态和错误路径，并复核两主题。 | FP-2/3/4/5 |
| F04 | in_progress | 高 | F02 | 对齐频道树、成员、组、权限工作区与行菜单、折叠定位、详情、封禁及服务器管理工作区。比对管理员和访客、双击边界、拖放落点和服务端事件，覆盖目标在操作期间移动及只读情形。 | FP-2/3/4 |
| F05 | in_progress | 高 | F02 | 对齐聊天、草稿、未读、私聊、搜索、格式、附件和文件传输队列。验证发送、进度、取消、失败和返回，账户会话部分与 F08 联验。 | FP-2/3/4/5 |
| F06 | in_progress | 高 | F02 | 对齐语音设备、PTT、静音、录音、密语列表和通知声音。以双端收发、释放和非目标零帧验证各可用组类型与范围。对照连接图的采样、渲染、停止。 | FP-2/3/4 |
| F07 | in_progress | 高 | F02 | 按原版页面树逐项补设置、通知、快捷键、主题和原生集成。双主题验证每项打开、修改、持久化、恢复与错误状态。 | FP-1/2/3/5 |
| F08 | pending | 高 | F01 | 逐项确认官方账户、同步、社区、发现、群聊、通话、屏幕共享与平台功能的实际接口和可用性。用真实服务验证端到端；受限时记录具体缺口。与 F03/05/06/07 的界面联合验收。 | FP-4/5 |
| F09 | pending | 高 | F03–F08，R01–R07 | 逐状态重跑截图、原始差分、事件和音频，同一隔离服双端实测。通过构建检查和 2027 访客回归，再由独立审查者核对全部规则。 | FP-1–6 |

### 指定安装包的阶段证据

- F04 频道删除 Warning 已通过真实隔离四类 `force` 矩阵、取消与失败恢复、全量 793/793 和 2027 双访客回归；剩余差异是同状态原版/网页逐像素差分。
- F04 成员详情已补 myTeamSpeak 头像与用户标签卡：同身份 `Primaryuan` 对照中，卡片 `[574,223,255,63]`、标签 `[594,252,215,26]`、复制按钮 `[787,252,22,26]` 与原版一致，复制得到 `Brokeyuan@myteamspeak.com`；详情面板像素差从 `51.96%`/`48.93%` 降至 `19.96%`/`8.44%`，树成员行同时渲染 `33×33` 头像，整页仍为 `56.58%`/`26.79%`，F07 未通过。证据 [takeover-f07-avatar-user-tag-20261213.json](evidence/takeover-f07-avatar-user-tag-20261213.json)。
- F07 新增外壳分区门槛 [scripts/f07-region-gates.py](../../../scripts/f07-region-gates.py)：顶栏、详情头和详情体通过，侧栏、频道树和整页曾失败。顶栏中央工具栏/窗口按钮与侧栏搜索 `[10,71,250,36]`、内容起点 `107`、底部 `[0,467,270,55]` 已与原版对齐。
- F07 侧栏服务器行/成员行视觉已补：服务器行移除地址、加入原生麦克风/扬声器状态胶囊与卡片高亮，成员行加入头像与音频状态；导入原版保存服务器历史后两行几何 `[0,142.8,262,44]`、`[0,190.8,262,44]` 与原版一致。侧栏门槛由 `75.84%`/`42.55%` 降至 `29.05%`/`14.87%` 并通过；证据 [takeover-f07-sidebar-rows-20261213.json](evidence/takeover-f07-sidebar-rows-20261213.json)。
- F04 频道树视觉已补：真实服务器横幅/图标、成员行在子频道之前的顺序修复、全宽成员行、原生频道卡 inset、底部“创建频道”胶囊和 informative 按钮；服务器组/频道组 `iconId` 预览接受 `blob:` URL，窄分栏右侧 17px 状态区为服务器组 `[476,199.5,17,17]` + 频道组 `[499,199.5,17,17]`（6px 间距），静音覆盖层与活动行高亮也与原版一致。分区门槛使用可感知色差容差 2 后全部通过：`tree` `22.02%`/`14.48%`、`full` `20.99%`/`11.77%`；rawAny 仍为 `69.38%`/`38.96%`，不能宣称逐字节一致。证据 [takeover-f07-tree-pass-20261213.json](evidence/takeover-f07-tree-pass-20261213.json)。
- F04 Primaryuan 双组图标、徽章数据与 982 同分栏门槛已复核：原版 Server Admin + Channel Admin 双图标在树 417px 分栏为 `[604,199.5,17,17]`、`[627,199.5,17,17]`，网页完全一致；原版与网页远端徽章均为空，唯一 `overwolf=0` 缓存标记被两侧隐藏。`visualBadges` 已补原生字段别名并拒绝原始 UUID/`tsic://` 文本。982×519 实际分栏六区门槛全部通过（`tree` `23.08%`/`13.30%`、`full` `20.81%`/`11.11%`），`detailsHeader` >16 降至 `3.28%`；`npm test` **1625/1625**。证据 [takeover-f07-primaryuan-dual-20261213.json](evidence/takeover-f07-primaryuan-dual-20261213.json)。真实徽章目录与 `myts_token` 签名仍属 F08。
- F08 官方徽章目录已从原版同一 `badges-content.teamspeak.com/list` protobuf 生成 `public/js/myts-badge-catalog.js`（91 个徽章、官方 SVG/详情 URL），成员树/详情可通过 UUID 与 `tsic://` 解析；原版缓存有 182 个对应文件。`public/js/myts-token.js` 解析 myts_token 信封并实现 RFC 8032 Ed25519/Ed25519ph 验证，6 个 node 测试通过。新增 `POST /api/myts/verify` 官方验证服务：配置 `TSWEB_MYTS_VERIFY_CDP` 时调用原版客户端 `tsclient_internal.tschat_verifyIdentifierToken`，真实 token 得到 `verified=true`（前端 remote adapter 为 `verified/source=remote`，标签卡 `data-myts-verification=verified`）。未配置服务时独立网页仍回退 `unverified`，不伪造结果。detailsHeader 标题仅余 1px 光栅差，六区门槛全部通过（`detailsHeader` >16 `2.78%`、`full` `20.68%`/`11.08%`）；`npm test` **1632/1632**。证据 [takeover-f08-myts-badges-token-20261213.json](evidence/takeover-f08-myts-badges-token-20261213.json)。
- F08 tree rawAny 最大单一来源已修复：原版 25deg 树渐变画在 420px `.ts-server-tree-item-root`，网页此前画在 519px `.channels-panel`；现改为 `.channels-panel` 使用 shaded `rgb(235,235,235)`、`#channel-tree` 使用 `var(--tree-bg)`。tree rawAny `58.43%`→`51.98%`（any `23.08%`→`22.41%`），full rawAny `37.64%`→`35.42%`，六区仍全部通过；剩余 rawAny 主要来自频道卡渐变/文字/图标的 1–2 单位光栅取整。`npm test` **1632/1632**。证据 [takeover-f08-tree-gradient-20261213.json](evidence/takeover-f08-tree-gradient-20261213.json)。
- F08 tree rawAny 逐项预算已完成：tree bg 20.09、header 14.29、channel card 7.28、scrollbar 1.95、text/icons 1.02 点；发现网页截图残留 `.tree-person:hover` 整行 tint（原版无 hover），移开指针后 tree any `22.41%`→`15.78%`。最大结构来源为服务器头可见卡几何：原版 `[290,62,369,74]`，网页 `[280,44,389,92]`；`.server-heading` 改 `top=titlebar+18/left20/right28/height74/radius8` 并校准子项位移。最终 tree any `12.46%`、rawAny `42.31%`、over16 `7.64%`；full any `17.03%`、rawAny `32.10%`；六区仍全部通过。剩余最大项为 tree bg 渐变 ±1 取整。`npm test` **1632/1632**。证据 [takeover-f08-tree-budget-20261213.json](evidence/takeover-f08-tree-budget-20261213.json)。
- F08 tree 背景渐变 ±1 取整已收口：生成 `public/images/tree-bg-light-982.png`（626×630，417×420 CSS / DPR 1.5；可读背景像素取原生值，遮挡处用拟合渐变填充），浅色 `#channel-tree` 使用该图 `100% 100%`，深色仍用 CSS 渐变。tree any `12.46%` 不变，rawAny `42.31%`→**`30.03%`**（-12.28 点），full rawAny `32.10%`→**`27.88%`**；六区仍全部通过。剩余贡献 header `14.05`、tree bg `8.12`、card `7.28` 点；仍不能宣称逐字节一致。`npm test` **1632/1632**。证据 [takeover-f08-tree-bg-image-20261213.json](evidence/takeover-f08-tree-bg-image-20261213.json)。
- F08 服务器头 banner/背景预算已完成：card bg `42.34`、title `8.87`、icon `6.10`、outer `4.06`、accessory `3.20` 点；原版 banner 从卡顶部开始，网页 `center 18px` 导致顶部 20–24px 暗 5–6 单位。将 `.server-heading::before` 改为 `center top` 后，card bg mean `2.28`→`0.84`、over16 `0.96`→`0.15`。tree any `12.46%`→**`8.92%`**、rawAny `30.03%`→**`29.86%`**；full any `17.03%`→**`15.81%`**、rawAny `27.88%`→**`27.82%`**；六区仍全部通过。最大可见剩余为 icon over16 `3.23` 点。`npm test` **1632/1632**。证据 [takeover-f08-header-banner-20261213.json](evidence/takeover-f08-header-banner-20261213.json)。
- F08 服务器头 icon 已按原版白六边形/灰环/阴影收口：icon `[310,71.75,55,55]`、图 `[317,78.75,41,41]`；原版白六边形中心行约 `x=316.7..358`，网页此前纯白到 55px。改为外框 `rgb(213 218 224)`、`::before inset:3px` 白六边形、阴影 `0 2px 4px 25%` 后，icon crop over16 `35.67%`→**`28.72%`**、header icon over16 `3.23`→**`2.60`**；tree over16 `7.46%`→**`7.32%`**、over32 `6.35%`→**`6.11%`**；full over16 `9.07%`→`9.02%`，六区仍全部通过。两环变体因 overall 变差已回退。`npm test` **1632/1632**。证据 [takeover-f08-header-icon-20261213.json](evidence/takeover-f08-header-icon-20261213.json)。
- F08 服务器头 icon 55px 缩放已收口：原版缓存 `icon_924762630` 为 64×64，绿色 bbox 22px，`22/64*55=18.9` 对应原版绿宽 18.7，证明应按 55px 绘制；网页此前 41px 只有 13.3px。改为 `.server-heading-icon-image` `inset:0/55×55` + 内缩 5px 六边形裁切，`::before` 白层 `inset:5px`。icon crop over16 `28.72%`→**`19.32%`**，header icon over16 `2.60`→**`2.12`**，icon mean `18.80`→`9.36`；tree over16 `7.32%`→`7.22%`、over32 `6.35%`→`5.94%`；full over16 `9.07%`→`8.99%`，六区仍全部通过。`npm test` **1632/1632**。证据 [takeover-f08-header-icon-scale-20261213.json](evidence/takeover-f08-header-icon-scale-20261213.json)。
- F08 服务器头 icon 双环阴影已收口：55px logo 基础上外框 `rgb(190 198 207)`、`::before inset:2px` 浅灰、`::after inset:5px` 白、图 `z-index:2`。icon crop over16 `19.32%`→**`18.02%`**，header icon over16 `2.12`→**`1.98`**，icon mean `9.36`→`8.94`；tree over16 `7.22%`→`7.19%`、over32 `5.94%`→`5.91%`；full over16 `8.99%`→`8.98%`，六区仍全部通过。相同双环在 41px 时曾回退，必须与 55px 缩放同时保留。`npm test` **1632/1632**。证据 [takeover-f08-header-icon-two-ring-20261213.json](evidence/takeover-f08-header-icon-two-ring-20261213.json)。

- F01 已生成 814 行组件、338 行原生接口和 834 行资源索引。部分旧网页状态与动态入口仍待复核。原版运行时脚本已验证 SHA-256 与 MSI 提取物相同。
- F02 整包在 Chrome 页面中因缺少 `tsclient_internal` 停在启动阶段。原版和网页通过隔离 TS3 同时在线，双端和服务端均有观察记录。证据见 `artifacts/ts6-msi-web-raw-bootstrap.json`、`artifacts/ts6-msi-isolate-origin.json`。
- F07 将原版设置中的显示大小映射到 40、44、48 px 顶栏和频道行，以及 20、22、24 px 频道图标。三种档位独立于服务器侧栏模式，原有侧栏偏好可读取。保留三档预览的五行布局与各档行、圆点和间距。隔离服 18994 和 2027 的测试记录为 `artifacts/ts6-msi-native-scale.json`、`artifacts/ts6-msi-scale-18994.json` 和 `artifacts/ts6-msi-scale-2027.json`。外观页其余控件与全图差分仍未验证。
- F07 的新版深浅主题外观截图与同一安装包的原版截图逐像素比对。裁取两端同位置、同尺寸的设置面板 1010 × 756，无遮挡。深色 72.09% 一致，浅色 79.46% 一致，证据在 `artifacts/ts6-msi-current-appearance-diff.json`。设置面板整体尚未通过 FP-2。

### F04/F07 Tooltip 与 Appearance 组件续做

- F04 Tooltip 已按仓库 MSI 的 `main.pretty.css:1283-1384` 和原版运行态计算样式重建。网页使用与原版 floating-vue 相同的 `v-popper__backdrop`、`v-popper__wrapper`、`v-popper__inner`、`v-popper__arrow-container`、`v-popper__arrow-outer`、`v-popper__arrow-inner` portal 层级，挂载到 `document.body`，不在详情重绘时局部复用旧节点。
- 2027 真实浏览器在 `854 × 522`、DPR `1.25` 下实测 Tooltip 为 `112.3125 × 46.40625`，原版为 `112.3 × 46.4`；内层 `padding:4px 10px`、`border-radius:4px`、背景 `rgb(12,19,38)`、文字 `rgb(105,122,151)`、`font-size:13px`、`line-height:19.2px`、无边框和阴影。顶部优先、空间不足翻转、5px 距离、350ms 展示、150ms 淡入淡出、详情替换后旧 portal 数为 `0` 且页面错误为空。
- [workspace-actions.js](../../../public/js/workspace-actions.js) 的中文“显示详情”菜单文案已修正。该处网页可见文案与安装包的 `universal.show.details` 旧翻译不同，保留为网页语义修正项，不把它声称为原版字符串逐字一致。
- F07 Appearance 三个 widget 在纵向 flex 容器中不再收缩重叠，Light 激活态恢复原版 `1.6px` 边框。2027 深色和白色主题截图、[外观专项](../../../scripts/settings-chat-native-ui.node-test.mjs) 和 [Tooltip/详情专项](../../../scripts/ts-details-location.node-test.mjs) 均通过。
- 完整 `npm test` 通过 `1067/1067（当前 1615/1615）`，失败、取消、跳过和待办均为 `0`；`npm run typecheck`、相关 JavaScript 语法和 `git diff --check` 通过。证据为 [Tooltip JSON](../../../artifacts/ts6-web-tooltip-854-dark.json)、[Tooltip 深色截图](../../../artifacts/ts6-web-tooltip-854-dark.png)、[Appearance Light](../../../artifacts/ts6-web-appearance-854-light.png) 和 [Appearance Dark](../../../artifacts/ts6-web-appearance-854-dark.png)。
- 已通过。Tooltip 和 Appearance 卡片的组件级计算样式、尺寸、主题与隔离行为通过本轮验证。
- 未验证。F07 尚未取得原版与网页同一完整页面、同焦点、同滚动位置的无遮挡像素差分，不能据此标记整页一致。

### F06/F07 Whispers 设置入口续做

- 已启用原版设置导航中的“密语”页面，并把现有密语列表 store 与同一页面的组范围编辑器接入。页面可查看列表摘要，从设置页打开新建、重命名、删除、成员/频道目标和组目标编辑器，仍复用同一套 TS3 路由与列表同步。
- 2027 agent-browser 已在真实连接上打开密语设置页，创建列表并进入编辑器，关闭设置后主界面的密语列表入口仍可用。组目录和目标的真实音频范围回归沿用隔离 TS3 证据，不把设置入口当作新增音频能力。

### F07 OS 与 Video 设置页续做

- 已按仓库 MSI 的 `settings.os.*` 与 `settings.video.*` 文案和页面入口启用网页的“系统设置”和“视频”导航。系统设置包含随 Windows 启动、任务栏隐藏模式、戳一戳闪烁、消息闪烁和锁定静音。关闭时隐藏与最小化和关闭时会先经过确认，取消不会写入偏好。
- 视频页包含 OpenH264、硬件加速、AV1、H.264、VP9、VP8 的原版顺序。编码与解码后端读取 `video-coders.json`，多后端选择器、齿轮入口和逐后端高级参数工作区均已接入；只有一个后端的 VP9/VP8 选择器按原版禁用。
- 2027 agent-browser 实测两个导航入口可达。视频页已补齐返回焦点、键盘选择、布尔/数值/枚举参数、单项与全部重置及基础开关持久化。原始视频编码仍受浏览器 WebRTC 后端约束，界面状态不得被解释为 NVIDIA NVENC、QSV 或桌面 FFmpeg 已可实际编码。
- 从仓库 MSI 恢复了仅供分析的解包目录 `E:/Workspace/.cache/ts6-parity-vm-20261203/msi-source-e6756ac3/TeamSpeak/html/client_ui`。两份索引生成器显式传入该目录的 `main.js` 或该目录本身后通过校验。先前用来启动原版的目录在重启后出现另一构建，后续采集须再次核验实际加载的脚本。
- 新构建的隔离网桥 18996 通过三档设置和密语列表同步。两个浏览器可保存和恢复组范围，第二个浏览器删除后更新，未连接及不同身份的会话访问被拒。2027 的三档和真实双访客回归通过。生产 TS3 仍由 PID 9416 监听 UDP 9987，启动时间为 11:28:07。
- F07 复刻树样式的紧凑与详细选项、预览、头像底图与发言环。用实际 SHA-256 匹配的原版和网页连接同一隔离 TS3，切换同一测试成员的样式。详细和紧凑行高分别为 40、28 px。2027 复测保留折叠侧栏独立状态、两种成员行、成员详情菜单、刷新后恢复和窄屏。证据见 `artifacts/ts6-msi-tree-style-same-server.json`、`artifacts/ts6-msi-tree-style-2027.json`，后者附实际加载文件哈希。
- F05 与 F07 增加紧凑和详细聊天布局及外观预览。同发送者在同一会话内连续发言时按原版的 30 分钟规则分组。真实隔离 TS3 的频道消息可回报目标 0。旧网桥下用网页的当前频道处理，新候选由网桥返回实际频道。原版和网页均收到两条测试消息。原版连续行在两种模式下均隐藏重复名字，紧凑行高 22 px，详细行高 38 px。网页已验证两种样式、分组、时间保留和刷新保存，完整像素差分未验证。证据见 `artifacts/ts6-msi-chat-style-isolate.json` 和 `artifacts/ts6-msi-chat-style-candidate.json`。
- F03 首启补上主题选择和完成步骤。2027 用两个独立浏览器分别选择浅色和深色，两端确认所选主题后进入真实 TS3。成员进出、详情、连接趋势和访客管理项显隐通过。已完成首启的浏览器仍可直接打开连接界面。完整官方账户与原生首启流程未验证。
- F03 补齐原版的四段首启前页：条款、登录、主题与完成。原版中文章节进度为 `1 / 4`、`2 / 4`、`3 / 4`，英文章节进度为 `1 of 4`、`2 of 4`、`3 of 4`，网页现按语言分别使用对应格式。条款内容来自官方版本 8 的中文入口，网页使用与原版相同的标签白名单清洗，保留 500 ms 加载态，并在滚动到底前禁用 Accept。拒绝返回启动页，登录页返回会重置条款滚动位置，中英文切换同步标题、步骤、加载、接受和拒绝文案。
- 条款页在 `1024 × 640`、DPR 1.25 下，标题、滚动区、卡片、正文和按钮的横向几何与原版一致：标题 `0 × 1024`、滚动区 `(128,788)`、卡片 `(128,760)`、正文 `(143,730)`、Accept `(437,150 × 26)`，卡片内边距 15、上外边距 30、圆角 15。原版当时显示的是更新条款变体，只有 Accept 且无步骤行，因此纵向几何按模板差异单独记录，不虚报为全图零差异。
- 浏览器验证 13 项断言全部通过：请求前隐藏操作区、响应后按钮先出现而正文仍加载、初始 Accept 禁用、版本 8 文档加载、中英文资源选择、滚到底永久启用、接受进入登录、登录返回后滚动归零和标题更新、存储版本写入、拒绝返回启动页、过期条款门控、当前版本跳过和安装损坏提示。证据为 `artifacts/ts6-web-entry-terms-interaction.json`、`artifacts/ts6-entry-terms-geometry-compare.json` 和 `artifacts/ts6-web-entry-terms-1280x800.png`。
- F03 按 MSI 的 `StartReconnect`、`CancelReconnect` 和 2,000 ms 重试常量接入自动重连。意外 WebSocket 断链现在保留最后工作区并显示原版阻塞层，显式断开、踢出和封禁不重试；原频道满时显示 `Channel full, reconnecting to default channel...` 并禁止取消。可控浏览器传输测得首次重试 2,040 ms，Abort 清除计时器，成功恢复关闭覆盖层。真实浏览器连接隔离 TS3 后强制关闭网页桥连接，2,152 ms 后恢复并回到原频道。证据为 `artifacts/ts6-web-reconnect-results.json`、`artifacts/ts6-web-auto-reconnect-results.json` 和 `artifacts/ts6-web-auto-reconnect-isolated.png`。原生与网页的重连阻塞层逐像素差分、断服超过原版超时后的长期退避以及真实语音流恢复仍未验证。
- F05 修复聊天表单被隐藏的链接地址字段阻止提交。链接工具继续单独校验链接地址，聊天输入框按 Enter 发送。浏览器在 18996 候选发送一次，收到实际频道 1 的回包，网页自己和隔离服原版均显示该条。证据见 `artifacts/ts6-msi-chat-composer-send.json`。
- F05 对照 `ts-info-files-channel` 接入独立频道文件面板。原版和网页在同一隔离 TS3 读取根目录与 `ParityUiFiles`，浏览器筛选并下载真实的 25 字节文件。网桥另验证空目录、零字节文件、错误路径、一次性链接、断开后失效、访客新建文件夹被 TS3 拒绝，以及加密频道输错与输对密码。证据见 `artifacts/ts6-msi-channel-files-native.json`、`artifacts/ts6-msi-channel-files-browser.json`、`artifacts/ts6-msi-channel-files-bridge.json`、`artifacts/ts6-msi-channel-files-password.json`。上传、传输队列、授权身份的创建成功分支和整页像素仍未验证。
- F05 文件工作区在同一 1280 × 800 内容区裁取 (729, 119) 起的 551 × 681 画面，无遮挡差分为 15,509 / 375,231 像素，完全一致 95.8668%。仍有按钮、字段及图标差异。证据见 `artifacts/ts6-msi-channel-files-diff.json`。
- 2027 用两个访客真实回归通过，服务 PID 30616 继续运行。工具策略拦截了停止并替换 2027 网桥的命令，文件工作区仍在 18998 候选验证。生产 TS3 PID 9416 继续监听 UDP 9987。
- F05 从仓库 MSI 的 `main.js` 确认频道文件工具栏的 `TSIcon.Upload` 枚举、`canOwnClientUpload` 门控、上传入口和取消分支。最终候选 19000 接入选择器、平铺文件拖放、顺序上传、进度、取消、TS3 权限拒绝和重复文件反馈。四个工具按钮分别在原版和网页测得 22 × 26 CSS px。
- F05 原版与网页使用隔离 TS3 UDP 19985 的同一个测试频道。140,000 字节和空文件上传后回读哈希相同。同名拒绝后原文件摘要相同，断开或重复兑换的票据失效。TS3 已收到部分字节时中断传输，片段经取消清除。原版重新读取目录后看到了网页文件选择器和合成拖放事件实际写入的两个文件。证据为 `artifacts/ts6-msi-channel-upload-live.json`、`artifacts/ts6-msi-channel-upload-browser.json` 和 `artifacts/ts6-msi-channel-upload-native.json`。
- F05 在同一候选重跑根目录、空目录、下载和密码回归。授权测试频道验证浏览器创建空目录并可进入，迟到的下载密码错误和创建成功回包不会覆盖新目录。证据为 `artifacts/ts6-msi-channel-files-bridge.json`、`artifacts/ts6-msi-channel-files-browser-19000.json`、`artifacts/ts6-msi-channel-files-password-19000.json` 和 `artifacts/ts6-msi-channel-folder-create.json`。
- 2027 的双访客功能回归再次通过，网桥 PID 30616 和正式 TS3 PID 9416 保持运行。本轮新增上传网桥已在回环 19000 验收。全局传输中心、暂停恢复、复用原版权限提示位和完整同态像素差分仍未验证。
- F05 将原版的快速信息栏和详情浮层挂到频道文件面板。网页以当前浏览器的任务队列提供服务器、频道和应用范围，默认每方向并发 3。隔离候选 19001 实测上传中关闭面板、再打开、完成回读，下载的进度和完成由网桥通过原会话回报。原版刷新同一隔离 TS3 频道看到同名 260,000 字节测试文件。另测下载待兑换票据取消、服务器与频道范围切换、历史确认清除、中键打开和前缀定位过期。
- F05 深色传输详情用相同 1280 × 800、DPR 1.25 对照，快速信息栏上下位置和 36 CSS px 高度一致。指定传输浮层裁片逐像素一致 90.2088%，整个文件列表裁片 76.4435%。证据为 `artifacts/ts6-msi-files-scope-diff.json`、`artifacts/ts6-msi-file-transfer-live.json`、`artifacts/ts6-msi-file-transfer-native-readback.json`、`artifacts/ts6-msi-file-transfer-cancel.json`。浅色与活动传输场景需继续做差分。
- F05 下一个原版对照项为暂停、续传、强制启动与完成通知，以及 F07 的文件传输设置。原版实机打开 `SettingsFileTransfer` 后采集了 General、Transfer Limits 区域及两项并发设置默认值 3，见 `artifacts/ts6-msi-file-transfer-settings-native.json`。暂停恢复需要以 TS3 返回的续传位置与双方最终字节为验收证据。更新后的 69 项自动测试与 TypeScript 检查通过。2027 双访客回归通过，新增下载进度网桥在 19001 候选。
- F07 已接文件传输设置。原版实机确认初始不限速、首次打开默认 10 MiB/s，上传和下载默认各并发 3。候选 19002 实测刷新还原配置、合计上限 10、正在上传时提高并发数启动下一项、取消选择保存位置、向已选写入器传输真实 TS3 文件。保存位置用浏览器选择器的测试替身验证，系统文件对话框仍需实机验收。证据见 `artifacts/ts6-msi-file-transfer-settings-live.json`。
- F05 隔离 TS3 上同一会话的两个 2 MiB 传输共享 1 MiB/s 总限速。上传约 4.04 秒，下载约 4.02 秒，关闭限速下载约 0.28 秒。下载活动中关闭限速使已等待的分块释放，两个文件的哈希均一致。原版刷新同一频道后看到两项。新增会话隔离与取消注册失败回归。证据见 `artifacts/ts6-msi-file-transfer-bandwidth-live.json`、`artifacts/ts6-msi-file-transfer-bandwidth-native.json`。
- 深浅主题同为 1280 × 800、DPR 1.25 的设置页，传输限制卡片逐像素一致分别为 92.8033% 和 92.8504%。原版 General 卡片只有本地目录字幕做遮罩，两份限制卡片都保留全部像素。证据见 `artifacts/ts6-msi-file-transfer-settings-diff.json` 和 `artifacts/ts6-msi-file-transfer-settings-diff-light.json`。固定下载目录、系统集成、完成通知、暂停与续传为 `未验证`。
- F05 网页可选择本地文件的下载路径已支持暂停、恢复和强制开始。并发为 1 时，19003 隔离候选实测强制启动前暂停活动下载，之后从第 360,448 字节发起 TS3 续传，HTTP 206 回传指定后缀，两个 2 MiB 文件完整哈希一致。已测取消暂停的写入、过期版本、越界偏移和错误 Range。证据见 `artifacts/ts6-msi-download-resume-live.json`、`artifacts/ts6-msi-download-resume-validation.json`。
- F05 直连隔离 TS3 用 `ftstop delete=0` 暂停了一个 300,000 字节测试上传，`ftinitupload resume=1` 返回偏移 120,000，补传后回读哈希一致。该证据只覆盖上游协议，网页上传暂停仍待接入会话内的部分文件所有权、重试和取消语义。证据见 `artifacts/ts6-msi-native-upload-resume-probe.json`。90 项自动测试、TypeScript 检查和 2027 双访客回归通过。
- F05 网页上传暂停、恢复和强制开始已接隔离候选 19005。并发为 1 时，首项暂停在 196,608 字节，强制开始下一项，随后恢复首项并读回两个完整的 2,600,000 字节文件。取消已暂停任务撤销恢复资格。负向实测拒绝跨会话、错误路径及错误原始大小，竞争兑付仅完成一次。断开控制连接时保留隔离测试片段，旧恢复资格失效。见 `artifacts/ts6-msi-upload-resume-live.json` 和 `artifacts/ts6-msi-upload-resume-ownership-live.json`。
- F05 补上原版完成通知的抑制规则和上传通知的频道入口。网页实测打开文件页不重复通知，上传中离开后收到通知，点击可回到该频道文件页。原版连接同一隔离服刷新后看到两个续传用例的完整文件及通知用例文件。下载的暂停续传在 19005 复测通过。证据见 `artifacts/ts6-msi-upload-resume-native-readback.json` 和 `artifacts/ts6-msi-download-resume-live-19005.json`。99 项测试与 TypeScript 检查通过，2027 双访客回归通过，生产 TS3 未停。
- F05 已接频道文件右键、原位改名、同频道目录拖放与单项／多选删除。候选 19007 和原版连接隔离 TS3 19985，交叉读回重命名、移动和删除。已测同名覆盖、复制 TS3 文件 URL、权限拒绝和多选密码取消停止余项。证据见 `artifacts/ts6-msi-file-mutations-live.json`、`artifacts/ts6-msi-file-native-collision.json` 和 `artifacts/ts6-msi-file-denied-live.json`。101 项测试、TypeScript 和 2027 双访客回归通过。旧版 2027 网桥通过配置字段控制新入口。目录批量下载、频道树跨频道拖放与密码分支、原版错误通知、浅色和剩余视觉差异另验。
- F05 频道树跨频道文件拖放已接到候选 19008，单个文件和多选都移入目标根目录。DPR 1.25 下实测整行落点提示、原频道禁止投放、密码取消、错密重试、正确密码传给目标频道、多选完成，以及落点频道文件页自动打开。原版与网页在隔离 TS3 19985 上分别发起拖动并互相读回。证据见 `artifacts/ts6-msi-cross-file-live.json` 和 `artifacts/ts6-msi-cross-file-password-diff.json`。101 项测试、TypeScript 和 2027 双访客回归通过。目录递归下载、失败后目标焦点与通知、两种主题的完整视觉验收继续。
- F05 和 F07 已接入目录递归下载、文件和目录混选、下载位置选择及默认目录句柄。双端在隔离 TS3 19985 逐字节核对四个文件，覆盖嵌套目录、同名叶、零字节和空目录。网页实测采用浏览器真实文件系统句柄及 IndexedDB，目录选择器由受控测试替身提供。107 项自动测试、TypeScript 和 2027 双访客回归通过。证据见 `artifacts/ts6-msi-folder-download-live.json`。系统目录选择器实机、无目录句柄的浏览器、文件行通知和视觉对照仍未验证。
- F05 文件错误由频道自己的通知区显示。19009 在隔离 TS3 19985 确认改名、删除、创建目录、下载和拖放失败的真实错误码。拖到其他频道时，非密码错误保留在来源频道，视图进入目标频道。验证重新打开后显示、五秒到期、重复合并、单项与全部关闭、上拖关闭。深浅主题截图对照均有证据。F07 在浏览器拒绝持久化传输偏好时提示只在当前会话生效，下一次成功保存后清除提示。108 项自动测试、TypeScript 和 2027 双访客回归通过。
- F05 原版与网页通过系统文件拖放的 CDP 入口向隔离 TS3 19985 投入本地目录。核对多层目录、空目录、零字节文件和同名根目录冲突。网页验证混合投入、投放后导航仍写入原路径、实际下载读回字节和口令取消。拖放提示在深浅主题同视口测量。证据见 `artifacts/ts6-msi-native-directory-upload.json`、`artifacts/ts6-msi-web-directory-upload.json`、`artifacts/ts6-msi-web-upload-password-cancel.json` 和 `artifacts/ts6-msi-directory-upload-dropzone-diff.json`。
- F05 原版批量删除与网页按屏幕选区顺序提交一条请求。相同隔离服实测中间项失效导致 TS3 回报 2054，前项已删除、后项仍在，两端显示完整选区的失败通知。网页显式刷新后可成功完成余项，且根目录参数在提交前被拒。证据见 `artifacts/ts6-msi-batch-delete-live.json`。网页通过测试进程中的 Session 连接同一真实 TS3。2027 保留原网桥并通过双访客回归，批量删除能力在该网桥未开放。
- F05 按 MSI 的传输条目分支补上右键菜单、独占选中和活动排序。19009 真实上传条目通过单击、右键移除和 Esc 关闭。清除历史确认支持原版的跳过选项，并可从隐私页重置。证据见 `artifacts/ts6-msi-transfer-menu-live.json`、`artifacts/ts6-msi-web-transfer-clear.json`。
- F07 按 MSI 隐私页组件树补齐聊天隐私、外部链接、确认重置和诊断反馈区域。2027 实测四个区域、开关持久化、扩展诊断选择和可信网站面板。桌面加密数据库清理保留为宿主能力缺口。证据见 `artifacts/ts6-msi-2027-privacy-settings.json`。

### 既有独立审查待复核项

2026-12-03 本轮实施结果:

- R01 已配置容器内固定目录 `/app/data/whisper-lists`、`node` 用户所有权和 `teamspeak-web-data` 命名卷。当前主机没有 Docker CLI,容器运行身份写入及重建恢复尚未实测。
- R02 已完成。服务端写入提交时按当前订阅表广播,旧连接排队写入期间由新连接替换订阅的回归测试收到最新修订。
- R04 的自动回归覆盖并发重命名、同一目标冲突和编辑时被另一端删除。遇到无法合并的编辑，可恢复副本保留内容。另测续写修订和达到上限时的保留路径。
- R06 的自动回归覆盖同一文件的容量限制，以及跨服务器范围和用户身份共用的 512 文件、64 MiB 默认目录上限。删除后的修订保留，过期客户端无法覆盖。容器数据卷重建后的保留仍待 R01 容器实测。

下列任务保留既有功能及其数据的兼容性，随对应功能处理。各项初始状态均为 pending。

| ID | 优先级 | 依赖 | 定位与回归条件 | 规则 |
|---|---|---|---|---|
| R01 | 高 | F01 | 密语存储目录与容器卷。以容器运行身份写入并重建容器，同一身份可恢复。 | FP-4/6 |
| R02 | 高 | F01 | 已排队写入期间断开旧连接、建立新订阅，新连接收到最新已提交修订。 | FP-4/6 |
| R03 | 中 | F01 | 以服务端稳定身份隔离同步。多别名指向同服可读，同址换服隔离，既有地址键安全迁移。 | FP-4/5 |
| R04 | 中 | F01 | 两端并发修改同一密语列表时双方内容均可恢复。 | FP-4/5 |
| R05 | 中 | F01 | 打开频道客户端权限到首次读回期间成员移动，显示频道与读写范围一致。 | FP-3/4 |
| R06 | 中 | F01 | 验证持久化配额、保留界限与删除修订语义；离线旧版本不能复活已删列表。 | FP-4/6 |
| R07 | 中 | F01 | 对照无修改能力身份的真实原版菜单与编辑控件，校验服务器拒绝及只读态。 | FP-3/4 |

- R05 在权限读写前后核对客户端身份和频道。将六条竞态用例加入 `npm test` 默认入口，验证读回变更和写入后的过期成功被拦截。TS3 已接收命令后发生移动时，旧频道写入可能已经提交。
- R07 已区分原版入口的查看权限判断与权限行的服务端写入校验。补入 Add 或 Remove 和 Copy 行菜单，验证普通访客两种权限列表均由隔离服拒绝。菜单和布尔控件在浏览器用受控权限报告验证。可查看、无修改权的原版实测未验证。证据见 `artifacts/ts6-msi-permission-row-menu.json`。
- F04 按原版内联输入组件补齐两种权限的数值编辑。核对 Enter 抬键、失焦、Esc、整数边界、失败恢复，以及频道客户端编辑携带已进入频道的 ID。证据见 `artifacts/ts6-msi-permission-value-edit.json`。授权写入由浏览器受控回包验证，原版授权态和图标选择器另验。
- F04 接上原版 `i_icon_id` 轻量弹层、现有图标缩略图、上传入口、写入 0 和从行菜单移除权限。隔离 TS3 实测保留访客对列表和上传的拒绝，并能预览真实图标。用隔离服查询清单和受控权限报告复验高位 ID 转换、保留原旗标和退出不保存。见 `artifacts/ts6-msi-permission-icons-live.json`。授权上传与原版双端实测未验证，2027 仍使用未公布 `serverIcons` 能力的旧网桥。
- R04 修复保存请求结束时遗漏后续修改的竞态，密语同步的读写文件统一排队，避免 Windows 同时读取与替换文件。合并两项真实竞争测试连续 30 轮通过，另分别复跑两种交错各 20 轮。本轮完整套件覆盖这些修复。

- F04 独立服务器图标页已按仓库 MSI 的模块 33609 接入口、四种尺寸、刷新、上传、目标子菜单与删除确认。隔离 TS3 验证访客门控和真实预览，受控浏览器验证五种赋值、设为 0、取消及批量遇错停止。见 `artifacts/ts6-msi-server-icons-live.json`。原版临时客户端仍连隔离 TS3，管理员页面和授权写入未验证。

- 频道删除 Warning 已按原版菜单生命周期接入。隔离 TS3 真实回归覆盖空频道、仅直接成员、仅直接子频道、成员与子频道并存四种 `force` 状态，以及取消、成功和服务端拒绝后的菜单恢复。见 `artifacts/ts6-msi-web-channel-delete-race-live.json`。原版与网页同场景逐帧视觉差分未验证。

- F04 已补服务器封禁独立工作区和创建／编辑表单。原版与网页同连隔离 TS3 19985，网页访客实测拒绝读取和改动。用受控授权回包验证展开详情、分页、刷新、创建／编辑、删除／清空确认和替代写入失败后的草稿恢复。见 `artifacts/ts6-msi-server-bans-verification.json`。129 项自动测试、TypeScript 和 2027 双访客回归通过。管理员原版页面、授权语音列表通知与写入需要真实权限身份验收。

- F04 新增临时密码独立工作区。原版与网页同连隔离服，网页使用临时密码进入指定的真实加密频道。普通访客收到真实列表拒绝，工作区入口隐藏。管理员页面的详情、复制、错密、重复密码、本人删除和确认在浏览器通过受控回包验证。记录见 `artifacts/ts6-msi-temporary-passwords-verify.json` 和 `artifacts/ts6-msi-temporary-passwords-protocol.json`。真实管理员页面与语音命令写入未验证。

- F04 服务器信息移入右侧工作区。欢迎消息与入服事件使用普通语音连接的真实字段，两端同时显示隔离服的初始欢迎内容与变更。浏览器访客无编辑入口，网桥拒绝访客保存。二阶段编辑、失焦预览、取消、保存通知和并发修改保护用受控回包验证。同尺寸欢迎卡片内区深色 92.7228%、浅色 92.7922% 像素相同，完整页面仍待对齐。见 `artifacts/ts6-msi-welcome-live.json`。

- F04 补齐 TS3 文件传输配额、人数与频道、运行及创建时间、可选主机链接和底栏。隔离服实时验证访客读取、配额变更、展开状态保持、数据恢复及窄屏布局。原版和网页关键边界最大相差 0.047 CSS px。原版新截图、许可证行和 TS6 额外存储配额未验证。详见对照表第 15 节。

- F04 服务器信息页新增常规、用户数限制和高级切换。隔离服访客实测权限门控与改名事件，受控管理员浏览器通过草稿保留、冲突回读和四字段合并提交。详见对照表第 16 节。密码确认、其余高级卡片和原版管理员视觉验收仍在队列中。

- F04 补入服务器密码字段、八星哨兵与添加／修改／移除确认。隔离 TS3 验证保护状态同步和访客写入拒绝，浏览器受控授权验证三种确认、取消草稿和掩码语义。详见对照表第 17 节。其余高级卡片、真实授权语音写入和原版像素对照仍未验证。

- F04 补入服务器默认组高级卡片。按 MSI 顺序显示服务器访客、频道访客和频道管理员。隔离 TS3 实测真实目录、排序、临时组标记、三项默认值修改通知、访客拒绝、恢复和测试组清理。网页验证下拉键盘、冲突删除候选及窄屏。详见对照表第 18 节。其余高级设置和原版管理员像素对照仍未验证。


- F04 补入 Hosting 高级卡片。隔离 TS3 真实改动和恢复按钮 URL、标签、主机消息及消息模式，网页受控回包验证五个字段和四种模式。原版管理员截图、主机字段普通客户端通知和其余高级设置仍未验证。


- F04 补入 Bandwidth 高级卡，完成速率、配额、单位和 -1 无限映射。隔离 TS3 真实读写恢复，2027 重新部署并回归。其余高级设置和原版管理员像素对照仍未验证。


- F04 补入 Security 与 Logging 高级卡片。隔离 TS3 实测身份级别、加密模式、强制静音阈值和六项日志值的读写恢复，网页受控验证控件。原版管理员像素对照仍未验证。


- F04 补入 Flood Protection 高级卡片。隔离 TS3 实测三个防洪字段的写入恢复，网页字段和 MSI 说明已接入。原版管理员像素对照仍未验证。


## Miscellaneous 与 Host Banner 设置

- Euclid 按同一 MSI 补入 Host Banner 高级卡片。横幅图片 URL、点击 URL、刷新间隔和调整模式按原版顺序排列，模式为不调整、拉伸、保持长宽比。刷新间隔 0 关闭，1–59 秒在前端判为无效，服务端继续做字段和权限校验。
- 隔离 TS3 3.13.9 实测 Host Banner 四项和 Miscellaneous 两项从旧值切换、经 `serverinfo` 读回并恢复。语音音量字段由 TS3 以四位小数返回，按数值一致验收。Flood Protection、Security、Logging 和 Bandwidth 已在同一隔离服完成读写恢复。证据为 `artifacts/ts6-msi-host-banner-live.json` 和 `artifacts/ts6-msi-misc-live.json`。两类属性的普通观察客户端都没有收到 `notifyserveredited` 行，证据以服务端读回为准。
- 后端新增高级字段回归，覆盖权限集合、布尔和数值协议映射以及带宽和配额换算。151 项自动测试、TypeScript、服务器设置隔离实测和 2027 双访客真实回归通过。2027 网桥更新为 PID 28724，生产 TS3 PID 9416 和 UDP 9987 监听未中断。
- 管理员身份下的原版 Host Banner、Miscellaneous 同屏像素比较仍待原版权限身份和调试窗口恢复后完成。网页测试在设计稿的 1280 × 800 设置页浅色截图为 `artifacts/ts6-msi-2027-settings-light-agent-browser.png`，不能代替原版差分。
## 聊天多行输入

- 原版 TSChatInputTextarea 支持自动增高、Shift+Enter 换行和普通 Enter 发送。网页已将 chat-input 从单行 input 改为 textarea，工具栏继续兼容，按 scrollHeight 自动增高并封顶 250px。
- 2027 真实 TS3 双访客实测 Shift+Enter 后未发送，输入值为 line one 换行，普通 Enter 发送两行原文，另一浏览器收到同一消息，输入高度 59px 且没有页面脚本错误。证据为 artifacts/ts6-msi-2027-chat-multiline.json。
- 2027 既有真实双访客功能回归通过，TypeScript、JS 语法和空白检查通过。完整原版聊天输入像素与逐帧高度测量仍需在恢复的原版调试窗口中补验。
## 连接详情中文字段

- 对照原版连接详情字段时修正网页中文文案遗漏的“控制”维度，发送控制速率（最近一分钟）现在与英文键和其他控制字段一致。
- 连接详情 7 项单测通过，2027 真实连接详情回归继续通过。
## 成员详情国家地区名称

- 原版把 client_country 的 ISO 国家代码转换为当前语言的地区名称。网页新增 formatRegionName，英文显示 Germany，简体中文显示 德国，未知值回退原始文本。
- 新增地区名称单测，网页静态资源由 2027 直接提供。成员详情的其他字段和权限逻辑保持不变。
## 原版外观页对照与服务器树显示偏好

- 原版 TS6 SettingsAppearance 在 1024 × 787 窗口、DPI 144 下实测包含默认主题、用户主题、显示大小、语言、图标查看模式、徽章、国旗、联系人高亮、客户端前置、频道横幅、频道背景、频道指挥官灯图标、树样式和聊天样式。
- 网页外观设置已补齐六个此前缺失的显示偏好。2027 运行态快照确认六个复选框均出现，默认值与原版观察一致，国旗默认关闭，其余默认开启。
- 网页新增对可用数据的运行时接入。国家代码可显示旗帜，频道横幅 URL 和频道指挥官字段已有协议解析，联系人、徽章等字段存在时会按偏好控制显示。TS3 当前普通客户端未提供徽章和联系人目录数据，因此这两项的真实内容态仍待对应数据源接入。
- 153 项自动测试、TypeScript 和 2027 双访客回归通过。证据为 artifacts/ts6-msi-2027-appearance-expanded.png。原版与网页同窗口的逐像素设置页差分仍待保存原版 PNG 后计算。
## 原版音频设置对照

- 原版 SettingsAudio 实测包括捕获设备、播放设备、输出音量、自动增益控制、回声消除、回声消除/减弱和舒适噪音。网页已补齐对应控件与本地持久化，浏览器设备选择保留默认输出设备占位。
- 音频引擎已读取这些偏好。自动增益和回声消除通过 getUserMedia 约束及现有轨道 applyConstraints 更新，回声减弱在本地播放主增益上按 dB 衰减，舒适噪音在播放工作线程空闲时生成低电平噪声，输出设备在浏览器支持 AudioContext.setSinkId 时应用。
- 2027 运行态音频设置页显示全部控件，默认值与原版测试状态一致。153 项自动测试、TypeScript、JS 语法和 2027 双访客回归通过。证据为 artifacts/ts6-msi-2027-audio-expanded.png。

## 聊天与通知设置矩阵

- 按指定 MSI 的 SettingsChat 对照，网页新增联系人排序、离线联系人显隐与分组、富文本、Markdown 图表自动加载、传入聊天、聊天历史和图片自动下载控件。聊天历史与图片自动下载默认值按原版设为关闭。TS6 的 only-simple Mermaid 值兼容映射到网页的 simple。
- 网页通知页按 MSI 结构增加声音通知输出设备和音量、四类系统消息范围、11 个声音通知分组、分组总开关、每条通知的禁用／启用／静音或离开时播放三档状态以及试听按钮。通知偏好写入 2027 浏览器工作区存储，分组关闭后事件列表隐藏。
- agent-browser 2027 实测聊天页显示新增控件，通知页显示完整矩阵。切换“连接”分组后事件列表隐藏并显示禁用说明，第一条连接事件改为“静音或离开时播放”，刷新后工作区存储仍保留。153 项自动测试、TypeScript 和 2027 双访客真实 TS3 回归通过。
- 原版声音通知的音频试听音色已改为 MSI 内的 61 个原始 WAV 与 67 条事件路由。当前仍待补齐原版 Markdown 独立帮助页、忽略用户数据源及桌面通知输出设备的完整枚举。

## Markdown 帮助与忽略用户

- Markdown 帮助展开后显示标题、列表、代码、表格引用、KaTeX、Mermaid、脚注链接七类原版语法入口。
- 忽略用户区域读取 tsweb_ignored_users 的测试列表，显示昵称、服务器和移除按钮。2027 agent-browser 使用合成 QA Guest 验证了列表态。
- 真实 TS6 忽略用户云数据和解除忽略桥接尚未接入，网页本地列表用于现阶段结构与交互验收。

## 通知高级事件与系统通知

- 按 MSI 的 soundNotifications 事件映射补入高级子事件。每个有高级项的合并行支持右键显示高级、父行编辑提示、子事件三档状态、试听入口和隐藏高级确认。
- 三档状态改为原版数字语义 0、1、2，分别对应已禁用、已启用、当扬声器或耳机静音或 AFK 时播放。四类系统通知改为无通知／系统通知警报两档，并同步状态说明。
- 2027 agent-browser 实测连接事件右键菜单、显示高级、两个高级子事件、隐藏高级入口和分组关闭文案。通知页生产网桥未重启，现有语音服未停止。
- 网页试听与运行时事件现按原版 `defaultEventType/subType` 选择同一声音资源，不再为无映射行生成浏览器音调。

## 通知图标与试听资源

- 从 MSI 的 item_close.svg、item_accept.svg 和 item_pin.svg 对照网页图标精灵表。网页新增 item_pin，并为通知三档状态使用 16×16 的关闭／确认图标和 22×22 的图钉图标。
- 通知默认设备改为原版 voice，默认音量改为 -23 dB，旧的 playback_device 值会归一化到 voice。
- 从仓库 MSI 恢复全部 61 个原始 WAV。67 条事件路由使用 57 个声音文件，频道切换、封禁、戳一戳、连接、消息、成员移动、组变化、录音、密语和错误均按原版表选择文件，未映射行保持静音。
- 修复设置初始化竞态，异步文件传输限速回包早于设置对象建立时不会再触发 Temporal Dead Zone 错误。npm test 153 项、TypeScript 和 2027 回归继续通过。

## soundNotifications 与 messageNotifications 兼容层

- 按 MSI 的 38209 模块重建原版 JSON 模型。网页现在生成 Array 类型的 soundNotifications，字段包含 eventCategory、globalEnabledState、groupItems、coalescedEventType、coalescedSettings、mapper、defaultEventType、subType、state 和 isAdvanced。
- 网页生成 Object 类型的 messageNotifications，使用原版字符串键 0、1、2、3 和数字状态 0/1。
- 原版事件分类顺序已按 eventCategory 0 至 10 保存，录音组使用 coalescedEventType 10 至 13，警告中的静音发言组状态默认为 0。
- 设置页打开和控件变更都会同步保存两个 blob。已有 native blob 会迁移回网页平面偏好，刷新后高级展开状态和事件状态可恢复。2027 页面实测生成 11 个分类、32 个事件组和 4 个消息状态键。

## 运行时通知门控

- main.js 的连接、断开、频道切换、成员进出与移动、成员状态、聊天、戳一戳、权限和错误事件现在统一读取 soundNotifications 的 eventCategory、globalEnabledState、state 与 mapper state。分组关闭或对应事件为 Disabled 时不会播放提示音。
- 试听与运行时状态使用同一份事件键和数字状态语义，设置页的高级子事件可以影响后续网页事件。
- 2027 真实 TS3 回归继续通过，生产语音服未重启。

## 原版 Video 设置页逐页复刻

- 以仓库 MSI E6756AC30872DC0091266FE7B3B8BAF563333FC082D46D7B0ADD67248CEC0FC1 的 `html/client_ui` 为基准，原版与网页统一使用 1280 × 800 内容区、100% 缩放、DPR 1、简体中文和相同编解码器目录。
- 基础页、展开页和 AV1 NVIDIA NVENC 高级页均保存暗色与白色截图。基础页开关为 14px/450/18px，说明为 13px/450/18px；Codec 标签列为 301.7083px，选择器为 300.2917 × 34px，齿轮为 32 × 34px。网页选择器内部文字已对齐到原版 `y=335px`。
- 比较区域为 `{x:526,y:44,w:754,h:756}`。暗色主题 `>16` 异色像素：基础 9,747（1.710%）、展开 32,623（5.723%）、高级 30,242（5.305%）。白色主题：基础 10,335（1.813%）、展开 34,058（5.975%）、高级 28,869（5.065%）。
- 基础页和展开页相对上一版均下降。高级页仍有约 5% 的异色像素，主要位于滚动内容文本栅格、CEF/Chromium 字重边缘和长列表动态排版，不能宣称 RGB 零差异。
- 浏览器回归覆盖选择器打开、方向键、Enter、Escape、多后端齿轮启用、单后端齿轮禁用、AV1 后端重载持久化、布尔/数值/枚举修改、单项重置、全部重置、OpenH264/硬件加速持久化、移动布局和 reduced-motion。重置后焦点与 Escape 返回基础页已修复。
- `npm test` 153 项、`npm run typecheck`、`git diff --check` 和 2027 双访客真实 TS3 回归通过。生产 TS3 PID 9416 与 UDP 9987 保持连续运行。

## 快捷键设置页几何与警告提示

- 按仓库 MSI 原版与网页的 1024 × 787、DPR 1.25 同数据截图复核配置文件新增按钮。网页最终计算值为 `(952,189,22×26)`，与原版一致。PTT 行增删按钮为 `(930,314,22×26)` 和 `(952,314,22×26)`，行高 26 px，名称文字 15px/450/18px，键值文字 13px/450/18px。
- 深色主题截图 `artifacts/ts6-msi-web-keybind-connected-dark-1024x787.png` 与 `artifacts/ts6-msi-native-keybind-idle-nohover-1024x787.png` 使用同一框架计算。PTT 行任一通道异色像素 5.562%，大于 16 的像素 4.877%。设置面板大于 16 的像素 5.989%。
- 白色主题截图 `artifacts/ts6-msi-web-keybind-connected-light-1024x787.png` 与 `artifacts/ts6-msi-native-keybind-light-1024x787.png` 的 PTT 行任一通道异色像素 5.426%，大于 16 的像素 4.797%。设置面板大于 16 的像素 6.476%。差分图与完整区域数据在 `artifacts/ts6-msi-keybind-connected-diff-1024x787.json`。
- 原版警告提示在 1024 × 787、DPR 1.25 测得覆盖层 `(270,44,754×46)`、卡片 `(327,48,640×38)`、关闭按钮 `(932,56,22×22)`。网页深浅主题几何一致。实现覆盖五秒生命周期、最多五条、重复计数、原版字体栈、`text-rendering: optimizeLegibility`、主题渐变和关闭操作，匹配截图为 `artifacts/ts6-native-keybind-warning-toast-*.png` 与 `artifacts/ts6-web-keybind-warning-matched-*-1024x787-dpr1.25.png`。
- 匹配截图在物理像素 `1280×984` 上比较。覆盖层大于 16 的异色像素为深色 5,142（9.401%）、白色 5,363（9.805%），卡片为 4,478（11.661%）、4,231（11.018%），标题行为 3,356（18.043%）、3,234（17.387%）。设置面板大于 16 的像素为 6.121% 和 7.324%，全图为 6.815% 和 8.360%。差分图及完整区域数据在 `artifacts/ts6-msi-keybind-warning-matched-diff-1024x787.json`。
- 浏览器回归发现并修复“选择”按钮未进入录制，以及重渲染导致焦点丢失的两个交互错误。提示层现在在设置对话框打开时迁入其顶层，设置关闭后迁回主界面。
- `artifacts/ts6-keybind-warning-browser-regression.json` 已固定以下路径：点击“选择”进入录制并取得焦点、F8 提交、冲突提示显示在设置页上方、Escape 关闭设置后提示仍可见、提示迁出已关闭对话框、关闭按钮隐藏提示。
- `npm test` 163 项、`npm run typecheck`、主程序与设置脚本语法检查、`git diff --check` 通过。2027 双访客真实 TS3 回归再次通过，生产 TS3 PID 9416 与 UDP 9987 未停止。

## 原版提示音资源与运行时声音路由

- 从仓库 MSI 的 `native/sound/default` 恢复 61 个原始 WAV。`public/js/notification-sounds.js` 按原版声音表保存 67 条 `defaultEventType/subType` 路由，共引用 57 个文件。
- 设置页试听已从旧的三文件映射和浏览器短音调 fallback 改为原版完整事件表。运行时连接、断开、成员、聊天、戳一戳、权限、错误、频道与状态事件统一调用同一播放器；未映射的事件不再生成非原版音调。
- 播放器复用原版三档状态、分类总开关、无输出设备、dB 音量、按文件节流、强制预览、Important 静音例外、离开状态例外及当前语音输出设备路由。旧 `notifyPoke` 和 `notifyChannelSwitch` 先决条件已移除，由 `soundNotifications` 成为运行时唯一声音门控。
- 浏览器回归发现并修复 `settings.notifications.*` 在刷新后未恢复的问题。通知设备、音量、事件状态、高级状态及 OS/Video 数字设置现在随工作区偏好恢复。
- `scripts/notification-sounds.node-test.mjs` 的 8 项单测验证 67 条路由、61 个资源、三档门控、dB、节流、强制预览、静音与离开例外、输出设备路由。
- 2027 在 1280 × 800、DPR 1 实测 `connected.wav` 与 `connection_lost.wav` 均为 -20 dB、路由到指定输出设备；连接和入站私聊的实际网页事件分别播放 `connected.wav`、`chat_message_inbound.wav`，关闭消息分类后不再播放。页面错误为空，证据为 `artifacts/ts6-web-notification-sounds.png` 与 `artifacts/ts6-web-notification-sounds.json`。

## 通知开关、快捷键录制与 2027 回归

- 原版通知开关在 1024 × 787、DPR 1.25 下外框和网页均为 `(944,658.5,40×20)`。原版选中色为 `#01c00b`，网页已改为同一值，内部 16 px 圆点最终位置同为 `(966,660.5,16×16)`。原版 CSS 的边框为 `0.8px`，网页规则使用相同值，但 Chromium 计算值仍报告为 `1px`，该像素栅格差异尚未达到 FP-2 的零差异门槛。
- 原版快捷键录制会把 Enter、Backspace 和 Delete 作为保留键并继续保持录制。网页已忽略这三个键，Escape 仍取消录制，`scripts/keybind-settings.node-test.mjs` 增加对应回归。
- 2027 首启流程现为“开始使用 → 滚动并接受条款 → 创建账户 → 以网页访客继续 → 主题选择 → 完成设置 → 连接表单”。真实双访客回归脚本已按该入口修复，并在生产 TS3 上通过成员加入、成员离开、访客管理隐藏、成员详情、频道详情、窄屏鼠标选择和双方断开七条路径。
- 本轮 `npm test` 174 项、`npm run typecheck`、JS 语法及 `git diff --check` 通过。生产 TS3 始终为 PID 9416、启动时间 `2026-12-03T11:28:07.6674969+08:00`，UDP 9987 连续监听；2027 桥进程为 PID 28724。

## 多层频道定位、原生拖拽数据与 2027 连续运行

- 原版拖拽状态类和拖拽数据已按 MSI `main.js`、`main.css` 对齐。网页频道拖拽现在设置原版 `text/plain` JSON、`x-ts-dnd-*` 数据、自定义频道影像和 `move` 语义；落点继续使用原版顶部、内部、底部三种命中区域，并去掉原版没有的过渡动画。专项测试 7 项通过。
- `ts6-2027-hidden-member-locate.cjs` 已适配新版首启持久化。正式 2027 和隔离桥 18988 均能连接、读取频道、显式断开并返回入口页。真实隔离成员和四层频道夹具在 1280 × 768 与 390 × 844 下通过展开全部祖先、滚动到可视区、聚焦成员及移动面板切换。
- `ts6-parity-browser-fixture.cjs` 再次通过频道菜单、成员实时事件下的内联更新、服务器组添加与移除、频道组、音量和静音、多选、成员拖拽、频道内部／前／后落点、访客权限隐藏、有限期和永久封禁及重连。菜单与封禁层没有过渡动画。
- 2027 双访客 smoke 再次通过真实 TS3、两访客并发、成员进入和离开、访客管理隐藏、成员详情、频道详情、窄窗口鼠标行为及双方断开 8 项检查。
- 本轮 `npm test` 179 项、两项 TypeScript 工程检查和拖拽专项 7 项通过。回归期间生产 TS3 保持 PID 9416、UDP 9987，2027 网桥保持 PID 36432。

## 权限只读态与通知设置行

- Client 与 Channel Client 权限工作区现在通过真实 TS3 `permget` 和 `permoverview` 计算当前语音身份是否具有修改能力。查询失败、字段缺失、畸形或未知值安全降级为只读，写入仍由 TS3 最终授权。
- 隔离 TS3 普通访客临时获得两个权限列表可见项与自身权限总览权限。网页两种权限工作区均显示权限工作区，但可编辑输入、Apply 和 Remove 数量为零。测试结束后临时权限已删除并读回确认。
- 通知事件行已按 MSI 的原版 DOM 和三档控件实现。原版和网页在 `1024 × 640`、DPR `1.25` 下的事件内容区、标签区、试听、段落控件和右侧操作栏尺寸一致，详见 `artifacts/ts6-notification-layout-parity.json`。
- 通知专项 Node 测试 11/11、完整 `npm test` 183/183、TypeScript 两项工程检查、通知声音浏览器回归和 2027 双访客 smoke 8/8 通过。2027 多层频道折叠定位在 1280 × 768 与 390 × 844 布局通过。
- 本轮未逐行采集全部 67 个通知事件的原版截图，也未重新生成深色主题通知页原版截图。共享模板和声音路由通过，不能据此宣告各事件行全图像素零差异。

## 原版主框架、成员图标和文件设置控件

- F03/F04 按仓库 MSI 的 15px 根字号和 `18rem auto` 主网格复核桌面框架。1280 × 800 下目录侧栏为 270px，标题栏为 44px，服务器标题为 71px，默认频道列 459px，频道底栏 55px。900px 窄桌面保留约 260px 详情列，760px 以下继续使用移动布局。
- 目录搜索、滚动区和底栏在 1280 × 800 下分别对齐到 `y=76`、`y=107` 和 `y=745`。旧 `500px` 默认频道宽度只迁移一次到 459px，用户已有宽度和拖拽结果不会被覆盖；关闭详情、紧凑目录、拖拽宽度持久化及四个视口无横向溢出均通过。
- F04 的成员行现按原版顺序渲染发言、申请发言、缺发言权限、直播、频道指挥官、优先发言、客户端图标、服务器组、频道组、额外组、徽章和国家旗。发言申请动画只在焦点内运行，国家旗与徽章不再由主程序重复插入。
- 从仓库 MSI 图标资源补入 `away`、`away_small`、`channel_commander`、`phonetic_unavailable` 和 `stream_playing`。MSI 没有独立 `priority_speaker.svg`，网页仍以 `phonetic_available` 作视觉回退，该项不算零差异。
- F07 的文件传输数值控件改为原版共享 Widget 结构。并发、带宽限制等字段支持步进、长按连续步进、上下键、Enter、Escape 焦点值恢复、逗号小数和范围钳制；设置页仍保留浏览器自身的下载目录选择器。
- 本轮完整 `npm test` 183/183、两项 TypeScript 工程检查、前端 `node --check` 和 `git diff --check` 通过。2027 真实 TS3 双访客 smoke 8/8 通过，生产 TS3 PID 9416、启动时间 `2026-12-03T11:28:07.6674969+08:00` 和 UDP 9987 未中断。
- `TSInputNumber` 已按原版草稿语法即时拒绝非法字符，整数、小数、负值能力、一个小数分隔符、粘贴和输入法路径使用同一规则；非法输入恢复上一合法草稿，不进入错误态。输入框宽度按原版 `("00" + draft).length + "ch"` 计算，并保留 `5ch` 最小宽度。
- 成员图标浏览器 fixture 已加入真实协议事件和完整符号检查，共 25 项通过。它验证发言、申请发言、缺发言权限、直播、指挥官、优先发言、客户端图标、服务器组、频道组、徽章、国家旗、密语、离开和静音状态；外部图标的最终横向位置仍未作像素级判定。
- 设置数值和成员图标专项测试现已纳入 `npm test`，总计 200/200 通过；两项 TypeScript 工程检查也通过。
- 尚未完成：工具栏内部控件顺序与局部间距、服务器标题文字基线、900px 窄桌面原版同屏几何，以及成员外部图标在原版头像网格中的最终横向位置。

## Host Banner 工作区实测与源码对齐

- 按仓库 MSI 的 `tsv-server-host-banner` 源码复核编辑态。根卡片只增加原版 `--tsv-padding-v` 底部内边距，内部卡片横向内边距为 10px，Finish 按钮固定在右侧和底部各 10px，模式分段控件保持自然宽度并靠左。
- 网页原先把 `.tsv-bar.ts-option-row` 套入单列 Grid，导致分段控件横跨整行，右侧 reveal 按钮与 Finish 按钮相交 16px。修正为原版 flex 横向布局后，模式控件宽度为自然内容宽度，两个按钮矩形不再相交，并保留原版 8px 根卡片底部内边距。
- 隔离 TS3 19985 上使用真实语音连接设置 Host Banner，再由网页读取刷新后的 Banner。真实指针点击 reveal 的中点和右下角热区均能打开菜单，Escape 恢复焦点，键盘 Up/Down 移动菜单项，选择 Stretch 后图片应用原版 `maxHeight: 300px`。
- 网页保存调整模式后通过 `serverinfo` 读回为 1，测试结束恢复 Banner 原值并删除临时隔离服务器管理员组。原公开 Banner 在网页和原版 TS6 中均为 `(744,127,255×80)`，背景为 `rgb(245,245,245)`，根圆角为 15px。
- Host Banner 专项 6/6、完整 `npm test` 321/321、`npm run typecheck` 和 `git diff --check` 通过。2027 网桥更新为 PID 20392，真实 TS3 双访客回归的语音、成员事件、声音、连接详情、密语、详情和窄窗口检查全部通过。
- 本轮没有取得原版管理员身份的编辑态截图，编辑态几何依据来自仓库 MSI DOM/CSS 和网页实测。原版隐藏的分段菜单在窄面板和多语言长标签下的最终像素验证仍在后续队列。

## Server Information Host Button 源码与同服几何

- 仓库 MSI 的 `infoGridItems` 只在 `hostButtonUrl` 非空时增加第三项。标题取 `hostButtonTooltip`，空值回退“更多信息”；副标题为完整 URL 并单行省略；主卡片始终使用原版 `O.NY.Globe`，不读取 `hostButtonGfxUrl`。网页现在对 `http:` 和 `https:` 使用可见的原版三条 Globe path，拒绝相对 URL、`javascript:`、`data:`、`file:` 及其他协议。
- 原版服务信息字体链与 `-webkit-font-smoothing: antialiased`、`-moz-osx-font-smoothing: grayscale` 已写入网页。安装包随附字体文件与网页资源 SHA-256 一致。
- 隔离 TS3 设置真实 Host Button 后，原版与网页在 `1024 × 615`、DPR `1.25` 下卡片矩形分别为 `(744,540.200012,255×54.400002)` 与 `(744,540.21875,255×54.40625)`，最大差约 `0.0188 CSS px`。两端图标均为 `22 × 22`，hover 圆角均为 `8px`。
- 同服实测覆盖实时标题更新、超长 URL 单行省略、URL 清空隐藏、旧 `hostButtonGfxUrl` 不发起网络请求。三个测试字段结束后均由 Query 读回为空。
- Host Button 专项 12/12、完整 `npm test` 323/323、`npm run typecheck` 和 `git diff --check` 通过。2027 使用生产 TS3 的双访客回归通过，生产 TS3 PID 22828、启动时间 `2026-12-05 15:47:05` 和 UDP 9987 保持连续运行。
- 证据为 `artifacts/ts6-host-button-live-parity.json`、`artifacts/ts6-host-button-native-1024x615.png`、`artifacts/ts6-host-button-web-1024x615.png` 和 `artifacts/ts6-host-button-diff-1024x615.png`。`319 × 69` 切片中任一通道异色为 21.044%，差大于 16 的通道为 16.2555%，平均通道差为 13.8116，主要来自 CEF/Chromium 文本与 SVG 抗锯齿，不能记为 FP-2 零差。

## Server Information Client List 源码对齐

- 以仓库 MSI 的 `main.analysis.js` Client List 分支复核复制顺序。网页现在依次复制昵称、UID、IP、首次连接、上次连接、可选 Homebase since 和总连接数，并读取原版 `locales` 中的 `UID`、`IP`、`Homebase since`、`总连接数` 文案。
- 行的 Homebase 成员态与可选加入时间分开建模。行活动态只读取 `homebaseMember`，详情和复制只在 `homebaseSince` 存在时增加时间。标准 TS3 `clientdblist` 没有原版 myTeamSpeak Homebase 关系字段，真实服务若没有后端 enrichment 不会伪造该状态。
- Refresh 改回原版单层 `div.tsv-bar-item.tsv-action.tinted` 结构，图标直接放在动作元素内，并保留五秒不可重复刷新。加载和诊断进入视觉隐藏的 ARIA live 区，可见成功与错误反馈统一走 TeamSpeak 通知层。
- Client List 首次打开直接请求真实列表，不再先做能力预检。浏览器夹具确认没有额外 capability 请求，首页、搜索、分页、刷新、行展开和上下文菜单均通过，导航区在 `275 × 68`、底部栏在 `295 × 55` 内没有溢出。
- Homebase 活动态现只读取后端明确提供的 `homebaseMember`，加入时间独立读取 `homebaseSince`。描述改用共享 parsed-text 渲染链接、Markdown、剧透和移除换行模式。`CurrentlyNotPossible`/denied 使用列表内空态，不再进入全局错误通知，UID、IP、昵称及全量复制均经过同一纯文本净化。行层补入原版 `tsv-item-active-secondary`。
- 页大小 Multiselect 已按原版组件行为完成默认值 25、五档选项、每项 40px、最大 300px、按可用空间向上或向下展开。上下键、Enter、Tab、加载中改选后重放、点击箭头或当前值切换以及焦点恢复均写入专项单测。
- Escape 属于同一事件的 keyup 关闭且原版不停止传播。网页保持该组件的 keyup 和传播合同，并只在 Server Information 与 Client List 外层 keydown 中跳过处于打开状态的页大小选择器。真实 Chromium 已验证第一次 Escape 只关闭页大小菜单、值不变且 Events 工作区保持打开。
- 本轮完整 `npm test` 为 349/349，两项 TypeScript 工程检查和 `git diff --check` 通过。Server Information Events 隔离浏览器回归与 2027 双访客回归通过，2027 返回 `realTS3: true`、`twoGuests: true`、成员进出、真实通知声音、密语子菜单、成员与频道详情及窄窗口鼠标检查全部通过。
- 回归期间隔离桥 18994 为 PID 36260，2027 为 PID 11332，生产 TS3 为 PID 22828、启动时间 `2026-12-05T15:47:05.0882207+08:00`，UDP 9987 持续监听。现有语音服未停止。
- 尚未执行真实管理员身份下的 Client List 浏览器端到端运行，也未取得同状态原版与网页的 Client List 全图零差证据。原版 Homebase、删除服务器头像和 Homebase 管理依赖 myTeamSpeak / 原生宿主，标准 TS3 ServerQuery 没有等价命令。

## Server Snapshot 源码对齐

- 以仓库 MSI 的 Snapshot 创建、部署、变量、引用图标、组分配和反馈分支为准，补齐 `negate`、组权限、`rename_new` 与 `rename_existing` 的不同冲突上限，以及 SFU、存储配额和文档上限字段。
- Snapshot 文档在服务端校验目录、频道深度、权限、组和成员关系，并限制图标及文档字节数。创建和部署使用必需的 `operationId`；服务端保存最后一次成功 Apply 的 operation ID，Revert 只接受该服务端记录，不信任浏览器重新提交的结果。
- Cancel 在真实操作到达检查点后才返回，进度消息携带 operation ID。网页工作区使用原版 Create、Apply、Cancel、Revert 状态，展示变量、引用图标、成员组分配、进度、警告和错误。
- 隔离 TS3 19985 的真实浏览器端到端测试通过取消、创建、部署和回退。取消前收到 7 条进度，创建和 Apply 各收到 12 条进度，页面错误为空。证据为 `artifacts/ts6-server-snapshot-live.json`、`artifacts/ts6-server-snapshot-browser.json` 和 `artifacts/ts6-server-snapshot-workspace.png`。
- 完整 `npm test` 为 380/380，两项 TypeScript、两个前端语法检查和 `git diff --check` 通过。2027 守卫式更新为 PID 36276，生产双访客 smoke 与功能工作区回归均通过，生产 TS3 保持 PID 22828、启动时间 `2026-12-05T15:47:05.0882207+08:00` 和 UDP 9987。
- 2027 的 `serverSnapshots` 能力已开启。尚未取得 Server Snapshot 全部状态的原版/网页同视口截图、几何和差分，因此该页不能宣告 FP-2 完成。

## Host Banner 四状态源码与原版同服验收

- 按仓库 MSI 的 Host Banner 模板重新对齐根类名、图片态类名、公开图 DOM 顺序和模式按钮结构。网页导出并测试 `HOST_BANNER_ROOT_CLASSES`、`hostBannerBodyClass` 和 `host.classList.add(...)`，防止后续写回把根合同恢复为旧实现。
- 编辑工具栏采用原版 36px 最小行高、左右 10px 内边距、26px 分段控件、4px 圆角、22px 图标、标题左右 5px、10px 图片链接定位和原版数字字段宽度。英文标签为 `Refresh every`，单位按值切换 `Second` / `Seconds`。
- 原版 TS6 与网页同时连接隔离 TS3 19985，在白色主题、DPR 1.5 下完成默认 Banner 和图片 Banner 的 1024px、900px 宽度矩阵。默认态两端均为 `(744,127,255×87)` 和 `(620,127,255×87)`，图片态两端均为 `(744,127,255×80)` 和 `(620,127,255×80)`，四组尺寸完全一致。
- 默认态同尺寸切片任一通道异色约为 0.684%，最大通道差 11，主要来自 CEF 与 Chromium 的圆角抗锯齿。图片态异色约 14.95%，几何和资源一致，颜色差来自两个宿主对同一用户 Banner 位图的缩放与字形重采样，因此整体截图不能记为 RGB 零差。
- 最新完整 `npm test` 为 353/353，两项 TypeScript 工程检查和 `git diff --check` 通过。四状态矩阵脚本 `host-banner-matrix.cjs` 复跑通过，`fixtureRestored: true`。
- 2027 网桥守卫式更新为 PID 35080，锁定 `127.0.0.1:9987`。真实生产入口双访客回归通过，包含语音、成员进出、真实通知声音、密语、成员和频道详情、Server Information 与窄窗口鼠标行为。生产 TS3 保持 PID 22828、UDP 9987 和原启动时间，语音服务未停止。
- 证据为 `artifacts/ts6-host-banner-matrix-current.json` 及四组 `ts6-host-banner-{default,image}-{1024,900}-light-side-by-side.png`。原版管理员编辑态仍缺同状态全图，后续继续补验窄工作区菜单和多语言长标签，不宣告 Host Banner 管理态 FP-2 完成。

## PermissionGroups 组生命周期与成员详情

- 仓库 MSI 的服务组和频道组已按原版单页结构接入网页，包含组名称搜索、默认徽章、行内新建与重命名、破坏性删除确认、三个默认组字段和服务器组成员子页。
- 后端新增组能力查询及 `servergroupadd`、`channelgroupadd`、`servergrouprename`、`channelgrouprename`、`servergroupdel`、`channelgroupdel`、`serveredit`、`servergroupclientlist -names`、`channelgroupclientlist` 和 `servergroupdelclient` 映射。移除服务器组成员要求 `b_virtualserver_servergroup_client_remove`，频道组明确不提供成员移除。
- 默认服务器组、默认频道组和默认频道管理组分别使用对应 TS3 字段及权限，服务器组访客组不开放成员子页，成员列表只暴露数据库 ID、昵称、UID 和频道上下文。
- 新增组模型和后端确定性测试后，完整 `npm test` 为 400/400，前端 JS 语法、两项 TypeScript 工程检查和 `git diff --check` 通过。
- 未验证。该历史里程碑记录时 2027 和隔离候选均未监听，真实隔离 TS3 浏览器 CRUD、在线与离线成员、成员移除和 2027 访客只读回归没有直接证据，FP-2 不能标记为已通过。

## PermissionGroups 权限行菜单与值类型

- MSI 的权限行菜单顺序已复刻为 `Remove/Add → Negate → Skip → Copy`。Negate 和 Skip 只对已授予的服务器组权限显示，频道组只提供 Remove/Add 与 Copy。布尔权限双击添加值 1，数值权限双击进入行内编辑，已授予行不会重复添加。
- `i_icon_id` 已从普通整数行中拆出。未授予时双击打开原版服务器图标选择器，Add 使用 `server_icons`，选择图标后写入有符号 32 位值并保留 Negate/Skip，已授予时显示实际图标预览。
- 数值双击现在在渲染后立即聚焦并全选，后续微任务和动画帧只作防抢焦点兜底。Esc 恢复草稿并关闭编辑，不发送 `serverPermissionEdit`。
- 2027 浏览器夹具在 `1024 × 625`、DPR 1.5 下通过菜单顺序和图标、Negate 写入、权限名复制、布尔双击、图标选择、数值立即聚焦、Esc 零写入、频道组隐藏服务器标志以及 `pageErrors: []`。证据为 `artifacts/ts6-permission-groups-ui-fixture.json` 和 `artifacts/ts6-permission-groups-ui-fixture.png`。
- 最新完整 `npm test` 为 404/404，三份前端 JS 语法、两项 TypeScript 工程检查和 `git diff --check` 通过。2027 保持运行，生产 TS3 PID 22828 和 UDP 9987 未改动。
- 已通过。原版 `showValueOverview` 只有方法定义，当前 MSI 中未找到可达调用点，因此不作为可见缺失项。
- 未验证。原版管理员权限行的同状态截图尚未取得，不能把该页标记为已通过。

## Client / ChannelClient 权限工作区源码收尾

- 原版权限行只在 `isLoaded` 后显示 Add 或 Remove，不使用推测的修改力量隐藏控件；网页已移除以 `report.editable` 作为整行编辑门控的旧逻辑，最终写入继续由 TS3 权限裁定。
- Negate 和 Skip 提示改为原版 `350 ms` 显示、顶部定位的共享提示层。权限组工作区不再使用浏览器原生 `title`，并补入键盘焦点和 `aria-describedby`。
- 服务端读取顺序保持先 `serverinfo`、后列表权限。即使同时缺少列表权限，`3.12.0` 仍返回版本不兼容，页面优先显示原版版本错误。列表权限缺失时搜索与筛选工具现在实际隐藏。
- 权限数值继续使用原版 `parseInt` 语义，覆盖 `0x10`、`-0x10`、空 ID、普通 `i_foo`、未知值和 `±999999999` 钳制。
- 2027 权限浏览器夹具通过版本优先、工具隐藏、200 ms 不显示而 350 ms 后显示 Negate 提示、固定加载失败正文和通知中心底层错误。证据为 `artifacts/ts6-client-permissions-ui-fixture.json` 与 `artifacts/ts6-client-permissions-ui-fixture.png`。
- 权限行的右键回调现在捕获触发行元素后再执行异步菜单动作，避免事件分发结束后 `currentTarget` 为空。新增浏览器断言验证未授予的 `i_icon_id` 从右键 Add 打开原版图标选择器，且弹层横向锚点按触发行右边缘减 200 px 定位。
- 按仓库 MSI 的权限行 CSS 合同，Client 与 ChannelClient 权限行使用动态主题的 `26px` 控件高度、`14px/19px` 字号行高和左右 `12px` 内边距。类型栏为 `36px` 和 `11px/13px` 小字，信息区约 `157 × 26px`，数值输入宽 `60px`，动作外层和内部按钮为 `22 × 26px` 与 `22 × 22px`。
- 权限名称不再设置浏览器原生 `title`，行本身不再加入原版不存在的 `tabIndex` 或 ContextMenu/Shift+F10 入口。权限行恢复 MSI 原模板的 `ts-permission-actions tsv-reveal-on-hover`：已授予行显示 Delete，未授予行显示 Add，`i_icon_id` 未授予时显示 ServerIcons。行操作继续同时支持悬浮按钮、右键菜单和双击分派，最终权限仍由 TS3 裁定。
- Negate 使用主题 `--tsv-away-color`，Skip 使用主题 `--tsv-online-color`。深色主题分别为 `#ff8b04` 和 `#13f78d`，白色主题为 `#f75413` 和 `#01c00b`，均来自 MSI 动态主题源码。
- 2027 浏览器夹具在 `1024 × 625`、DPR 1.5 下读回首行实际矩形高度 `26px`、无 `tabindex`、无名称 `title`、有一个原版动作容器；Negate 与 Skip 计算色为 `rgb(247, 84, 19)` 和 `rgb(1, 192, 11)`。左键和右键打开选项菜单时都固定锚定按钮右下方，垂直误差 `0px`，水平 `6px` 是菜单宽度栅格取整造成的右缘对齐结果。
- `ts-permission-info` 现直接包含文字而不是额外名称子元素，并保持 `overflow: hidden`、`white-space: nowrap` 和单行省略。Client 与 ChannelClient 标题初始都采用目标客户端的人形占位图，存在 `iconId` 时再替换为真实头像。
- 搜索和清空搜索保留权限组原有折叠状态。选项菜单第七项在中文界面继续显示原版固定英文 `Load Client List`。列表读取失败时，具体服务端错误优先进入内容区并同时保留通知中心反馈。
- 最新完整 `npm test` 为 416/416，两项 TypeScript、前端语法和 `git diff --check` 通过。隔离候选在真实 TS3 中对 Client 与 ChannelClient 完成新增、写入 `23`、读回和删除；2027 双真实访客回归通过成员进出、真实提示音、连接趋势、密语、成员与频道详情及窄窗口鼠标逻辑。
- 已通过。权限页的源码合同、DOM、交互以及 Client 和 ChannelClient 真实 TS3 读写通过本批验证。
- 未通过。权限页尚未取得原版管理员同状态全图差分，FP-2 仍为 `未通过`。

## Client / ChannelClient 原生递归权限树

- 权限工作区已按仓库 MSI 的 `PermissionDetails` 最终 DOM 重建。一级分类使用 `ts-widget-wrapper`、`ts-widget-section-header` 和根 `ts-permissions-inspector`，子分类使用带 `indentation-N` 的 `ts-child-permissions`，权限行增加原版 `ts-permission-entry` 类。
- 根分类和递归子分类共用原版 `ts-expander`、`ts-expander-chevron`、`label` 与 `aria-expanded` 展开合同。Click、Enter 和 Space 可折叠，筛选后自动展开匹配分类，折叠时显示原版 Filtered/Hidden 计数。
- 权限筛选已从页内 `<details>` 改为原版全局 ContextMenu 浮层，七个动作和图标继续为 Only granted、Descriptions、Value types、Collapse all、Expand all、Refresh、Load Client List。Escape、右键锚点、复选状态和图标槽已有浏览器夹具覆盖。
- 最终 CSS 层叠补齐原版 NavigationBar 的 `4px 0 8px` 内边距、`ts-widget-wrapper` 的 15px 圆角与 `8px 0 8px 20px` 内边距、递归 1–4 级竖线、根标题、Expander、36px 类型栏和 60px 数值区。权限气泡与权限行高度使用动态主题的 26px `--tsv-bar-element-height`。
- 首次 CSS 接入发现权限内容容器被旧三行 Grid 分到第二个 `0` 高度轨道。改为两行 `auto minmax(0, 1fr)` 后，2027 在 `1024 × 625`、DPR 1.5 下内容区为 `(739,211,295×414)`，根标题为 `(769,235,255×28)`，首权限行为 `(781,293,233×26)`，类型栏和值区宽度分别为 `36px` 与 `60px`。
- 权限专项、完整 `npm test` 416/416、两项 TypeScript 和 `git diff --check` 通过。隔离候选直接使用真实 TS3 验证两种作用域新增、写入、读回和删除；2027 动态断言覆盖直接文本节点、单行截断、搜索保留折叠、菜单固定锚点、错误正文和客户端图标语义。2027 双访客真实 TS3 回归同时通过成员进出、真实提示音、密语子菜单、成员/频道详情和窄窗口鼠标检查。
- 已通过。权限树的网页受控夹具、真实 TS3 读写和 2027 双访客回归通过。
- 未验证。原版与网页同管理员、同主题、同分类展开状态的全图差分，以及移动端原生布局仍没有直接证据。

## 底栏连接状态 TSGraph 源码对齐

- 仓库 MSI 的 `TSConnectionInfoGraph` 和 `TSGraph` 源码确认为三组 SVG。主图包含入站丢包、出站丢包、Ping、闲置四层，层高依次为 `48/48/48/26`、层间 `4px`，实际 viewBox 为 `0 0 260 182`，层偏移为 `0/52/104/156`。
- 主图每层固定创建 36 个 bar 和 36 个 line，共 144 个 bar 与 144 个 line；未到样本时保留无效槽。每层背景为 `258×46`，最后一层为 `258×24`，clip rect 为 `2, layerOffset+2, 256×44`，最后一层的裁剪高度为 22。
- 文件传输输入和输出分别使用独立的 `260×38` SVG，背景为 `258×36`。当前没有真实传输轨道时只保留 layer background 和标签，bar、line 和价值文本均为空，不再物化 36 个无效文件传输槽。
- 文件传输速率直接合并 `fileTransfers.snapshot("app").rates` 的实际上行和下行值，并只在该方向存在 `pending/running/pausing/paused` 任务时生效。服务端可能残留的 `fileTransferBandwidthIn/Out` 字段会在无活动轨道时清除，停止后回到原版空态。
- 连接标签恢复 MSI `locales/zh_Hans.json` 与英文 locale 的标点，中文使用全角冒号，例如 `数据包丢失（输入）：` 和 `文件传输（输出）：`。
- 连接状态菜单在 `1024×626`、DPR 1.25 的浏览器实测为 `281.59375×293.1875`，内容宽 260；主图为 `260×182`，两个文件传输图为 `260×38`，页面无脚本错误。背景采样约 2 秒，详细采样约 1 秒，关闭后恢复背景采样，断开后停止。
- 隔离服与 2027 均通过真实 TS3 浏览器回归。2027 主图每层实测 36 bar 和 36 line，文件传输空态均为 0 bar 和 0 line。中文白色主题另测得标题“连接状态”、`数据包丢失（输入）：` 和 `文件传输（输出）：`，页面错误为空。证据为 `artifacts/ts6-connection-status-36slot-isolated.json`、`artifacts/ts6-connection-status-36slot-isolated.png`、`artifacts/ts6-connection-status-36slot-2027.json`、`artifacts/ts6-connection-status-36slot-2027.png`、`artifacts/ts6-connection-status-36slot-2027-zh-light.json` 和 `artifacts/ts6-connection-status-36slot-2027-zh-light.png`。
- 最新完整 `npm test` 为 433/433，两项 TypeScript 和 `git diff --check` 通过。真实上传、下载期间的活动文件轨道，以及原版与网页同主题同状态原始差分仍未验证。

## 成员 Connection Info 字体与同服布局

- MSI 中的 `Noto Sans` 正体和斜体与 `public/fonts` 资源哈希一致。网页字体声明已恢复原版三项 `@font-face`，不再用可变字重和 `font-display: swap` 改写原生字体选择。
- 原版 TS6 与候选网页 18994 同时连接隔离 TS3 19985，并分别打开另一身份的成员 Connection Info。两边菜单均为 `271.600006 × 337.600006`，图表均为 `260 × 294`。
- 带界面 Chrome 与原版 CEF 的中文图表标签宽均为 `123.5px`，高均为 `17.6px`。属性标签行高均为 `19.2px`。无头 Chrome 的 CJK 字体回退测得 `130px`，不作为验收证据。
- 两个普通访客在原版和网页中都看到 IP“不可用”。后端测试同时证明远端成员不会继承网桥 reporter 的连接时长、Ping、流量或地址，只有网桥自身缺失字段时才能使用自身 reporter。
- 最新完整测试为 440/440，连接信息专项为 14/14。证据为 `artifacts/ts6-source-native-member-connection-info.png`、`artifacts/ts6-source-web-member-connection-info.png` 和 `artifacts/ts6-source-member-connection-info.json`。
## 权限组目录实时同步与成员移除阈值

- 修复权限目录监听的两个生命周期错误。播报监听时不再把尚未绑定客户端的一条初始状态误判为客户端切换。监听绑定时保留已读取的目录基线，同时记录当前语音客户端，轮询条件能够正常成立。
- `permissionGroupsChanged` 现在只在权限工作区仍持有活动监听时发送。TS3 的 `notifyServerEdited` 即使在工作区关闭后到达，也不会再产生残留事件。关闭工作区后，服务器组、频道组、默认组和 ServerQuery 登录变化均保持静默。
- 多个权限工作区共享引用计数。首个工作区开启轮询，最后一个关闭时发送 `active:false`，重连后仍保留订阅时恢复监听。
- 浏览器使用真实隔离 TS3 验证服务器组创建和重命名、频道组创建和重命名、默认服务器组和频道组徽标、默认组恢复、关闭后静默以及页面无重复组行。证据为 `artifacts/ts6-group-catalog-watch-browser.json` 和 `artifacts/ts6-group-catalog-watch-browser.png`。
- 成员移除阈值使用真实隔离 TS3 验证。操作者移除力量等于目标组阈值时显示 Remove，确认后 `servergroupdelclient` 成功且成员从 `servergroupclientlist` 消失。力量低于阈值时菜单不显示 Remove，成员仍保留。证据为 `artifacts/ts6-group-member-remove-threshold-browser.json`。
- 隔离测试查询改为单连接串行发送。成员阈值夹具暂时提高隔离服反 flood 预算，测试结束恢复原值，避免连续探测人为制造 `id=524`。权限和组成员命令仍由真实 TS3 执行，没有使用模拟回包替代结果。
- 最新 `npm test` 为 499/499，`npm run typecheck` 与 `git diff --check` 通过。2027 仅重启 Node 网桥到 PID 38020，生产 TS3 保持 PID 22828、原启动时间和 UDP 9987 不变。
- 2027 双真实访客回归通过成员加入和离开、真实通知声音、四层连接趋势、密语子菜单、成员详情、频道详情及窄窗口桌面鼠标逻辑。证据为 `artifacts/ts6-2027-workspace-current.json`。

## PermissionGroups 原生 simple-cell DOM 复刻

- MSI 的 `PermissionGroups` 通过 `ts-list-simple-cell` 渲染组行。网页已替换自定义按钮行，生成原版 `li.tsv-item > .tsv-item-container.tsv-action > .tsv-item-content` 链、32px 图标槽、`tsv-item-text`、18px 文本区、徽标和 `tsv-item-highlight`。组目录同时恢复 `ts-widget-wrapper`、`ts-widget-section-header`、`ts-card` 与 `tsv-list`。
- 权限根、Navbar、工具栏和滚动内容区现使用原版四行 Grid。标题区恢复 44px，内容区从 `y=201` 开始，首个 `ts-widget-wrapper` 从 `y=221` 开始。
- 在 `1024×615`、DPR 1.25 的原版基准和网页夹具中，权限根均为 `(729,119,295×496)`，内容区均为 `(729,201,295×414)`，组区域均为 `(739,221,275×+)`，标题均为 `(759,233,235×35)`，首行均为 `(759,272,235×28)`，单元格均为 `(779,272,195×28)`，文本均为 `(811,272,163×28)`，图标槽均为 `(779,272,32×28)`。
- 组目录测试新增原版 simple-cell 结构、DOM 顺序、28px 行高、20px 单元格边距和 32px 图标槽断言。权限专项 22/22、完整 `npm test` 501/501、两项 TypeScript 和 `git diff --check` 通过。
- 2027 在相同视口通过 22 项权限专项及完整浏览器夹具，包含组创建、重命名、默认组、成员子页、行菜单、Negate/Skip、图标、数值编辑、频道组标志和权限拒绝状态。页面错误为空。
- 证据为 `artifacts/ts6-msi-native-permission-contract-current.json`、`artifacts/ts6-msi-native-permission-contract-current.png`、`artifacts/ts6-permission-groups-ui-fixture.json`、`artifacts/ts6-permission-groups-overview.png`。原版和夹具的组数量、组名和图标数据不同，当前结论限定为源码组件契约和已列几何，不计为整页原始差分完成。

## PermissionGroups 导航与编辑器边界收尾

- 原版 `PermissionGroups` 使用 `BigInt(sortId)` 排序，相同时再按 `BigInt(id)` 排序。网页已把同一排序函数同时用于总览和详情导航，覆盖乱序、相同 `sortId` 和超过 JavaScript 安全整数范围的 ID。
- 原版 NavigationBar 只要求存在当前组就具备菜单入口。网页已取消“候选为空则不打开菜单”，并按导航按钮的 `offsetWidth` 设置弹出菜单最小宽度。Escape 在 `keydown` 捕获阶段关闭菜单并阻止继续传播，不再误触发权限页返回。
- 重命名和新建发出请求前立即退出编辑器。重命名占位符使用当前名称，新建使用 `New Group`。`icon_url` 下载失败或图标下载无权限时统一回退原版 Empty 图标。
- Chromium 权限组夹具验证 12 项导航顺序、默认组排除、第 13 项不出现、五种图标状态、Escape 关闭菜单后仍停留详情页、失焦后首次点击生效、创建/重命名/删除和滚动位置恢复，页面错误为空。
- 真实隔离 TS3 完成服务器组与频道组重命名、删除、服务器回读和权限拒绝回读。证据为 `artifacts/ts6-permission-groups-ui-fixture.json`、`artifacts/ts6-permission-groups-ui-fixture.png`、`artifacts/ts6-permission-groups-overview.png`。
- 最新 `npm test` 为 511/511，两项 TypeScript 与 `git diff --check` 通过。2027 双访客生产入口回归通过，生产 TS3 PID 22828、启动时间和 UDP 9987 未变化。

## Settings Audio 测试连接隔离

- MSI 的 `TS6_SettingsAudioTest` 在录音和回放前创建独立 `testServerConnectionHandler`，录制使用 `StartRecordingMuteLoopback`，播放使用 `StartPlaybackLoopback`，离开设置页或销毁组件时停止测试并恢复之前的语音连接。
- 网页测试录音现在只采样经过输入处理、发送门控之前的 PCM，并在 `_onMicFrame()` 最终上行边界抑制正式发送。停止录音或放弃测试后立即恢复原有发送条件，不修改麦克风、PTT、VAD 或静音设置。
- 网页测试回放使用独立的测试 AGC 和测试增益节点。正式 `_playbackAgc`、ducking、远端混音和其他播放流不参与测试回放；输出音量与正式 AGC 设置仍同步到测试链。
- 设置组件销毁、`pagehide` 和 `beforeunload` 都会停止测试录音与回放。音频初始化完成后主动执行设备 reconciliation，设备消失和恢复会关闭或重开对应捕获、播放 flow。
- Audio Test 仍复用浏览器的同一个 `AudioContext`、物理输入设备和输入预处理，无法创建原版 C++ 宿主中的完全独立音频连接处理器；当前隔离边界是正式上行发送与正式输出混音。
- 最新完整 `npm test` 为 561/561，两项 TypeScript 和 `git diff --check` 通过。18994 假设备回归完成录制、停止、回放和 PTT，2027 音频设置及移动布局回归通过，页面和 console error 均为空。
- 证据为 `artifacts/ts6-web-audio-live-18994-connected-1024x625-dpr1.5-light.png`、`artifacts/ts6-web-audio-live-18994-connected.json`、`artifacts/ts6-web-audio-settings-current-1024x625-dpr1.5.png` 和 `artifacts/ts6-web-audio-settings-current-1024x625-dpr1.5-top-light.png`。

## Video 设置页源码结构与浏览器收口

- 原版 `main.pretty.js` 的 `resetFFmpegUserOverwrite(this.isEncoder, this.codecType, this.coderName)` 只清除当前方向、当前编解码器和当前后端。网页全部重置已按这一范围执行，旧迁移出的其他后端参数继续保留。
- 原版高级页的 38 个参数行和网页逐行错位为 0，两侧卡片高均为 3100px。此前 28px 差由左右 24px 内容内边距、布尔文案固定宽度和两项长下拉各少 22px 组成，网页已恢复 20px 内容内边距、自然弹性标签和 56px 多行下拉。
- 布尔参数的 Reset 已移出 `<label>`，恢复为开关的独立左侧附属控件。数字输入失焦只原地更新值、变更态和 Reset，不再替换高级页 DOM，真实鼠标随后点击 Reset 不再丢失。
- 原版和网页能力探测基准保持相同目录与状态。网页平台检测优先读取 `navigator.platform`，与 CEF 原生平台语义一致，macOS 隐藏 OpenH264，能力 API 缺失时显示明确失败状态。
- Chromium 矩阵在 18994 和 2027 均通过，覆盖旧格式迁移、编码器和解码器隔离、AV1 首选后端、硬件后端过滤与恢复、OpenH264 持久化、布尔和数值参数、单项 Reset、当前后端 Reset All、Back、Escape 焦点恢复、深色、macOS、能力失败和 `480 × 800` 窄屏。
- 证据为 `artifacts/ts6-web-video-settings-matrix-current.json`、`artifacts/ts6-web-video-settings-matrix-current.png`、`artifacts/ts6-web-video-settings-matrix-2027.json` 和 `artifacts/ts6-web-video-settings-matrix-2027.png`。2027 双访客真实 TS3 回归同时通过。
- 最新完整 `npm test` 为 575/575，两项 TypeScript、前端语法和 `git diff --check` 通过。生产 TS3 保持 PID 22828、启动时间 `2026-12-05T15:47:05.0882207+08:00` 和 UDP 9987。
- 浏览器当前根据 WebRTC 与 WebCodecs 能力过滤目录，尚未驱动原版 C++ FFmpeg、NVENC、QSV 或 OpenH264 媒体链。Video 设置的数据结构和设置交互已通过，真实摄像头与屏幕共享视频编码仍保留为后续功能项。

### 2026-12-14 设置与媒体传输核对

- [x] 以指定 MSI 的 `main.analysis.js` 中 `hasStreamingP2P`、`constructiveButtons` 和 `getScreenshareSupport` 为准。仅服务器明确发布 `STREAM_P2P` 时显示直播入口。网页缺少收看能力时显示禁用的共享图标，提示“即将推出”。已验证中英文、移除能力、断开和重连。以 [受控会话](../../../artifacts/settings-recovery-20261214/toolbar-session.json) 为证。
- [x] 核对 [二进制帧](../../../server/src/protocol.ts)、[网关](../../../server/src/index.ts)、[会话](../../../server/src/session.ts)、[浏览器收发](../../../public/js/main.js) 和 [采集](../../../public/js/audio.js)。现有 0x03、0x04、0x05 分别承载麦克风、扬声器和密语 Opus。网页通过 [Video 设置](../../../public/js/video-settings.js) 编辑偏好，目录和能力失败可重试。[设置回归](../../../artifacts/settings-recovery-20261214/video.json)
- [ ] 原版通过 createOutboundSession、publishSession、joinStreamRequest、joinStreamResponse 和 closeSession 管理直播。网页还缺匹配的会话协商、屏幕和摄像头来源、应用音频订阅、视频轨发布与订阅。需在支持该能力的服务上完成原版与网页双向收看、权限拒绝、停止、换台、重连和退出释放验证。真实媒体与账户能力继续列入 FP-4、FP-5。

## Settings OS 与 About 源码复刻

- 仓库 MSI 的任务栏隐藏设置已按原版运行时模型迁移为 `application.minimize_to_tray` 和 `application.ignore_exit_request` 两枚布尔键，不再持久化网页私有的三态旧键。旧三态值仅作为读取迁移来源，首次写入原生布尔键时从工作区偏好中删除。
- 隐藏窗口选择器沿用 vue-multiselect 的 20px 行高、隐藏当前选项、上下空间判断和键盘遍历。关闭时或两者模式先显示原版警告菜单，确认勾选前确认按钮保持禁用，取消不写入偏好，焦点返回触发器。
- About 页版本、内部版本号和 Chromium 版本读取 MSI 固定构建数据。许可证数据由原版包生成 99 行，每行 50px，图像或 spacer 槽为 40px。完整更新日志从原版 `main.analysis.js` 的 `this.entries` 提取为 99 个版本，条款、许可证和更新日志继续使用设置内部导航栈。
- 更新检查显示原版 34 × 34 loader，并保证加载状态至少持续 1500ms。条款、许可证、更新日志和返回动作不打开新窗口，Escape 返回 About 并恢复入口焦点与滚动位置。
- 2027 浏览器回归在 `1024 × 625`、DPR 1.5 下通过危险模式菜单、键盘、警告定位、取消、确认、两个原生布尔键、99 行许可证、99 版更新日志、内部导航、更新时序和页面错误检查。
- 浅色主题在相同视口通过。`390 × 844` 下设置对话框铺满视口，文档宽度与视口同为 390px，无横向溢出，OS 和 About 卡片保持可滚动移动布局。
- 本轮完整 `npm test` 为 584/584，两项 TypeScript 工程检查和 `git diff --check` 通过。2027 Node 网桥 PID 38020，生产 TS3 保持 PID 22828、原启动时间和 UDP 9987，现有语音服未停止。
- 证据为 `artifacts/ts6-settings-os-web.png`、`artifacts/ts6-settings-about-licenses-web.png`、`artifacts/ts6-settings-about-web.png`、`artifacts/ts6-settings-os-light-web.png`、`artifacts/ts6-settings-os-mobile-web.png` 和 `artifacts/ts6-settings-about-mobile-light-web.png`。
- 浏览器不能执行原版 Windows 自启动、任务栏隐藏、托盘退出、系统锁屏静音和原生更新下载。网页已完成设置数据、源码状态和界面交互，桌面宿主能力继续列为能力边界。

## Settings Appearance 默认主题与用户主题资源复刻

- 仓库 MSI 的 `TSThemePicker` 默认主题项是直接包含文本的 `div`，没有缩略图、图标或隐藏 radio。网页已移除网页私有的 `label > input + span`，恢复原版 `tsv-settings-theme-picker-item` 文字节点、Dark/Light 名称和原版预览色。
- 默认主题几何恢复为 `10px` 列间距、`8px` 行间距、选择器上方 `8px`、内部 `16px 10px`、`5px` 圆角和 `.1s` 过渡。浏览器在 `1024 × 615`、DPR 1 下测得 Dark 与 Light 均为约 `211.88 × 56px`，暗色背景为 `rgb(28, 37, 57)`，亮色背景为 `rgb(188, 203, 235)`。
- 用户主题卡保持 MSI 的 `210 × 184px`、`2px` 外边距、`4px` 内边距、`200px` 最大图片宽度和 `155px` 最大图片高度。主题工具顺序为目录、说明、刷新，目录和说明链接已由原版本地文件系统入口映射为浏览器静态工作区。
- 用户主题资源只接受规范化的 `/themes/` 同源 CSS 和图片，编码路径穿越、API 路径、外部 URL、脚本 URL 和无扩展 CSS 均被拒绝。关闭已启用主题会取消仍在加载的 stylesheet 请求并移除当前节点。
- 原版包内 `images/raster/serverprov.png` 已补入网页资源，外观浏览器回归的 console 和页面错误为 0。
- 2027 已仅重启 Node 网桥到 PID 46744，`/themes/`、`/themes/docs.html` 和 `/api/config` 均返回 200。生产 TS3 保持 PID 22828、启动时间 `2026-12-05T15:47:05.0882207+08:00` 和 UDP 9987 不变。
- 最新完整 `npm test` 为 623/623，两项 TypeScript 和 `git diff --check` 通过。证据为 [外观主题截图](../../../artifacts/ts6-web-appearance-theme.png)、[浏览器测量 JSON](../../../artifacts/ts6-web-appearance-theme.json) 和 [原版外观基准](../../../artifacts/ts6-msi-native-appearance-general-current.png)。
- 尚未完成原版与网页同数据、同滚动位置、同焦点状态的 Appearance 整页原始差分，也未覆盖失效主题自动恢复和跨标签页同步。外观设置继续保留后续验收项。

## Local Recording 完整工作区首阶段

- 仓库 MSI 的完整 Recording 工作区不提供独立 Back/Close 按钮，Escape 不关闭页面。网页已移除旧 Back 节点和根 Escape 关闭逻辑，停止录音后继续保留工作区。
- 开始录音改为事务式启动。目录权限、会话目录、音轨 writer 与 audio tap 全部成功后才进入 Recording。失败会停止 tap、关闭 writer、清空 tracks/sessionDirectory 并重建 Idle session。
- 暂停后的样本不再写 WAV 或追加波形。浏览器夹具在暂停后等待 500ms，所有已打开文件的字节数保持不变。
- 自己客户端行绑定 Capture track 并显示本人昵称，不再显示独立 Capture 名称。Master 只在模式包含 MasterMix 时出现，Multitrack-only 下混合器中的客户端只保留 Mute，不渲染 fader。
- 已恢复 `ts-recording-stats-value`、`ts-recording-stats-divider`、`ts-card`、`ts-recording-setup-mode`、`ts-recording-setup-folder-path`、`ts-recording-setup-pick`、`ts-mixer-ruler-*` 和 `ts-mixer-track` 等原版选择器。
- Timeline 使用 `elapsed - 500ms` live edge，Ruler 按约 70px 最小标签间距从原版 `1/2/5/10/15/30/60/120/300/600` 秒刻度中选择。
- 普通混音器和 Master 混音器已补上独立 `.ts-mixer-playhead` DOM，使用 MSI 的 `right: 1px`、`width: 2px`、`top: 0`、`bottom: 0`、`pointer-events: none` 和 `0 0 4px` 阴影合同。录音时各出现一条，停止后移除，2027 夹具对数量、位置和阴影建立硬性断言。
- 录音输出目录通过现有 IndexedDB preference 恢复和保存。恢复句柄在开始前重新核验 `readwrite` 权限；句柄持久化失败不会让本次目录选择失效。
- 浏览器夹具通过三模式切换、本人/访客/Master 轨道、按钮禁用、暂停零写入、停止后页面保持、Escape 无效和三个有效 WAV 文件检查。`npm test` 734/734、两套 TypeScript 和 `git diff --check` 通过。
- 浮动 Recording 菜单已从 MSI 的 `TS6_ServerRecordingMenu` 模板恢复条件 DOM、标题、Pin、状态点、时钟、详情、warning、动作和错误顺序。空闲只挂载 Start，录音只挂载 Pause 或 Resume 与 Stop。Start、Pause、Resume 和 Stop 开始时都先清空旧错误。
- 状态点已按原版区分 Idle、Recording 和 Paused。Idle 使用 disabled 色且不动画，Recording 使用 error-light 色并执行两秒 pulse，Paused 使用 away 色且停止动画。时钟使用正常前景色和等宽数字，状态、详情、warning 和错误字号及纵向间距已按 `main.css` 修正。
- 客户端树 REC 标记、底部录音状态和状态订阅已接入。Pin 先打开完整工作区再关闭浮动菜单，Stop 的生命周期与浮层关闭顺序按原版模板执行。
- `RecordingWriteBudget` 现在同时约束真实 writer 与 fallback track。一个录音会话最多同时保留 256 个待写块，满载时累计 `droppedChunks`，写入或 fallback 汇总后释放。新增重复溢出、独立丢弃和多轨共享上限测试。
- 2027 浏览器夹具在 `854 x 522`、DPR 1.25 下验证空闲菜单 `Not Recording`、无时钟和详情、仅一个动作、状态点无动画。普通录音菜单保持 `360 x 186`，只含 Pause 和 Stop，标题、正文、状态行、Pin、状态点、三行详情、动作条、按钮和图标均有硬性几何断言。写盘丢弃 warning 出现时菜单为 `360 x 236`，正文区为 `198px`。图标、详情顺序、暂停状态点、Resume 图标、Pin、REC、底栏状态和 WAV 生命周期全部通过。
- 热键首次创建隐藏录音实例时不会关闭 Server Information 或其他当前工作区。已选目录句柄保持有效，热键启动、暂停、继续和停止完成后原工作区继续可见，目录选择器不会重复弹出；两个录音会话均生成有效 RIFF/WAVE 文件。
- 完整 `npm test` 为 741/741，两套 TypeScript 和 `git diff --check` 通过。证据为 [录音浮动菜单截图](../../../artifacts/ts6-recording-floating-menu.png)、[录音菜单测量 JSON](../../../artifacts/ts6-recording-floating-menu.json) 和 [录音工作区截图](../../../artifacts/ts6-recording-workspace.png)。
- 待完成：原版与网页同状态整页图像差分、同一隔离 TS3 的原版双端录音对照、2027 普通访客音频实收回归，以及原生 C++ `RecordingManager` 队列容量的直接核对。2027 本轮音频来自受控 WebSocket、假媒体设备和内存目录，不能作为真实生产语音录音证据。

## Server Information Events / ServerLog 源码复刻

- 仓库 MSI 的 ServerLog 只记录当前连接期间的应用事件，不读取 TS3 `logview` 历史。网页已按源码建立 15 类结构化事件，断开和重连不伪造上一会话记录，查询客户端、成员、频道、组、服务器编辑和服务器消息事件使用同一事件模型。
- 原版筛选持久化为 `server_log_filter`、`server_log_show_queries` 和 `server_log_always_open_large`。网页完成同版本筛选对象、查询开关、设置菜单和旧数组兼容读取；搜索标题按大小写不敏感子串匹配，UID、myTSID 和 metadata 按精确值匹配，搜索文本存在时绕过类型和查询筛选。
- 原版分页默认 50，选项为 10、25、50、100、250、500、1000，第 0 页取最新事件并在页内恢复时间正序。网页已实现同一分页、页码输入、页大小多选、键盘、长按和外点关闭合同，并保持滚动到顶部 `scrollTop <= 6` 的行为。
- 事件面板恢复原版两层导航栏、`207 × 26.65625px` 搜索框、`42 × 30px` 设置按钮、可滚动事件区和 `55px` 分页底栏。隔离服浏览器测得面板 `729,119,295 × 506px`，导航 `739,127,275 × 74px`，底栏 `y=570`，首个事件行宽 275px、高约 45.33px。
- 事件行最终样式恢复 `8px 2px 8px 10px` 滚动区内边距、`19.3333px` 文本行高、原版主题颜色和 4px 事件色条。此前由 `scrollbar-width: thin` 引入的约 10px 滚动槽已移除，改用原版全局 8px WebKit 滚动条几何。
- 事件提及支持 6px 移动阈值，成员和频道提及按钮不继承网页通用按钮外观。设置菜单、查询开关、筛选颜色、旋转箭头、空状态、时间格式和分页范围文本均使用原版结构和语言资源。
- 纯模型测试覆盖分页、筛选、搜索、查询、15 类模板和最终样式级联；完整 `npm test` 为 697/697，两项 TypeScript 和 `git diff --check` 通过。`19004` 连隔离 TS3 后，`server-info-events-regression.cjs` 的几何、设置、加入事件、分页底栏和页面错误检查全部通过。
- 2027 使用真实生产 TS3 以同一 `1024 × 625`、DPR 1.25 回归，事件面板、导航、搜索框、底栏和滚动区几何与隔离服一致，页面错误为 0。证据为 [2027 ServerLog 截图](../../../artifacts/ts6-msi-web-server-events-2027.png) 和 [2027 回归 JSON](../../../artifacts/ts6-msi-web-server-events-2027.json)。
- 隔离服与 2027 证据另见 [隔离服 ServerLog 截图](../../../artifacts/ts6-msi-web-server-events-1024x625.png)、[浏览器回归 JSON](../../../artifacts/ts6-msi-web-server-events-regression.json)、[原版 ServerLog 截图](../../../artifacts/ts6-msi-native-server-info-events.png) 和 [原版事件 DOM](../../../artifacts/ts6-msi-native-server-info-events-dom.json)。
- 原版和网页仍有待完成的整页同事件序列、同滚动位置、同焦点状态差分。当前可通过的证据是源码合同、原版关键几何和隔离服真实事件，不等同于整站完成。

## Local Recording 取消、静默错误与头像结构收口

- 完整审计 MSI `main.analysis.js:34493` 的 `PickFolderAndStart()`：目录选择取消返回 `false`，不是启动失败。网页在 `showDirectoryPicker()` 抛出 `AbortError` 时使用内部 `START_CANCELLED` 哨兵，Start 菜单不再生成 `.ts-recording-error`，按钮恢复可用；浏览器返回 `null` 表示选择器未给出目录，按明确错误处理。
- 对齐 `main.analysis.js:32501` 附近的热键路径：Start、Stop、Save Session 和 Pause/Resume 热键入口采集异常后静默。菜单和工作区按钮继续报告错误，公开 API 仍保留可观察失败。
- 错误文本改由 `String(error)` 生成，保留原版 `Error:` 前缀。录音 warning 和动态状态消息上的网页额外 `role`、`aria-live` 已移除。
- 对齐 `main.analysis.js:76741` 的完整工作区状态点：DOM 不再动态添加 `is-recording`。基础脉冲只作用于可见的 `.ts-recording-stats .ts-recording-dot:not([hidden])`，动态类只切换 `is-paused`，暂停后动画停止。
- 对齐 `main.analysis.js:52706` 和 `:76742` 的 icon stack。普通客户端与 Master 音轨头像恢复外层 `tsv-icon tsv-icon-stack tsv-mixer-avatar tsv-icon-large`、内层 `tsv-item-icon-stack`、遮罩层 `tsv-magnify tsv-scale tsv-avatar` 三层结构，普通头像图片类同时作用于外层与内层。
- 从 MSI 直接补入 [client_detailed_mask.svg](../../../public/images/icons/client_detailed_mask.svg)，浏览器断言遮罩 URL、`center center`、`no-repeat` 和 `28 × 28px` 几何。
- [ts6-recording-browser.cjs](../../../artifacts/ts6-recording-browser.cjs) 扩展为取消目录无错误、热键静默、基础状态点、三层头像和 WAV 文件联合验收。19006 隔离静态候选与 2027 均通过，页面和 console error 为 0。
- 完整 `npm test` 为 741/741，TypeScript 和 `git diff --check` 通过，后者只有 CRLF 规范化提示。证据见 [录音浮动菜单截图](../../../artifacts/ts6-recording-floating-menu.png)、[菜单测量 JSON](../../../artifacts/ts6-recording-floating-menu.json) 和 [录音工作区截图](../../../artifacts/ts6-recording-workspace.png)。
- 录音夹具已随频道树嵌套结构和现代文件夹选择器合同更新。点击探针从实际命中的 `node-content` 向上定位 `.channel-item[data-cid]`，取消目录选择改为真实 `AbortError`，不再把浏览器不会返回的 `null` 当作取消。修正后的夹具在 2031 候选和 2027 均通过，两个目标均生成两轮会话、六份 RIFF/WAVE、四类录音状态音，页面与 console error 为 `0`。证据为 [2031 JSON](../../../artifacts/ts6-recording-floating-menu-2031-20261210.json) 与 [2027 JSON](../../../artifacts/ts6-recording-floating-menu-2027-20261210.json)。
- 仍未验证：原版与网页同状态整页图像差分、同一隔离 TS3 的原版双端真实录音和与原生 C++ `RecordingManager` 队列容量的字节级核对。浏览器写盘上限是运行时替代约束。

## Server Snapshot 批量服务器组分配

- 仓库 MSI 的 `assignServerGroupMembers()` 先构造 `version: 1`、`add` 数组和逐项 `vs_group_id`，长度大于 32 的身份写入 `client_uid`，其余写入 `migration`，再调用 `requestServerGroupAssignByIds()`。
- `buildServerGroupAssignRequest()` 恢复同一 JSON 结构，并成为网页运行时批处理的输入合同。长 UID 与短 UID 的分类由测试固定。
- `requestServerGroupAssignByIds()` 统一解析身份并发送 `servergroupaddclient`。成功返回全部 UID，任一成员失败时只新增一条 `batch` 错误并返回空列表，防止把部分成功显示成完整分配。
- Snapshot 部署补上原版进度文案。存在成员时先报告 `Assigning N members to server groups`，完整成功后报告 `Assigned N members to server groups`。
- `server-snapshot.test.ts` 新增请求结构、两成员成功和第二个成员失败三项测试，专项 25/25，完整 `npm test` 744/744。
- 未验证：原版和网页在同一隔离 TS3 上使用相同快照、UID、冲突策略和结果状态完成双端部署对照。

## 通用菜单与录音焦点源码对齐

- MSI `main.analysis.js` 的通用菜单 `Push()` 不自动聚焦，`Pop()` 关闭不回焦触发器。Escape 由 document 级 `keyup` 处理，窗口 `resize` 直接关闭菜单。
- `TS6_ServerRecordingMenu.mounted()` 只启动计时器，模板无 autofocus；完整 `TS6_ServerRecording` 的挂载路径也不主动聚焦根节点。
- [workspace-actions.js](../../../public/js/workspace-actions.js) 的成员、频道和通用菜单已取消打开时首项聚焦，Escape 改为 `keyup`，关闭后不把焦点送回频道行或成员行。
- [recording-workspace.js](../../../public/js/recording-workspace.js) 的浮动菜单和完整工作区已取消主动聚焦。Escape 使用 document `keyup`，resize 直接关闭菜单，热键和菜单的公开启动路径不再传网页私有的 `focus` 参数。
- [recording-state-cue.js](../../../public/js/recording-state-cue.js) 集中实现原版 `stateCueFor()` 的四种迁移：开始、暂停、恢复和停止。首次同步按 `state_synced=false` 静默，后续真实状态变化才播放一次。
- [recording-workspace.js](../../../public/js/recording-workspace.js) 的开始、停止、暂停、恢复和启动失败重建全部经过同一状态 tracker。失败重建使用显式静默同步，不会把校准误报成用户动作。
- [ts6-parity-browser-fixture.cjs](../../../artifacts/ts6-parity-browser-fixture.cjs) 与 [ts6-recording-browser.cjs](../../../artifacts/ts6-recording-browser.cjs) 增加打开前后焦点、Escape `keydown` 保持、`keyup` 关闭、关闭后不回焦、resize 关闭和工作区根节点不聚焦断言。
- 当前通用菜单夹具在 `1280 × 768` 下通过，菜单为 `180.59375 × 378`，菜单和封禁覆盖层 computed animation 均为 `0s`。录音夹具在 2027 通过，两个录音会话生成有效 RIFF/WAVE，页面与 console error 为 0。
- 录音提示音专项测试 6/6 通过，覆盖四种状态迁移、首次同步静默、首次观察到活动状态、失败重建静默、非法状态归一化和单一播放权威。
- 完整 `npm test` 为 750/750，两套 TypeScript 和 `git diff --check` 通过，后者只有 CRLF 提示。
- 2027 连真实生产 TS3 的双访客回归通过成员加入和离开、访客管理菜单隐藏、成员详情、频道详情与窄屏鼠标分区行为。生产 TS3 保持 PID 22828、启动时间 `2026-12-05T15:47:05.0882207+08:00` 和 UDP 9987。
- 未验证：原版与网页同状态整页图像差分、同一隔离 TS3 的双端真实录音，以及原生 C++ `RecordingManager` 队列容量的直接核对。

## 创建频道卡片真实拖放

- 通过。MSI 创建卡片使用 `channel-create` DataTransfer 合同，网页现发送完整数据键，并用真实浏览器拖动产生 `dragstart`、`dragover`、`drop` 和 `dragend`。
- 通过。频道行上 25% 前插、中间 50% 作子频道、下 25% 后插，根树空白投放为 Bottom。根 Bottom 的 wire object 按原版省略 `order`。
- 通过。修复了服务端把“目标 order 为 0 的同父级前插”误判为不可放置的问题，并增加第一个子项前插回归测试。
- 通过。隔离 TS3 读回前插 order 指向新频道，子频道 `pid` 为目标且 order 为 0，后插 order 指向目标，根 Bottom 位于根链末尾。密码和临时/永久频道生命周期字段也通过。
- 通过。测试创建的全部临时频道和临时管理员授权已清理，未操作生产频道。
- 通过。2027 创建卡片浏览器夹具与当前里程碑回归通过。创建拖放夹具现为 18 项，完整 `npm test` 为 781/781，两套 TypeScript 和 `git diff --check` 通过。
- 通过。2027 连接真实生产 TS3 的双访客回归继续通过，生产 TS3 保持 PID 22828、原启动时间和 UDP 9987。
- 通过。长树拖动现保持底部 10% 边缘、200ms 线性 10px 自动滚动。2027 的 60 个溢出频道夹具从顶部持续滚动，移出边缘后停止。
- 通过。隔离 TS3 浏览器回归使用 32 个溢出频道，指针停在树下沿后自动滚动从 `0` 到 `306px`。直接释放在频道行后 `scrollTop` 保持 `306 -> 306`，并创建真实频道。浏览器产生 5 组完整 `channel-create` DataTransfer 键，隔离服读回前插、子频道内插、后插、根 Bottom、密码和生命周期标志全部正确。
- 通过。真实隔离回归清理本轮创建的 39 个频道，页面和 console error 均为 0。最新完整 `npm test` 为 781/781，TypeScript、三份相关 JavaScript 语法和 `git diff --check` 再次通过。
- 通过。多层折叠树成员定位已更新到隔离入口 19004。2027 正式入口、隔离真实成员和四层频道夹具均能展开所有折叠祖先、滚入视口并取得焦点，`1280 × 768` 与 `390 × 844` 均通过。
- 未验证。与原生交互仍待逐项确认的是系统拖动预览的逐帧外观、拖动过程的实际指针反馈和原版/网页同场景动画差分。根 Bottom 非 TS3 错误的静默行为已由浏览器夹具锁定。
- 证据为 [真实拖放脚本](../../../artifacts/ts6-channel-create-drag-live.cjs)、[真实拖放结果](../../../artifacts/ts6-channel-create-drag-live.json)、[2027 拖放夹具](../../../artifacts/ts6-channel-create-drag-browser.cjs) 与 [当前里程碑夹具](../../../artifacts/ts6-current-milestone-browser.cjs)。

## 原生拖拽几何与 DataTransfer 合同

- 通过。MSI 频道拖拽按内容节点中心线判断 `drag_border`。`abs(clientY - centerY) < height / 4` 为内部，否则按中心上下选择前插或后插。指针不经过内容节点时落到后插。[原版实现](../../../../../../.cache/ts6-msi-extract-20261205/TeamSpeak/html/client_ui/main.analysis.js:68138)
- 通过。[tree-selection.js](../../../public/js/tree-selection.js) 已改为内容节点几何，严格使用四分之一高度边界，行内折叠和操作控件继续使用内容节点几何，外层空白落到后插。
- 通过。频道拖动图像继续取发起拖动的内容按钮，并使用原版相对指针偏移。新增 `event.target === event.currentTarget` 守卫，嵌套元素不会启动树拖拽。
- 通过。客户端 `text/plain`、`x-ts-dnd-type/client` 和 `x-ts-dnd-type-id` 使用原版 `client` 类型，并补齐 `x-ts-client/<id>`、`x-ts-channel/<id>` 与客户端当前频道 ID。连接处理器字段由统一接口提供，当前单连接环境为 `0`。
- 通过。`drop` 使用最近一次 `dragover` 得到的位置，对应原版保存的 `drag_border`。网页不再向 `DataTransfer.dropEffect` 写入原版未显式设置的值。
- 通过。拖拽专项 13/13，完整 `npm test` 787/787，两套 TypeScript、相关 JavaScript 语法和 `git diff --check` 通过，后者只有 CRLF 规范化提示。
- 通过。2027 的 [拖拽浏览器夹具](../../../artifacts/ts6-channel-create-drag-browser.cjs) 18 项和 [当前里程碑夹具](../../../artifacts/ts6-current-milestone-browser.cjs) 12 项继续通过。生产 TS3 保持 PID 22828、启动时间 `2026-12-05T15:47:05.0882207+08:00` 和 UDP 9987。
- 未验证。浏览器系统拖动幽灵的逐帧外观仍需操作系统级捕获。投放后的成员和频道失败已按原版逐项发送并即时显示，频道与昵称的 F2 行内重命名及编辑期拖拽守卫已在下一节通过真实隔离 TS3 回归。网页保留的键盘菜单和 ARIA 语义属于额外可访问能力。

## F2 行内重命名与服务器错误通知

- 通过。MSI 的全应用 `keyup` 只在无 Alt、Shift、Ctrl、Meta 时处理 F2，并把当前详情项设为 `renameFlag`。频道上限 40，本人昵称上限 30。Enter 提交，Escape 和 blur 取消，进入和退出后延迟 50ms 聚焦。
- 通过。频道行编辑期间保持行 `draggable=true`，在 `dragstart` 中设置 `effectAllowed="none"`、`preventDefault()` 和 `stopPropagation()`。真实浏览器夹具确认编辑时拖拽被取消。
- 通过。`artifacts/ts6-real-f2-rename.cjs` 在隔离 TS3 上验证频道编辑自动聚焦、40 字符截断、Enter 服务端读回、Escape 取消、blur 取消后焦点回到详情、Alt+F2 忽略、编辑中拖拽阻止、本人昵称 30 字符、服务端昵称读回和权限移除后的拒绝路径。
- 通过。原版 `_onServerError` 保留 TS3 返回正文，存在额外消息时追加 ` (extraMessage)`，正文为空时才使用大写八位十六进制代码。网页已移除把 `2568` 和 `insufficient client permissions` 改写成 `Permissions error` 的分支。
- 通过。原版 Error Toast 正文使用主前景色。网页增加 `.ts-notification-error .ts-notification-text` 覆盖，保持主文字色。
- 通过。原版同标题通知同时搜索当前可见和待处理队列。网页现在对 `pendingNotifications` 执行同一合并，保留累计次数，并使用原版 `notification-appear-alt` 进入和离开状态。
- 通过。错误音效只在通知首次真正显示时播放，已有可见项和待处理项合并不重复播放。网页只在创建可见 Error 卡片时触发 `log/logError` 路由。
- 已验证。真实拖放回归中首批成员移动和首个频道移动分别被 TS3 以 `2568` 拒绝，后续选择项继续处理。页面显示原始正文 `insufficient client permissions (id=2568)`，标题为 `An error occurred`，后续真实移动和频道层级读回均通过。
- 证据为 [F2 真实回归](../../../artifacts/ts6-real-f2-rename.cjs)、[F2 结果](../../../artifacts/ts6-real-f2-rename.json)、[真实拖放回归](../../../artifacts/ts6-real-tree-drop.cjs) 与 [真实拖放结果](../../../artifacts/ts6-real-tree-drop.json)。
- 已验证。完整 `npm test` 为 790/790，两套 TypeScript 和 `git diff --check` 通过，后者只有 CRLF 规范化提示。2027 双访客真实 TS3 回归通过，生产 TS3 保持 PID 22828、原启动时间及 UDP 9987。
- 未验证。系统拖拽幽灵的逐帧外观和原版/网页同场景拖动录像仍在视觉终验队列中。

## 头像、徽章、组继承与频道 Banner

- 通过。子代理从 MSI `main.analysis.js` 确认 `flagAvatar` 是字符串，客户端头像和签名徽章通过原生桥解析，频道 Banner 有静态首帧、失败回退和三种缩放模式，频道组可以显示继承来源。
- 通过。[protocol.ts](../../../server/src/protocol.ts) 和 [metadata.ts](../../../server/src/metadata.ts) 已把 `client_flag_avatar` 从布尔值修正为字符串，避免已经到达的原始属性被错误转换。
- 通过。[ts-details.js](../../../public/js/ts-details.js) 只把浏览器可加载的媒体作为图片。头像字段按原版优先级选择，无法解析的 `tsic://`、`ts3image:`、脚本 URL、伪 SVG data URL 和裸徽章 UUID 全部回退。
- 通过。频道 Banner 支持 `bannerMode=1` 的 `max-height: 300px`、`bannerMode=2` 的全宽模式、加载失败默认 Banner。成员头像存在时生成模糊头像背景，并在失败时回退到 `client_placeholder`。
- 通过。成员详情逐行显示频道组和服务器组图标、名称、类型和“继承自某频道”。频道真实图标可由 `prepareServerIcon()` 异步解析。
- 通过。[main.js](../../../public/js/main.js) 在服务器身份变化时重建详情视图，重连到不同服务器不会再沿用首次创建的 `serverId`。
- 通过。完整 `npm test` 为 `800/800`，两套 TypeScript、JavaScript 语法和 `git diff --check` 通过。
- 通过。2027 浏览器夹具覆盖 Banner 模式、头像成功加载、私有协议头像回退、徽章、组继承，以及原有频道菜单、组操作、拖拽、通知、封禁和移动布局。证据为 [成员媒体截图](../../../artifacts/ts6-parity-web-member-media-groups-fixture.png) 和 [频道详情截图](../../../artifacts/ts6-parity-web-channel-details-fixture.png)。
- 通过。2027 网桥只重启至 PID 43236，生产 TS3 保持 PID 22828、UDP 9987。前端夹具重启后再次通过。
- 未验证。浏览器不能从现有多数 TS3 行直接取得自定义头像文件、opaque myTeamSpeak 头像、官方徽章目录图片和签名验证结果。该能力需要专用资源代理或 myTeamSpeak/native bridge；当前实现明确占位或隐藏。

## 频道容量三态图标与 2027 回归增量（2026-12-09）

- 通过。仓库 MSI 的频道图标优先级已恢复为密码、满员、默认、普通四分支，前两项按基础层和状态层顺序渲染。源码位置为 `main.analysis.js:48029`、`:52706` 和 `:67339`。
- 通过。[channel-capacity.js](../../../public/js/channel-capacity.js) 现在返回 `channel-yellow`/`channel-status-restricted` 与 `channel-red`/`channel-status-full` 两层合同，并保留默认和普通单一图标。
- 通过。[main.js](../../../public/js/main.js) 的频道树已使用原版连字符 `name`、`tsv-icon`、`tsv-icon-stack`、`tsv-item-icon-stack` 和密码叠层 `tsv-icon-portrait`。满员层实际为 `22 × 22` 且与基础层同起点，密码层实际为 `38 × 22` 并左移 `8px`。
- 通过。[teamspeak.css](../../../public/css/teamspeak.css) 修正了浅色主题级联，`--tsv-icon-shaded-bg` 最终保持原版 `#3b0808`。此前通用主题规则会把默认频道和锁图标中心覆盖为 `#ebebeb`。
- 已修复。2027 回归发现成员详情调用不存在的 `workspaceActions.prepareServerIcon`，导致详情区空白。服务图标请求现统一经过 [main.js](../../../public/js/main.js) 的 `requestServerIcon()`，成员详情、组图标和详情视图共用同一请求边界。
- 已验证。原版 TS6 与 19007 网页同时连接隔离 TS3，满员和密码基础层名称、状态层名称、DOM 顺序与实际布局矩形一致，页面错误为 0。证据见 [双端结果](../../../artifacts/ts6-channel-capacity-native-web.json)、[满员网页截图](../../../artifacts/ts6-channel-capacity-full-web.png) 与 [密码网页截图](../../../artifacts/ts6-channel-capacity-password-web.png)。
- 已验证。2027 使用真实生产 TS3 的两名访客完成成员加入和离开、访客管理入口隐藏、八行连接信息、四行趋势历史、密语子菜单、成员详情、频道详情、Server Information、760px 鼠标分区和正常退出。
- 已验证。完整 `npm test` 为 819/819，两套 TypeScript、`main.js` 与 `channel-capacity.js` 语法和 `git diff --check` 通过。生产 TS3 PID 22828 与 UDP 9987 未停止或重启。
- 仍未验证。频道树 hover 变换、详情摘要图标是否使用容量叠层、系统拖动幽灵和完整原版/网页同状态整页差分尚未证明。

## 频道树滚动条占位与行几何复核（2026-12-09）

- 通过。原版真实运行态在 `854 × 521`、DPR 1.5 下测得频道树 `289px`、频道行 `x=280`、`width=261px`，树滚动容器计算内边距为 `0 8px 0 10px`，并保持纵向滚动区域。网页以 `padding: 0 10px` 加 `scrollbar-gutter: stable` 让 Chromium 形成相同滚动槽。
- 通过。隔离候选 `19007` 和 2027 均测得频道行 `x=280`、`y=207`、`width=261`、`height=44`。密码叠层仍为 `38 × 22`，满员叠层、普通图标、首击不跳成员页、300ms 内双击加入及四层折叠后的成员定位继续通过。
- 通过。静态测试锁定 `289px` 树宽、`261px` 行宽、旧 `459/500px` 默认值迁移、`padding: 0 10px` 和稳定滚动槽。频道容量与详情位置专项为 16/16，证据见 [隔离候选结果](../../../artifacts/ts6-channel-row-current.json)、[2027 结果](../../../artifacts/ts6-2027-channel-row-current.json) 和 [原版布局快照](../../../artifacts/ts6-native-layout-current.json)。
- 未验证。不同主题、滚动条可见状态及每一层嵌套频道的纵向起点、缩进、spacer 和 banner 仍需逐项采集，因此本项不能作为 F04 整体完成证据。

## 频道 Avatar、ChannelMask 与组合状态（2026-12-09）

- 通过。原版 `channelIcons` 的密码优先于满员，随后是默认和普通。`channelAvatar` 只由真实频道图标 URL 提供，`channelMask` 固定使用 `ChannelMask`。[源码](../../../../../../.cache/ts6-msi-extract-20261205/TeamSpeak/html/client_ui/main.analysis.js:48038)
- 通过。[main.js](../../../public/js/main.js) 支持直接 URL 和异步 `iconId` 两条头像路径。直接 URL 在节点挂入前也能完成，异步结果仍对频道 ID 和节点连接状态作二次校验。
- 通过。[workspace-actions.css](../../../public/css/workspace-actions.css) 删除普通频道 Avatar 的灰色滤镜和 `0.8` 透明度，使用原版 [channel_mask.svg](../../../public/images/icons/channel_mask.svg)、居中 mask 和 `no-repeat`。
- 通过。[ts6-tree-presentation-current.cjs](../../../artifacts/ts6-tree-presentation-current.cjs) 验证同一 `iconId=1000` 请求去重、失败 `iconId=1001` 不生成 Avatar 且保留基础图标、头像最后叠层、密码与满员两种状态层顺序和实际几何。
- 通过。原版与网页在 `854 × 521`、DPR 1.5 下连接同一隔离 TS3。密码状态两端为 `channel-yellow`、`channel-status-restricted`、`tsv-icon-portrait`、头像最后，状态层 `38 × 22` 且左移 `8px`。满员状态两端为 `channel-red`、`channel-status-full`、头像最后，状态层 `22 × 22`。
- 通过。两端 Avatar 都是 `22 × 22`，加载后的自然尺寸也是 `22 × 22`，mask position 为 `50% 50%`，mask repeat 为 `no-repeat`，filter 为 `none`，opacity 为 `1`。[双端结果](../../../artifacts/ts6-channel-avatar-states-live.json)
- 未验证。原版截图中的行焦点或悬停边框与网页普通行不同，整行和图标裁剪仍有背景、抗锯齿和状态差异。当前证据证明源码合同与组合层几何，不证明整页零像素差异。[差分结果](../../../artifacts/ts6-channel-avatar-states-diff.json)

## PermissionGroups 独立控制值与真实权限写回（2026-12-09）

- 通过。[server-permissions.ts](../../../server/src/server-permissions.ts) 的 `ownPermissionValues()` 现在始终检查缓存缺口，当缓存缺少核心控制权限时，用真实 TS3 `permget` 精确补读。实现只查询缺口，不为全部 248 项无条件增加查询。
- 通过。[server-permissions.test.ts](../../../server/src/server-permissions.test.ts) 新增专项测试，精确验证 `permget permsid=b_permission_modify_power_ignore`，并验证补读后报告恢复 `editable:true`。服务器组权限专项 16/16 通过。
- 通过。[workspace-actions.js](../../../public/js/workspace-actions.js) 的两个权限组工作区现向统一权限行组件注入 `openRowMenu`、`openOptionsMenu` 和 `showIcon`，真实右键菜单使用 `.workspace-action-menu[data-view="permission-row"]`，菜单与权限操作接管同一套工作区框架。
- 通过。隔离 TS3 的 `19007` 候选完成真实五步矩阵。`Add Negate Flag` 读回值 `23`、Negate 开、Skip 关。`Add Skip Flag` 读回值 `23`、Negate 开、Skip 开。`Remove Negate Flag` 读回值 `23`、Negate 关、Skip 开。`Remove Skip Flag` 读回值 `23`、Negate 关、Skip 关。`Remove Permission` 读回权限不存在。
- 通过。浏览器实际捕获 5 个 `serverPermissionEdit` 帧，服务端逐项回读与 UI 操作一致。测试身份、控制器组、目标组和数据库条目均已清理，脚本最终结果为 `{"passed":true,"cleanupPassed":true,"error":null}`。
- 已验证。真实菜单顺序为 `Remove Permission`、已授予时继续显示 `Add Negate Flag` 或 `Add Skip Flag`、`Copy Permission Name`。隔离服实测菜单约 `172 × 122 CSS px`，内容项 `170 × 30`，字体 `450 15px / 19px`，圆角 `8px`，背景使用原版动态主题渐变。
- 已确认源码合同。原版 MSI 的 PermissionGroups 权限行 `showContextMenu()` 只检查 `scope.isLoaded`，模板也只按 `isLoaded` 显示 Add/Remove。网页对应门控使用同一合同，最终写入由 TS3 权限决定。[原版源码](../../../../../../.cache/ts6-msi-extract-20261205/TeamSpeak/html/client_ui/main.analysis.js:75045)
- 证据为 [隔离服服务器组权限结果](../../../artifacts/ts6-isolated-server-permissions-results.json) 与 [真实权限行菜单截图](../../../artifacts/ts6-server-permission-menu-19007.png)。本批只覆盖服务器组权限作用域和相关菜单行为，F04 仍列为进行中。

## 权限 FIFO、权威失败回退与 2027 ServerLog 几何复核（2026-12-09）

- 通过。[session.ts](../../../server/src/session.ts) 把同一连接的权限读取、写入和等待中的同作用域读取串成单一 FIFO。排队任务真正开始前再次核对当前 SDK Client 和在线状态，连接切换后旧 Client 上的后续命令不会发送。
- 通过。权限写入失败回复现在区分 `disconnected`、`denied`、`timeout` 和 `outcomeUnknown`，携带可用的 TS3 数字错误码，并在连接仍有效时重新读取同一作用域。明确拒绝后的报告成为 UI 恢复依据，不再只凭旧输入猜测。
- 通过。[server-permissions.ts](../../../server/src/server-permissions.ts) 始终检查 NeededPermissions 缓存缺口，只对本批缺失的 grant 值执行精确 `permget`。缓存不完整时不会再把所有权限行误判为只读。
- 已验证。隔离 TS3 `19007` 把目标组所需修改能力提高到 `100`，浏览器把 `i_client_talk_power` 从 `23` 写入 `24`。TS3 真实返回 `2568`，WS 回复为 `failure:"denied"`、权威报告值仍为 `23`，UI 恢复旧值，且只发出一次编辑请求。
- 已验证。浏览器断言原版资源对应文案 `insufficient client permissions`。证据为 [真实拒绝 JSON](../../../artifacts/ts6-web-permission-denied-19007.json) 与 [截图](../../../artifacts/ts6-web-permission-denied-19007.png)，测试最终 `passed:true`、`cleanupPassed:true`。
- 已修复。竞态测试桩缺少 SDK 的 `CommandTimeoutError` 导出，导致 6 项既有权限移动测试无法编译。补齐同一错误类后，相关专项 6/6 恢复通过。
- 已验证。完整 `npm test` 为 `872/872`，两套 TypeScript 和 `git diff --check` 通过，空白检查只有 CRLF 规范化提示。
- 已修复。2027 的 Server Information 打开时仍受用户自定义频道宽度限制，把右侧工作区从原版 `x=729` 挤到 `x=559`。[server-information.css](../../../public/css/server-information.css) 现按“两栏、右侧固定 295px”展开频道区，不再让保存的窄树宽压缩原版工作区。
- 已验证。2027 在 `1024 × 625`、DPR 1.25 下重新得到 Event 工作区 `{x:729,y:119,width:295,height:506}`、导航 `{x:739,y:127,width:275,height:74}`、搜索 `{x:739,y:167,width:207,height:26.65625}` 和 55px 页脚，页面错误为 0。证据为 [2027 ServerLog JSON](../../../artifacts/ts6-2027-server-log-smoke.json) 与 [截图](../../../artifacts/ts6-2027-server-log-1024x625.png)。
- 已验证。2027 网桥只切换为 PID `27752`，生产 TS3 保持 PID `22828`、UDP 9987 和原启动时间。真实双访客回归通过成员进出、访客管理隐藏、连接趋势、详情、密语、Server Information、760px 鼠标首击和双方退出。

## 组目录权限独立监听与空目录判权（2026-12-09）

- 已确认原版把 `b_virtualserver_servergroup_list`、`b_virtualserver_channelgroup_list` 与两项 `*_permission_list` 分开监听。目录撤权时保留现有 `server_groups` / `channel_groups`，只切换 `canAccessList` 错误状态；恢复后自动重新渲染，无需重开权限工作区。
- [server-permissions.ts](../../../server/src/server-permissions.ts) 现在先读取四项控制权限，再按作用域读取目录。列表命令成功但没有返回任何组时，按 TS3 必有 Guest/Admin 等默认组的事实判定该目录不可用，保留上一版组数组并将对应 `groupListPermissions` 置为 `false`。
- 目录读取使用 `allowEmpty` 接收 TS3“成功但无通知行”的响应，避免把可恢复的撤权误判成永久格式错误。服务器组和频道组分别判断，互不清空另一作用域。
- [permission-groups-workspace.js](../../../public/js/permission-groups-workspace.js) 的快照路径读取 `groupListPermissions`，在撤权时更新目录能力和原版错误状态，保留内部已知组；恢复时清除错误状态并使用新目录。
- [server-permissions.test.ts](../../../server/src/server-permissions.test.ts) 新增服务器组空列表、频道组无通知空响应、分别保留另一作用域和错误控制值测试。[permission-groups-watch.test.ts](../../../server/src/permission-groups-watch.test.ts) 覆盖独立目录权限变化。[server-permissions-workspace.node-test.mjs](../../../scripts/server-permissions-workspace.node-test.mjs) 覆盖快照撤权不得清空已知组。
- 真实隔离 TS3 `19013` 浏览器回归通过两个作用域。服务器组撤权和恢复均收到 `permissionGroupsChanged source=catalog`。频道组撤权在并发目录刷新中直接落到 `capabilities.list=false`，页面显示 “You do not have permission to view groups”，恢复后收到 `catalog` 事件并重新显示组行。两个作用域均未关闭权限工作区。
- 完整 `npm test` 通过 `894/894`，两套 TypeScript 和 `git diff --check` 通过，后者只有 CRLF 规范化提示。
- 2027 只重启网页网桥至 PID `13048`，生产 TS3 持续为 PID `22828`、启动时间 `2026-12-05T15:47:05.0882207+08:00` 和 UDP `9987`。2027 双访客真实回归通过成员进出、访客管理隐藏、成员详情、频道详情、760px 鼠标首击和双方退出。
- 证据为 [隔离角色与目录状态](../../../artifacts/ts6-permission-catalog-watch-19013.json) 与 [隔离权限工作区截图](../../../artifacts/ts6-permission-catalog-watch-19013.png)。
- 未验证。原版 TS6 当前已在同一隔离服打开 Permissions 工作区，但本轮新增的撤权/恢复截图仅来自网页真实浏览器；原版行为由 MSI `main.analysis.js` 和 `NeededPermissions` 状态路径确认，后续视觉终验仍需用同一临时角色做双端逐帧对照。

## Settings Appearance 语言重启流程

- F07 已按仓库 MSI 源码实现语言重启提示。语言在提示出现前写入 `application.language`。Cancel、Escape 和外部点击只关闭提示，不回滚语言。Confirm 执行一次网页重载。
- 提示复用原版 `tsv-user-input-dialog` 结构，左边缘为选择器右边界减 `200px`，顶边与选择器顶部对齐，内层宽度 `200px`，初始焦点位于 Cancel，没有确认复选框。
- 浏览器回归在 `19013` 和 2027 上使用 `1024 × 625`、DPR 1.5。深色与白色主题均通过，console error 为 0。2027 回归期间生产 TS3 PID 22828 和隔离 QEMU PID 19652 的启动时间未变化。
- 页面卸载时取消未完成的视频编码器目录请求，避免正常刷新产生虚假 fetch 错误。完整测试 `901/901`，两套 TypeScript、相关 JavaScript 语法和 `git diff --check` 通过。
- 证据为 `artifacts/ts6-language-restart-dialog-web-dark.png`、`artifacts/ts6-language-restart-dialog-web-light.png` 和 `artifacts/ts6-language-restart-dialog-web.json`。
- 未验证。原版与网页同滚动位置、同焦点状态的语言重启提示原始像素差分尚未采集。

## Settings Notifications 高级项菜单与确认框

- 通过。原版通知设置的右键菜单和 Hide Advanced 确认框已按 MSI 源码恢复为 `.ts-context-menu`、`.tsv-tool-menu`、`li.tsv-item` 和 `.tsv-item-content` 结构，取消网页近似按钮和错误容器。
- 通过。菜单外层 `171.328 × 31.328`、内层和动作行 `170 × 30`，确认框外层 `201.328 × 150`、内层 `200 × 148.656`、Cancel 行 `200 × 30`、Confirm `180 × 26`，均使用原版双色渐变、边框、圆角、阴影、模糊和文字层级。
- 通过。菜单和确认框使用绝对定位，背景、图标、10px 图文间距、`scale(1.15)` 图标悬停、`pre-line` 警告说明和 `item_close` 取消图标均按原版合同实现。
- 通过。[notifications-settings.browser.mjs](../../../scripts/notifications-settings.browser.mjs) 在 `854 × 521`、DPR 1.5 下用与原版相同的行右侧坐标触发菜单。网页为 `x=674.672, y=294`，原版为 `x=672.667, y=282`。横向差约 `2 px`，纵向来自两端的事件滚动位置不同。
- 通过。19013 与 2027 通知专项均通过，覆盖白/深主题、菜单、显示高级、无操作、确认框、声音路由、持久化、macOS 分支和 API 外点关闭。页面和 console error 为 0。
- 通过。完整 `npm test` 为 `904/904`，两套 TypeScript 和 `git diff --check` 通过。
- 未验证。原版与网页仍需在相同滚动位置和相同选中事件行上生成整页像素差分。本轮证据覆盖组件结构、计算样式、尺寸和触发方向。
- 证据为 [网页菜单](../../../artifacts/ts6-notification-menu-web-854x521-light.png)、[菜单数据](../../../artifacts/ts6-notification-menu-web-854x521-light.json)、[网页确认框](../../../artifacts/ts6-notification-hide-advanced-dialog-web-854x521-light.png)、[确认框数据](../../../artifacts/ts6-notification-hide-advanced-dialog-web-854x521-light.json)、[原版菜单](../../../artifacts/ts6-msi-native-notification-menu.png) 与 [原版确认框](../../../artifacts/ts6-msi-native-notification-hide-advanced-dialog.png)。

## Whispers 类型记忆、组目标同步与 2027 回归（2026-12-09）

- 已确认。原版在列表目标与组目标之间切换时只改变 `type`，不会清空另一类目标。[whisper-lists.js](../../../public/js/whisper-lists.js) 现已把活动类型写入同步存储，切回组模式时恢复服务器组 ID、范围和名称，切回列表模式时保留实时目标。
- 已修复。[whisper-sync.ts](../../../server/src/whisper-sync.ts) 的组目标同步合同允许 `serverName`。此前真实隔离服第 4 次写入会被字段校验拒绝。
- 已对齐。原版组选择菜单过滤 `type === 0` 和 `type === 2`。网页目录归一化保留数字 `type` 并应用同一过滤，专项测试 4/4。
- 已对齐。原版新建密语列表遇到同名时依次生成 `New Whisperlist (1)`、`New Whisperlist (2)`。网页加入相同自动编号，专项测试 5/5；隔离候选和 2027 的浏览器设置运行时均读取五种中英文名称并验证成功。
- 已验证。隔离 TS3 与 2027 分别通过真实浏览器重连测试。频道目标与组目标同时保存，列表模式保留组目标，重连后恢复列表模式及组目标，测试列表随后删除。
- 已验证。原版 TS6 的真实 Windows 指针从组模式切到客户端与频道模式，再切回组模式，服务器组和所有频道目标保持。证据为 [原版指针结果](../../../artifacts/ts6-msi-native-whisper-type-real-pointer.json)。
- 证据为 [隔离结果](../../../artifacts/ts6-whisper-target-mode-live.json)、[2027 结果](../../../artifacts/ts6-whisper-target-mode-live-2027.json) 与重连前后截图。
- 仍待架构补齐。网页当前只有单连接，不能像原版一样列出并读取其他在线服务器的组目录。myTeamSpeak 云密语列表同步和官方邀请短链接仍未接入。

## 真实断线成员残留修复（2026-12-09）

- 已修复。[session.ts](../../../server/src/session.ts) 现在把 TS3 `clientLeave.reasonID=0` 作为真实断开立即删除成员缓存并广播 `clientLeave`。`reasonID=1/2` 继续表示频道或订阅视图边界变化，保留成员并等待 `clientlist` 权威校正。
- 已修复。旧逻辑把 `0/1/2` 一起当成视图切换。普通访客没有读取服务端成员列表的权限时，校正返回 `2568 insufficient client permissions`，离开成员因而长期残留。
- 已增加回归。[session.test.ts](../../../server/src/session.test.ts) 覆盖 `reasonID=0` 立即移除、`reasonID=1/2` 保留、永久离开原因和事件快照顺序。另把 `clientlist` 明确返回 `2568 insufficient client permissions`，验证 `reasonID=1/2` 时成员保留且后续移动仍更新，`reasonID=0` 时权限失败不能撤销真实断开。
- 已通过。独立 `2028` 调试网桥连接真实生产 TS3，两个浏览器客户端先后加入，B 点击断开后 A 收到 `clientLeave { id: B, reasonID: 0 }`，A 的成员行在 `527 ms` 后从 DOM 消失，页面错误为空。测试完成后临时 `2028` 网桥已停止且没有保留监听端口。证据为 [真实断线结果](../../../artifacts/ts6-2028-real-client-leave-regression.json)。
- 已通过。PID `49052` 的 2027 入口重新完成双访客真实回归，成员加入和离开、访客管理隐藏、成员详情、频道详情、窄屏鼠标和双方退出全部通过。证据为 [2027 真实断线结果](../../../artifacts/ts6-2027-real-client-leave-regression.json)。
- 已通过。完整 `npm test` 为 `990/990`，两套 TypeScript 和 `git diff --check` 通过。`tsconfig.json` 没有构建污染。证据为 [完整测试日志](../../../artifacts/ts6-client-leave-full-test-20261209.log)。
- 已通过。2027 网页网桥从 PID `55832` 单独切换至 PID `49052`，启动时间为 `2026-12-09T22:32:13.3113930+08:00`。`/api/config` 返回 `serverAddressLocked:true`，完整双访客回归的成员进出、访客管理隐藏、成员详情、频道详情、窄屏鼠标和双方退出均为通过。
- 未改变。生产 TS3 继续为 PID `22828`、原启动时间 `2026-12-05T15:47:05.0882207+08:00` 和 UDP `9987`。隔离 QEMU 继续为 PID `19652`。
- 已通过独立复核。R67.2 重新运行三项权限失败回归、完整 `session.test.ts`、2027 双访客真实回归、两套 TypeScript 和 `git diff --check`，CP-67.1 至 CP-67.5 全部通过。记录见 [review.md](review.md)。
- 已通过。隔离候选 `19013` 已从监听 PID `7612` 更新为包装进程 PID `32560`，实际监听进程为 PID `48960`。同一隔离 TS3 的双访客真实回归通过，客户端 `1857/1858`、离开原因 `0`，成员行在 `186 ms` 后移除，页面错误为空。证据为 [隔离 19013 真实断线结果](../../../artifacts/ts6-isolated-19013-client-leave-upgrade.json)。
- 未验证。原版 TS6 与网页仍需在同一隔离 TS3 上增加成员离开时详情栏清空、选中状态、动画和通知声音的两端逐帧对照。

## 自己切频道后的详情续接（2026-12-09）

- F04 新增源码合同。原版只在右侧详情原本打开、旧频道和新频道有效、事件没有 invoker 且移动对象为自己的客户端时，把详情切到新频道。[main.js](../../../public/js/main.js) 已把 `invokerID=0` 与空 invoker 文本归一化为自移动，并保持详情关闭状态不被改写。
- F04 新增事件顺序合同。成员模型先更新频道，再写服务器活动和移动前频道聊天行，随后播放提示音并重绘。[server-event-model.node-test.mjs](../../../scripts/server-event-model.node-test.mjs) `25/25` 锁定该顺序，[notification-runtime-wiring.node-test.mjs](../../../scripts/notification-runtime-wiring.node-test.mjs) `9/9` 继续覆盖原生声音分支。
- F04 新增静态合同测试，[ts-details-location.node-test.mjs](../../../scripts/ts-details-location.node-test.mjs) `8/8` 锁定事件归一化、详情门控、旧/新频道条件和渲染顺序。
- F04 新增真实服务端回归。2027 客户端 `350/351` 与隔离客户端 `1867/1868` 都通过成员离开、同 UID 重绑、详情打开时自移动跟随、详情关闭时自移动不打开、760px 鼠标首击和双方退出。两次自移动在两端均为 `invokerID=0`。
- 回归脚本在两次真实切频道之间等待 `15,000 ms`，避免 TS3 `524 client is flooding`。证据为 [2027 JSON](../../../artifacts/ts6-2027-departed-member-detail-regression.json) 与 [隔离 JSON](../../../artifacts/ts6-isolated-self-channel-move-details.json)。
- 完整 `npm test` 通过 `995/995`，两套 TypeScript、相关 JavaScript 语法、`git diff --check` 和 `tsconfig` 污染检查通过。生产 TS3 PID `22828`、启动时间和 UDP `9987` 保持连续。
- 未验证。原版与网页仍需在同一窗口、DPR、焦点、选中成员和声音输出设备下，对离开详情保留、同 UID 重绑与自移动详情切换做逐帧录像和像素差分。

## 自移动事件竞态与双环境真实回归（2026-12-10）

- 已确认原版合同。`HandleClientMove` 在 [main.analysis.js](../../../../../../.cache/ts6-msi-extract-20261205/TeamSpeak/html/client_ui/main.analysis.js:35467) 先更新客户端频道，`35503-35507` 明确跳过自己的客户端进入成员聊天记录，`35512` 最后触发移动事件和结构重绘。自移动详情跟随条件位于 `21935-21938`。
- 已修复后端等待窗口。[session.ts](../../../server/src/session.ts) 的 `SELF_MOVE_EVENT_CONFIRM_TIMEOUT_MS` 从 `250` 调整为 `750`，只作为旧网桥未转发 `clientMoved` 时的 fallback；真实事件到达时立即确认。[session.test.ts](../../../server/src/session.test.ts) 同时覆盖事件优先和 `750 ms` fallback。
- 已修复前端移动起点与声音幂等。[main.js](../../../public/js/main.js) 在发送 `join` 后保存 `pendingSelfMoveOrigin`，`clientMoved` 用 `targetCid` 匹配并读取 `sourceCid`，因此 `joined` 提前把当前频道改为目标频道时仍能保留旧频道聊天路由。成功路径标记一次提示音处理，避免后续 `clientMoved` 重播；失败和断线立即清理，旧网桥只发送 `joined` 时由 `1,500 ms` 定时器清理。[ts-details-location.node-test.mjs](../../../scripts/ts-details-location.node-test.mjs) 新增两种顺序、声音幂等和 fallback 清理合同，专项 `11/11`。
- 已修复回归产物。[ts6-parity-2027-guest-smoke.cjs](../../../artifacts/ts6-parity-2027-guest-smoke.cjs) 现在保存原始 `joined`/`clientMoved` 帧顺序，用真实 `joinedChatText` 生成结果，并通过 `TSWEB_RESULT_FILE` 原子写入 JSON。此前最终对象引用不存在的 `movedChatText`，会在断言完成后才失败而不留下结果。
- 首轮真实回归暴露并保留了失败证据。2027 `joined → clientMoved` 顺序在 `15 ms` 内播放两份切频道音，旧网桥 `joined`-only 路径还会残留移动起点。独立复核 R69.1 因此判为 `fail`。
- 修复后通过 2027 真实生产 TS3。客户端 `371/372`，同 UID 重连 `373`；第一轮 `joined → clientMoved`、第二轮 `clientMoved → joined`，聊天路由分别保持旧频道 `1` 和 `50`，每轮恰好一份切频道音，首轮 `notificationSuppressedByJoined:true`。详情跟随、成员行移除、窄屏鼠标和双方退出通过，页面错误为空。证据为 [2027 复检 JSON](../../../artifacts/ts6-2027-client-move-race-regression-20261210-recheck.json)。
- 修复后通过隔离 TS3。客户端 `1877/1878`，同 UID 重连 `1879`；两轮均为 `clientMoved → joined`，聊天路由分别保持旧频道 `1` 和 `2`，每轮恰好一份切频道音，其余交互与页面错误检查通过。证据为 [隔离复检 JSON](../../../artifacts/ts6-isolated-client-move-race-regression-20261210-recheck.json)。
- 修复后完整 `npm test` 为 `1001/1001`，两套 TypeScript、JavaScript 语法、`git diff --check` 和 `tsconfig` 污染检查通过。证据为 [完整测试日志](../../../artifacts/ts6-client-move-race-full-test-20261210-recheck.log)。
- 未验证。原版和网页尚未同帧录制两种事件顺序下的频道切换动画、声音起播时间和详情栏过渡，因此本次完成源码合同与真实功能回归，不声明视觉零差异。

## 服务器级连接信息与权限降级（2026-12-10）

- 已通过。原版 `requestServerConnectionInfo` 已落实到 [connection-info.ts](../../../server/src/connection-info.ts)、[protocol.ts](../../../server/src/protocol.ts)、[session.ts](../../../server/src/session.ts) 与 [main.js](../../../public/js/main.js)。后端发送 `serverrequestconnectioninfo`，同时以窄范围数据包观察器捕获 TS3 的私有 `notifyserverconnectioninfo`，不消费 SDK 原有数据包处理。源码证据已写回 [原生 API 清单](ts6-web-native-api.csv)，专项为 `22/22`。
- 已通过。服务器响应字段按原版连接状态子集映射，64 位计数继续以字符串保留精度。缺失字段只进入 `unavailable`，不使用零值伪造。
- 已通过。没有 `b_virtualserver_connectioninfo_view` 时 TS3 返回 `2568`。后端仅对该 SDK `ServerError` 降级为己方 `getconnectioninfo`，结果标记为 `source:"memberConnectionInfo"` 并缓存该降级决定 30 秒；其他服务端错误、传输错误和超时继续抛给调用方。成功、错误、超时和降级前都会恢复原 `onPacket` 观察器，同一 Client 串行执行且失败释放队列。
- 已通过。底栏已改为请求服务器级连接信息，打开状态按约 1 Hz 周期采样。真实浏览器中没有成员右键 `connectionInfo` 请求混入底栏采样，页面错误为空。
- 已验证。隔离 TS3 `19985` 的降级路径客户端为 `1891`，来源 `memberConnectionInfo`，5 次请求得到 4 次详细结果，采样间隔 `1016/1012/1013 ms`。证据为 [降级 JSON](../../../artifacts/ts6-server-connection-info-isolated-20261210.json) 与 [降级截图](../../../artifacts/ts6-server-connection-info-isolated-20261210.png)。
- 已验证。同一隔离 TS3 临时授予默认服务器组连接信息查看权限后，客户端 `1893` 走真实通知路径，来源 `serverRequestConnectionInfo`，5 次请求得到 4 次详细结果，采样间隔 `1014/1029/997 ms`；权限随后撤销成功。证据为 [通知 JSON](../../../artifacts/ts6-server-connection-info-isolated-notification-20261210.json) 与 [通知截图](../../../artifacts/ts6-server-connection-info-isolated-notification-20261210.png)。
- 已验证。生产 TS3 `9987` 的候选 `2032` 客户端 `376` 走权限降级路径，4 次请求得到 4 次详细结果，采样间隔 `1249/1001/1011 ms`，页面错误为空，生产 TS3 保持运行。证据为 [生产 JSON](../../../artifacts/ts6-server-connection-info-production-20261210.json) 与 [生产截图](../../../artifacts/ts6-server-connection-info-production-20261210.png)。
- 已增加专项。`connection-info.test.ts` 覆盖私有服务器通知映射、仅 `2568` 降级、非权限错误透传、捕获超时、观察器恢复、降级缓存、同连接串行、首读失败释放队列和跨连接独立执行；`serverConnectionInfo` 的协议与会话路径由类型检查和浏览器回归共同覆盖。
- 已通过独立复核。R70.2 关闭原请求的四条 Finding：`2568` 只接受 SDK `ServerError`，观察器与串行合同补齐，清单生成器默认从仓库 MSI 可重复解析，`requestServerConnectionInfo` 证据已按当前符号校正。证据为 [专项日志](../../../artifacts/ts6-server-connection-info-r70.2-targeted-20261210.log)、[清单日志](../../../artifacts/ts6-manifests-r70.2-no-args-check-20261210.log) 和 [完整测试日志](../../../artifacts/ts6-r70.2-full-test-20261210.log)。
- 未验证。原版与网页尚未在同一连接下对主图、文件传输输入/输出轨道以及全部可选字段做同状态像素差分。当前不声明连接信息组件零差异。

## MSI 可重复解包与主题刷新续做（2026-12-10）

- 已实现。MSI 来源解析改为只读打开 Windows Installer 数据库，从 `_Streams` 读取内嵌 CAB，再按 `Media`、`Directory`、`Component`、`File` 表用系统 `expand.exe` 恢复文件。每次使用唯一临时目录，完成后清理，不再调用会产生管理安装注册的 `msiexec /a`。[解析器](../../../scripts/lib/ts6-source-resolver.mjs) 与 [Windows 提取器](../../../scripts/windows/extract-ts6-msi.ps1) 已接入无参数清单生成。
- 已通过。连续解包两次的测试现在直接校验 MSI 与 `main.js` SHA-256、基线 `Installer.ProductState=-1`、每次解包前后 HKLM/HKCU Installer 产品键集合不变，以及 `cleanup()` 后提取出的 `main.js` 不存在。专项 `1/1` 通过，耗时约 `78.4 秒`。证据为 [注册副作用专项日志](../../../artifacts/ts6-source-resolver-r70.2-registration-test-20261210.log)。
- 已通过。无参数组件和原生 API 生成器从仓库 MSI 得到 `814` 和 `338` 行；资源检查匹配 `834/849` 个 `client_ui` 文件，资源树 SHA-256 为 `83260949fbe209726609427c3484cd617f794cfc8ab22cd53d0f302848926e91`。证据为 [清单检查日志](../../../artifacts/ts6-manifests-r70.2-no-args-check-20261210.log) 和 [资源检查日志](../../../artifacts/ts6-web-assets-r70.2-msi-write-20261210.log)。
- 已通过。[user-themes.js](../../../public/js/user-themes.js) 现在只在注册表成功响应后进入五分钟缓存；网络失败释放请求槽，下一次选择器刷新会重试；并发请求复用同一请求；样式表失败移除失效 link。专项 `10/10`。证据为 [主题专项日志](../../../artifacts/ts6-user-themes-r70.3-targeted-20261210.log)。
- 已通过。[main.js](../../../public/js/main.js) 在注册表成功但已选主题不存在时关闭 `userStyleEnabled`、清空 `userStyleId`、把原生 `user_style` 恢复为 `null` 并持久化；网络加载失败继续保留用户选择。没有增加原版不存在的后台定时重试器。
- 已在 2027 浏览器验证 Appearance 入口、用户主题开关、空注册表状态、显式 Reload themes、白色主题切换和刷新后持久化；测试后恢复深色主题，页面没有 console error。证据为 [浏览器结果](../../../artifacts/ts6-r70.3-appearance-browser-20261210.json)。
- 完整 `npm test` 通过 `1018/1018`，失败、取消、跳过和待办均为 `0`；两套 TypeScript、四个 JavaScript/脚本语法、PowerShell AST、脚本测试清单和 `git diff --check` 通过，`tsconfig` 污染为零。证据为 [完整测试日志](../../../artifacts/ts6-r70.3-full-test-20261210.log)、[TypeScript 日志](../../../artifacts/ts6-r70.3-typecheck-20261210.log)、[语法日志](../../../artifacts/ts6-r70.3-js-syntax-20261210.log) 和 [静态检查日志](../../../artifacts/ts6-r70.3-static-20261210.log)。
- 已修复 R70.3 的两条 P2。[settings.js](../../../public/js/settings.js) 不再永久锁定首次注册表成功状态；进入、切回或重新打开 Appearance 都经过五分钟缓存检查。注册表成功后会通知主工作区复核当前主题。
- 已实现。[user-theme-preference.js](../../../public/js/user-theme-preference.js) 统一处理主题应用、缺失主题清理和网络失败保留状态。主题不再存在时同时取消样式、关闭 `userStyleEnabled`、清空 `userStyleId`、写入原生 `user_style:null` 并持久化。
- 已增加执行测试。[user-themes.node-test.mjs](../../../scripts/user-themes.node-test.mjs) 现在覆盖 `299,999 ms` 命中、`300,000 ms` 过期、缺失主题清理、网络失败保留和强制刷新删除当前主题，专项 `13/13`。
- 已通过最终 2027 页面回归：设置打开、Appearance 打开、Reload themes、关闭并重新打开后 Appearance 仍可见，空主题文案正常，错误和警告日志为空。证据为 [浏览器结果](../../../artifacts/ts6-r70.3-remediation-browser-20261210.json)。
- 完整 `npm test` 通过 `1021/1021`，失败、取消、跳过和待办均为 `0`；两套 TypeScript 退出码均为 `0`。证据为 [完整测试日志](../../../artifacts/ts6-r70.3-remediation-full-test-20261210.log) 和 [TypeScript 日志](../../../artifacts/ts6-r70.3-remediation-typecheck-20261210.log)。
- 已复核失败。[Review R70.4](review.md) 发现首次启用无 `userStyleId` 时不加载注册表、`disabled` 事件被旧 ID 过滤、刷新结束使用旧 preferences 重绘，以及缺少真实 DOM 链路验证。
- 已修复。Appearance 入口与首次启用路径都会经过五分钟缓存读取；`disabled` 状态直接同步最新开关/picker；注册表刷新结束重新读取当前 preferences。
- 已实现可审计浏览器 harness [user-themes-live.browser.mjs](../../../scripts/user-themes-live.browser.mjs)。2027 实测首次启用、主题选择、强制刷新删除、`299999 ms` 缓存命中、`300000 ms` 精确过期重进和源码哈希全部通过；证据为 [浏览器结果](../../../artifacts/ts6-r70.4-live-browser-20261210.json)、[首次启用截图](../../../artifacts/ts6-r70.4-live-first-enable-20261210.png)、[删除主题截图](../../../artifacts/ts6-r70.4-live-removed-theme-20261210.png) 和 [DOM 快照](../../../artifacts/ts6-r70.4-live-removed-theme-20261210.html)。
- 完整 `npm test` 通过 `1021/1021`，失败、取消、跳过和待办均为 `0`；两套 TypeScript 退出码均为 `0`。证据为 [完整测试日志](../../../artifacts/ts6-r70.4-remediation-full-test-20261210.log) 和 [TypeScript 日志](../../../artifacts/ts6-r70.4-remediation-typecheck-20261210.log)。
- 独立复核已通过。[Review R70.5](review.md) 五个检查点全部为 `pass`，包括 `299999 ms` 缓存命中、`300000 ms` 精确过期、真实按钮/DOM 同步和 2027 源码哈希一致。
- 未验证。当前开发环境没有安装任何第三方用户主题，因此实际扩展样式表加载由执行合同验证，不能用空注册表状态宣称主题卡片和第三方主题页面达到像素一致。

## R71 聊天历史持久化与本地搜索（2026-12-10）

- 已实现。[chat-history.js](../../../public/js/chat-history.js) 为历史数据建立 schema v1，按服务器作用域和本人 UID 分开存储。正常连接优先使用 `serverInfo.uid`；真实 TS3 未返回服务器 UID 时使用服务端计算的连接端点 SHA-256 `whisperScope`，不得把两种环境都描述成始终按服务器 UID 隔离。
- 已实现。每个作用域最多保留 50 个会话、2,000 条消息和约 2 MB。损坏 JSON、错误 schema、读写异常均失败关闭。恢复内容覆盖频道/私聊标签、消息、发送者、原始时间、草稿、未读、最后已读和私聊关闭状态。
- 已实现。[chat-sessions.js](../../../public/js/chat-sessions.js) 在恢复和重连时按 `messageId` 去重，并从已有消息 ID 推进 `#messageSequence`；全新存储合并没有消息的 `opened:false` 私聊时不会错误重开，已存在的关闭会话可保持关闭，仍可被历史搜索并通过 Show in chat 重新打开。
- 已实现。[main.js](../../../public/js/main.js) 对 `ChatSessionStore` 更新做 250 ms 防抖持久化，在 `pagehide` 和 `beforeunload` 强制 flush。作用域变化时先写入旧作用域，再清空会话存储和聊天 DOM，随后读取新作用域。
- 已实现。[chat-search-model.js](../../../public/js/chat-search-model.js) 解析纯文本、发送者和时间过滤，按分数、时间及稳定 ID 排序。[chat-search-workspace.js](../../../public/js/chat-search-workspace.js) 提供聊天内浮层和完整工作区、分页、高亮、Show in chat，并为浮层、完整工作区和分页请求使用独立运行版本，旧异步结果不能覆盖新查询。
- 有明确替代边界。原版排序调用原生 `tschat_manager` 返回的 `score`，精确打分位于原生层，未公开在当前渲染 bundle；网页评分为可重复的近似规则，不能声明精确算法一致。Escape 是网页可用性增强，原版搜索组件没有发现同专用监听。为真实回归保留的 `data-chat-history-*` 属性属于诊断钩子，不是原版 DOM。
- 已修复。可执行状态模型区分独立新连接、手动重连、自动网络重连和身份等级重连；测试组合 endpoint A/B 存储作用域与状态转换，确认手动换服只读取所选 endpoint。[chat-history-scope-state.js](../../../public/js/chat-history-scope-state.js) [main.js](../../../public/js/main.js)
- 已修复。超大草稿按 UTF-8 序列化字节二分收缩，不切断代理对；测试覆盖 ASCII、CJK、emoji、混合字符串、精确边界和不可装配的极短上限。低于空快照结构开销时明确抛出 `RangeError`，写入路径失败关闭。[chat-history.js](../../../public/js/chat-history.js)
- 已通过。聊天历史、会话和搜索专项共 `43/43`；完整 `npm test` 为 `1054/1054`，失败、取消、跳过和待办均为 `0`；`npm run typecheck` 通过，两套 TypeScript 退出码均为 `0`。证据为 [专项日志](../../../artifacts/ts6-chat-history-r71-remediation-targeted-20261210.log)、[完整测试日志](../../../artifacts/ts6-chat-history-r71-remediation-full-test-20261210.log) 和 [TypeScript 日志](../../../artifacts/ts6-chat-history-r71-remediation-typecheck-20261210.log)。
- 已通过 2027 真实 TS3 回归。服务器 `Primaryuan` 上完成消息 `R71 PERSIST CONFIRMED 20261210B` 入盘、刷新恢复、完整工作区命中、Show in chat 定位与聚焦；恢复后新消息 `R71 SEQUENCE AFTER RESTORE 20261210C` 继续推进序列，重复 `messageId` 为 0。关闭私聊后刷新保持隐藏，但仍可搜索、重新打开并定位。证据为 [2027 JSON](../../../artifacts/ts6-chat-history-r71-2027.json) 与 [恢复截图](../../../artifacts/ts6-chat-history-r71-restored-private-2027.png)。
- 已通过 R71.1 2027 复验。当前连接使用 endpoint 加本人 UID 的隔离回退，恢复 3 个会话与 13 条消息，存储快照为 16 条消息、`3736` bytes，`lastWriteStatus=ok`。Light 主题下房间内查询 `R71 PERSIST` 为 `0 / 0`，展开 `full-history-workspace` 后为 `1 / 1`，Show in chat 回到 `CodexSearchPeer` 并显示持久化消息；辅助模块返回 HTTP `200`，两个预期导出均存在。证据为 [R71.1 2027 JSON](../../../artifacts/ts6-chat-history-r71-remediation-2027.json) 和 [白色主题截图](../../../artifacts/ts6-chat-history-r71-remediation-2027.png)。
- 未验证。未取得原版和网页相同账号、服务器、主题、消息集合、搜索词和滚动位置下的历史面板与搜索结果整页图像差分，因此聊天视觉和原生搜索算法不能标记为 `已通过`。
- Fresh independent review 已执行。源码状态模型、端点 A/B 隔离、Unicode/短字节上限、2027 当前构建证据、`43/43` 专项、`1054/1054` 全量、两套 TypeScript 和 `git diff --check` 均通过；唯一 P2 为文档仍把复审写成进行中，现已拆分“复审已执行”和“原版同窗口像素差分仍待完成”两个状态。证据见 [Review R71.1](review.md)。

## 2026-12-10 频道树、Spacer 与 Banner 结构续做

- T73 独立审查由 Volta 完成，结果为 `pass`，仅限频道树组件级范围。原版与 2027 的 computed geometry 一致，当前资源哈希和工作区一致，频道树专项 `10/10` 通过；折叠子列表的 `hidden` DOM 差异保留为非阻断 P3。
- 已对照仓库 MSI 的树项模板、显示类、expander、Banner 状态与主题 CSS。普通频道和 Spacer 统一为 `channel-item -> node -> node-content`，缩进挂在外层 item，Content 固定左 `20px`、右 `10px`，有子项时按原版追加 `tsv-flex-grow -> tsv-item-accessory -> ts-expander`。
- 已对齐原版行高和 Spacer 合同。普通频道与 Spacer 当前主题计算高度均为 `44px`，树项运行时 `role=null`、`tabIndex=-1`；Spacer 保留精确对齐、线型、重复文本和自由文本类，不再把普通文本误标为线型。
- 已对齐交互时序。频道中键文件入口由 `mousedown` 改为 `mouseup`，expander 点击只终止传播；深层成员定位与拖放夹具统一使用 `.tsv-item-accessory .ts-expander`。
- 已对齐 Banner 模型。初始只有静态图，首次 hover 才插入 full 层，离开后移除；失败按 `channelId + source` 记忆，切换为 `background-no-image` 与普通 `tsv-item-highlight translucent`，重渲染不再重复请求失败资源。
- 2027 树展示探针通过。七层缩进为 `0/10/20/30/40/45/50px`，item 保持 `x=280 width=261`，Content 逐层内移；Spacer 高 `44px`；静态/hover/full Banner 与失败回退符合合同。证据为 [JSON](../../../artifacts/ts6-tree-presentation-current.json) 与 [截图](../../../artifacts/ts6-tree-presentation-current-20261210.png)。
- 2027 频道行探针通过。无 `role`、无显式 `tabindex=0`，Content 顺序、压密缩进、祖先展开 5 层、成员可见/聚焦/在视口内和窄桌面双击加入均通过。证据为 [JSON](../../../artifacts/ts6-channel-row-current.json)。
- 2027 隐藏成员定位专项通过。桌面 `1280 × 768` 四层祖先展开后目标可见、聚焦且在视口内；移动 `390 × 844` 同样定位并切至频道页。证据为 [JSON](../../../artifacts/ts6-2027-hidden-member-locate-results.json)。
- 真实 2027 TS3 回归通过。双访客 `449/450` 加入和离开，同 UID 重绑 `451`，两轮切频道分别覆盖 `joined -> clientMoved` 与反向顺序；详情跟随、提示音、旧频道聊天路由、窄窗鼠标和双方退出通过，`pageErrors=[]`。证据为 [2027 JSON](../../../artifacts/ts6-tree-channel-presentation-2027-smoke-20261210.json)。
- 完整 `npm test` 通过 `1072/1072`，失败、取消、跳过和待办均为 `0`；`npm run typecheck` 与 `git diff --check` 退出码均为 `0`。证据为 [全量日志](../../../artifacts/ts6-tree-channel-presentation-full-test-20261210.log)、[TypeScript 日志](../../../artifacts/ts6-tree-channel-presentation-typecheck-20261210.log) 和 [diff 日志](../../../artifacts/ts6-tree-channel-presentation-diff-check-20261210.log)。
- expander 已按原版运行态进一步收口。原版 accessory 为 `x=504 y=154 width=27 height=24`，内部 expander 为 `x=504 y=158 width=22 height=16`，`margin:4px 5px 4px 0`、`padding:0 22px 0 0`、`min-width:22px`、`min-height:16px`。网页删除了额外的 chevron 包装，改为直接 SVG `22 × 22`、`viewBox="0 0 22 22"`、原版 path 与 `stroke-width:1.75`，展开和折叠只切换 `collapsed`，不添加原版运行态不存在的 `aria-expanded`。
- 2027 已实测 expander 与原版几何一致：accessory `x=504 y=154 27 × 24`，expander `x=504 22 × 16`，margin、padding、min-size、直接 SVG、`transform 0.1s` 和折叠后子列表 `hidden=true` 均通过。原版几何、原版折叠态、网页几何和真实 TS3 回归证据分别为 [原版展开态 JSON](../../../artifacts/ts6-native-expander-geometry.json)、[原版折叠态 JSON](../../../artifacts/ts6-native-expander-collapsed.json)、[网页展开态 JSON](../../../artifacts/ts6-expander-web-20261210.json) 与 [2027 真实回归 JSON](../../../artifacts/ts6-expander-2027-live-smoke-20261210.json)。
- 已通过。expander 与 accessory 的源码结构、计算几何和折叠行为已对齐。
- 未通过。Banner 遮罩、抗锯齿和频道树同状态整页像素差分仍有差异，不能声明整页一致。

## 2026-12-10 频道编辑字段级错误与并发权限

- 已对照仓库 MSI 的原版 `ChannelInfo` 保存语义。原版收到 TS3 的“属性名 → 错误码”结果后，每个失败属性显示一条通知；没有任何成功属性时不显示成功公告；失败后仍退出编辑状态。网页协议现由 `WorkspaceChannelEditResult` 携带完整草稿、`appliedFields`、`propertyErrors` 和传输失败时的 `outcomeUnknown`。[protocol.ts](../../../server/src/protocol.ts) [session.ts](../../../server/src/session.ts)
- 已按属性组拆分 `channeledit`。普通字段分别提交，容量与密码等依赖字段合并，`neededJoinPower` 和 `iconId` 单独归因；单个 `ServerError` 只记录当前字段组，其他独立属性继续执行；超时、断线等未知结果停止后续写入并保留已确认字段。[workspace.ts](../../../server/src/workspace.ts)
- 已修复并发撤权的旧快照路径。`editChannel` 整体动作仍由目录权限门控，但具体字段若在编辑器打开后被撤权，不再被网页缓存提前吞掉，而是提交给 TS3 获得权威字段错误。专项测试锁定 stale permission → `channel_topic` `2568` 的字段归因。[workspace-actions.test.ts](../../../server/src/workspace-actions.test.ts)
- 已对齐用户反馈。网页对每个 `propertyErrors` 项显示 `channel-edit-error:<property>` 通知，不再重复显示通用 `server-error`；成功公告只依据实际 `appliedFields`，仅图标成功不显示属性更新公告；所有结果完成后都会关闭编辑器。[main.js](../../../public/js/main.js) [ts-details.js](../../../public/js/ts-details.js)
- 已通过真实隔离 TS3 的 2082 和 2077 两轮完整 E2E。覆盖取消零写入、全字段保存与读回、加入权限、图标写入/清除、运行中撤销 topic 权限后的单条通知、编辑器关闭、topic 保持 `Parity live topic`、无关字段继续可用以及夹具恢复。失败通知为 `Failed to set property 'channel_topic' for reason: insufficient client permissions`。[隔离 JSON](../../../artifacts/ts6-channel-editor-isolated-2077-report.json) [E2E 脚本](../../../artifacts/ts6-channel-editor-isolated-live-2077.cjs)
- 完整 `npm test` 通过 `1120/1120`，失败、取消、跳过和待办均为 `0`；两套 TypeScript、相关 JavaScript 语法和 `git diff --check` 通过，`tsconfig.json` 与 `tsconfig.mobile.json` 没有构建污染。证据为 [全量日志](../../../artifacts/ts6-channel-editor-field-errors-full-test-20261210.log)、[TypeScript 日志](../../../artifacts/ts6-channel-editor-field-errors-typecheck-20261210.log)、[语法日志](../../../artifacts/ts6-channel-editor-field-errors-syntax-20261210.log) 与 [空白日志](../../../artifacts/ts6-channel-editor-field-errors-diff-check-20261210.log)。
- 2027 已用真实生产 TS3 完成双访客回归。客户端 `459/460`，同 UID 重绑 `461`；成员进出、访客管理隐藏、成员与频道详情、两种切频道事件顺序、提示音、旧频道聊天路由、详情跟随、760px 鼠标首击和双方退出通过，`pageErrors=[]`。证据为 [2027 JSON](../../../artifacts/ts6-2027-channel-edit-channel-editor-regression-20261210.json)。
- 未改变。生产 TS3 保持 PID `22828`、启动时间 `2026-12-05 15:47:05` 和 UDP `9987`；2027 网桥保持 PID `58388`，隔离 QEMU 保持 PID `19652`。2077 与 2082 分别以当前源码监听。
- 已通过。原版字段级错误合同、真实 TS3 功能和 2027 回归通过本批验证。
- 未验证。原版与网页尚未在同一通知中心坐标、同一淡入淡出帧和完整窗口上取得逐像素差分。
- 独立复核已由 Sartre 判定为 `pass`，P0/P1 为 0。协议、字段级错误归因、防重复通知、编辑器关闭、隔离 E2E 和 `1120/1120` 均通过，详见 [Review T74](review.md)。
- 复核边界为依赖字段组仍可能归因到组内首个字段，2027 只证明一般双访客回归；核心实现中的 `workspace.ts` 与 `ts-details.js` 仍未被版本控制跟踪。版本控制状态不属于本文件的功能验收口径。

## 2026-12-10 服务器头像上传、超限、删除与断线失效

- 已确认 `ftinitupload -> Blob PUT -> clientupdate client_flag_avatar -> ftdeletefile cpw=` 的服务器客户端头像链路；`ftdeletefile` 成功后由 TS3 自动清空 `client_flag_avatar` 与存储文件，网页不发送第二条 `clientupdate`。当前 2031 候选为 PID `25888`，以晚于服务端实现修改的时间启动，并在隔离 TS3 UDP `19985` 上连续通过两轮新 E2E。[第一轮](../../../artifacts/avatar-live-e2e-20261210122513188.json) [第二轮](../../../artifacts/avatar-live-e2e-20261210122557352.json)
- 两轮均覆盖 `9347` 字节上传、MD5 与文件大小回读、恰好 `200000` 字节接受、`200001` 字节在请求发出前拒绝、确认删除、断开失效和显式重连后无头像；六项 `passed` 全部为真且 `failed` 为空。重连仍先等待连接表单可见和默认 `30000ms` 冷却，避免 TS3 短暂返回 `too many clones already connected`。
- 真实隔离 TS3 对删除后的 `ftgetfileinfo` 返回 `2052 file input/output error`。该错误现在原样保留为 `storedFileError`，不再被洗成“文件不存在”；missing 改由 `ftgetfilelist cid=0 cpw= path=/` 读取根目录后，确认精确 `avatar_<UID编码>` 条目不存在来判定。两轮删除和重连证据都同时满足 flag 为空、目录读取无错误且目标文件条目不存在。
- 独立审计后的合同修正已覆盖 `permoverview` 当前频道 ID、`2052` unavailable、`768` invalid、删除仅接受显式空 `client_flag_avatar`、跨浏览器会话单进程 UID 锁以及非法频道 ID 回退。头像发布命令一旦尝试，后续错误、取消或验证失败都按原版 unknown 语义返回 `outcomeUnknown`，不再读取 MD5 后自动发送 `ftdeletefile`，消除了误删外部客户端随后发布的新头像的 P1 窗口。[服务端头像测试](../../../server/src/avatar-uploads.test.ts)
- 本轮头像与目录读回专项 `33/33`，完整 `npm test` `1314/1314`，失败、取消、跳过和待办均为 `0`；两套 TypeScript、头像脚本语法与 `git diff --check` 通过。[全量日志](../../../artifacts/ts6-avatar-race-full-validation-20261210-2024.log)
- 独立复审指出的证据整理缺陷已修正。`screenshot()` 不再由调用处重复写入同一路径，并改用后台标签页仍会执行的短定时等待；修正后的第三次 E2E 六项全部通过，JSON 恰好记录六个截图路径，六张 PNG 的 SHA-256 各不相同。[第三次 E2E](../../../artifacts/avatar-live-e2e-20261210123503739.json)
- 当前头像功能与发布失败安全验收为 PASS，范围限定为当前网页服务和单进程 UID 串行。自动补偿删除 P1 已关闭；发布命令尝试后无法确认成功时直接返回 `outcomeUnknown`，保留外部写入的最终状态。
- 未验证。原版 TS6 与网页同时操作同一 UID 时的状态覆盖顺序、多进程同 UID 串行、真实 PUT 传输中强制断网、原版同状态头像面板逐像素差分和 myTeamSpeak 官方账户头像服务仍待独立验收。

## 2026-12-10 MSI 证据分级、Warning 与快捷键收口

- 已修正旧 `3/814` 的假阳性。该数字来自同一个 `ts-client-volume` 的定义、注册和调用三行，不能算三个完成组件。生成器现在保留原始来源行分母，同时生成 `canonical_component_id`、`source_record_type`、`platform_scope`、`evidence_tier`、`verification_ref`、`remaining_gap` 和 `target_adaptation`。
- 当前结果如下。
  - 组件：`814` 个来源记录，`413` 个 canonical ID，宽泛映射 `430/814`，严格三段证据 `0`。
  - 原生 API：`338` 个来源记录，宽泛映射 `103/338`，严格三段证据 `0`。
  - 组件证据分级：`reference_only=270`、`source_only=190`、`excluded_render_call=236`、`excluded_infrastructure=84`、`excluded_dynamic_alias=19`、`excluded_transition_name=15`。
- 严格谓词只聚合同一 canonical 组件的 `behavior_verified`、`ui_verified`、`visual_verified` 三类可读证据。基础设施、过渡名、动态别名、渲染调用和原生 API 不计入组件严格集合。专项测试为 `13/13`，连续两次生成结果一致；[组件 CSV](ts6-web-components.csv) 的 SHA-256 为 `BF836CC27C08D74F06616E97C9E407BBD9B0C1E2B1FA89698EE0C7B10E8E0EB1`，[原生 API CSV](ts6-web-native-api.csv) 的 SHA-256 为 `79EA13CD249AA508748E5147BF4BB9E8A67E5BDEC80B8AA2E739037642E5177B`。
- 快捷键页深色确认色从没有直接证据的 `#17f78d` 改为原版采样值 `#13f78d`，并由 [settings-components-native.node-test.mjs](../../../scripts/settings-components-native.node-test.mjs) 锁定。白色主题值保留为 `#17663a`。
- Warning 通知标题改为按原版运行态实测行框固定的 `19.2px`，不再使用没有直接证据的 `.8px` 标题偏移。网页 Chromium 的 `normal` 在该字体下为 `18px`，原版 CEF 为 `19.2px`，因此该值由原版实测和网页几何差分共同支持。
- 通用 `.tsv-clearance-small` 曾把通知覆盖层覆盖成带背景和圆角的网格。通知层现在显式恢复透明、全宽 flex 布局，并在设置活动打开时挂到设置宿主，关闭后迁回工作区。2027 的独立 Chromium context 以 `1024 × 787`、DPR `1.25`、物理截图 `1280 × 984` 实测，覆盖层、容器和卡片几何均与原版完全相同，标题最大差约 `0.01px`，关闭按钮均为 `(932, 56, 22 × 22)`。
- 独立复核发现通知先显示、后打开模态 `dialog` 时仍会留在被遮挡的普通文档层，设置页叠加弹窗时还可能使用已隐藏工作区的 `0×0` 坐标。通知宿主现在只接受 `dialog:modal`，模态打开时通过 `toggle` 捕获同步，并把承载元素与坐标参考分开；在模态内使用 viewport 对齐的 fixed 坐标。2027 实测先出 Warning 再打开模态后，宿主为模态，通知几何仍为 `270,44,754×46`，页面和 console 错误均为 0。[组合证据](../../../artifacts/ts6-warning-modal-host-2027.json)
- 采集脚本的失败路径已收口。身份和按键存储只在脚本实际修改后恢复，清理放在 `finally`；CDP 模式不再关闭复用的页面或浏览器，成功和失败都输出单份 JSON。错误浏览器路径实测退出码为 `1`，输出可解析的 `ok=false` JSON。
- 未通过。独立源码复核确认原版 `main.pretty.js` 的关闭按钮直接使用 `TSIcon.ItemClose`，`main.pretty.css` 没有 `.8px` 或 `.ts-notification-close` 补偿。当前代码已撤掉该无条件偏移；局部 A/B 截图仍只保留为 DPR `1.25` 的 Chromium/CEF 栅格化候选证据，不计入原版几何。
- 未通过。PTT 行任一通道异色像素为深色 `5.562%`、白色 `5.426%`，`d16` 为 `4.877%`、`4.797%`；设置面板 `d16` 为深色 `5.989%`、白色 `6.476%`。剩余差异主要来自中文字体和 SVG 边缘栅格化。
- 未验证。本轮已在设置页采集 [Warning 截图](../../../artifacts/ts6-warning-probe-warning-2027.png) 并记录 [组件几何差分](../../../artifacts/ts6-warning-device-diff-2027.json)，但深色、白色、焦点、滚动及整页像素矩阵尚未闭合。组件 DOM 几何接近零差不等于整页视觉验收通过。
- 本轮主代理执行 `npm test` 通过 `1316/1316`，失败、取消、跳过和待办均为 `0`；`npm run typecheck` 退出 `0`。上一轮同范围证据为 [全量日志](../../../artifacts/ts6-warning-parity-full-test-20261210.log) 和 [TypeScript 日志](../../../artifacts/ts6-warning-parity-typecheck-20261210.log)。
- 2027 的 `/`、`/api/config`、`/css/teamspeak.css` 和 `/css/settings.css` 均返回 HTTP `200`；两份 CSS 的 HTTP 字节与磁盘大小、SHA-256 完全一致。2027 PID `58388`、CDP PID `63504`、隔离 Voice PID `47956`、QEMU PID `19652`、生产 TS3 PID `22828` 和 2031 候选 PID `25888` 仍在运行，UDP `9987` 与 `19985` 监听仍存在。
- 整体 FP-1 至 FP-6 仍为 `0/6`。本批增加的是可信分母、真实颜色修正、Warning 差异缩小和全量回归证据，不满足完整同状态视觉、双端音频/提示音时序和最终独立审查门槛。

## 2026-12-11 连接封禁语义、真实隔离链与 2027 回归

- 已通过。服务端把封禁期限拆成显式有限/永久语义。`00:00:00` 保持 `duration:0`、`permanent:false`，没有可解析期限或原生永久封禁才标记永久；初始失败和在线断开两条链路均向前端传递该字段。[connection-init-error.ts](../../../server/src/connection-init-error.ts) [protocol.ts](../../../server/src/protocol.ts) [welcome.ts](../../../server/src/welcome.ts) [session.ts](../../../server/src/session.ts) [main.js](../../../public/js/main.js) [connection-blocked.js](../../../public/js/connection-blocked.js)
- 已确认证据边界。原版 TS6 会从 `-1` 累加期限，当前网页对此作了显式语义纠偏，避免零时长临时封禁被错误显示为永久封禁；视觉、层叠、文案和 Reconnect 显隐继续按原版合同测试。
- 已通过真实隔离 TS3。临时 UID 封禁、到期 Reconnect、第二次 `00:00:00`、成功加入、在线永久封禁、永久封禁隐藏 Reconnect、精确清理临时 ban 全部通过。证据为 [隔离 JSON](../../../artifacts/ts6-connection-blocked-isolated-2044.json) 与 [截图](../../../artifacts/ts6-connection-blocked-isolated-2044.png)。
- 已通过 2027 三场景。`initial` 和 `online` 的 `reconnectVisible:false`，`online-kick` 为 `true` 且点击后背景 `inert` 全部恢复；三场景都验证 `.layout` 宿主、原生内容区几何、`absolute`、`blur(2px)`、背景隔离和普通失败框隐藏。证据为 [初始临时封禁](../../../artifacts/ts6-connection-blocked-2027-initial.json)、[在线永久封禁](../../../artifacts/ts6-connection-blocked-2027-online.json) 与 [在线踢人](../../../artifacts/ts6-connection-blocked-2027-online-kick.json)。
- 已通过 2027 频道交互回归。单击 300ms 后打开详情、双击一次加入、切换音一份、窄桌面鼠标首击不跳成员页。证据为 [2027 JSON](../../../artifacts/ts6-channel-click-state-2027.json) 与 [截图](../../../artifacts/ts6-channel-click-state-narrow-2027.png)。
- 已通过完整验证。`npm test` 为 `1328/1328`，失败、取消、跳过和待办均为 `0`；`npm run typecheck` 和通知中心浏览器专项通过；`git diff --check` 退出 `0`，只有 LF/CRLF 规范化提示。
- 已通过服务隔离检查。2027 只重启网页网桥至 PID `54956`；生产 TS3 PID `22828`、原启动时间与 UDP `9987` 未变化，隔离 TS3 PID `47956`、UDP `19985` 和 QEMU PID `19652` 保持运行。
- 未验证。原版与网页的同状态整页像素差分、anti-flood 双端事件时序、权限与组操作剩余项、拖拽、成员事件和连接趋势仍待继续。整体 FP-1 至 FP-6 保持 `0/6`。旧“约 `75%`”无复算公式，已由 [可复算进度矩阵](parity-progress.json) 取代；当前五维等权工程源码覆盖约 `46.56%`，弱资源定位约 `47.23%`。

## 2026-12-11 可复算进度与 Server Settings 524

- 已通过可信计数复核。组件来源行 `430/814`，canonical 组件 `192/413`，组件定义入口 `101/217`，原生 API `103/338`，资源弱定位 `499/834`、精确定位 `471/834`、精确且静态引用 `77/834`。
- 五维等权工程源码覆盖为 `46.56%`，使用弱资源定位为 `47.23%`。这些维度不能相加成“已完成客户端百分比”；严格三段证据仍为组件 `0/413`、原生 API `0/338`，正式门禁仍为 `0/6`。
- 已在隔离 TS3 真实校准 Server Settings 的 `524 client is flooding`。成功边界至少达到 `1/9`，`1/5` 稳定失败；失败保持表单编辑态、输入回退当前服务器值、禁用 Save，并只播放一次错误音。证据为 [JSON](../../../artifacts/ts6-server-settings-524-2044-final-20261211.json) 与 [截图](../../../artifacts/ts6-server-settings-524-2044-final-20261211.png)。
- 隔离服清理已通过。服务器名称恢复为 `TS6 Parity VM`，anti-flood 恢复为 `5/150/250`，Server Admin 反 flood 豁免恢复为 `1`，临时 `sgid=438` 与测试客户端 `cldbid=2137` 已移除。
- 2027 PID `61384`、2044 PID `64456`、生产 TS3 PID `22828`、隔离 Voice PID `47956` 与 QEMU PID `19652` 保持运行，没有停止现有语音服。

## Task PK1: 特权密钥错误语义与 Server Information 能力过滤

- **Status**: `completed`
- **Priority**: high
- **Depends On**: Permission cache and Server Information management card
- **Review**: [Review PK1R4](review.md#review-pk1r4)
- **Description**:
  - 按原版错误回调、缓存权限来源和管理入口显隐语义完成特权密钥局部合同。
- **Test Requirements**:
  - `rule` TR-PK1.1: 未知 `ServerError` 保留安全数字码，duplicate、invalid、defaultGroup、timeout 和传输失败使用可区分结果。
  - `rule` TR-PK1.2: `usePrivilegeKey` 只由 `b_virtualserver_token_use` 决定，无权入口从 DOM 删除。
  - `rule` TR-PK1.3: 隔离 TS3 撤权、恢复、duplicate、timeout、敏感值清理和浏览器错误数组可重复通过。
- **Completion Evidence**:

- 已通过。未知 TS3 `ServerError` 保留安全数字码，未特判正文使用原版 `An internal error occurred: <code>`；`2561` duplicate 关闭弹窗且不显示成功通知，`3840` invalid、`2564` defaultGroup、`524` 退避和 Web 超时均使用独立结果语义。[privilege-keys.test.ts](../../../server/src/privilege-keys.test.ts) [workspace-actions-dialog.node-test.mjs](../../../scripts/workspace-actions-dialog.node-test.mjs)
- 已通过。Server Information 管理卡从缓存 `PermissionManager` 快照读取能力，`usePrivilegeKey` 只由 `b_virtualserver_token_use` 决定，`privilegeKeys` 只由 `b_virtualserver_token_list` 或 `b_virtualserver_token_add` 决定；无权入口从 DOM 删除。[server-menu-capabilities.test.ts](../../../server/src/server-menu-capabilities.test.ts) [server-management-capabilities.node-test.mjs](../../../scripts/server-management-capabilities.node-test.mjs)
- 已通过真实隔离 TS3。临时撤权后密钥使用返回 `2568`，弹窗显示原始错误数字；恢复后返回 duplicate 并保留 `code:2561`，组成员资格保持，弹窗关闭且不显示成功通知。证据为 [JSON](../../../artifacts/ts6-privilege-key-live-2045.json) 与 [实机日志](../../../artifacts/ts6-privilege-key-live-2045-20261211.log)。
- 已通过真实 Server Information 能力刷新。有权限时管理卡显示 `Use Privilege Key`；撤权并重新打开后管理卡隐藏、按钮数为 `0`；恢复并重新打开后按钮重新出现。[截图](../../../artifacts/ts6-server-information-privilege-key-live-2045.png)
- 已通过超时与隐私合同。超时文案可重试；三个测试敏感值分别未进入 local storage、session storage、收到的 WebSocket JSON、运行日志、页面错误或 console error；测试组成员、临时权限和两个密钥全部清理。
- 已通过源码与线上绑定。JSON 保存六个源码文件、隔离查询 fixture 的 SHA-256；`main.js` 与 `workspace-actions.js` 的 HTTP 200 响应哈希与磁盘一致。
- 定向合同测试 `24/24`、完整 `npm test` `1352/1352`，失败、取消、跳过和待办均为 `0`；两套 TypeScript、三个 JavaScript 语法检查和 `git diff --check` 通过，各日志均保存实际命令和 `exitCode=0`。[定向日志](../../../artifacts/ts6-privilege-key-targeted-20261211.log) [完整日志](../../../artifacts/ts6-privilege-key-full-test-20261211.log) [TypeScript 日志](../../../artifacts/ts6-privilege-key-typecheck-20261211.log) [语法日志](../../../artifacts/ts6-privilege-key-syntax-20261211.log) [空白日志](../../../artifacts/ts6-privilege-key-diff-check-20261211.log)
- 已补 session 成功响应载荷级回归。`session.test.ts` 直接断言 duplicate 回包携带 `code:2561`，并确认输入密钥不进入任何回包；载荷定向 `1/1`、完整 `npm test` `1353/1353` 和两套 TypeScript 通过。[载荷定向日志](../../../artifacts/ts6-session-privilege-payload-targeted-20261211.log) [全量日志](../../../artifacts/ts6-session-privilege-payload-full-test-20261211.log) [TypeScript 日志](../../../artifacts/ts6-session-privilege-payload-typecheck-20261211.log)
- 2027 生产入口只读回归通过。选择、右键、双份成员行、300ms 单击/双击、切换音和窄桌面首击均通过，页面与 console error 为 `0`；[选择 JSON](../../../artifacts/ts6-workspace-cross-pane-selection-2027.json) [频道 JSON](../../../artifacts/ts6-channel-click-state-2027.json)
- 未提高完成度。本轮没有新增 canonical 三段证据或原版同状态视觉差分，源码覆盖仍为 `46.56%–47.23%`，严格组件与原生 API 仍为 `0`，正式 FP-1 至 FP-6 仍为 `0/6`。

## Task F04-JOIN1: 事件成员 Join Channel 显示门禁

- **Status**: `completed`
- **Priority**: high
- **Depends On**: F04 成员行菜单、权限读取结果与真实频道数据
- **Review**: [Review F04-JOIN1R2](review.md#review-f04-join1r2)
- **Description**:
  - 按原版事件成员菜单把 Join Channel 限制为在线目标、目标频道不是当前频道，且当前客户端对该频道具有加入能力。Find 继续按原版事件菜单合同显示。
- **Test Requirements**:
  - `rule` TR-F04-JOIN1.1: Join 独立使用目标频道的权限提示。缺失、`-1` 与非数字畸形值按宽松允许，显式 `0` 拒绝；成员权限 RPC 失败不得阻止 Join。
  - `rule` TR-F04-JOIN1.2: 当前频道的 Join 必须隐藏，非自身成员仍保留 Find；自身事件目标隐藏 Join 并继续保留 Find。
  - `rule` TR-F04-JOIN1.3: 后续真实隔离 TS3 与 2027 回归必须由主代理或独立环境执行，不在本地合同通过时提前关闭任务。
- **Completion Evidence**:

- 已修正。[workspace-actions.js](../../../public/js/workspace-actions.js) 的 Join 条件现在使用目标频道的 `permissionHints`，不再依赖成员权限 RPC 的成功和完成时机。缺失、`-1` 和非数字畸形提示宽松允许，显式 `"0"` 继续拒绝；目标为当前频道时隐藏 Join，Find 分支保留。
- 事件成员菜单现在立即显示基础项、Whispering、Join 和 Find，权限 RPC 返回后才原子补全权限、组和管理项。权限失败仍显示可重试状态，旧请求、关闭菜单和菜单版本变化不会回写。专项 `workspace-actions-member-menu.node-test.mjs` 当前为 `51/51`。
- 已通过真实隔离 TS3。最终通过运行的观察者 `clid=4384` 对目标 `clid=4385` 执行 Join 时收到真实 `2568`，客户端留在原频道且显示原版式失败反馈；恢复频道加入力后观察者以 `clid=4386` 重连，同一动作收到 `clientMoved`。权限、组成员、客户端与数据库记录均恢复清理，页面和 console error 为 `0`。首次运行曾遇到 TS3 权限缓存仍返回 `2568` 的瞬态，立即复跑完整擦写并通过；该波动保留在审查记录中。[隔离 JSON](../../../artifacts/ts6-event-member-join-gate-live-2044.json) [拒绝截图](../../../artifacts/ts6-event-member-join-gate-denied-2044.png) [恢复截图](../../../artifacts/ts6-event-member-join-gate-allowed-2044.png)
- 已通过 2027 真实生产 TS3 回归。两个访客 `clid=805/806`、同 UID 重连 `clid=807`，成员详情、离开保留、重连重绑、频道详情、两轮切频道、提示音、聊天路由、详情跟随和窄屏鼠标首击均通过；`pageErrors=[]`。[2027 JSON](../../../artifacts/ts6-2027-event-member-menu-immediate-20261211.json)
- 已通过最终回归。文档与专项矩阵 `62/62`、完整 `npm test` `1403/1403`，两套 TypeScript、四个相关 JavaScript 语法和 `git diff --check` 均退出 `0`；空白检查只有既有 LF/CRLF 规范化提示。[定向日志](../../../artifacts/ts6-event-member-join-gate-targeted-final-20261211.log) [完整日志](../../../artifacts/ts6-event-member-join-gate-full-test-final-20261211.log) [TypeScript 日志](../../../artifacts/ts6-event-member-join-gate-typecheck-final-20261211.log) [语法日志](../../../artifacts/ts6-event-member-join-gate-syntax-final-20261211.log) [空白日志](../../../artifacts/ts6-event-member-join-gate-diff-check-final-20261211.log)
- 已通过静态验证。两套 TypeScript、`workspace-actions.js` 语法和当前 tracked diff 的 `git diff --check` 均为 `exitCode=0`。[TypeScript 日志](../../../artifacts/ts6-event-member-join-gate-typecheck-20261211.log) [语法日志](../../../artifacts/ts6-event-member-join-gate-syntax-20261211.log) [最终空白日志](../../../artifacts/ts6-event-member-join-gate-diff-check-r2-20261211.log) 本轮涉及的产品、测试和 Spec 文件都是未跟踪文件，普通 `git diff --check` 不会扫描完整未跟踪内容；其短小改动已人工复核，产品与测试语义由语法检查和 Node 行为合同覆盖。
- 完成边界。真实 TS3 已覆盖 `i_channel_needed_join_power` 拒绝和恢复后的成功路径；原版 TS6 与网页在同一窗口、主题、焦点和滚动位置下的菜单像素差分仍未验证。
- 未提高完成度。`parity-progress.json` 未修改，源码覆盖仍为 `46.56%–47.23%`，严格 canonical 组件 `0/413`、严格原生 API `0/338`、正式 FP-1 至 FP-6 `0/6` 均不变。

## Task F04-DETAILHOST1: 共享详情宿主与服务器默认回退

- **Status**: `in_progress`
- **Priority**: high
- **Depends On**: F04 频道与成员详情、服务器信息工作区、全局选择模型
- **Description**:
  - 按原版 ActivityMain 的统一 ContentItem 宿主，服务器 Info、频道详情和成员详情进入同一个右侧详情宿主。没有活动选择时使用默认服务器 Info，不再以独立工作区替换完整三栏布局。
  - 源码头优先落地，随后补齐原版 Content mode 注册、最多 8 项 keep-alive、最旧项驱逐、模式恢复、滚动与编辑状态保留，以及共享右栏最终视觉差分。
- **Test Requirements**:
  - `rule` TR-F04-DETAILHOST1.1: 连接后及清除选择后默认显示服务器 Info；频道、成员和服务器详情通过同一活动项切换，旧请求不得覆盖新选择。
  - `rule` TR-F04-DETAILHOST1.2: 共享宿主不可用时才回退旧服务器信息工作区，正常桌面状态必须保留频道栏和详情栏的完整三栏布局。
  - `rule` TR-F04-DETAILHOST1.3: 原版 Content mode 注册、最多 8 项保留视图、缓存驱逐、back 恢复最近 listed mode、滚动和编辑状态恢复必须由确定性合同覆盖。
  - `rule` TR-F04-DETAILHOST1.4: 原版与网页必须在相同 1280 × 800、DPR、主题、选择、焦点和滚动状态下完成整块右侧详情与切换动效差分。

- **Completion Evidence**:

- 已实现第一批源码宿主。[main.js](../../../public/js/main.js) 增加服务器默认详情项和统一 `activeDetailItem()`；清除选择、切换频道或成员时先失效旧详情 DOM、请求状态和无选择残留。连接完成后的桌面详情默认打开服务器 Info。
- 已实现兼容回退。[main.js](../../../public/js/main.js) 将现有服务器 Info 构建器挂载到 `#workspace-item-details`，仅共享宿主不可用时回到旧服务器信息工作区；[index.html](../../../public/index.html) 保留旧工作区恢复锚点。
- 已实现宿主状态样式。[ts-details.css](../../../public/css/ts-details.css) 使用 `data-detail-kind` 控制空态与详情类型，不再根据容器是否为空猜测当前视图。
- 已通过定向合同。`node --check public/js/main.js` 通过；详情位置、客户端树、选择模型和客户端行合同 `50/50` 通过；`npm run typecheck` 通过。[定向检查](../../../scripts/ts-details-location.node-test.mjs)
- 已通过真实浏览器回归。真实 TS3 跨栏选择测试 `26/26` 通过；2027 实测服务器 Info、频道详情、成员详情及返回服务器 Info 可用，页面和 console error 均为 `0`。正常布局记录为频道栏 `289px`、共享详情栏 `751px`，完整三栏布局未被独立服务器工作区替换。
- 已实现原版 Content mode 注册与 Vue 2 KeepAlive LRU 语义。[content-mode-cache.js](../../../public/js/content-mode-cache.js) 在命中时把 key 移到队尾，超过 8 项时驱逐最早项，区分同一内容的模式替换与非 listed mode 的最近模式恢复；[main.js](../../../public/js/main.js) 已接入共享详情宿主，并保存恢复滚动位置、焦点、文本选择和频道编辑草稿。
- 已实现成员详情原版状态卡。[ts-details.js](../../../public/js/ts-details.js) 按 `main.pretty.js:71174-71179` 与 `71478-71479` 的九项顺序生成 `Talk Power Request / Away / Priority Speaker / Channel Commander / Output Disabled / Output Muted / Input Disabled / Input Muted / Local Muted`，使用 `.ts-list-simple-cell`、`.ts-simple-card` 和 accessory 层级；Talk Power Accept 仅在桥接明确授予 `grantTalkPower` 时出现。
- 已修复频道编辑器在详情缓存往返中的状态生命周期。原版在连接级保存 `channel_editing_states`，`main.analysis.js:45958-45965` 按频道读取和删除编辑状态，`69309-69318` 从该状态恢复编辑器，`130641-130655` 在提交与取消时消费同一草稿。网页 [ts-details.js](../../../public/js/ts-details.js) 现在在缓存详情重新激活时更新频道数据和权限，但保留仍打开的编辑器 root、草稿、焦点、文本选择与滚动位置；若 root 意外脱离宿主则重新挂载。
- 已通过编辑状态合同与真实浏览器回归。[channel-editor-ui.node-test.mjs](../../../scripts/channel-editor-ui.node-test.mjs) 新增缓存重新激活后编辑器存活的合同，编辑、缓存和详情位置三个专项 `44/44`。真实 Chromium 中 `draftValue="Unsaved channel draft"`、焦点、选择 `[3,13]`、`scrollTop=41`、编辑器 root 和 `isEditingAfter=true` 均保持，普通详情区块数为 `0`。
- 已通过定向合同。缓存专项 `6/6`、成员状态专项 `15/15`，两项合并 `21/21`；详情、编辑器、选择等联合回归 `62/62`。独立完整 `npm test` 为 `1424/1424`，失败、取消、跳过和待办均为 `0`，`npm run typecheck` 通过。
- 已通过成员离开与同 UID 重连的真实隔离 TS3 回归。`workspace-member-delta.live.browser.mjs` 在观察者 `clid=4951` 选中成员 `clid=4952` 后，经目标频道 `4953` 移动、成员离开和同一 UID 以 `clid=4954` 重连验证详情位置持续保持；`departedDetailShowedConnectionLost=true`、`reconnectedDetailClearedConnectionLost=true`，页面和 console error 均为空。[结构化结果](../../../artifacts/ts6-workspace-member-delta-2044-current.json) [截图](../../../artifacts/ts6-workspace-member-delta-2044-current.png)
- 已通过本轮语法与专项复核。`node --check public/js/main.js`、`node --check scripts/workspace-member-delta.live.browser.mjs`、`client-details-status` `22/22`、`ts-details-location` `29/29`、`workspace-client-item-parity` `6/6` 与 `tree-member-appearance` `22/22` 全部通过，专项合计 `79/79`，失败、取消、跳过和待办均为 `0`。
- 剩余缺口。共享右栏仍复用旧服务器 Info 构建器，最终尺寸、颜色、间距和切换动效尚未取得原版同状态像素差分；Away、输入/输出静音、Priority Speaker 和 Channel Commander 仍需在原版与网页连接同一隔离 TS3 时逐项采集真实状态变化。第 9 个详情驱逐、缓存往返中的编辑器状态以及成员离开/同 UID 重连已由真实浏览器回归关闭。
- 本轮不提高可复算完成度。`parity-progress.json` 未修改，源码覆盖仍为 `46.56%–47.23%`，严格 canonical 组件 `0/413`、严格原生 API `0/338`、正式 FP-1 至 FP-6 `0/6` 均不变。

## Task F04-EVENTIDENTITY1: 事件成员旧 CLID 与 UID 回退

- **Status**: `completed`
- **Priority**: high
- **Depends On**: F04-JOIN1、服务器事件快照、成员移动与同 UID 重连
- **Review**: [Review F04-EVENTIDENTITY1](review.md#review-f04-eventidentity1)
- **Description**:
  - 按原版 `getClientAndOnline`，事件成员先使用精确 CLID 与 UID。旧 CLID 已消失时，仅当同一 UID 恰有一个当前客户端才回退到该客户端；同 UID 多连接时保持在线语义但拒绝猜测单人菜单目标。
- **Test Requirements**:
  - `rule` TR-F04-EVENTIDENTITY1.1: 精确 CLID+UID 必须优先；CLID 被其他 UID 复用时不得绑到替代者。
  - `rule` TR-F04-EVENTIDENTITY1.2: UID-only 事件文本和旧 CLID 事件成员必须在唯一在线 UID 下可交互，权限目标、标题、Join、Find 和后续异步补全全部绑定新 CLID。
  - `rule` TR-F04-EVENTIDENTITY1.3: 同 UID 多连接或目标离线时关闭事件成员菜单，不读取或猜测单人权限目标；普通频道树继续使用严格 CLID+UID 匹配。
- **Completion Evidence**:

- [client-field-merge.js](../../../public/js/client-field-merge.js) 提供统一事件身份解析器。`main.js` 将 `serverEventsClient`、`openEventMemberMenu` 和 `eventMemberByIdentity` 接入该解析器；`workspace-actions.js` 在打开、权限返回和重试时重新解析在线客户端并重建权限目标。
- [server-information.js](../../../public/js/server-information.js) 允许 UID-only 客户端 mention 进入事件菜单，发送 `id: undefined` 保留 UID，并继续要求频道、服务器组 mention 具有目标 ID。
- 定向测试 `client-field-merge 7/7`、`server-event-model 26/26`、`workspace-actions-member-menu 51/51`。覆盖精确匹配、旧 CLID、CLID 复用、同 UID 多连接拒绝、UID-only mention、立即菜单、权限目标重绑与异步刷新。
- 已完成真实隔离 TS3 2044 与 2027 回归，证据同 F04-JOIN1。原版与网页同状态事件菜单像素和动效差分仍未验证。
- 未提高完成度。严格 canonical 组件 `0/413`、严格原生 API `0/338`、正式 FP-1 至 FP-6 `0/6` 均不变。

## Task F04-BAN1: 成员封禁身份规则链

- **Status**: `completed`
- **Priority**: high
- **Depends On**: F04 成员封禁菜单、实时权限缓存和 ServerQuery 封禁列表
- **Review**: [Review F04-BAN1](review.md#review-f04-ban1)
- **Description**:
  - 按原版 `banclient` 成功后的身份扩展链，在 `b_client_ban_create` 恰为允许时独立追加 myTS ID、原始昵称 regex 和 UID 三条 `banadd`。基础命令保持权威，身份规则逐条收集结果。
- **Test Requirements**:
  - `rule` TR-F04-BAN1.1: capability 缺失、`0` 或任何非 `1` 值均不得发送身份规则，只有实时值 `1` 为真。
  - `rule` TR-F04-BAN1.2: 三规则全发、默认昵称跳过、空 myTS/UID 跳过、80 字符 reason 编码和 81 字符拒绝必须通过。
  - `rule` TR-F04-BAN1.3: 单条或多条身份规则失败不得把成功的基础封禁报告为失败；基础失败或结果未知不得发送身份规则。
  - `rule` TR-F04-BAN1.4: 多选中的每个成员必须保留独立结果，身份规则失败通知不得谎报基础封禁失败。
  - `rule` TR-F04-BAN1.5: `banclient` 超时必须映射 `outcomeUnknown`，并走真实隔离 TS3、原版 TS6 和 2027 的双端验证。
- **Completion Evidence**:

- 已实现。[server-bans.ts](../../../server/src/server-bans.ts) 抽取安全 `banadd` 编码器。通用服务器封禁编辑器继续使用 64 字符字段和 regex 校验，身份规则使用 80 字符 reason 与原始昵称 pattern 语义。[server-bans.test.ts](../../../server/src/server-bans.test.ts) 同时锁定旧严格行为和身份规则编码。
- 已实现。[workspace.ts](../../../server/src/workspace.ts) 将 `b_client_ban_create` 纳入实时成员权限快照，仅当数值恰为 `1` 时启用身份规则。基础 `banclient` 成功后按 myTS ID、昵称、UID 并发发送独立 `banadd`，不写 IP，身份失败不改变基础成功。
- 已实现。[protocol.ts](../../../server/src/protocol.ts) 与 [session.ts](../../../server/src/session.ts) 在 `itemActionResult` 返回 `baseSucceeded` 和三条固定顺序身份规则结果。结果不包含原始 myTS ID、昵称、UID 或 reason。基础失败返回空规则，未知结果带 `outcomeUnknown`。
- 已实现。[workspace-actions.js](../../../public/js/workspace-actions.js) 保留基础成功状态并逐条通知身份规则失败。[main.js](../../../public/js/main.js) 将 `banMember` 纳入请求超时不确定性。多选结果继续按目标独立。
- 已通过专项。最终定向 `112/112`，覆盖通用编码器、capability 精确值、三规则、跳过、80/81 字符边界、单条/多条部分失败、基础失败与超时零规则、多选隔离和现有频道编辑合同。[定向日志](../../../artifacts/ts6-ban-identity-targeted-r2-20261211.log)
- 已通过完整回归。`npm test` `1367/1367`，失败、取消、跳过和待办均为 `0`。[完整日志](../../../artifacts/ts6-ban-identity-full-test-r2-20261211.log)
- 已通过静态验证。两套 TypeScript、五个相关 JavaScript 语法检查和当前 tracked diff 的 `git diff --check` 均退出 `0`。[TypeScript 日志](../../../artifacts/ts6-ban-identity-typecheck-r2-20261211.log) [语法日志](../../../artifacts/ts6-ban-identity-syntax-r2-20261211.log) [最终空白日志](../../../artifacts/ts6-ban-identity-diff-check-final-20261211.log)
- 未验证。本任务没有启动、停止或修改任何服务，尚未在真实隔离 TS3 创建真实 myTS/UID/昵称封禁条目，也未用原版 TS6 与网页操作同一目标、核对 banlist 和 2027 回归。`itemActionResult` 发送分支由类型构建覆盖，未保留因会话语义权限缓存竞态而移除的独立 Session 行为测试。
- 已收口。`Task F04-BAN1` 的完成范围是原版源码条件映射、统一安全编码器、基础封禁权威结果、身份规则独立结果、前端不确定性和多选语义。真实隔离 TS3、原版 TS6 双端、2027 与独立 Session 行为验证转入后续 F04 集成工作。
- 未提高完成度。`parity-progress.json` 未修改，源码覆盖仍为 `46.56%–47.23%`，严格 canonical 组件 `0/413`、严格原生 API `0/338`、正式 FP-1 至 FP-6 `0/6` 均不变。

## Task F04-MULTI1: 事件成员右键沿用全局多选菜单

- **Status**: `in_progress`
- **Priority**: high
- **Depends On**: F04 事件成员菜单、跨栏成员选择和逐目标权限读取
- **Review**: [Review F04-MULTI1](review.md#review-f04-multi1)
- **Description**:
  - 按原版 `main.pretty.js:18923`、`18960` 和 `19051`，服务器事件成员右键只要全局成员选择数量大于 1，就进入 `Deselect / Whispering / Chats / Moderation` 多选分支，不再显示单人 Action 区。
  - 菜单显隐以被右键的事件成员作为原版代表性目标。批量动作仍冻结并作用于当前全局选择，右键目标不在选择集合内时只额外读取它的权限来决定 Moderation 显隐。
- **Test Requirements**:
  - `rule` TR-F04-MULTI1.1: 事件日志中的在线成员右键必须复用 `Deselect / Whispering / Chats / Moderation`，且不追加单人 Join/Find Action 区。
  - `rule` TR-F04-MULTI1.2: Move、Kick from Server 和 Ban 的显隐由右键事件目标权限决定；Kick from Channel 继续按每个选中目标的权限分区，批量目标始终来自冻结的全局选择。
  - `rule` TR-F04-MULTI1.3: 11 人以上继续隐藏批量 Chats；右键目标离线时不打开菜单，非 `NORMAL` 客户端继续拒绝菜单。
  - `rule` TR-F04-MULTI1.4: 真实隔离 TS3 必须覆盖选择两名成员后在事件日志右键第三人、Moderation 代表权限差异、事件成员离线和 2027 回归。
- **Completion Evidence**:

- 已实现。[workspace-actions.js](../../../public/js/workspace-actions.js) 的 `buildMemberMultiSelectionPlan` 增加 `representativeTarget` 与 `representativePermissions`。事件和频道树入口均先读取全局选择；点击或右键目标不在选择内时，额外读取该目标的权限。
- 已实现。事件多选仍以冻结选择执行批量动作，右键目标只控制 Move、Kick from Server、Ban 等原版代表性菜单项的显隐。事件上下文不再进入单人 Join/Find 分支。
- 已通过确定性合同。`workspace-actions-member-menu.node-test.mjs` `51/51` 与 `workspace-actions-multi-select.node-test.mjs` `17/17` 合并 `68/68`，覆盖事件成员分流、选择外目标权限代表、11 人 Chats 隐藏和逐目标频道踢出权限分区。[当前日志](../../../artifacts/ts6-event-member-menu-multi-current-20261211.log)
- 已通过当前完整回归。`npm test` `1404/1404`，失败、取消、跳过和待办均为 `0`。
- 已通过现有真实 TS3 多选链。隔离候选 2031 在真实隔离 TS3 上选中两名成员并取得多选菜单与逐目标频道踢出分区；2027 双访客 `805/806` 通过跨栏保留选择和菜单不丢选择，事件成员详情、离开保留及同 UID 重绑也通过。[2031 JSON](../../../artifacts/ts6-current-2031-multiselect-channel-kick-20261210.json) [2027 跨栏 JSON](../../../artifacts/ts6-workspace-cross-pane-selection-2027.json) [2027 事件 JSON](../../../artifacts/ts6-2027-event-member-menu-immediate-20261211.json)
- 已修复真实发送边界。[main.js](../../../public/js/main.js) 的 `workspaceRequest()` 在跨 WebSocket 前把成员目标 `id` 统一转换为正整数 CLID。多选冻结项原先保存字符串 ID，权限读取、移动、踢出和封禁共享该入口；[workspace-request-timeout.node-test.mjs](../../../scripts/workspace-request-timeout.node-test.mjs) 已断言网络载荷必须使用数值成员 ID。
- 已通过同事件日志第三人真机矩阵。[workspace-actions-multi-select-event.live.browser.mjs](../../../scripts/workspace-actions-multi-select-event.live.browser.mjs) 在隔离 TS3 `127.0.0.1:19985` 创建观察者 `clid=4691`、选中项 A/B `clid=4692/4693` 和事件代表 C `clid=4694`。A/B 选择在菜单期间保持为 `m:4692`、`m:4693`；事件日志右键 C 实际发送 `4692/4693/4694` 三条数值 `itemDetails`。代表成员权限读取到 `canCreateBanIdentities=true` 和 `maxBanDuration=-1`，Ban 行按原版条件出现。
- 已通过菜单和离线语义。菜单包含 `Multi Selection / Deselect all Clients / Whispering / Chats / Moderation`，不包含单人 `Join / Find`；C 断开后旧事件 mention 再右键不会打开菜单，A/B 选择保持不变。四客户端页面错误与 console error 均为 `0`。[结构化证据](../../../artifacts/ts6-event-member-multi-select-live-2044.json) [在线菜单截图](../../../artifacts/ts6-event-member-multi-select-live-2044.png) [离线目标截图](../../../artifacts/ts6-event-member-multi-select-offline-live-2044.png)
- 已建立 1280 × 800、DPR 1 的同状态长昵称临界菜单差分。最新运行 `runId=7be98b30` 中，网页与原版根宽均为 `260px`，网页 surface 为 `258 × 336`，原版 list 为 `258.4 × 336`；网页标题在 `216 × 19` 的可视宽度内按原版 ellipsis 截断，原版标题文字宽 `216.4`，`bestOffset=0,0`。长随机昵称触发的 surface 越界已用 `max-inline-size:100%` 收到菜单内容区内，悬停行颜色为原版 `rgb(201,217,229)`。整块 `258 × 336` 截图完全匹配率为 `14.3757%`，最大差不超过 `2/4/8` 的像素比例分别为 `62.31% / 75.98% / 89.67%`，仍不能视为像素复刻通过。[side-by-side](../../../artifacts/ts6-event-member-multi-select-sideBySide-crop.png) [diff](../../../artifacts/ts6-event-member-multi-select-diff-crop.png)
- 已通过回归。发送边界、多选菜单与多选计划 `70/70`，完整 `npm test` `1404/1404`；失败、取消、跳过和待办均为 `0`。两套 TypeScript、四个相关 JavaScript 语法检查和 `git diff --check` 均通过，空白检查仅报告既有 LF/CRLF 规范化提示。2027 真实 TS3 的本轮频道点击状态和跨栏选择回归通过，双击只加入一次、切换音一次、窄桌面鼠标首击留在频道树、跨栏选择与右键保留选区均通过，页面错误与 console error 均为 `0`。[频道交互 JSON](../../../artifacts/ts6-channel-click-state-2027.json) [跨栏选择 JSON](../../../artifacts/ts6-workspace-cross-pane-selection-2027.json)
- 剩余验证。当前静态差分仍远低于正式 `99%` 完全匹配门槛，透明菜单背景、字体抗锯齿和逐帧动效尚未关闭；本轮未复跑当前未启动的 2027 入口，2027 收口批次仍需最终复跑。[Task F04-MULTI1](tasks.md#task-f04-multi1) 因此保持 `in_progress`，其源码合同、发送边界和隔离 TS3 真实链路已关闭。
- 未提高完成度。`parity-progress.json` 未修改，源码覆盖仍为 `46.56%–47.23%`，严格 canonical 组件 `0/413`、严格原生 API `0/338`、正式 FP-1 至 FP-6 `0/6` 均不变。

## Task F04-TALK1: Talk Power 请求/取消迁回连接活动通知中心

- **Status**: `in_progress`
- **Priority**: high
- **Depends On**: F04 成员右键菜单、连接活动通知中心、实时成员权限读取
- **Review**: [Review F04-TALK1](review.md#review-f04-talk1)
- **Description**:
  - 按原版 `main.pretty.js:18141`、`18159`、`18177`、`18150` 和 `18234`，把 Request/Cancel Talk Power 从成员右键菜单迁回连接活动通知中心。缺权提示提供标题、正文、Details、50 字符 Optional Message、破坏性 Cancel 和 Request；pending 提示提供破坏性 Cancel。
  - Request 只在自身当前频道确实低于 `channel_needed_talk_power`、尚无 `client_talk_request` 且账号具备请求能力时出现。Cancel 添加 `needTalkPower` ignore，Request 成功后移除提示但不添加 ignore；自身切换频道清除 ignore 并重新协调；底层请求或取消失败静默。
  - 成员菜单完全移除 Request/Cancel Talk Power 两项，即使服务端返回对应 action 也不得显示。服务端 `client_talk_request_msg` 上限为 50。
- **Acceptance Criteria Addressed**:
  - F04-TALK1.1：缺权与 pending 状态的资格顺序、生命周期和静默失败与原版一致。
  - F04-TALK1.2：通知中心 Details、输入、按钮和 pending Cancel 的 DOM 语义可操作。
  - F04-TALK1.3：成员菜单不再承载 Talk Power 动作，50 字符边界由服务端执行。
- **Test Requirements**:
  - `rule` TR-F04-TALK1.1: `doesNeedTalkPower && !hasTalkPowerRequest && b_client_request_talker` 的顺序与网页状态模型一致；pending 状态不受忽略状态和请求能力遮断。
  - `rule` TR-F04-TALK1.2: 缺权提示必须包含原版标题、正文、Details、Optional Message、50 字符限制、破坏性 Cancel 与 Request；pending 必须直接显示破坏性 Cancel。
  - `rule` TR-F04-TALK1.3: Cancel 设置 ignore；Request 先 `trim()` 后发送、移除提示且不设置 ignore；自身切频道清除 ignore；请求/取消失败不得创建错误通知。
  - `rule` TR-F04-TALK1.4: 成员菜单不渲染 Request/Cancel Talk Power；服务端接受 50 字符并拒绝 51 字符，取消命令发送空消息。
  - `rule` TR-F04-TALK1.5: 真实隔离 TS3 与 2027 必须覆盖权限拒绝、请求成功、pending、取消、撤权、自身切频道和失败反馈；本项未完成前任务不得关闭。
  - `rule` TR-F04-TALK1.6: 原版视觉探针只有在 DOM 探测完成、PNG 截图成功、Talk Power 状态文字与 Accessory 均存在时才可退出成功；无截图、零匹配和探针异常必须写入 `passed:false` 的结构化失败证据。
- **Validation Evidence**:
  - 已通过前端确定性合同 `57/57`，覆盖纯状态模型 `6/6`、通知接线 `6/6` 和成员菜单 `45/45`。证据为 [定向日志](../../../artifacts/ts6-talk-power-source-targeted-final-20261211.log)。
  - 已通过当前 `workspace-actions` 定向服务端测试 `75/75`，其中 Talk Power 合同验证 Request、50 字符边界、Cancel 和 51 字符拒绝。该计数包含主代理并行加入的两项 Join 权限缓存测试。证据为 [服务端日志](../../../artifacts/ts6-talk-power-workspace-actions-final-20261211.log)。
  - 已通过 2027 通知中心浏览器回归，19 个检查全部通过，其中包含 Details/输入/破坏性 Cancel、Request 无 dismissed 回调地移除、pending Cancel 可见。证据为 [2027 日志](../../../artifacts/ts6-talk-power-notification-browser-2027-final-20261211.log)。
  - 已通过完整回归快照 `npm test` `1382/1382`，失败、取消、跳过和待办均为 `0`。证据为 [完整日志](../../../artifacts/ts6-talk-power-npm-test-final-20261211.log)。
  - 已通过真实隔离 TS3 单端闭环。隔离服 `127.0.0.1:19985` 实际生效的权限为 `i_client_needed_talk_power=25`、`i_client_talk_power=10` 和临时 `b_client_request_talker=1`。页面实际输入总长 50、包含两边空格的正文，WebSocket 发送值和 TS3 回读值均裁剪为同一 46 字符正文；50 字符协议边界由服务端确定性合同覆盖。Cancel 发送空正文并清空申请；pending、撤权、恢复、自身切频道和权限过期静默失败均通过，页面与 console error 均为 `0`。证据为 [结构化结果](../../../artifacts/ts6-talk-power-live-2044.json)、[缺权截图](../../../artifacts/ts6-talk-power-missing-2044.png)、[pending 截图](../../../artifacts/ts6-talk-power-pending-2044.png) 与 [撤权截图](../../../artifacts/ts6-talk-power-revoked-2044.png)。
  - 已通过真实隔离 TS3 双端管理员 Grant 闭环。目标客户端第二次提交 pending Request 后，第二浏览器上下文以临时 Server Admin 组加入；管理员成员详情显示 `Requested Talk Power` 状态和 Accessory。真实点击后 WebSocket 发送并完成 `grantTalkPower`，TS3 读回目标 `clid=4766` 的 `client_is_talker=1`、`talkRequest=0`，目标 pending 通知与 Accept 按钮消失。管理员、目标、频道权限、组成员权限、数据库记录和两枚临时 privilege key 均已完整清理。[管理员 Grant 截图](../../../artifacts/ts6-talk-power-admin-grant-2044.png)
  - 双端运行发现并修复两项真实协议缺陷。[welcome.ts](../../../server/src/welcome.ts) 的客户端属性白名单缺少 `client_talk_request`，导致管理员欢迎快照无法判断 pending，现已补齐；[workspace.ts](../../../server/src/workspace.ts) 的跨客户端授权误用只修改当前查询客户端的 `clientupdate`，真实 TS3 返回 `1538 invalid parameter`，现已恢复为 `clientedit clid=<id> client_is_talker=1`。两项均已在通知接线合同和 `workspace-actions` 服务端测试中加入防回归断言。
  - 已补齐 Talk Power 运行时语言兜底。[main.js](../../../public/js/main.js) 在语言包和英文目录均不可用时仍返回三条完整英文通知文案，不会暴露 `client.talk_power.*` 原始键；[talk-power-notification-wiring.node-test.mjs](../../../scripts/talk-power-notification-wiring.node-test.mjs) 直接执行空目录下的实际翻译函数锁定该行为。
  - 已修复真实运行发现的通知动作缺陷。[workspace-actions.js](../../../public/js/workspace-actions.js) 返回的 API 现暴露 `applyAction()`，避免 Request 按钮移除后异常被原版静默失败分支吞掉而没有发送 WebSocket 请求；[talk-power-notification-wiring.node-test.mjs](../../../scripts/talk-power-notification-wiring.node-test.mjs) 已锁定该接线合同。
  - 已通过当前完整回归。`npm test` `1456/1456`，新增合同锁定 pending 欢迎字段、`clientedit` 跨客户端命令族、Talk Power 空目录语言兜底、Activity Slideover 原版几何与同帧边缘提示取消；失败、取消、跳过和待办均为 `0`。后续相关专项 `37/37`、活动滑出层联合 `69/69`、活动滑出层同帧竞态专项 `7/7`、`npm run typecheck`、主脚本语法和 `git diff --check` 均通过。[当前完整回归日志](../../../artifacts/ts6-activity-slideover-full-test-current-20261211.log) [当前 TypeScript 日志](../../../artifacts/ts6-activity-slideover-typecheck-current-20261211.log) [当前空白日志](../../../artifacts/ts6-activity-slideover-git-diff-check-current-20261211.log)。2027 首页返回 HTTP `200`，现有生产 TS3、隔离 Voice、隔离 QEMU 和 2027 Node 均未停止或重启。
  - 已按原版 `main.pretty.js:51656-51693`、`52706-52712` 与 `71479` 修正成员详情 Accessory。[ts-details.js](../../../public/js/ts-details.js) 现在生成无 `role`/tabindex 的 `div.tsv-button.tsv-button-plain.ts-talk-power-request-button`，内部为 `.tsv-icon.tsv-icon-stack > .tsv-icon.tsv-item-icon-stack > svg`；[ts-details.css](../../../public/css/ts-details.css) 同步 plain button 选择器和绿色图标变量。点击停止冒泡并调用 Grant，Tooltip 保留原版 `350ms`。确定性合同 `34/34`，完整 `npm test` `1456/1456`。[定向日志](../../../artifacts/ts6-talk-power-accessory-targeted-20261211.log) [完整日志](../../../artifacts/ts6-talk-power-accessory-full-test-20261211.log)
  - 已重新运行真实隔离 TS3 全链路，[talk-power.live.browser.mjs](../../../scripts/talk-power.live.browser.mjs) 现直接验证原版 Accessory DOM、无键盘语义、两层图标栈和 Grant 行为。隔离服 `127.0.0.1:19985` 与 2044 的缺权、50 字符输入、pending、Cancel、管理员 Grant、撤权、恢复与静默失败均通过，最终 `passed: true`，页面和 console error 均为 `0`；临时频道 `1589`、频道/组权限、两枚 privilege key、客户端和管理员数据库记录全部清理。[结构化证据](../../../artifacts/ts6-talk-power-live-2044.json)
  - 已通过两套 TypeScript、八个相关 JavaScript 语法检查及 `git diff --check`，所有退出码为 `0`；空白检查只报告既有 LF/CRLF 规范化提示。证据为 [TypeScript/语法日志](../../../artifacts/ts6-talk-power-typecheck-syntax-final-20261211.log) 与 [空白日志](../../../artifacts/ts6-talk-power-git-diff-check-final-20261211.log)。
  - 已补齐原版视觉门禁自身的可执行回归。[talk-power-ts6-visual-gate.mjs](../../../scripts/talk-power-ts6-visual-gate.mjs) 现在把探针评估与证据写入拆成可测试合同，只有 DOM 完成、截图请求且成功、状态文字与 Accessory 同时存在才输出 `passed:true`；无截图、零匹配、探针异常都会写入失败原因。新增 [talk-power-ts6-visual-gate.node-test.mjs](../../../scripts/talk-power-ts6-visual-gate.node-test.mjs) `4/4`，[回归日志](../../../artifacts/ts6-talk-power-visual-gate-regression-20261211.log) 记录四项均通过。
  - 原版当前位于隔离服 `TS6 Parity VM` 的普通成员详情状态，CLID `4478`，Light 主题，视口 `1280×800`、DPR `1.0000000149011612`。Windows 原生窗口捕获可稳定取得当前界面截图，但 CDP `Page.captureScreenshot()` 仍超时；本轮实际探针正确返回 `passed:false`，失败原因为截图失败、Talk Power 状态文字为 `0`、Accessory 为 `0`。[探针 JSON](../../../artifacts/ts6-talk-power-visual-gate-probe-39728.json) [原生窗口截图](../../../artifacts/ts6-native-window-capture-current.jpg)
  - 已为同一隔离时间点增加显式暂停合同。[talk-power.live.browser.mjs](../../../scripts/talk-power.live.browser.mjs) 可在 `TSWEB_TALK_POWER_VISUAL_PAUSE=1` 时分别停在真实 pending 和 Grant 完成后，写入目标 CLID、昵称、频道、申请正文与服务端状态，等待明确的恢复文件后继续。2044 实跑已到达 pending `clid=4811`、`talkRequest=1796988791` 和 Grant 后 `isTalker=true`、`talkRequest=0` 两个时间点；用户随后用实体 Escape 中止 Windows Computer Use，脚本按显式恢复合同继续完成，最终 `passed:true`，页面和 console error 均为 `0`，临时频道、权限、两枚 privilege key、客户端和管理员数据库记录全部清理。[暂停证据](../../../artifacts/ts6-talk-power-visual-pause.json) [完整链路结果](../../../artifacts/ts6-talk-power-live-2044.json)
  - 已按原版通知 Widget 收口缺权与 pending 的默认折叠态。两者默认只显示图标、标题、状态和 Expander；点击标题或 Expander 后展开正文、Optional Message 和动作区，并同步移除折叠文案、更新箭头状态。新增 `universal.more` 英文、中文与英文离线兜底，真实通知不再暴露翻译键。
  - 已修复通知拖拽层在 `pointerdown` 阶段捕获新版 Widget 交互控件的缺陷。真实用户现在可以通过 Details/more、标题和 Expander 展开原版折叠 Widget，不再被拖拽监听吞掉点击。
  - 已把详情状态卡改为原版 `li.tsv-item`、`.ts-simple-card` 盒模型，并保留副文本、结构化文本与安全 URL；Talk Power 时间使用“今天 14:30”“昨天 14:30”等 calendar 文案。Tooltip 对齐 `mouseenter`/`mouseleave`、`350ms` 延时、`5px` 距离、上下翻转和水平避让。
  - 已通过 Talk Power、详情、频道容量与视觉门禁联合测试 `50/50`，并通过 2027 通知中心浏览器回归 `19/19`。证据为 [2027 日志](../../../artifacts/ts6-talk-power-ts6-widget-notification-center-2027-current-20261211.log)。
  - 当前完整 `npm test` `1485/1485`，失败、取消、跳过和待办均为 `0`；`npm run typecheck`、相关 `node --check` 与 `git diff --check` 均通过，空白检查只报告既有 LF/CRLF 规范化提示。[完整回归日志](../../../artifacts/ts6-talk-power-final-full-test-20261211.log) [TypeScript 日志](../../../artifacts/ts6-talk-power-final-typecheck-20261211.log)
  - 已按原版 plain notification 的原生宿主重新校准覆盖层。主工作区锚定中央 `.channels-panel`，覆盖层固定为 `x=270, y=44, width=500`；toast 为 `480×26`，展开后 `480×121.203125`，输入框 `443×26`，输入条和动作条均 `36px`，Cancel `30×26 rgb(218,77,77)`，Request `30×26 rgb(34,101,143)`，展开箭头为 `transform:none`。`input[type="text"]` 的全局 `44px` 高度曾覆盖组件尺寸，现由原版同级的 `.ts-notification-widget .ts-notification-input` 选择器强制恢复 `26px`。[候选实跑证据](../../../artifacts/ts6-talk-power-candidate-computed-light-20261211-final.json) [折叠截图](../../../artifacts/ts6-talk-power-candidate-computed-light-20261211-final.png) [展开截图](../../../artifacts/ts6-talk-power-candidate-computed-light-20261211-final-expanded.png)
  - 更新后的 Talk Power 接线回归为 `11/11`、视觉门禁自测为 `24/24`，通知运行时回归为 `11/11` 并锁定中央 `.channels-panel` 宿主及右侧详情栏不得接管的顺序。主脚本及两个 Talk Power 浏览器脚本语法检查退出 `0`。2044 实跑为 `passed:true`，页面和 console error 均为 `0`；隔离 TS3 的真实 WebSocket 回归重新通过全部 26 项，临时频道、权限、privilege key 和数据库记录均完整清理。[真实链路结果](../../../artifacts/ts6-talk-power-live-2044.json)
- **Implementation Files**:
  - 产品：`public/js/talk-power-notification-model.js`、`public/js/main.js`、`public/css/teamspeak.css`、`public/js/workspace-actions.js`、`public/js/ts-details.js`、`public/css/ts-details.css`、`server/src/workspace.ts`。
  - 测试与接线：`scripts/talk-power-notification.node-test.mjs`、`scripts/talk-power-notification-wiring.node-test.mjs`、`scripts/workspace-actions-member-menu.node-test.mjs`、`scripts/client-details-status.node-test.mjs`、`scripts/talk-power.live.browser.mjs`、`scripts/talk-power-ts6-visual-gate.mjs`、`scripts/talk-power-ts6-visual-gate.node-test.mjs`、`scripts/notification-center.browser.mjs`、`scripts/notification-runtime-wiring.node-test.mjs`、`server/src/workspace-actions.test.ts`、`package.json`。
  - `server/src/workspace.ts` 的 50 字符修改发生在本任务早期；收到主代理并行保护指令后未再修改该文件。
- **Remaining Validation**:
  - 尚未让原版 TS6 与网页连接同一隔离 TS3，对照缺权、Request、pending、Cancel、撤权、自身切频道、静默失败和管理员 Grant 前后状态的通知中心与成员详情视觉及逐帧动效。
  - 原生窗口截图通道已经可用，但尚未把原版切到真实 pending 状态并取得无损 PNG。当前 CDP 截图失败与普通成员状态只能作为负向门禁证据，不能计入像素通过。
  - 2044 已证明可按真实 pending 和 Grant 后状态暂停，但该次 Windows 界面采集被用户中止，没有取得原版 pending/past-Grant 截图或 DOM 几何，不能把暂停时服务端状态当作视觉通过。
  - 本轮改动后的 2027 真实 WebSocket Talk Power Request/Cancel 回归尚未复跑；现有 2027 证据是通知中心组件回归。
  - 2027 的 `/api/config` 返回 `serverAddressLocked:true`，不能切换至隔离 TS3。2027 可做现有服只读和普通交互回归，但不得在生产 TS3 创建临时权限或执行 Grant 写入。
  - 原版 `main.pretty.js:34283` 的 Grant 只在 pending request 时成立，原始状态卡 `71167-71171` 是可见入口。[原版](../../../E:/Workspace/.cache/ts6-msi-extract-20261205/TeamSpeak/html/client_ui/main.pretty.js) 中 Revoke 只有动作定义，当前解包没有可见 UI 调用点，因此不新增网页右键菜单项。
- 未提高完成度。`parity-progress.json` 未修改，源码覆盖仍为 `46.56%–47.23%`，严格 canonical 组件 `0/413`、严格原生 API `0/338`、正式 FP-1 至 FP-6 `0/6` 均不变。

## Task F04-BOTTOMBAR1: 底栏中央工具 SVG 几何与像素复核

- **Status**: `completed`
- **Priority**: high
- **Depends On**: F04 主界面中央工具、原版 TS6 解包资源、真实 TS3 连接和 2027
- **Review**: [Review F04-BOTTOMBAR1](review.md#review-f04-bottombar1)
- **Description**:
  - 按原版 `main.pretty.js` 中 `tsv-central-toolbar`、`tsv-tool-button`、`tsv-tool-button-icon-container` 与 `tsv-tool-button-context-menu-toggle` 的实际 DOM/CSS 合同复刻 Away、输入和输出三组底栏工具。
  - 在 1026 × 642、DPR 1.5、白色主题和真实隔离 TS3 连接状态下，与原版 TS6 采集同 selector 裁图，先锁定几何、SVG 根节点和分隔线，再评估像素差。
- **Test Requirements**:
  - `rule` TR-F04-BOTTOMBAR1.1: 中央工具、Away 按钮、22 × 22 主图标、16 × 16 展开箭头和分隔线的坐标、尺寸、颜色与伪元素合同必须一致。
  - `rule` TR-F04-BOTTOMBAR1.2: 主 SVG 必须无基线漂移，并保留原版 `clip-rule`、`fill-rule`、`shape-rendering`、`stroke-linejoin` 和 `stroke-miterlimit` 渲染属性。
  - `rule` TR-F04-BOTTOMBAR1.3: 2027 必须在真实 TS3 连接状态下保持 HTTP 可用，且不得停止或重启生产语音服。
  - `rule` TR-F04-BOTTOMBAR1.4: 原版与网页同尺寸裁图的正式视觉门禁未通过前，不得把底栏专项或整客户端视觉门禁标为完成。
- **Completion Evidence**:
  - 已实现。[teamspeak.css](../../../public/css/teamspeak.css) 为主 SVG 增加 `display:block`、`flex:none`，补齐原版 SVG 根节点渲染合同，并将展开箭头定位到 `left:0; bottom:0`，消除此前约 `0.97px` 的基线漂移和箭头错位。
  - 已通过专项合同。[bottom-toolbar-native.node-test.mjs](../../../scripts/bottom-toolbar-native.node-test.mjs) `12/12`，锁定按钮层级、44px 工具栏、26px 按钮、22px 主图标、16px 展开箭头、SVG 根属性和分隔线。
  - 已完成真实连接几何复核。原版和网页在 1026 × 642、DPR 1.5、白色主题下均为：toolbar `x=322, y=0, 138 × 44`；Away `x=322, y=9, 48 × 26`；主图标 `x=332, y=11, 22 × 22`；展开箭头 `x=354, y=19, 16 × 16`；分隔线 `right=4px, width=1px, height=18px, margin=2px 0, background=rgb(201, 217, 229)`。[结构化证据](../../../artifacts/ts6-bottom-toolbar-svg-align-20261211.json)
  - 已完成原版运行态 DOM 复核。Away 与输出设备均使用同一个 `item_expand` SVG。Away 展开器没有 `tsv-is-visually-disabled`，计算描边为 `rgb(71,71,71)`；输出设备展开器带有该类，计算描边为 `rgb(136,136,136)`。网页据此移除单独的颜色 sprite，改由父级状态、`--tsv-icon-base` 和原版路径合同共同驱动。
  - 已通过正式同渲染器视觉门禁。原版 TS6 与网页均在 Chromium `158.0.8127.89` 中采集 `207 × 66`、DPR 1.5 同 selector 裁图，`13662/13662` 像素完全一致，不同像素与超过 16 的像素均为 `0`，平均和最大通道差均为 `0`，匹配率 `100%`。[结构化差分](../../../artifacts/bottom-toolbar-same-renderer-diff.json) [并排图](../../../artifacts/bottom-toolbar-same-renderer-side-by-side.png) [阈值差分图](../../../artifacts/bottom-toolbar-same-renderer-diff.png) [网页运行态证据](../../../artifacts/bottom-toolbar-same-renderer-web-evidence.json)
  - 已通过完整回归。`npm test` `1439/1439`，失败、取消、跳过和待办均为 `0`；两套 TypeScript 检查和当前 `git diff --check` 均通过，空白检查只报告既有 LF/CRLF 规范化提示。
- **Environment Evidence**:
  - 2027 首页返回 HTTP `200`，监听 `127.0.0.1:2027`，Node PID `66604`。
  - 生产 TS3 继续监听 UDP `9987`，`ts3server` PID `22828`。本专项没有停止或重启现有语音服。
- **Out-of-Scope Boundaries**:
  - 本任务只断言 Chromium `158.0.8127.89` 中同一静态状态的原版与网页裁图一致。普通用户浏览器的主版本矩阵是独立验收边界。
  - 本任务不提高整客户端视觉门禁。`parity-progress.json` 未修改，源码覆盖仍为 `46.56%–47.23%`，严格 canonical 组件 `0/413`、严格原生 API `0/338`、正式 FP-1 至 FP-6 `0/6` 均不变。
