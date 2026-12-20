import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import {
  TS6_DEFAULT_MSI,
  TS6_MAIN_JS_SHA256,
  TS6_MSI_SHA256,
  resolveTs6Source,
} from "./lib/ts6-source-resolver.mjs";
import {
  buildComponentParityFields,
  buildNativeParityFields,
  finalizeParityRows,
  summarizeParityRows,
  verificationRefsAreReadable,
} from "./lib/ts6-parity-status.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MAIN_JS_SHA256 = TS6_MAIN_JS_SHA256;
const MSI_SHA256 = TS6_MSI_SHA256;
const MAIN_JS_RELATIVE = "html/client_ui/main.js";

const DEFAULT_COMPONENTS = path.join(ROOT, "docs", "specs", "browser-voice", "ts6-web-components.csv");
const DEFAULT_NATIVE_API = path.join(ROOT, "docs", "specs", "browser-voice", "ts6-web-native-api.csv");
const DEFAULT_MSI = TS6_DEFAULT_MSI;

const COMPONENT_HEADERS = [
  "记录类型",
  "原版名称",
  "原版文件",
  "UTF16偏移",
  "MSI SHA-256",
  "main.js SHA-256",
  "定义证据",
  "注册/绑定证据",
  "真实调用UTF16偏移",
  "真实调用数",
  "真实调用证据摘要",
  "宿主",
  "模块和绑定",
  "相近定义",
  "状态",
  "规则",
  "网页代码入口或缺口证据",
  "说明",
  "旧映射复核",
  "canonical_component_id",
  "source_record_type",
  "platform_scope",
  "evidence_tier",
  "verification_ref",
  "remaining_gap",
  "target_adaptation",
];

const NATIVE_API_HEADERS = [
  "原版 tsclient_internal 成员",
  "原版 main.js UTF16 偏移",
  "MSI SHA-256",
  "main.js SHA-256",
  "引用次数",
  "直接调用次数",
  "非调用引用次数",
  "调用形态",
  "调用证据摘要",
  "组",
  "网桥和网页对应状态",
  "对应代码或缺口证据",
  "说明",
  "旧映射复核",
  "canonical_component_id",
  "source_record_type",
  "platform_scope",
  "evidence_tier",
  "verification_ref",
  "remaining_gap",
  "target_adaptation",
];

const COMPONENT_OPTION_KEYS = new Set([
  "render",
  "setup",
  "props",
  "data",
  "computed",
  "watch",
  "methods",
  "components",
  "extends",
  "mixins",
  "directives",
  "functional",
  "inheritAttrs",
  "emits",
]);
const ROUTE_KEYS = new Set(["path", "redirect", "beforeEnter"]);
const DYNAMIC_POPPER_NAMES = new Set([
  "popperOffsets",
  "computeStyles",
  "flip",
  "eventListeners",
  "arrow",
  "preventOverflow",
  "hide",
]);
const RENDER_OPTION_KEYS = new Set([
  "attrs",
  "class",
  "directives",
  "domProps",
  "key",
  "on",
  "props",
  "ref",
  "staticClass",
]);
const NATIVE_GROUP_EVIDENCE = Object.freeze({
  "本地配置": "public/js/directory.js:256; public/js/main.js:245",
  "录音与音频测试": "public/js/settings.js:408; public/js/audio.js:191",
  "屏幕共享与通话": "public/js/settings.js:228; server/src/protocol.ts:29",
  "通知和声音": "public/js/settings.js:443; public/js/main.js:1547",
  "文件与头像": "server/src/protocol.ts:29; server/src/session.ts:119",
  "系统快捷键": "public/js/settings.js:420; public/js/main.js:1007",
  "音频": "public/js/settings.js:408; public/js/audio.js:191",
  "原版资源": "public/sound; public/fonts",
  "原生服务控制": "public/js/main.js:1; server/src/session.ts:119",
  "原生运行时与辅助能力": "public/index.html:1; public/js/main.js:1",
  "账户与社交": "public/js/directory.js:429; server/src/protocol.ts:57",
  "桌面与系统": "public/js/settings.js:228; public/js/settings.js:334",
  "Matrix/Homebase 会话": "server/src/protocol.ts:29; server/src/session.ts:119",
  "TS3 成员与树": "server/src/session.ts:376; public/js/main.js:1375",
  "TS3 服务器": "server/src/session.ts:582",
  "TS3 管理与权限": "server/src/session.ts:734; server/src/workspace.ts:319",
  "TS3 连接": "server/src/session.ts:297; public/js/main.js:740",
  "TS3 连接诊断": "server/src/connection-info.ts:256; public/js/connection-info.js:430",
  "TS3 聊天": "server/src/session.ts:879; public/js/main.js:1757",
  "TS3 密语": "server/src/whisper-voice.ts:76; public/js/whisper-lists.js:641",
  "TS3 频道与树": "server/src/session.ts:473; public/js/main.js:1150",
  "TS3 身份": "public/js/settings.js:334; server/src/session.ts:345",
});

