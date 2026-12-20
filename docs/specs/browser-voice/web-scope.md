# TeamSpeak 网页端功能范围与验收清单

2026 年 12 月 17 日 · 面向用浏览器加入现有 TS3 服务器的玩家和管理员。以访客语音为首要场景，网页能承载的操作继续按 TS6 对照。本文供确定产品范围，原版完整对照见[规格](spec.md)。

## 建议从网页版排除

| 桌面功能 | 网页上的处理 |
|---|---|
| 安装、开机自启、后台常驻、关闭到托盘 | 打开网址进入，保留用户主动连接和断线恢复。关闭页面后结束会话。 |
| 桌面客户端检查更新、下载补丁、重启安装 | 由站点发布版本。通话期间避免强制刷新。 |
| 原生窗口标题栏、置顶、最小化、任务栏闪烁、启动时恢复独立系统窗口 | 交给浏览器和操作系统。保留页面内侧栏、弹层、拖动分栏和焦点恢复。 |
| 跨应用键盘钩子、系统快捷键设置、Linux X11 或桌面门户授权 | 保留页面内按键说话、静音和快捷键配置。按住发话键时切出页面要能安全结束发话。 |
| 为第三方桌面程序在玩家电脑上开监听端口、管理本机应用授权 | 网页只连接站点的语音网关。保留正式站点的 HTTPS 和 WSS。 |
| 桌面内嵌浏览器版本、原生调试菜单、运行时热重载和本地日志级别 | 普通用户设置中省去。保留连接失败、麦克风权限和音频设备故障的可操作提示。 |

产品界面建议直接省去这些纯桌面入口。要是某一浏览器暂时无法提供某个网页功能，例如指定输出设备，应说明限制并给出可用选项。

## 浏览器要保留的体验

| 场景 | 验收重点 |
|---|---|
| 访客连接、身份、书签与重连 | 只用昵称即可加入指定服，身份连续，密码错误能重试，断线能恢复。 |
| 麦克风、耳机与通话 | 双向语音、静音、按键说话、语音激活、音量、降噪、回声消除、设备切换与恢复。覆盖权限拒绝、拔插、失焦及多标签页麦克风归属。 |
| 频道、成员与管理 | 保留频道树、切台、详情、右键菜单、拖放、权限和管理反馈。普通成员与管理员在隔离服分别验证成功和拒绝分支。 |
| 聊天、密语与提醒 | 保留 TS3 文字聊天、私聊、搜索、未读、提示音、密语目标隔离。页面内可见提醒优先，系统通知可选。 |
| 文件、头像与录音 | 使用浏览器选取、拖放、下载文件。保留频道文件权限、录音控制和导出，省去桌面绝对路径和文件管理器操作。 |
| 界面与移动浏览器 | 对照 TS6 的布局、动作、配色、菜单和提示反馈。桌面验鼠标键盘，手机验触控、窄屏和麦克风操作。 |

## 以后再做

- myTeamSpeak 登录、两步验证、云同步、官方联系人与 Matrix 群聊。访客身份、TS3 私聊和本地书签属于当前范围。
- 屏幕共享、摄像头、视频通话与直播。后续按浏览器授权选源、实际收发、停止共享和权限撤销验收。桌面原生选源器与系统级悬浮条可以省去。

## 原版清单复核

[原生接口清单](ts6-web-native-api.csv) 中的 38 个 `desktop_only` 接口按以下方式逐项归类。每个接口只列一次。

| 建议 | 涉及的原版接口 |
|---|---|
| 省去自启和更新 | `getAutoStart`、`setAutoStart`、`checkForUpdate`、`getUpdateState`、`runUpdate` |
| 省去桌面外壳和调试 | `enableCompactWindowButtons`、`getActivePopupStartupUrls`、`getChromeVersion`、`getLogLevel`、`setLogLevel`、`hotReload` |
| 省去系统快捷键接入 | `applyPortalShortcuts`、`getPortalShortcutStates`、`getX11InputSeen`、`openSystemShortcutConfig`、`checkHotkeyAccess` |
| 省去本机服务配置 | `wssSetApp`、`wssSetEnabled`、`wssSetPort` |
| 保留采集、频道提交和文件选择 | `activateCaptureDevice`、`flushChannelUpdates`、`showFileDialog` |
| 保留快捷键设置和配置管理 | `getHotkeySupport`、`getHotkeys`、`getLocalHotkeys`、`getHotkeyProfiles`、`addHotkeyProfile`、`applyHotkeyProfile`、`deleteHotkeyProfile`、`renameHotkeyProfile` |
| 用页面焦点、未读和提醒承接 | `focusPopupWindow`、`setWindowBadgeCount`、`tsnotifications_flashTaskbar`、`tsnotifications_updateNotification` |
| 随共享和官方群聊后置 | `getScreenshareSupport`、`subscribeAvailableSourcesWithScreenshots`、`unsubscribeAvailableSourcesWithScreenshots`、`tschat_updatePowerLevels` |

