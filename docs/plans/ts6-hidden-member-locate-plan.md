# TS6 多层频道成员定位

## Repository findings

- 原版 `main.js` 的 `Find Client in Server` 通过 `focusItem` 让频道树展开目标成员的祖先并调用 `scrollToItem`。
- 网页 `public/js/main.js` 已有 `findMemberInTree()`，能处理频道祖先展开、滚动和焦点。
- 网页 `public/js/directory.js` 的在线成员与搜索结果目前只选择成员所在频道，用户无法从可见入口定位已折叠频道内的成员。
- 现有 `artifacts/ts6-2027-hidden-member-locate.cjs` 通过隐藏 DOM 节点派发事件验证过内部函数路径，缺少真实用户入口验收。

## Approach

复用已有 `findMemberInTree()`，给目录模块注入一个成员定位回调。在线成员行和成员搜索结果调用该回调，回调负责展开祖先、滚动成员行并设置焦点。保持频道选择和移动端现有导航行为，避免复制频道树状态逻辑。

## Affected files

- `public/js/main.js` 传入目录成员定位回调，并确保回调可接收客户端或客户端 ID。
- `public/js/directory.js` 为在线成员和搜索结果提供可见的定位操作。
- `public/index.html` 仅在现有目录入口需要语义化定位按钮时调整标记。
- `public/css/directory.css` 对定位按钮使用原版图标尺寸和悬停状态。
- `scripts` 或 `artifacts` 下新增最小浏览器验收脚本，禁止直接向隐藏 DOM 派发事件。

## Implementation

- [ ] 将 `findMemberInTree()` 暴露为目录模块可调用的回调。
- [ ] 让在线成员入口定位真实成员，并保留选择频道行为。
- [ ] 让成员搜索结果提供定位动作，覆盖折叠的四层频道链。
- [ ] 校准桌面和移动端定位按钮的图标、焦点和点击区域。
- [ ] 补充真实用户入口的自动回归。

## Validation

- [ ] `node --check public/js/main.js public/js/directory.js`。
- [ ] 1280 × 768 桌面四层折叠链中，从可见目录成员入口定位成员，所有祖先展开，成员进入频道树视口并获得焦点。
- [ ] 390 × 844 移动视口完成同一操作，确认导航状态仍可返回。
- [ ] 2027 真实 TS3 回归通过，生产 TS3 进程和 UDP 9987 监听持续存在。
- [ ] `npm test`、`npm run typecheck` 和 `git diff --check` 通过。

## Risks

- 目录搜索结果可能只有频道信息，需要从当前客户端缓存建立稳定的成员引用。
- 移动布局可能需要先切换到频道标签，再执行滚动和焦点恢复。

## Result

实施前已获得用户对全客户端复刻计划的批准。本单元完成后补充实际截图、脚本输出和未覆盖状态。