// The legacy CSVs encode their original review result as plain strings. These
// corrections are applied after source discovery so a later --write cannot
// silently restore a known source-review false negative.
const NATIVE_API_CORRECTIONS = Object.freeze({
  banClient: {
    status: "部分对应",
    evidence: "server/src/workspace.ts:400; public/js/workspace-actions.js:301; scripts/workspace-actions-member-menu.node-test.mjs:122",
    description: "网页使用当前语音身份发送 banclient，并通过 TS3 通知显示封禁原因、操作者和倒计时。当前菜单提供 1 分钟至 7 天的限时封禁，未覆盖原版按服务器上限展开的全部时长与永久封禁模型。",
  },
  createChannel: {
    status: "已有核心对应",
    evidence: "server/src/workspace.ts:348; public/js/workspace-actions.js:301; server/src/workspace-actions.test.ts:309; artifacts/ts6-channel-create-drag-live.json",
    description: "网页支持从频道右键和服务器树空白处创建临时或永久频道，覆盖前插、子频道、后插、根 Bottom、order 与密码。原版其余高级创建字段仍按独立缺口跟踪。",
  },
  deleteChannel: {
    status: "已有核心对应",
    evidence: "server/src/workspace.ts:393; public/js/workspace-actions.js:1188; artifacts/ts6-msi-web-channel-delete-race-live.json",
    description: "网页按直接成员和直接子频道计算 channeldelete 的 force 值，复用原版 Warning 菜单并在取消、成功和拒绝后恢复正确菜单状态。真实隔离 TS3 已验证空频道、仅成员、仅子频道、两者同时存在的矩阵。",
  },
  getConnectionInfo: {
    status: "已有核心对应",
    evidence: "server/src/connection-info.ts:256; public/js/workspace-actions.js:444; server/src/connection-info.test.ts:18",
    description: "成员右键连接信息通过当前语音身份发送 getconnectioninfo 与 clientinfo，解析原版可见的延迟、丢包、流量、空闲时间和地址，并以原版一分钟采样和滚动图呈现。",
  },
  kickFromChannel: {
    status: "已有核心对应",
    evidence: "server/src/workspace.ts:391; scripts/workspace-actions-member-menu.node-test.mjs:122",
    description: "网页向 clientkick 发送 reasonid=4，并保留可选原因。原版默认频道限制和语音身份权限复核由现有工作区流程处理。",
  },
  requestServerGroupClientAction: {
    status: "已有核心对应",
    evidence: "server/src/workspace.ts:372; server/src/session.test.ts:130",
    description: "成员服务器组勾选通过 servergroupaddclient 或 servergroupdelclient 执行，读取组目录、成员关系、默认组和增减阈值后由 TS3 最终裁定。",
  },
  requestChannelGroupClientSet: {
    status: "已有核心对应",
    evidence: "server/src/workspace.ts:379; server/src/session.test.ts:147",
    description: "频道组选择通过 setclientchannelgroup 绑定目标数据库 ID 与当前频道，测试已验证实际命令。",
  },
  requestServerGroupAssignByIds: {
    status: "已有核心对应",
    evidence: "server/src/server-snapshot-live.ts:1066; server/src/server-snapshot.test.ts:138",
    description: "服务器快照按原版构造 version=1 的 add 数组，长 UID 写入 client_uid，短 UID 写入 migration。网页通过一次批处理意图执行成员解析和 servergroupaddclient，成功时返回完整 UID 列表，任一成员失败时只记录一条 batch 回执并返回空列表，不再把部分成功误报为批次成功。",
  },
  requestServerGroupList: {
    status: "已有核心对应",
    evidence: "server/src/workspace.ts:145; server/src/session.test.ts:209",
    description: "网页读取 servergrouplist，并从语音行通知恢复真实组目录。",
  },
  requestChannelGroupList: {
    status: "已有核心对应",
    evidence: "server/src/workspace.ts:145; server/src/session.test.ts:130",
    description: "网页读取 channelgrouplist，并用于默认频道组、成员频道组和阈值判定。",
  },
  requestPermissions: {
    status: "部分对应",
    evidence: "server/src/client-permissions.ts:210; public/js/workspace-actions.js:734; server/src/client-permissions.test.ts:52",
    description: "网页已实现原版客户端权限与频道客户端权限两个工作区，并读取目录、赋值和所需修改力量。原版通用 scope 参数的服务器组、频道组及其他权限范围尚未覆盖。",
  },
  requestPermissionsAdd: {
    status: "部分对应",
    evidence: "server/src/client-permissions.ts:271; server/src/client-permissions.test.ts:233",
    description: "网页通过 clientaddperm 与 channelclientaddperm 添加权限，包含值和 negated/skip 标志。尚不支持原版通用权限范围。",
  },
  requestPermissionsDel: {
    status: "部分对应",
    evidence: "server/src/client-permissions.ts:268; server/src/client-permissions.test.ts:233",
    description: "网页通过 clientdelperm 与 channelclientdelperm 删除权限。尚不支持原版通用权限范围。",
  },
  requestFileList: {
    status: "部分对应",
    evidence: "server/src/channel-files.ts:83; public/js/channel-files.js:331; server/src/channel-files.test.ts:23",
    description: "网页已读取当前频道目录并按路径递归展示频道文件。原版客户端文件范围和完整密码提示/权限提示变体仍缺。",
  },
  uploadFile: {
    status: "部分对应",
    evidence: "server/src/session.ts:1341; server/src/file-transfer-init.ts:31; server/src/channel-uploads.test.ts:50",
    description: "网页通过原版 TS3 上传握手把浏览器文件流送入当前频道或服务器图标目录，支持进度、暂停、取消和续传。客户端文件与系统本地源路径仍缺。",
  },
  downloadFile: {
    status: "部分对应",
    evidence: "server/src/session.ts:1300; server/src/file-transfer-init.ts:23; server/src/channel-downloads.test.ts:75",
    description: "网页通过 TS3 下载握手把频道文件交给浏览器，支持 Range、续传、取消和目录计划。客户端文件与桌面固定下载目录行为仍缺。",
  },
  deleteFiles: {
    status: "已有核心对应",
    evidence: "server/src/channel-files.ts:75; server/src/channel-files.test.ts:72; public/js/channel-files.js:905",
    description: "网页发出带多组 name 的原生 ftdeletefile，支持文件、文件夹和多选，并由 TS3 返回权限与路径错误。",
  },
  moveFile: {
    status: "已有核心对应",
    evidence: "server/src/channel-files.ts:58; server/src/channel-files.test.ts:72; public/js/channel-files.js:883",
    description: "网页使用 ftrenamefile 完成改名、目录移动和跨频道移动，分别携带源与目标频道密码。",
  },
  setWhisperList: {
    status: "已有核心对应",
    evidence: "public/js/main.js:1196; server/src/session.ts:382; server/src/session.test.ts:226",
    description: "网页把客户端 UID、频道 ID 和组目标交给当前语音会话，由服务端生成原版 VoiceWhisper 直接目标与 NewProtocol 组目标帧。",
  },
  setGroupWhisperTarget: {
    status: "已有核心对应",
    evidence: "server/src/whisper-voice.ts:76; server/src/session.test.ts:241; artifacts/ts6-whisper-groups-live.json",
    description: "网页支持服务器组、频道组、频道指挥官、所有客户端以及原版七种组范围，测试覆盖线格式和范围边值。",
  },
  getWhisperlists: {
    status: "部分对应",
    evidence: "server/src/whisper-sync.ts:1; public/js/whisper-sync.js:1; server/src/whisper-sync.test.ts:8",
    description: "网页以服务器 UID 与身份为作用域提供版本化列表同步，但没有接入原版 myTeamSpeak 账户侧的 getWhisperlists 云数据。",
  },
  clearWhisperList: {
    status: "已有核心对应",
    evidence: "public/js/main.js:1218; server/src/session.ts:382; public/js/whisper-lists.js:1003",
    description: "网页释放密语、断开、页面隐藏或切换频道时会发送空目标集并清理活动密语目标。",
  },
  setWhisperReceiveMode: {
    status: "部分对应",
    evidence: "server/src/whisper-voice.ts:160; public/js/tree-member-appearance.js:99",
    description: "网页网桥能接收原版 VoiceWhisper 并更新密语显示状态，但没有原版账户/设置层的接收模式控制模型。",
  },
  requestServerConnectionInfo: {
    status: "已有核心对应",
    evidence: "server/src/connection-info.ts:684; server/src/session.ts:2475; public/js/main.js:7637; server/src/connection-info.test.ts:400",
    description: "底栏连接趋势使用独立 serverConnectionInfo 请求，后端发送 serverrequestconnectioninfo 并捕获 notifyserverconnectioninfo。权限不足时降级为己方成员连接数据，结果明确标记来源，缺失字段保持 unavailable。",
  },
  audioTest: {
    status: "部分对应",
    evidence: "public/js/settings.js:2843; public/js/audio.js:774; public/js/settings.js:6565",
    description: "网页已提供麦克风测试入口、采集启停和结果标签，但尚未把原版 audioTest 的服务器连接处理器参数与声音回放流程完整映射到网桥。",
  },
});