[组件清单](ts6-web-components.csv) 的 24 个带此标签的组件中，聊天搜索、侧栏、通知、快捷键编辑和拖放区域仍有网页用途，账号恢复和共享界面随后置功能处理。标注为 `infrastructure` 的接口也需要核对用户可见效果，例如 `getBookmarks` 和 `getPreferences`。

## 2026 年 12 月 18 日网页验收清单

每行按指定条件单独验收。下表以 `voice-20261218.2-capture` 为准。通过仅覆盖该行描述的环境，换版本后按受影响范围复测。桌面省略项和后置功能另列，原版[源码映射估算](parity-progress.json)用于追溯。场景计数和原版组件覆盖率分别统计。

| 场景 | 状态 | 条件及证据 |
|---|---|---|
| 首启、协议与昵称 | 通过 | [浅色 Chrome](../../../artifacts/voice-round2-20261218/candidate-light.json) 从协议滚动、接受、选主题到输入昵称并入服 |
| 并发排队 | 通过 | [第 4 人取消，第 5 人递补](../../../artifacts/voice-round2-20261218/candidate-light.json)，取消者没有入服 |
| 四人频道和身份 | 通过 | [四个页面和隔离服一致](../../../artifacts/voice-round2-20261218/candidate-light.json)，同时断线后四人恢复原身份 |
| 四人轮流及同时讲话 | 通过 | [两轮发话](../../../artifacts/voice-round2-20261218/candidate-light.json)，每人向三人发话后静默，两人同时发话时核对另两端的发言人编号和输出峰值 |
| 采集超时恢复 | 通过 | [浏览器授权挂起、设备变化与旧音轨释放](../../../artifacts/voice-round2-20261218/voice-20261218.2-capture-timeout2.json)，[音轨约束挂起](../../../artifacts/voice-round2-20261218/green.log) |
| 按键说话与静音 | 通过 | [静音时收发零语音包，解除后远端恢复出声](../../../artifacts/voice-round2-20261218/voice-20261218.2-capture-timeout2.json) |
| 降噪与语音激活算法 | 通过 | [Chrome 合成信号验证 Speex](../../../artifacts/voice-round2-20261218/voice-20261218.2-capture-timeout2.json)，[自动和手动 VAD 回归](../../../artifacts/voice-round2-20261218/full.log) |
| 弱网下短句 | 通过 | [接收侧注入抖动和连续丢帧](../../../artifacts/voice-round2-20261218/voice-20261218.2-capture-timeout2.json)，12 次均有首响和后续声音，逐轮核对 3 帧补偿 |
| 连续发话和失焦停麦 | 通过 | [90 秒合成输入](../../../artifacts/voice-round2-20261218/voice-20261218.2-capture-sustain.json)，每 5 秒测一次接收电平，模拟失焦后确认停发和静默 |
| 长时间通话 | 待验 | 连续 8 小时记录音频、内存和重连情况 |
| 实物设备与原版听感 | 待验 | 对照 TS6 实测耳麦、外放回声、键盘噪声、轻声说话和 USB 拔插 |
| 后台与移动端 | 待验 | 浏览器真实切后台、锁屏、系统休眠返回、移动端触控和设备抢占 |
| 独立外网 | 待验 | 在服务器所在网络之外验证 HTTPS、WSS、入服与双向发话 |
| 界面与交互 | 待验 | 按原版同状态对照布局、主题、快捷键和设置持久化 |
| 频道成员与管理 | 待验 | 切台、详情、拖放、权限成功和拒绝分支在当前版本成组复测 |
| 消息与文件 | 待验 | 私聊、未读、搜索、密语隔离、文件权限及录音导出在当前版本成组复测 |

此前版本的分项记录见[现状](CURRENT.md)。