const COMPONENT_NAME_CORRECTIONS = Object.freeze({
  "ts-ban-client-dialog": {
    status: "部分对应",
    rule: "R07",
    evidence: "public/js/workspace-actions.js:301; server/src/workspace.ts:400; scripts/workspace-actions-member-menu.node-test.mjs:122",
    description: "网页用工作区管理弹层替代原版专用组件，已接原因和限时选择并提交 banclient。完整时长上限和永久封禁状态仍缺。",
  },
  "ts-create-channel-menu": {
    status: "部分对应",
    rule: "R07",
    evidence: "public/js/workspace-actions.js:145; server/src/workspace.ts:348",
    description: "网页以通用频道管理弹层替代原版创建菜单，支持临时和永久子频道。顶层创建与完整字段集仍缺。",
  },
  "ts-inline-create-channel-menu": {
    status: "部分对应",
    rule: "R07",
    evidence: "public/js/workspace-actions.js:145; server/src/workspace.ts:348",
    description: "网页使用同一频道管理弹层处理子频道创建，未保留原版行内菜单的全部状态和视觉结构。",
  },
  "ts-info-edit-channel": {
    status: "部分对应",
    rule: "R09",
    evidence: "public/js/ts-details.js:591; public/js/main.js:3038; server/src/workspace.ts:348",
    description: "右侧频道详情已展示并编辑名称、主题与描述，频道创建/删除由通用管理菜单承接。高级设置和原版专用详情字段仍缺。",
  },
  "ts-info-files-channel": {
    status: "结构替代",
    rule: "R10",
    evidence: "public/js/channel-files.js:331; server/src/channel-files.ts:83; server/src/channel-files.test.ts:23",
    description: "网页以独立频道文件工作区替代原版组件，已接列表、目录、上传、下载、改名、移动、删除、取消与续传。",
  },
  "ts-permissions-inspector": {
    status: "结构替代",
    rule: "R07",
    evidence: "public/js/workspace-actions.js:734; public/js/client-permissions.js:62; server/src/client-permissions.test.ts:52",
    description: "网页以右侧独立权限工作区替代原版权限检查器，已接客户端权限与频道客户端权限两个范围。",
  },
  "ts-permissions-item": {
    status: "结构替代",
    rule: "R07",
    evidence: "public/js/client-permissions.js:62; server/src/client-permissions.test.ts:233",
    description: "网页权限行采用自定义 DOM，已支持原版名称目录、已分配值、行内编辑和三态布尔写入。",
  },
  PermissionGroups: {
    status: "结构替代",
    rule: "R07",
    evidence: "public/js/client-permissions.js:62; public/permission-labels.json; server/src/client-permissions.test.ts:52",
    description: "网页权限工作区按原版目录分组权限名，并提供搜索和行列层级。",
  },
  "manage-whisper-lists": {
    status: "结构替代",
    rule: "R19",
    evidence: "public/js/whisper-lists.js:471; public/js/settings.js:2000; server/src/whisper-sync.test.ts:8",
    description: "网页用可复用的密语列表弹层和设置页替代原版注册组件，支持客户端、频道、组范围与版本化同步。",
  },
  TSConnectionInfoGraph: {
    status: "结构替代",
    rule: "R04",
    evidence: "public/js/connection-info.js:430; scripts/connection-info.node-test.mjs:151; server/src/connection-info.test.ts:18",
    description: "网页以 SVG 连接趋势图替代原版组件，按 1 Hz 采样、10 px/s 滚动并保留无效样本断点。",
  },
  "ts-server-recording": {
    status: "部分对应",
    rule: "R19",
    evidence: "public/js/recording-workspace.js:305; public/css/recording-workspace.css:409; docs/specs/browser-voice/ts6-web-crosswalk.md:85",
    description: "网页已有录音工作区、轨道、Ruler、时间线、live edge、暂停和写盘状态。原版同状态整页差分、隔离 TS3 双端录音、2027 真实访客音频实收及原生队列容量仍待验证。",
  },
  "ts-server-recording-menu": {
    status: "部分对应",
    rule: "R19",
    evidence: "public/js/recording-workspace.js:305; public/css/recording-workspace.css:409; docs/specs/browser-voice/ts6-web-crosswalk.md:85",
    description: "网页录音工作区提供条件录音菜单和可见状态，但菜单全部变体与原版同状态视觉差分仍未完成。",
  },
  "ts-recording-ruler": {
    status: "部分对应",
    rule: "R19",
    evidence: "public/js/recording-workspace.js:305; public/css/recording-workspace.css:409; docs/specs/browser-voice/ts6-web-crosswalk.md:85",
    description: "网页已实现动态录音 Ruler 与 500ms live edge，原版同状态尺寸、缩放和整页视觉差分仍待验证。",
  },
  "ts-recording-timeline": {
    status: "部分对应",
    rule: "R19",
    evidence: "public/js/recording-workspace.js:305; public/css/recording-workspace.css:409; docs/specs/browser-voice/ts6-web-crosswalk.md:85",
    description: "网页已实现录音时间线、播放头和空轨道状态，原版逐状态动效与真实访客音频波形仍待验证。",
  },
  "ts-recording-track": {
    status: "部分对应",
    rule: "R19",
    evidence: "public/js/recording-workspace.js:305; public/css/recording-workspace.css:409; docs/specs/browser-voice/ts6-web-crosswalk.md:85",
    description: "网页已实现 Multitrack、Master 和 Both 轨道及 fader/mute 交互，原版轨道组合和隔离 TS3 双端录音仍待验收。",
  },
  "ts-settings-audio-test": {
    status: "部分对应",
    rule: "R16",
    evidence: "public/js/settings.js:2843; public/js/settings.js:6565; public/js/audio.js:774",
    description: "网页已提供麦克风测试入口、采集启停和结果标签，原版完整测试状态、回放和视觉流程仍待逐项验收。",
  },
  "ts-audio-device-recovery": {
    status: "部分对应",
    rule: "R16",
    evidence: "public/js/audio-device-reconciler.js:12; public/js/main.js:2214; public/js/audio-devices.js:185",
    description: "网页已有设备枚举、偏好协调和断线恢复计划，原版恢复弹层全部状态与跨浏览器设备权限差异仍待验证。",
  },
  "ts-video-settings": {
    status: "部分对应",
    rule: "R19",
    evidence: "public/js/video-settings.js:146; public/js/video-settings.js:207; public/js/video-settings.js:689",
    description: "网页已实现 Video 设置页布局和基础设备选项，该状态只代表设置页；屏幕共享、视频通话和原版全部编码选项仍未验证。",
  },
});
const evidenceLineCountCache = new Map();

function parseArgs(argv) {
  const result = {
    source: null,
    components: DEFAULT_COMPONENTS,
    nativeApi: DEFAULT_NATIVE_API,
    msi: DEFAULT_MSI,
    write: false,
  };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--write") {
      result.write = true;
    } else if (arg === "--source") {
      result.source = path.resolve(argv[++index]);
    } else if (arg === "--components") {
      result.components = path.resolve(argv[++index]);
    } else if (arg === "--native-api") {
      result.nativeApi = path.resolve(argv[++index]);
    } else if (arg === "--msi") {
      result.msi = path.resolve(argv[++index]);
    } else if (arg === "--help" || arg === "-h") {
      process.stdout.write(
        "Usage: node scripts/generate-ts6-parity-inventory.mjs [--write] " +
          "[--source main.js] [--components components.csv] [--native-api native-api.csv] [--msi package.msi]\n" +
          "Without --source, main.js is verified and extracted from the repository MSI.\n",
      );
      process.exit(0);
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  return result;
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (quoted) {
      if (character === '"' && text[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (character === '"') {
        quoted = false;
      } else {
        field += character;
      }
    } else if (character === '"') {
      quoted = true;
    } else if (character === ",") {
      row.push(field);
      field = "";
    } else if (character === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (character !== "\r") {
      field += character;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  if (quoted) {
    throw new Error("Unterminated quoted CSV field");
  }
  if (rows.length === 0) {
    return { headers: [], rows: [] };
  }
  const headers = rows.shift().map((header, index) => index === 0 ? header.replace(/^\uFEFF/, "") : header);
  return { headers, rows };
}

function rowsAsObjects(table) {
  return table.rows.map((row) => {
    if (row.length !== table.headers.length) {
      throw new Error(`CSV column mismatch: expected ${table.headers.length}, received ${row.length}`);
    }
    return Object.fromEntries(table.headers.map((header, index) => [header, row[index]]));
  });
}

function csvCell(value) {
  const text = String(value ?? "");
  return `"${text.replaceAll('"', '""')}"`;
}

function serializeCsv(headers, rows) {
  const lines = [headers.map(csvCell).join(",")];
  for (const row of rows) {
    lines.push(headers.map((header) => csvCell(row[header])).join(","));
  }
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

function readCsvObjects(file) {
  if (!fs.existsSync(file)) {
    return [];
  }
  return rowsAsObjects(parseCsv(fs.readFileSync(file, "utf8")));
}

function csvSha256(file) {
  if (!fs.existsSync(file)) {
    return null;
  }
  return createHash("sha256")
    .update(fs.readFileSync(file))
    .digest("hex")
    .toUpperCase();
}

function normalizeText(value, maximumLength = 240) {
  const text = String(value).replace(/\s+/g, " ").trim();
  return text.length <= maximumLength ? text : `${text.slice(0, maximumLength - 1)}…`;
}

function sourceSnippet(source, position, maximumLength = 180) {
  return normalizeText(source.slice(position, position + maximumLength), maximumLength);
}

function propertyName(node) {
  if (ts.isIdentifier(node) || ts.isStringLiteral(node) || ts.isNumericLiteral(node)) {
    return node.text;
  }
  return null;
}

function uniqueValues(values) {
  return [...new Set(values.filter((value) => value !== null && value !== undefined && value !== ""))];
}

function sortedPositions(positions) {
  return [...new Set(positions)].sort((left, right) => left - right);
}

function positionsText(positions) {
  return sortedPositions(positions).join("; ");
}

function parsePositions(text) {
  return text
    .split(";")
    .map((value) => value.trim())
    .filter(Boolean)
    .map((value) => Number.parseInt(value, 10));
}

function samePositions(left, right) {
  const a = sortedPositions(left);
  const b = sortedPositions(right);
  return a.length === b.length && a.every((value, index) => value === b[index]);
}

function componentLegacyKey(row) {
  return `${row["类型"] ?? row["记录类型"] ?? ""}\u0000${row["原版名称"]}`;
}

function isCallInventoryRow(row) {
  return row["类型"] === "真实调用" ||
    row["类型"] === "待复核真实调用" ||
    row["记录类型"] === "真实调用" ||
    row["记录类型"] === "待复核真实调用";
}

function evidenceReferences(value) {
  return String(value ?? "")
    .split(/;\s*/)
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map((entry) => {
      const labeled = /^(?:behavior_verified|ui_verified|visual_verified|implementation_reference):(.+)$/.exec(entry);
      const reference = labeled ? labeled[1] : entry;
      return reference.split("?")[0];
    });
}

function evidenceReferenceIsReadable(reference) {
  const match = /^(.*?)(?::(\d+))?$/.exec(String(reference).split("?")[0]);
  if (!match) {
    return false;
  }
  const relativePath = match[1].replaceAll("`", "").trim();
  const line = match[2] ? Number.parseInt(match[2], 10) : null;
  const resolved = path.resolve(ROOT, relativePath);
  if (!resolved.startsWith(`${ROOT}${path.sep}`) || !fs.existsSync(resolved)) {
    return false;
  }
  if (line === null) {
    return true;
  }
  const stat = fs.statSync(resolved);
  if (!stat.isFile()) {
    return false;
  }
  let lineCount = evidenceLineCountCache.get(resolved);
  if (lineCount === undefined) {
    lineCount = fs.readFileSync(resolved, "utf8").split(/\r?\n/).length;
    evidenceLineCountCache.set(resolved, lineCount);
  }
  return line >= 1 && line <= lineCount;
}

function legacyEvidenceStatus(value, evidenceField) {
  const references = evidenceReferences(value[evidenceField]);
  return references.length > 0 && references.every(evidenceReferenceIsReadable) ? "readable" : "broken";
}

function componentOptionsName(node) {
  if (!ts.isObjectLiteralExpression(node)) {
    return null;
  }
  const nameProperty = node.properties.find(
    (property) =>
      ts.isPropertyAssignment(property) &&
      propertyName(property.name) === "name" &&
      ts.isStringLiteralLike(property.initializer),
  );
  return nameProperty ?? null;
}

function objectKeys(node) {
  return new Set(
    node.properties.map((property) => {
      if (ts.isPropertyAssignment(property) || ts.isShorthandPropertyAssignment(property)) {
        return propertyName(property.name);
      }
      return null;
    }),
  );
}

function isDecoratorOptionsObject(node) {
  return ts.isArrayLiteralExpression(node.parent?.parent);
}

function isRouteLikeObject(keys) {
  return [...ROUTE_KEYS].some((key) => keys.has(key)) || (keys.has("children") && keys.has("components"));
}

function isComponentOptionsObject(node, nameProperty) {
  const keys = objectKeys(node);
  if (keys.has("store") || isRouteLikeObject(keys) || DYNAMIC_POPPER_NAMES.has(nameProperty.initializer.text)) {
    return false;
  }
  return isDecoratorOptionsObject(node) || [...COMPONENT_OPTION_KEYS].some((key) => keys.has(key));
}

function nearestNameProperty(node) {
  let current = node.parent;
  while (current) {
    if (ts.isObjectLiteralExpression(current)) {
      const nameProperty = componentOptionsName(current);
      if (nameProperty && isComponentOptionsObject(current, nameProperty)) {
        return nameProperty;
      }
    }
    current = current.parent;
  }
  return null;
}

function nearestFunction(node) {
  let current = node.parent;
  while (current) {
    if (
      ts.isFunctionExpression(current) ||
      ts.isArrowFunction(current) ||
      ts.isFunctionDeclaration(current)
    ) {
      return current;
    }
    current = current.parent;
  }
  return null;
}

function isRenderCall(call, sourceFile, source) {
  if (!ts.isIdentifier(call.expression)) {
    return false;
  }
  const callee = call.expression.text;
  let current = call.parent;
  while (current) {
    if (
      ts.isFunctionExpression(current) ||
      ts.isArrowFunction(current) ||
      ts.isFunctionDeclaration(current)
    ) {
      if (
        current.parameters.length > 1 &&
        current.parameters[1].name.getText(sourceFile) === callee
      ) {
        return true;
      }
      const parent = current.parent;
      if (
        ts.isCallExpression(parent) &&
        parent.arguments.indexOf(current) > 0 &&
        ts.isIdentifier(parent.arguments[0])
      ) {
        return true;
      }
      if (current.getText(sourceFile).slice(0, 360).includes("_self._c")) {
        return true;
      }
    }
    current = current.parent;
  }
  const options = call.arguments[1];
  if (options && ts.isObjectLiteralExpression(options)) {
    return [...objectKeys(options)].some((key) => RENDER_OPTION_KEYS.has(key));
  }
  return false;
}

function isCustomRenderName(name) {
  return /^[a-z0-9]+(?:-[a-z0-9]+)+$/.test(name) || /^[A-Z][A-Za-z0-9]+$/.test(name);
}

function inventoryFromSource(source, sourceFile) {
  const definitions = new Map();
  const registrations = new Map();
  const globalRegistrations = [];
  const dynamicComponents = [];
  const runtimeComponentSelections = [];
  const chatAliases = [];
  const transitionNames = [];
  const renderCalls = [];
  const nativeMembers = new Map();

  function addMapEntry(map, key, value) {
    const entries = map.get(key) ?? [];
    entries.push(value);
    map.set(key, entries);
  }

  function visit(node) {
    if (ts.isObjectLiteralExpression(node)) {
      const nameProperty = componentOptionsName(node);
      if (nameProperty && isComponentOptionsObject(node, nameProperty)) {
        addMapEntry(definitions, nameProperty.initializer.text, {
          position: nameProperty.getStart(sourceFile),
          objectPosition: node.getStart(sourceFile),
          evidence: sourceSnippet(source, nameProperty.getStart(sourceFile)),
          binding: sourceSnippet(source, node.getStart(sourceFile), 260),
        });
      }

      const componentsProperty = node.properties.find(
        (property) => ts.isPropertyAssignment(property) && propertyName(property.name) === "components",
      );
      if (componentsProperty) {
        const hostName = nameProperty?.initializer.text ?? "";
        if (ts.isObjectLiteralExpression(componentsProperty.initializer)) {
          for (const property of componentsProperty.initializer.properties) {
            const registrationName = propertyName(property.name);
            if (registrationName) {
              addMapEntry(registrations, registrationName, {
                position: property.getStart(sourceFile),
                host: hostName,
                binding: sourceSnippet(source, property.getStart(sourceFile), 220),
              });
            }
          }
        } else {
          dynamicComponents.push({
            name: normalizeText(componentsProperty.initializer.getText(sourceFile), 180),
            position: componentsProperty.getStart(sourceFile),
            host: hostName,
            evidence: sourceSnippet(source, componentsProperty.getStart(sourceFile)),
          });
        }
      }

      for (const property of node.properties) {
        if (!ts.isPropertyAssignment(property)) {
          continue;
        }
        const name = propertyName(property.name);
        if (name?.startsWith("ts-chat-event-")) {
          chatAliases.push({
            name,
            position: property.getStart(sourceFile),
            evidence: sourceSnippet(source, property.getStart(sourceFile)),
          });
        }
      }
    }

    if (ts.isCallExpression(node)) {
      const callee = node.expression;
      if (ts.isPropertyAccessExpression(callee) && callee.name.text === "component") {
        const argument = node.arguments[0];
        if (argument && ts.isStringLiteralLike(argument)) {
          globalRegistrations.push({
            name: argument.text,
            position: node.getStart(sourceFile),
            binding: sourceSnippet(source, node.getStart(sourceFile), 240),
            evidence: sourceSnippet(source, node.getStart(sourceFile), 240),
          });
        } else if (argument && /(?:^|\.)isCompact$/.test(argument.getText(sourceFile))) {
          runtimeComponentSelections.push({
            name: callee.getText(sourceFile),
            position: callee.getStart(sourceFile),
            binding: sourceSnippet(source, node.getStart(sourceFile), 240),
            evidence: sourceSnippet(source, node.getStart(sourceFile), 240),
          });
        } else if (argument) {
          globalRegistrations.push({
            name: normalizeText(argument.getText(sourceFile), 180),
            position: node.getStart(sourceFile),
            binding: sourceSnippet(source, node.getStart(sourceFile), 240),
            evidence: sourceSnippet(source, node.getStart(sourceFile), 240),
          });
        }
      }

      const firstArgument = node.arguments[0];
      if (firstArgument && ts.isStringLiteralLike(firstArgument)) {
        const calledName = firstArgument.text;
        if (
          calledName === "transition" &&
          node.arguments[1] &&
          ts.isObjectLiteralExpression(node.arguments[1])
        ) {
          const attrsProperty = node.arguments[1].properties.find(
            (property) => ts.isPropertyAssignment(property) && propertyName(property.name) === "attrs",
          );
          if (attrsProperty && ts.isPropertyAssignment(attrsProperty) && ts.isObjectLiteralExpression(attrsProperty.initializer)) {
            const nameProperty = attrsProperty.initializer.properties.find(
              (property) =>
                ts.isPropertyAssignment(property) &&
                propertyName(property.name) === "name" &&
                ts.isStringLiteralLike(property.initializer),
            );
            if (nameProperty && ts.isPropertyAssignment(nameProperty)) {
              const transitionName = nameProperty.initializer.text;
              if (/^(?:ts|tsv|tsquick)/.test(transitionName)) {
                transitionNames.push({
                  name: transitionName,
                  position: nameProperty.getStart(sourceFile),
                  evidence: sourceSnippet(source, nameProperty.getStart(sourceFile)),
                });
              }
            }
          }
        }

        if (isRenderCall(node, sourceFile, source)) {
          const hostNameProperty = nearestNameProperty(node);
          const containingFunction = nearestFunction(node);
          renderCalls.push({
            name: calledName,
            position: node.getStart(sourceFile),
            callee: node.expression.getText(sourceFile),
            host: hostNameProperty?.initializer.text ?? "",
            functionPosition: containingFunction?.getStart(sourceFile) ?? null,
            evidence: sourceSnippet(source, node.getStart(sourceFile), 220),
          });
        }
      }
    }

    if (
      ts.isPropertyAccessExpression(node) &&
      node.expression.getText(sourceFile) === "tsclient_internal"
    ) {
      const memberName = node.name.text;
      const directlyCalled = ts.isCallExpression(node.parent) && node.parent.expression === node;
      addMapEntry(nativeMembers, memberName, {
        position: node.getStart(sourceFile),
        directlyCalled,
        evidence: sourceSnippet(source, Math.max(0, node.getStart(sourceFile) - 24), 180),
      });
    }

    node.forEachChild(visit);
  }

  visit(sourceFile);

  const knownComponentNames = new Set([
    ...definitions.keys(),
    ...registrations.keys(),
    ...globalRegistrations.map((entry) => entry.name),
    ...chatAliases.map((entry) => entry.name),
  ]);
  const normalizedNames = new Map();
  for (const name of knownComponentNames) {
    const normalized = name.toLowerCase().replaceAll(/[^a-z0-9]/g, "");
    const names = normalizedNames.get(normalized) ?? [];
    names.push(name);
    normalizedNames.set(normalized, names);
  }
  const knownRenderCalls = new Map();
  const unknownRenderCalls = new Map();
  for (const call of renderCalls) {
    const normalized = call.name.toLowerCase().replaceAll(/[^a-z0-9]/g, "");
    const aliasCandidates = normalizedNames.get(normalized) ?? [];
    const canonicalName = knownComponentNames.has(call.name)
      ? call.name
      : aliasCandidates.length === 1
        ? aliasCandidates[0]
        : null;
    addMapEntry(
      canonicalName ? knownRenderCalls : unknownRenderCalls,
      canonicalName || call.name,
      call,
    );
  }
  const unclassifiedCustom = new Map(
    [...unknownRenderCalls].filter(([name]) => isCustomRenderName(name)),
  );

  return {
    definitions,
    registrations,
    globalRegistrations,
    dynamicComponents,
    runtimeComponentSelections,
    chatAliases,
    transitionNames,
    renderCalls: knownRenderCalls,
    unclassifiedCustom,
    nativeMembers,
  };
}

function usefulLegacyByKey(legacyRows) {
  const byKey = new Map();
  const byName = new Map();
  for (const row of legacyRows) {
    if (isCallInventoryRow(row)) {
      continue;
    }
    byKey.set(componentLegacyKey(row), row);
    if (!byName.has(row["原版名称"])) {
      byName.set(row["原版名称"], row);
    }
  }
  return { byKey, byName };
}

function preferredLegacyByName(legacy, name) {
  const preferredTypes = [
    "组件注册名",
    "组件定义",
    "组件级全局注册",
    "聊天事件动态别名",
  ];
  for (const type of preferredTypes) {
    const row = legacy.byKey.get(`${type}\u0000${name}`);
    if (row) {
      return row;
    }
  }
  return legacy.byName.get(name) ?? null;
}

function renderCallMetadata(calls) {
  const entries = calls ?? [];
  return {
    positions: positionsText(entries.map((entry) => entry.position)),
    count: entries.length,
    evidence: uniqueValues(entries.map((entry) => entry.evidence)).slice(0, 3).join(" | "),
  };
}

function baseLegacyReview(type, name, positions, legacy, evidenceField) {
  const previous = legacy.byKey.get(`${type}\u0000${name}`);
  if (!previous) {
    return "新增：源文件独立发现，旧清单无同名条目";
  }
  const evidenceState = legacyEvidenceStatus(previous, evidenceField);
  if (!samePositions(parsePositions(previous["UTF16偏移"]), positions)) {
    return `修正：UTF16 位置由 ${previous["UTF16偏移"] || "空"} 更新为 ${positionsText(positions)}；旧网页证据${evidenceState === "readable" ? "可解析" : "需重查"}`;
  }
  return evidenceState === "readable"
    ? "保留：源名称与 UTF16 位置一致，旧网页证据引用可解析"
    : "保留并标注：源名称与 UTF16 位置一致，旧网页证据存在不可解析引用";
}

function applyComponentCorrection(row, baseReview) {
  const correction = COMPONENT_NAME_CORRECTIONS[row["原版名称"]];
  if (!correction) return row;
  return {
    ...row,
    状态: correction.status,
    规则: correction.rule,
    网页代码入口或缺口证据: correction.evidence,
    说明: correction.description,
    旧映射复核: `修正：源码能力复核替换旧自动清点状态；${baseReview}`,
  };
}

function componentBaseRow({
  type,
  name,
  positions,
  legacy,
  definitionEvidence = "",
  registrationEvidence = "",
  calls = [],
  host = "",
  binding = "",
  related = "",
  fallbackStatus = "待复核",
  fallbackRule = "独立复核",
  fallbackEvidence = "public/js/main.js; public/css/teamspeak.css",
  fallbackDescription = "由固定 TeamSpeak 6 Windows 构建的主包静态提取。",
}) {
  const previous = legacy.byKey.get(`${type}\u0000${name}`);
  const callMetadata = renderCallMetadata(calls);
  const row = {
    记录类型: type,
    原版名称: name,
    原版文件: MAIN_JS_RELATIVE,
    UTF16偏移: positionsText(positions),
    "MSI SHA-256": MSI_SHA256,
    "main.js SHA-256": MAIN_JS_SHA256,
    定义证据: definitionEvidence,
    "注册/绑定证据": registrationEvidence,
    "真实调用UTF16偏移": callMetadata.positions,
    真实调用数: String(callMetadata.count),
    真实调用证据摘要: callMetadata.evidence,
    宿主: host || previous?.["宿主"] || "",
    模块和绑定: binding || previous?.["模块和绑定"] || "",
    相近定义: related || previous?.["相近定义"] || "",
    状态: previous?.["状态"] || fallbackStatus,
    规则: previous?.["规则"] || fallbackRule,
    网页代码入口或缺口证据:
      previous?.["网页代码入口或缺口证据"] || fallbackEvidence,
    说明: previous?.["说明"] || fallbackDescription,
    旧映射复核: baseLegacyReview(type, name, positions, legacy, "网页代码入口或缺口证据"),
  };
  return applyComponentCorrection(row, row["旧映射复核"]);
}

function buildComponentRows(inventory, legacy) {
  const rows = [];

  for (const [name, entries] of [...inventory.definitions].sort(([a], [b]) => a.localeCompare(b))) {
    rows.push(
      componentBaseRow({
        type: "组件定义",
        name,
        positions: entries.map((entry) => entry.position),
        legacy,
        definitionEvidence: entries.map((entry) => entry.evidence).join(" | "),
        binding: entries.map((entry) => entry.binding).join(" | "),
        calls: inventory.renderCalls.get(name),
        fallbackDescription: "由组件选项对象或转译后的装饰器选项对象识别。",
      }),
    );
  }

  for (const [name, entries] of [...inventory.registrations].sort(([a], [b]) => a.localeCompare(b))) {
    rows.push(
      componentBaseRow({
        type: "组件注册名",
        name,
        positions: entries.map((entry) => entry.position),
        legacy,
        registrationEvidence: uniqueValues(entries.map((entry) => entry.binding)).slice(0, 4).join(" | "),
        calls: inventory.renderCalls.get(name),
        host: uniqueValues(entries.map((entry) => entry.host)).join("; "),
        binding: uniqueValues(entries.map((entry) => entry.binding)).slice(0, 4).join(" | "),
        fallbackDescription: "字面量键位于 components 对象；位置逐键独立核验。",
      }),
    );
  }

  for (const entry of inventory.globalRegistrations.sort((left, right) => left.position - right.position)) {
    rows.push(
      componentBaseRow({
        type: "组件级全局注册",
        name: entry.name,
        positions: [entry.position],
        legacy,
        registrationEvidence: entry.evidence,
        calls: inventory.renderCalls.get(entry.name),
        binding: entry.binding,
        fallbackStatus: "内部基础设施",
        fallbackDescription: "组件级全局注册调用；仅证明注册，不证明运行时渲染。",
      }),
    );
  }

  for (const entry of inventory.dynamicComponents) {
    rows.push(
      componentBaseRow({
        type: "动态 components 配置",
        name: entry.name,
        positions: [entry.position],
        legacy,
        registrationEvidence: entry.evidence,
        host: entry.host,
        calls: inventory.renderCalls.get(entry.name),
        fallbackDescription: "components 值不是对象字面量，不能在静态阶段展开全部注册名。",
      }),
    );
  }

  for (const entry of inventory.chatAliases) {
    rows.push(
      componentBaseRow({
        type: "聊天事件动态别名",
        name: entry.name,
        positions: [entry.position],
        legacy,
        registrationEvidence: entry.evidence,
        host: "Ci",
        calls: inventory.renderCalls.get(entry.name),
        fallbackDescription: "聊天事件别名表成员，运行时由动态 components 选择。",
      }),
    );
  }

  for (const entry of inventory.runtimeComponentSelections) {
    rows.push(
      componentBaseRow({
        type: "运行时组件选择",
        name: entry.name,
        positions: [entry.position],
        legacy,
        registrationEvidence: entry.evidence,
        binding: entry.binding,
        fallbackDescription: "运行时按消息项选择组件；静态表只记录选择入口。",
      }),
    );
  }

  const transitionGroups = new Map();
  for (const entry of inventory.transitionNames) {
    const entries = transitionGroups.get(entry.name) ?? [];
    entries.push(entry);
    transitionGroups.set(entry.name, entries);
  }
  for (const [name, entries] of [...transitionGroups].sort(([a], [b]) => a.localeCompare(b))) {
    rows.push(
      componentBaseRow({
        type: "非组件 name 值",
        name,
        positions: entries.map((entry) => entry.position),
        legacy,
        registrationEvidence: entries.map((entry) => entry.evidence).join(" | "),
        fallbackDescription: "transition 的 name 属性；HTML 标签名不等于组件定义名。",
      }),
    );
  }

  for (const [name, calls] of [...inventory.renderCalls].sort(([a], [b]) => a.localeCompare(b))) {
    const previous = preferredLegacyByName(legacy, name);
    const callMetadata = renderCallMetadata(calls);
    const row = {
      记录类型: "真实调用",
      原版名称: name,
      原版文件: MAIN_JS_RELATIVE,
      UTF16偏移: callMetadata.positions,
      "MSI SHA-256": MSI_SHA256,
      "main.js SHA-256": MAIN_JS_SHA256,
      定义证据: inventory.definitions.has(name)
        ? inventory.definitions.get(name).map((entry) => entry.evidence).join(" | ")
        : "",
      "注册/绑定证据": inventory.registrations.has(name)
        ? inventory.registrations.get(name).map((entry) => entry.binding).slice(0, 4).join(" | ")
        : inventory.globalRegistrations.filter((entry) => entry.name === name).map((entry) => entry.binding).join(" | "),
      "真实调用UTF16偏移": callMetadata.positions,
      真实调用数: String(callMetadata.count),
      真实调用证据摘要: callMetadata.evidence,
      宿主: uniqueValues(calls.map((entry) => entry.host)).join("; "),
      模块和绑定: "编译后渲染函数中的字面量标签调用",
      相近定义: previous?.["相近定义"] || "",
      状态: previous?.["状态"] || "待复核",
      规则: previous?.["规则"] || "独立复核",
      网页代码入口或缺口证据:
        previous?.["网页代码入口或缺口证据"] || "public/js/main.js; public/css/teamspeak.css",
      说明:
        previous?.["说明"] ||
        "渲染函数以字面量名称创建组件；调用点独立于注册点记录。",
      旧映射复核: previous
        ? `新增调用证据：关联旧条目「${previous["类型"]}」的网页映射状态，调用位置（count=${callMetadata.count}）已逐点核验`
        : "新增：发现渲染调用但旧清单无同名条目",
    };
    rows.push(applyComponentCorrection(row, row["旧映射复核"]));
  }

  for (const [name, calls] of [...inventory.unclassifiedCustom].sort(([a], [b]) => a.localeCompare(b))) {
    const callMetadata = renderCallMetadata(calls);
    rows.push({
      记录类型: "待复核真实调用",
      原版名称: name,
      原版文件: MAIN_JS_RELATIVE,
      UTF16偏移: callMetadata.positions,
      "MSI SHA-256": MSI_SHA256,
      "main.js SHA-256": MAIN_JS_SHA256,
      定义证据: "",
      "注册/绑定证据": "",
      "真实调用UTF16偏移": callMetadata.positions,
      真实调用数: String(callMetadata.count),
      真实调用证据摘要: callMetadata.evidence,
      宿主: uniqueValues(calls.map((entry) => entry.host)).join("; "),
      模块和绑定: "编译后渲染函数中的字面量标签调用",
      相近定义: "",
      状态: "待复核",
      规则: "独立复核",
      网页代码入口或缺口证据: "public/js/main.js; public/css/teamspeak.css",
      说明:
        "真实渲染调用存在，但主包顶层 AST 中未发现同名定义或注册；可能来自大小写别名、内置组件或延迟插件注册。",
      旧映射复核: "新增：调用位置已核验，定义和注册归属待运行态复核",
    });
  }

  return rows;
}

function buildNativeRows(inventory, legacyRows) {
  const legacy = new Map(legacyRows.map((row) => [row["原版 tsclient_internal 成员"], row]));
  return [...inventory.nativeMembers]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([name, references]) => {
      const previous = legacy.get(name);
      const correction = NATIVE_API_CORRECTIONS[name];
      const group = previous?.["组"] || "待分组";
      const previousEvidence =
        previous?.["对应代码或缺口证据"] ?? previous?.["对应代码或缺口依据"];
      const genericFallback = "server/src/protocol.ts:1; server/src/session.ts:1";
      const evidenceWasRebuilt = Boolean(
        previous && (!previousEvidence || previousEvidence === genericFallback),
      );
      const currentEvidence = correction?.evidence ??
        (previousEvidence && previousEvidence !== genericFallback
          ? previousEvidence
          : NATIVE_GROUP_EVIDENCE[group] || genericFallback);
      const positions = references.map((entry) => entry.position);
      const directCalls = references.filter((entry) => entry.directlyCalled).length;
      const reads = references.length - directCalls;
      const evidenceState = evidenceReferences(currentEvidence).every(evidenceReferenceIsReadable)
        ? "readable"
        : "broken";
      if (evidenceState === "broken") {
        throw new Error(`Unreadable native evidence for ${name}: ${currentEvidence}`);
      }
      let sourceReview;
      if (!previous) {
        sourceReview = "新增：源文件独立发现，旧原生接口清单无同名成员";
      } else if (!samePositions(parsePositions(previous["原版 main.js UTF16 偏移"]), positions)) {
        sourceReview = `UTF16 位置由 ${previous["原版 main.js UTF16 偏移"] || "空"} 更新为 ${positionsText(positions)}；旧网页证据${evidenceState === "readable" ? "可解析" : "需重查"}`;
      } else if (currentEvidence === NATIVE_GROUP_EVIDENCE[group]) {
        sourceReview = "源成员与 UTF16 位置、旧状态和归组一致；代码入口按当前组模板复核";
      } else if (evidenceWasRebuilt) {
        sourceReview = "源成员与 UTF16 位置、旧状态和归组一致；原证据列已迁移，代码入口按当前组映射重建并校验";
      } else {
        sourceReview = evidenceState === "readable"
          ? "源成员与 UTF16 位置一致，旧网页证据引用可解析"
          : "源成员与 UTF16 位置一致，旧网页证据存在不可解析引用";
      }
      const review = correction
        ? `修正：根据原版 main.js 接口、网页入口和现有测试替换旧自动清点状态；${sourceReview}`
        : sourceReview;
      return {
        "原版 tsclient_internal 成员": name,
        "原版 main.js UTF16 偏移": positionsText(positions),
        "MSI SHA-256": MSI_SHA256,
        "main.js SHA-256": MAIN_JS_SHA256,
        引用次数: String(references.length),
        直接调用次数: String(directCalls),
        非调用引用次数: String(reads),
        调用形态:
          reads === 0 ? "全部为直接调用" : directCalls === 0 ? "仅成员读取/传递" : "直接调用与成员读取并存",
        调用证据摘要: uniqueValues(references.map((entry) => entry.evidence)).slice(0, 3).join(" | "),
        组: group,
        网桥和网页对应状态: correction?.status ??
          previous?.["网桥和网页对应状态"] ??
          "待复核",
        对应代码或缺口证据: currentEvidence,
        说明:
          correction?.description ??
          previous?.["说明"] ??
          "这是网页直接引用 TS6 原生桥接对象的成员；安装包内 C++、平台服务与运行时语义需另行按行为验证。",
        旧映射复核: review,
      };
    });
}

function assertCount(label, actual, expected) {
  if (actual !== expected) {
    throw new Error(`${label}: expected ${expected}, received ${actual}`);
  }
}

function validateInventory(inventory) {
  const definitionPositions = [...inventory.definitions.values()].reduce((sum, entries) => sum + entries.length, 0);
  const registrationPositions = [...inventory.registrations.values()].reduce((sum, entries) => sum + entries.length, 0);
  const nativeReferences = [...inventory.nativeMembers.values()].reduce((sum, entries) => sum + entries.length, 0);
  const transitionPositions = inventory.transitionNames.length;
  const transitionNames = new Set(inventory.transitionNames.map((entry) => entry.name)).size;

  assertCount("component definition names", inventory.definitions.size, 217);
  assertCount("component definition positions", definitionPositions, 235);
  assertCount("literal registration names", inventory.registrations.size, 276);
  assertCount("literal registration positions", registrationPositions, 1033);
  assertCount("global component registrations", inventory.globalRegistrations.length, 29);
  assertCount("dynamic components configurations", inventory.dynamicComponents.length, 5);
  assertCount("chat event aliases", inventory.chatAliases.length, 16);
  assertCount("runtime component selections", inventory.runtimeComponentSelections.length, 1);
  assertCount("transition name positions", transitionPositions, 25);
  assertCount("transition names", transitionNames, 15);
  assertCount("tsclient_internal members", inventory.nativeMembers.size, 338);
  assertCount("tsclient_internal references", nativeReferences, 610);

  const renderCallCount = [...inventory.renderCalls.values()].reduce((sum, entries) => sum + entries.length, 0);
  const unresolvedCallCount = [...inventory.unclassifiedCustom.values()].reduce((sum, entries) => sum + entries.length, 0);
  if (renderCallCount === 0) {
    throw new Error("No literal component render calls were found");
  }
  return {
    definitionNames: inventory.definitions.size,
    definitionPositions,
    registrationNames: inventory.registrations.size,
    registrationPositions,
    globalRegistrations: inventory.globalRegistrations.length,
    dynamicComponents: inventory.dynamicComponents.length,
    chatAliases: inventory.chatAliases.length,
    runtimeComponentSelections: inventory.runtimeComponentSelections.length,
    transitionNames,
    transitionPositions,
    renderCallNames: inventory.renderCalls.size,
    renderCallCount,
    registeredNamesWithoutLiteralRenderCall: [...inventory.registrations.keys()].filter(
      (name) => !inventory.renderCalls.has(name),
    ).length,
    unresolvedCallNames: inventory.unclassifiedCustom.size,
    unresolvedCallCount,
    unresolvedCallTargets: [...inventory.unclassifiedCustom].map(([name, entries]) => ({
      name,
      count: entries.length,
      firstPosition: Math.min(...entries.map((entry) => entry.position)),
    })),
    nativeMembers: inventory.nativeMembers.size,
    nativeReferences,
  };
}

function validateComponentRows(rows, legacyRows, metrics, sourceLength) {
  const headers = new Set(COMPONENT_HEADERS);
  for (const row of rows) {
    for (const header of headers) {
      if (!(header in row)) {
        throw new Error(`Component row is missing header ${header}`);
      }
    }
    const positions = parsePositions(row["UTF16偏移"]);
    if (positions.length === 0 || positions.some((position) => !Number.isSafeInteger(position) || position < 0 || position >= sourceLength)) {
      throw new Error(`Invalid component source position for ${row["记录类型"]}:${row["原版名称"]}`);
    }
    if (row["MSI SHA-256"] !== MSI_SHA256 || row["main.js SHA-256"] !== MAIN_JS_SHA256) {
      throw new Error(`Component source hash mismatch for ${row["记录类型"]}:${row["原版名称"]}`);
    }
    if (!row["状态"] || !row["规则"] || !row["网页代码入口或缺口证据"] || !row["旧映射复核"]) {
      throw new Error(`Component coverage metadata is incomplete for ${row["记录类型"]}:${row["原版名称"]}`);
    }
    if (
      !row.canonical_component_id ||
      !row.source_record_type ||
      !row.platform_scope ||
      !row.evidence_tier ||
      !row.target_adaptation
    ) {
      throw new Error(`Component parity metadata is incomplete for ${row["记录类型"]}:${row["原版名称"]}`);
    }
    if (!evidenceReferences(row["网页代码入口或缺口证据"]).every(evidenceReferenceIsReadable)) {
      throw new Error(`Component evidence is unreadable for ${row["记录类型"]}:${row["原版名称"]}`);
    }
    if (!verificationRefsAreReadable(row.verification_ref, evidenceReferenceIsReadable)) {
      throw new Error(`Component verification reference is unreadable for ${row["记录类型"]}:${row["原版名称"]}`);
    }
    if (row["记录类型"] === "真实调用" || row["记录类型"] === "待复核真实调用") {
      const callPositions = parsePositions(row["真实调用UTF16偏移"]);
      assertCount(`render call offsets ${row["原版名称"]}`, callPositions.length, Number(row["真实调用数"]));
    }
  }
  const baseRows = rows.filter((row) => row["记录类型"] !== "真实调用" && row["记录类型"] !== "待复核真实调用");
  const legacyKeys = new Set(legacyRows.filter((row) => !isCallInventoryRow(row)).map(componentLegacyKey));
  const baseKeys = new Set(baseRows.map((row) => `${row["记录类型"]}\u0000${row["原版名称"]}`));
  const missingLegacy = [...legacyKeys].filter((key) => !baseKeys.has(key));
  if (missingLegacy.length > 0) {
    throw new Error(`Legacy component rows were not regenerated: ${missingLegacy.slice(0, 5).join(", ")}`);
  }
  const expectedBaseRows =
    metrics.definitionNames +
    metrics.registrationNames +
    metrics.globalRegistrations +
    metrics.dynamicComponents +
    metrics.chatAliases +
    metrics.runtimeComponentSelections +
    metrics.transitionNames;
  assertCount("component base rows", baseRows.length, expectedBaseRows);
  const expectedCallRows = metrics.renderCallNames + metrics.unresolvedCallNames;
  const callRows = rows.filter((row) => row["记录类型"] === "真实调用" || row["记录类型"] === "待复核真实调用");
  assertCount("component call rows", callRows.length, expectedCallRows);
}

function validateNativeRows(rows, legacyRows, metrics, sourceLength) {
  assertCount("native API rows", rows.length, metrics.nativeMembers);
  const names = new Set(rows.map((row) => row["原版 tsclient_internal 成员"]));
  assertCount("unique native API rows", names.size, rows.length);
  const missing = legacyRows
    .map((row) => row["原版 tsclient_internal 成员"])
    .filter((name) => !names.has(name));
  if (missing.length > 0) {
    throw new Error(`Legacy native API rows were not regenerated: ${missing.slice(0, 5).join(", ")}`);
  }
  for (const row of rows) {
    const positions = parsePositions(row["原版 main.js UTF16 偏移"]);
    const references = Number(row["引用次数"]);
    const directCalls = Number(row["直接调用次数"]);
    const reads = Number(row["非调用引用次数"]);
    assertCount(`native offset count ${row["原版 tsclient_internal 成员"]}`, positions.length, references);
    assertCount(`native call split ${row["原版 tsclient_internal 成员"]}`, directCalls + reads, references);
    if (positions.some((position) => !Number.isSafeInteger(position) || position < 0 || position >= sourceLength)) {
      throw new Error(`Invalid native source position for ${row["原版 tsclient_internal 成员"]}`);
    }
    if (row["MSI SHA-256"] !== MSI_SHA256 || row["main.js SHA-256"] !== MAIN_JS_SHA256) {
      throw new Error(`Native source hash mismatch for ${row["原版 tsclient_internal 成员"]}`);
    }
    if (!row["组"] || !row["网桥和网页对应状态"] || !row["对应代码或缺口证据"] || !row["旧映射复核"]) {
      throw new Error(`Native coverage metadata is incomplete for ${row["原版 tsclient_internal 成员"]}`);
    }
    if (
      !row.canonical_component_id ||
      !row.source_record_type ||
      !row.platform_scope ||
      !row.evidence_tier ||
      !row.target_adaptation
    ) {
      throw new Error(`Native parity metadata is incomplete for ${row["原版 tsclient_internal 成员"]}`);
    }
    if (!evidenceReferences(row["对应代码或缺口证据"]).every(evidenceReferenceIsReadable)) {
      throw new Error(`Native evidence is unreadable for ${row["原版 tsclient_internal 成员"]}`);
    }
    if (!verificationRefsAreReadable(row.verification_ref, evidenceReferenceIsReadable)) {
      throw new Error(`Native verification reference is unreadable for ${row["原版 tsclient_internal 成员"]}`);
    }
  }
}

function writeAtomically(file, content) {
  const temporary = `${file}.tmp-${process.pid}`;
  fs.writeFileSync(temporary, content, "utf8");
  try {
    fs.renameSync(temporary, file);
  } finally {
    if (fs.existsSync(temporary)) {
      fs.unlinkSync(temporary);
    }
  }
}

function verifyWrittenCsv(file, expectedHeaders, expectedRows) {
  const table = parseCsv(fs.readFileSync(file, "utf8"));
  if (JSON.stringify(table.headers) !== JSON.stringify(expectedHeaders)) {
    throw new Error(`CSV header readback mismatch: ${file}`);
  }
  assertCount(`CSV row readback ${path.basename(file)}`, table.rows.length, expectedRows.length);
  assertCount(`CSV column width ${path.basename(file)}`, table.rows[0]?.length ?? 0, expectedHeaders.length);
}

function legacyReviewMetrics(componentRows, nativeRows) {
  const componentValues = componentRows
    .filter((row) => row["记录类型"] !== "真实调用" && row["记录类型"] !== "待复核真实调用")
    .map((row) => row["旧映射复核"]);
  const nativeValues = nativeRows.map((row) => row["旧映射复核"]);
  return {
    componentPreserved: componentValues.filter((value) => value.startsWith("保留")).length,
    componentCorrected: componentValues.filter((value) => value.startsWith("修正")).length,
    componentAdded: componentValues.filter((value) => value.startsWith("新增")).length,
    nativePreserved: nativeValues.filter((value) => value.startsWith("保留")).length,
    nativeCorrected: nativeValues.filter((value) => value.startsWith("修正")).length,
    nativeAdded: nativeValues.filter((value) => value.startsWith("新增")).length,
    correctedEntries: [
      ...componentRows
        .filter(
          (row) =>
            row["记录类型"] !== "真实调用" &&
            row["记录类型"] !== "待复核真实调用" &&
            row["旧映射复核"].startsWith("修正"),
        )
        .map((row) => `${row["记录类型"]}:${row["原版名称"]}`),
      ...nativeRows
        .filter((row) => row["旧映射复核"].startsWith("修正"))
        .map((row) => `原生:${row["原版 tsclient_internal 成员"]}`),
    ],
  };
}

function main() {
  const options = parseArgs(process.argv.slice(2));
  let resolved;
  try {
    resolved = resolveTs6Source({
      source: options.source,
      msi: options.msi,
      kind: "main-js",
    });
    options.source = resolved.sourcePath;
    options.msi = resolved.msiPath;

    const source = fs.readFileSync(options.source, "utf8");
    const sourceFile = ts.createSourceFile(
      "main.js",
      source,
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.JS,
    );
    if (sourceFile.parseDiagnostics.length > 0) {
      throw new Error(
        `main.js parse diagnostics: ${sourceFile.parseDiagnostics.map((diagnostic) => diagnostic.messageText).join("; ")}`,
      );
    }

    const legacyComponents = readCsvObjects(options.components);
    const legacyNativeApi = readCsvObjects(options.nativeApi);
    const inventory = inventoryFromSource(source, sourceFile);
    const metrics = validateInventory(inventory);
    const legacy = usefulLegacyByKey(legacyComponents);
    const componentRows = finalizeParityRows(
      buildComponentRows(inventory, legacy).map((row) => ({
        ...row,
        ...buildComponentParityFields(row),
      })),
      {
        isReadable: evidenceReferenceIsReadable,
        kind: "component",
        requireVisualThreshold: true,
      },
    );
    const nativeRows = finalizeParityRows(
      buildNativeRows(inventory, legacyNativeApi).map((row) => ({
        ...row,
        ...buildNativeParityFields(row),
      })),
      {
        isReadable: evidenceReferenceIsReadable,
        kind: "native_api",
        evaluateNativeApi: true,
        requireVisualThreshold: true,
      },
    );

    assertCount("component source rows", componentRows.length, 814);
    assertCount("native API source rows", nativeRows.length, 338);
    validateComponentRows(componentRows, legacyComponents, metrics, source.length);
    validateNativeRows(nativeRows, legacyNativeApi, metrics, source.length);

    const review = legacyReviewMetrics(componentRows, nativeRows);
    const componentParity = summarizeParityRows(componentRows, { kind: "component" });
    const nativeApiParity = summarizeParityRows(nativeRows, { kind: "native_api" });

    if (options.write) {
      writeAtomically(options.components, serializeCsv(COMPONENT_HEADERS, componentRows));
      writeAtomically(options.nativeApi, serializeCsv(NATIVE_API_HEADERS, nativeRows));
      verifyWrittenCsv(options.components, COMPONENT_HEADERS, componentRows);
      verifyWrittenCsv(options.nativeApi, NATIVE_API_HEADERS, nativeRows);
    }

    // Hash the persisted bytes so --write reports the files callers can verify,
    // including the canonical serialization written by this process.
    const inputCsvSha256 = {
      components: csvSha256(options.components),
      nativeApi: csvSha256(options.nativeApi),
    };
    const report = {
      source: options.source,
      sourceOrigin: resolved.extracted ? "msi" : "argument",
      components: options.components,
      nativeApi: options.nativeApi,
      msi: options.msi,
      hashes: {
        msiSha256: resolved.msiSha256,
        mainJsSha256: resolved.mainJsSha256,
      },
      inputCsvSha256,
      syntaxDiagnostics: sourceFile.parseDiagnostics.length,
      inventory: metrics,
      componentRows: componentRows.length,
      nativeRows: nativeRows.length,
      denominators: {
        componentSourceRows: componentRows.length,
        nativeApiSourceRows: nativeRows.length,
        componentCanonicalIds: componentParity.canonicalIds,
        componentEvaluableCanonicalIds: componentParity.canonicalEvaluableIds,
        nativeApiCanonicalIds: nativeApiParity.canonicalIds,
        nativeApiEvaluableCanonicalIds: nativeApiParity.canonicalEvaluableIds,
      },
      sourceCorrections: {
        nativeApiNames: Object.keys(NATIVE_API_CORRECTIONS).length,
        componentNames: Object.keys(COMPONENT_NAME_CORRECTIONS).length,
      },
      canonicalParity: {
        components: componentParity,
        nativeApi: nativeApiParity,
      },
      legacyReview: review,
      written: options.write,
    };

    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  } finally {
    resolved?.cleanup();
  }
}

main();
