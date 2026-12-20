import { createClientPermissions } from "./client-permissions.js";
import { setupChannelFiles } from "./channel-files.js";
import { createServerIconsWorkspace } from "./server-icons-workspace.js";
import { createServerBansWorkspace } from "./server-bans-workspace.js";
import { createServerClientListWorkspace } from "./server-client-list-workspace.js";
import { createTemporaryPasswords } from "./temporary-passwords.js";
import { createPrivilegeKeysWorkspace } from "./privilege-keys-workspace.js";
import { createPermissionGroupsWorkspace } from "./permission-groups-workspace.js";
import { createServerInformation } from "./server-information.js";
import { createServerIconPreviews, showServerIcon, uploadServerIcon, validIconId } from "./server-icon-previews.js";
import { createRecordingWorkspace } from "./recording-workspace.js";
import { memberAvatarUrl, safeMediaUrl } from "./ts-details.js";
import {
  appendClientStatusIcon,
  isClientStatusIcon,
} from "./client-status-icons.js";
import {
  AUDIO_FADER_ZERO_UI,
  bindMemberAudioControl,
  createAudioFaderInteractionState,
  dbToGain,
  dbToUi,
  formatDb,
  formatDbCompact,
  reduceAudioFaderEvent,
} from "./audio-fader-taper.js";

const labels = {
  en: {
    browseFiles: "Browse Files",
    join: "Join Channel", password: "Password", passwordTitle: "Password Protected",
    channelPassword: "Channel Password",
    moveToSelfPasswordProtected: "Your current channel is protected with a password. Please enter the channel password to move the users.",
    moveToSelfUser: "Move {name}",
    moveToSelfTitle: "Move to Own Channel",
    moveUser: "Move User",
    moveUsers: "Move Users",
    passwordHint: "{channel} requires a password to join", invalidPassword: "Invalid password", submitPassword: "Join",
    moveFilesPasswordHint: "{channel} requires a password to move files into", moveFiles: "Move Files",
    showPassword: "Show Password", hidePassword: "Hide Password",
    clients: "Channel Members", privateChat: "Open Private Chat", poke: "Poke",
    mute: "Mute Client", unmute: "Unmute Client", more: "More Actions",
    message: "Message", send: "Send", cancel: "Cancel", apply: "Apply", close: "Close", warning: "Warning", info: "Server Information",
    remove: "Remove",
    removeGroupWarning: "Are you sure you want to remove {client} from group {group}?",
    version: "Version", platform: "Platform", online: "Users", channels: "Channels", uptime: "Uptime",
    waiting: "Loading server information…", unavailable: "This item is no longer available.",
    permissionRequestFailed: "Permission details could not be loaded.",
    retryPermissions: "Retry permission details",
    joinShort: "Join", actions: "Action", management: "Management", tools: "Tools", edit: "Edit",
    findChannel: "Find Channel in Tree", showDetails: "Show Details", disconnect: "Disconnect",
    away: "Away", available: "Available", setAwayMessage: "Set Away Message",
    enableMicrophone: "Enable Microphone",
    changeAway: "Change status to Away",
    changeAvailable: "Change status to Available",
    muteMicrophone: "Mute Microphone",
    unmuteMicrophone: "Unmute Microphone",
    muteSpeakers: "Mute Speakers/Headphones",
    unmuteSpeakers: "Unmute Speakers/Headphones",
    addBookmark: "Add to Bookmarks",
    hideDetails: "Hide details",
    editBookmark: "Edit Bookmark",
    awayMessage: "Away Message",
    awayMessageDescription: "Shown to other users while you are away. Leave this empty to clear your away message.",
    createInvite: "Create Invite", deleteChannelAction: "Delete",
    deleteChannelFailed: "The channel could not be deleted.",
    inviteDestination: "Invite people to join", inviteCreateDescription: "Create a link for this channel and server.",
    inviteLinkTitle: "Invite link:", inviteCopy: "Copy link", inviteCopied: "Copied",
    inviteShare: "Share", inviteCreateFailed: "The invite link could not be created.",
    channelCommander: "Channel Commander",
    channelCommanderErrorGrant: "Failed to grant Channel Commander: {msg}",
    channelCommanderErrorRemove: "Failed to remove Channel Commander: {msg}",
    channelPermissions: "Channel Permissions", createChannel: "Create Channel",
    createSubchannel: "Create Subchannel", newChannel: "New Channel",
    insertChannelBelow: "Insert Channel Below", localRecording: "Local Recording",
    recordingActive: "Active", channelName: "Name", permanent: "Permanent",
    semiPermanent: "Semi-Permanent", create: "Create",
    createAt: "Create at", createTop: "Top", createBottom: "Bottom",
    createByDragging: "You can also drag and drop this menu to specify where the channel should be created.",
    createAsChild: "The new channel will be created inside this channel as a subchannel.",
    createBelow: "The new channel will be created below this channel.",
    passwordRequired: "[Required] Password",
    temporaryWarning: "This channel is temporary and will be deleted when you leave it.",
    findMember: "Find Client in Server", joinMember: "Join Channel of Client",
    serverGroups: "Server Groups", channelGroups: "Channel Groups", back: "Back",
    manageServerGroups: "Manage Server Groups",
    permissions: "Permissions", serverPermissions: "Permission Groups", moderation: "Moderation", connectionInfo: "Connection Info", connectedFor: "Connected For",
    loadingConnection: "Loading connection information…",
    clientPermissions: "Client Permissions", channelClientPermissions: "Channel Client Permissions",
    permissionsWorkspace: "Permissions", returnFromPermissions: "Back to the server",
    addPermission: "Add Permission", removePermission: "Remove Permission", copyPermissionName: "Copy Permission Name",
    serverIcons: "Server Icons", removeIcon: "Remove icon", loadingIcons: "Loading icons", noIcons: "No server icons found",
    serverBans: "Banned Users", showBanList: "Show Ban List",
    clientList: "Client List", showClientList: "Show Client List",
    nickname: "Nickname", uid: "UID",
    ban: "Ban", setServerAvatar: "Set Server Avatar", removeServerAvatar: "Remove Server Avatar",
    removeFromHomebase: "Remove from Homebase", chooseClientIcon: "Choose Client Icon",
    delete: "Delete", copySection: "Copy Information", copyAll: "Copy Client Information",
    copyUid: "Copy UID", copyIp: "Copy last IP",
    privilegeKeys: "Privilege Keys", showPrivilegeKeys: "Show Privilege Keys",
    usePrivilegeKey: "Use Privilege Key",
    usePrivilegeKeyTitle: "Use Privilege Key",
    usePrivilegeKeyInfo: "Enter the privilege key supplied by the server administrator.",
    firstJoinPrivilegeKeyTitle: "Enter a privilege key",
    firstJoinPrivilegeKeyInfo: "This server asks new users for a privilege key before granting regular access.",
    privilegeKeyPlaceholder: "Privilege key",
    privilegeKeyInvalid: "Enter a valid privilege key of up to 40 characters.",
    privilegeKeyDefaultGroup: "This privilege key cannot grant a default server or channel group.",
    privilegeKeyServerError: "An internal error occurred: {code}",
    privilegeKeyUnavailable: "The privilege key could not be used on this server.",
    privilegeKeyTimeout: "The server did not confirm the privilege key in time. You can retry.",
    privilegeKeyDisconnected: "The TeamSpeak connection changed before the privilege key was applied.",
    privilegeKeyApplied: "Privilege key applied.",
    temporaryPasswords: "Temporary Passwords", showTemporaryPasswords: "Show Temporary Passwords",
    serverSnapshots: "Server Snapshots",
    snapshotDescription: "Snapshots capture the server configuration, channel tree, permissions, and icons, allowing you to restore them on another server or migrate from older server versions.",
    snapshotCreate: "Create Snapshot",
    snapshotCreateDescription: "Save the current server configuration as a snapshot file.",
    snapshotCreateAction: "Create",
    snapshotDescriptionField: "Description",
    snapshotDescriptionSubtitle: "Add an optional description to help identify this snapshot later.",
    snapshotServerContent: "Server Content",
    snapshotServerContentDescription: "Visible structure and general settings",
    snapshotPermissionsClients: "Permissions & Clients",
    snapshotPermissionsClientsDescription: "Access rights and user assignments",
    snapshotIncludeServerSettings: "Include Server Settings",
    snapshotIncludeServerSettingsDescription: "Save server name, welcome message, and other server properties",
    snapshotIncludeChannels: "Include Channels",
    snapshotIncludeChannelsDescription: "Save the complete channel structure with all permissions",
    snapshotIncludeServerGroups: "Include Server Groups",
    snapshotIncludeServerGroupsDescription: "Save server permission groups and their permissions",
    snapshotIncludeServerGroupMembers: "Include Server Group Members",
    snapshotIncludeServerGroupMembersDescription: "Save which clients are assigned to each server group",
    snapshotIncludeChannelGroups: "Include Channel Groups",
    snapshotIncludeChannelGroupsDescription: "Save channel permission groups and their permissions",
    snapshotIncludeIcons: "Include Icons",
    snapshotIncludeIconsDescription: "Save all server icons (channel icons, group icons, etc.)",
    snapshotDeploy: "Deploy Snapshot",
    snapshotDeployDescription: "Load an existing snapshot file and select which elements to deploy.",
    snapshotDropHere: "Drop a server snapshot file here to open it.",
    snapshotChooseFile: "Choose Snapshot File",
    snapshotFileInput: "Choose a snapshot JSON file",
    snapshotNoFile: "No snapshot file loaded.",
    snapshotFileLoaded: "Snapshot file loaded.",
    snapshotInvalidFile: "This file is not a valid server snapshot.",
    snapshotCreatedBy: "Created by",
    snapshotCreatedAt: "Created",
    snapshotConflictResolution: "Name conflict resolution",
    snapshotConflictResolutionInfo: "Choose how to handle items that already exist",
    snapshotConflictSkip: "Skip",
    snapshotConflictRenameNew: "Rename New",
    snapshotConflictRenameOld: "Rename Old",
    snapshotApply: "Deploy",
    snapshotRevert: "Revert Snapshot",
    snapshotVariables: "Snapshot Variables",
    snapshotVariablesDescription: "Replace the variables that are embedded in this snapshot.",
    snapshotCreateVariablesDescription: "Variables embedded in the new snapshot. The server name is prefilled and can be replaced.",
    snapshotVariableName: "Variable name",
    snapshotVariableValue: "Value",
    snapshotAddVariable: "Add Variable",
    snapshotRemoveVariable: "Remove variable",
    snapshotIconTooLarge: "The selected icon is {current} bytes. This server allows at most {max} bytes.",
    snapshotDeploySelection: "Snapshot Contents",
    snapshotServerLayout: "Server Layout",
    snapshotServerGroups: "Server Groups",
    snapshotChannelGroups: "Channel Groups",
    snapshotServerIcons: "Server Icons",
    snapshotNothingSelected: "Nothing selected",
    snapshotIncludeReferencedIcons: "Include referenced icons",
    snapshotIncludeReferencedIconsInfo: "Include icons referenced by the selected server, channels and groups.",
    snapshotAssignMembers: "Assign server group members",
    snapshotAssignMembersInfo: "Assign {count} member(s) from the selected server groups.",
    snapshotSelectContent: "Select at least one snapshot section to deploy.",
    snapshotCancelRequestFailed: "The server rejected or did not answer the cancel request. The snapshot operation is still running.",
    snapshotCancelPending: "Cancel request sent. Waiting for the server to finish the snapshot operation.",
    snapshotCancelled: "Snapshot operation cancelled.",
    snapshotErrors: "Errors",
    snapshotWarnings: "Warnings",
    snapshotApplySummary: "Applied Changes",
    snapshotChannelsCreated: "{count} channel(s) created",
    snapshotServerGroupsCreated: "{count} server group(s) created",
    snapshotChannelGroupsCreated: "{count} channel group(s) created",
    snapshotIconsCreated: "{count} icon(s) uploaded",
    snapshotMembersAssigned: "{count} group member(s) assigned",
    snapshotChannelsSkipped: "{count} channel(s) skipped",
    snapshotServerGroupsSkipped: "{count} server group(s) skipped",
    snapshotChannelGroupsSkipped: "{count} channel group(s) skipped",
    snapshotLoading: "Loading server snapshots…",
    snapshotWorking: "A snapshot operation is in progress…",
    snapshotEmpty: "No snapshot is loaded. Create one or choose a snapshot JSON file.",
    snapshotOperationResult: "Operation Result",
    snapshotCreated: "Snapshot created successfully",
    snapshotCreatedFailed: "Failed to create snapshot",
    snapshotApplied: "Snapshot applied successfully",
    snapshotWithWarnings: "completed with warnings",
    snapshotAppliedFailed: "Failed to apply snapshot",
    snapshotReverted: "Snapshot reverted successfully",
    snapshotRevertedFailed: "Failed to revert snapshot",
    snapshotUnavailable: "Server snapshots are unavailable in this client.",
    snapshotProtocolUnavailable: "The snapshot bridge is not available. No server changes were made.",
    snapshotApplyConfirmation: "Are you sure you want to deploy the selected content to this server?",
    iconListUnavailable: "Server icons are unavailable.",
    uploadIcon: "Upload icons", iconUploadFailed: "Couldn't upload the icon.",
    whispering: "Whispering", addToWhisperlist: "Add to Whisperlist",
    newWhisperlist: "New Whisperlist",
    whisperTypeWarning: "This would change the type of the Whisperlist",
    changeVolume: "Change Volume", resetVolume: "Reset", muteVolume: "Mute", unmuteVolume: "Unmute",
    multi: "Multi Selection", deselect: "Deselect all Clients", moveSelected: "Move to Own Channel",
    chats: "Chat", pokeSelected: "Poke", messageSelected: "Text Message",
    kickSelectedFromChannel: "Kick {count} users from the Channel",
    kickSelectedFromServer: "Kick {count} clients from the Server",
    banSelected: "Ban from Server",
    permissionDenied: "Insufficient permissions",
    banIdentityRuleFailed: "Identity ban rule {rule} failed: {message}",
    banRuleMytsid: "myTS ID", banRuleName: "nickname", banRuleUid: "UID",
  },
  zh: {
    browseFiles: "浏览文件",
    join: "加入频道", password: "密码", passwordTitle: "密码保护",
    channelPassword: "频道密码",
    moveToSelfPasswordProtected: "您当前的频道受密码保护。请输入频道密码以移动用户。",
    moveToSelfUser: "移动 {name}",
    moveToSelfTitle: "移至自有频道",
    moveUser: "移动用户",
    moveUsers: "移动用户",
    passwordHint: "{channel} 需要密码才能加入", invalidPassword: "无效密码", submitPassword: "加入",
    moveFilesPasswordHint: "{channel} 需要密码才能将文件移入", moveFiles: "移动文件",
    showPassword: "显示密码", hidePassword: "隐藏密码",
    clients: "频道成员", privateChat: "打开私聊", poke: "戳一下",
    mute: "静音此成员", unmute: "取消静音", more: "更多操作",
    message: "消息", send: "发送", cancel: "取消", apply: "应用", close: "关闭", warning: "警告", info: "服务器信息",
    remove: "移除",
    removeGroupWarning: "您确定要将 {client} 从组 {group} 中移除吗？",
    version: "版本", platform: "平台", online: "在线人数", channels: "频道数", uptime: "运行时间",
    waiting: "正在读取服务器信息…", unavailable: "此对象已不可用。",
    permissionRequestFailed: "无法读取权限信息。",
    retryPermissions: "重试读取权限信息",
    joinShort: "加入", actions: "操作", management: "管理", tools: "工具", edit: "编辑",
    findChannel: "在服务器树中查找频道", showDetails: "显示详情", disconnect: "断开连接",
    away: "离开", available: "可用", setAwayMessage: "设置离开留言",
    enableMicrophone: "启用麦克风",
    changeAway: "更改状态为 离开",
    changeAvailable: "更改状态为 有空",
    muteMicrophone: "麦克风静音",
    unmuteMicrophone: "取消麦克风静音",
    muteSpeakers: "扬声器/耳机静音",
    unmuteSpeakers: "取消扬声器/耳机静音",
    addBookmark: "添加到书签",
    hideDetails: "隐藏详情",
    editBookmark: "编辑书签",
    awayMessage: "离开留言",
    awayMessageDescription: "离开时会向其他用户显示。留空可清除离开留言。",
    createInvite: "创建邀请", deleteChannelAction: "删除",
    deleteChannelFailed: "无法删除该频道。",
    inviteDestination: "邀请加入", inviteCreateDescription: "为当前服务器和频道创建链接。",
    inviteLinkTitle: "邀请链接：", inviteCopy: "复制链接", inviteCopied: "已复制",
    inviteShare: "分享", inviteCreateFailed: "无法创建邀请链接。",
    channelCommander: "频道指挥官",
    channelCommanderErrorGrant: "无法授予频道指挥官：{msg}",
    channelCommanderErrorRemove: "无法移除频道指挥官：{msg}",
    channelPermissions: "频道权限", createChannel: "创建频道",
    createSubchannel: "新建子频道", newChannel: "新建频道",
    insertChannelBelow: "在下方插入频道", localRecording: "本地录音",
    recordingActive: "活动", channelName: "名称", permanent: "永久",
    semiPermanent: "半永久", create: "创建",
    createAt: "创建位置", createTop: "顶部", createBottom: "底部",
    createByDragging: "您也可以拖放此菜单来指定应创建频道的位置",
    createAsChild: "新频道将作为子频道在内部创建",
    createBelow: "新频道将在下方创建",
    passwordRequired: "[必需] 密码",
    temporaryWarning: "一旦您离开该频道，它将被自动删除。",
    findMember: "在服务器中查找客户端", joinMember: "加入客户端频道",
    serverGroups: "服务器组", channelGroups: "频道组", back: "返回",
    manageServerGroups: "管理服务器组",
    permissions: "权限", serverPermissions: "权限组", moderation: "审核", connectionInfo: "连接信息", connectedFor: "已连接时长",
    loadingConnection: "正在读取连接信息…",
    clientPermissions: "客户端权限", channelClientPermissions: "频道客户端权限",
    permissionsWorkspace: "权限", returnFromPermissions: "返回服务器",
    addPermission: "添加权限", removePermission: "移除权限", copyPermissionName: "复制权限名称",
    serverIcons: "服务器图标", removeIcon: "移除图标", loadingIcons: "正在加载图标", noIcons: "未找到服务器图标",
    serverBans: "封禁的用户", showBanList: "显示封禁列表",
    clientList: "客户端列表", showClientList: "显示客户端列表",
    nickname: "昵称", uid: "UID",
    ban: "封禁", setServerAvatar: "设置服务器头像", removeServerAvatar: "移除服务器头像",
    removeFromHomebase: "从 Homebase 移除", chooseClientIcon: "选择客户端图标",
    delete: "删除", copySection: "复制信息", copyAll: "复制客户端信息",
    copyUid: "复制 UID", copyIp: "复制上次 IP",
    privilegeKeys: "特权密钥", showPrivilegeKeys: "显示特权密钥",
    usePrivilegeKey: "使用特权密钥",
    usePrivilegeKeyTitle: "使用特权密钥",
    usePrivilegeKeyInfo: "请输入服务器管理员提供的特权密钥。",
    firstJoinPrivilegeKeyTitle: "输入特权密钥",
    firstJoinPrivilegeKeyInfo: "此服务器要求新用户先使用特权密钥，才会授予常规访问权限。",
    privilegeKeyPlaceholder: "特权密钥",
    privilegeKeyInvalid: "请输入有效的特权密钥，长度最多 40 个字符。",
    privilegeKeyDefaultGroup: "此特权密钥不能用于加入默认服务器组或频道组。",
    privilegeKeyServerError: "发生内部错误：{code}",
    privilegeKeyUnavailable: "无法在此服务器上使用该特权密钥。",
    privilegeKeyTimeout: "服务器未及时确认特权密钥，可以重试。",
    privilegeKeyDisconnected: "应用特权密钥前，TeamSpeak 连接已发生变化。",
    privilegeKeyApplied: "特权密钥已应用。",
    temporaryPasswords: "临时密码", showTemporaryPasswords: "显示临时密码",
    serverSnapshots: "服务器快照",
    snapshotDescription: "快照可保存服务器配置、频道树、权限和图标，便于在其他服务器上恢复，或从旧版本服务器迁移。",
    snapshotCreate: "创建快照",
    snapshotCreateDescription: "将当前服务器配置保存为快照文件。",
    snapshotCreateAction: "创建",
    snapshotDescriptionField: "描述",
    snapshotDescriptionSubtitle: "可添加描述，方便日后识别此快照（可选）。",
    snapshotServerContent: "服务器内容",
    snapshotServerContentDescription: "可见结构和常规设置",
    snapshotPermissionsClients: "权限和客户端",
    snapshotPermissionsClientsDescription: "访问权限和用户分配",
    snapshotIncludeServerSettings: "包含服务器设置",
    snapshotIncludeServerSettingsDescription: "保存服务器名称、欢迎消息及其他服务器属性",
    snapshotIncludeChannels: "包含频道",
    snapshotIncludeChannelsDescription: "保存完整的频道结构及所有权限",
    snapshotIncludeServerGroups: "包含服务器组",
    snapshotIncludeServerGroupsDescription: "保存服务器权限组及其权限",
    snapshotIncludeServerGroupMembers: "包含服务器组成员",
    snapshotIncludeServerGroupMembersDescription: "保存各服务器组中分配的客户端",
    snapshotIncludeChannelGroups: "包含频道组",
    snapshotIncludeChannelGroupsDescription: "保存频道权限组及其权限",
    snapshotIncludeIcons: "包含图标",
    snapshotIncludeIconsDescription: "保存所有服务器图标（频道图标、组图标等）",
    snapshotDeploy: "部署快照",
    snapshotDeployDescription: "加载现有快照文件，并选择要部署的元素。",
    snapshotDropHere: "将服务器快照文件拖放到此处以打开。",
    snapshotChooseFile: "选择快照文件",
    snapshotFileInput: "选择快照 JSON 文件",
    snapshotNoFile: "尚未加载快照文件。",
    snapshotFileLoaded: "快照文件已加载。",
    snapshotInvalidFile: "此文件不是有效的服务器快照。",
    snapshotCreatedBy: "创建者",
    snapshotCreatedAt: "创建时间",
    snapshotConflictResolution: "名称冲突处理",
    snapshotConflictResolutionInfo: "选择如何处理已存在的项目",
    snapshotConflictSkip: "跳过",
    snapshotConflictRenameNew: "重命名新项",
    snapshotConflictRenameOld: "重命名旧项",
    snapshotApply: "部署",
    snapshotRevert: "还原快照",
    snapshotVariables: "快照变量",
    snapshotVariablesDescription: "替换此快照中嵌入的变量。",
    snapshotCreateVariablesDescription: "新建快照时嵌入的变量。已预填服务器名称，可自行替换。",
    snapshotVariableName: "变量名",
    snapshotVariableValue: "变量值",
    snapshotAddVariable: "添加变量",
    snapshotRemoveVariable: "移除变量",
    snapshotIconTooLarge: "所选图标为 {current} 字节，此服务器最多允许 {max} 字节。",
    snapshotDeploySelection: "快照内容",
    snapshotServerLayout: "服务器布局",
    snapshotServerGroups: "服务器组",
    snapshotChannelGroups: "频道组",
    snapshotServerIcons: "服务器图标",
    snapshotNothingSelected: "未选择",
    snapshotIncludeReferencedIcons: "包含引用图标",
    snapshotIncludeReferencedIconsInfo: "包含所选服务器、频道和权限组引用的图标。",
    snapshotAssignMembers: "分配服务器组成员",
    snapshotAssignMembersInfo: "分配所选服务器组中的 {count} 名成员。",
    snapshotSelectContent: "至少选择一项要部署的快照内容。",
    snapshotCancelRequestFailed: "服务器拒绝或未响应取消请求，快照操作仍在运行。",
    snapshotCancelPending: "已发送取消请求，正在等待服务器结束快照操作。",
    snapshotCancelled: "快照操作已取消。",
    snapshotErrors: "错误",
    snapshotWarnings: "警告",
    snapshotApplySummary: "应用结果",
    snapshotChannelsCreated: "已创建 {count} 个频道",
    snapshotServerGroupsCreated: "已创建 {count} 个服务器组",
    snapshotChannelGroupsCreated: "已创建 {count} 个频道组",
    snapshotIconsCreated: "已上传 {count} 个图标",
    snapshotMembersAssigned: "已分配 {count} 名组成员",
    snapshotChannelsSkipped: "已跳过 {count} 个频道",
    snapshotServerGroupsSkipped: "已跳过 {count} 个服务器组",
    snapshotChannelGroupsSkipped: "已跳过 {count} 个频道组",
    snapshotLoading: "正在读取服务器快照…",
    snapshotWorking: "正在执行快照操作…",
    snapshotEmpty: "尚未加载快照。请创建快照或选择快照 JSON 文件。",
    snapshotOperationResult: "操作结果",
    snapshotCreated: "快照创建成功",
    snapshotCreatedFailed: "创建快照失败",
    snapshotApplied: "快照应用成功",
    snapshotWithWarnings: "已完成，但存在警告",
    snapshotAppliedFailed: "应用快照失败",
    snapshotReverted: "快照还原成功",
    snapshotRevertedFailed: "还原快照失败",
    snapshotUnavailable: "当前客户端无法使用服务器快照。",
    snapshotProtocolUnavailable: "快照协议不可用，未对服务器执行任何更改。",
    snapshotApplyConfirmation: "确定要将所选内容部署到此服务器吗？",
    iconListUnavailable: "无法读取服务器图标。",
    uploadIcon: "上传图标", iconUploadFailed: "无法上传图标。",
    whispering: "密语", addToWhisperlist: "添加到密语列表",
    newWhisperlist: "新建密语列表",
    whisperTypeWarning: "这将改变密语列表的类型",
    changeVolume: "更改音量", resetVolume: "重置", muteVolume: "静音", unmuteVolume: "取消静音",
    multi: "多选", deselect: "取消选择所有客户端", moveSelected: "移至自有频道",
    chats: "聊天", pokeSelected: "戳一下", messageSelected: "文本消息",
    kickSelectedFromChannel: "将 {count} 个用户踢出频道",
    kickSelectedFromServer: "将 {count} 个客户端踢出服务器",
    banSelected: "从服务器封禁",
    permissionDenied: "权限不足",
    banIdentityRuleFailed: "身份封禁规则 {rule} 失败：{message}",
    banRuleMytsid: "myTS ID", banRuleName: "昵称", banRuleUid: "UID",
  },
};

const managementLabels = {
  en: {
    details: "Show Details", createTemporaryChannel: "Create Temporary Sub-Channel", createPermanentChannel: "Create Permanent Sub-Channel",
    renameChannel: "Rename Channel", editChannelTopic: "Edit Topic", editChannelDescription: "Edit Description",
    editChannel: "Edit Channel Settings",
    deleteChannel: "Delete Channel", moveMemberHere: "Move to Own Channel", kickFromChannel: "Kick from Channel",
    kickFromServer: "Kick from Server", banMember: "Ban from Server", requestTalkPower: "Request Talk Power", cancelTalkPower: "Cancel Talk Power Request",
    name: "Channel Name", topic: "Topic", description: "Description", reason: "Reason", duration: "Duration",
    seconds: "Seconds", minutes: "Minutes", hours: "Hours", days: "Days",
    weeks: "Weeks", months: "Months", years: "Years", permanent: "Permanent",
    durationAmount: "Duration", confirm: "Confirm",
    deletePrompt: "Are you sure you want to delete “{name}”?",
  },
  zh: {
    details: "显示详细信息", createTemporaryChannel: "创建临时子频道", createPermanentChannel: "创建永久子频道",
    renameChannel: "重命名频道", editChannelTopic: "编辑主题", editChannelDescription: "编辑描述",
    editChannel: "编辑频道设置",
    deleteChannel: "删除频道", moveMemberHere: "移动到自己的频道", kickFromChannel: "踢出频道",
    kickFromServer: "踢出服务器", banMember: "从服务器封禁", requestTalkPower: "请求发言权限", cancelTalkPower: "取消发言权限请求",
    name: "频道名称", topic: "主题", description: "描述", reason: "原因", duration: "时长",
    seconds: "秒", minutes: "分钟", hours: "小时", days: "天",
    weeks: "周", months: "个月", years: "年", permanent: "永久",
    durationAmount: "时长", confirm: "确认",
    deletePrompt: "您确定要删除“{name}”吗？",
  },
};
const menuIcons = {
  browseFiles: "mode_files", info: "mode_info", serverIcons: "server_icons", showBanList: "mode_server_bans",
  clientList: "groups", showClientList: "groups", ban: "mode_server_bans", removeServerAvatar: "delete",
  chooseClientIcon: "server_icons", delete: "delete", copySection: "item_copy",
  removeFromHomebase: "delete",
  copyAll: "item_copy", copyUid: "item_copy", copyIp: "item_copy",
  showPrivilegeKeys: "PrivilegeKey", usePrivilegeKey: "PrivilegeKey", showTemporaryPasswords: "lock_opened",
  serverSnapshots: "settings_addons",
  join: "navigation_forward", joinShort: "navigation_forward", details: "mode_info", edit: "item_edit",
  findChannel: "channel_select_default", retryPermissions: "refresh",
  privateChat: "mode_chat", poke: "chat_poke_solid", mute: "audio_output_muted", unmute: "audio_output",
  findMember: "channel_select_default", joinMember: "navigation_forward", back: "navigation_back",
  moveMemberHere: "drag_indicator", moveSelected: "drag_indicator", deselect: "item_close",
  chats: "mode_chat", pokeSelected: "chat_poke_solid", messageSelected: "mode_chat",
  kickSelectedFromChannel: "item_leave", kickSelectedFromServer: "item_leave", banSelected: "item_leave",
  kickFromChannel: "item_leave", kickFromServer: "item_leave", banMember: "item_leave",
  serverGroups: "contacts", channelGroups: "groups", manageServerGroups: "mode_server_permissions",
  deleteChannel: "item_close", deleteChannelAction: "item_close",
  showDetails: "mode_info", createInvite: "share", disconnect: "item_close",
  enableMicrophone: "checkbox_tick",
  changeAway: "away",
  changeAvailable: "away",
  muteMicrophone: "audio_input",
  unmuteMicrophone: "audio_input_muted",
  muteSpeakers: "audio_output",
  unmuteSpeakers: "audio_output_muted",
  addBookmark: "bookmark",
  hideDetails: "window_collapse",
  editBookmark: "bookmark",
  away: "away", available: "away", setAwayMessage: "item_edit",
  channelPermissions: "mode_server_permissions", createSubchannel: "add",
  insertChannelBelow: "add", localRecording: "mode_recording",
  unavailable: "empty",
  connectionInfo: "mode_stats",
  channelCommander: "channel_commander",
  setServerAvatar: "contact_normal",
  serverPermissions: "mode_server_permissions",
  clientPermissions: "mode_server_permissions", channelClientPermissions: "mode_server_permissions",
  addPermission: "add", removePermission: "delete", copyPermissionName: "item_copy",
  addToWhisperlist: "add", newWhisperlist: "add",
  createTemporaryChannel: "channel", createPermanentChannel: "channel",
  changeVolume: "settings_audio",
  muteVolume: "audio_input_muted_local",
  unmuteVolume: "audio_input_muted_local",
  resetVolume: "empty",
  renameChannel: "item_edit", editChannelTopic: "item_edit", editChannelDescription: "item_edit",
  editChannel: "item_edit",
};
const destructiveActions = new Set([
  "deleteChannel", "deleteChannelAction", "kickFromChannel", "kickFromServer", "banMember", "ban",
  "kickSelectedFromChannel", "kickSelectedFromServer", "banSelected",
  "delete", "removeServerAvatar", "removeFromHomebase",
  "disconnect", "resetVolume",
]);
const submenuActions = new Set([
  "changeVolume", "connectionInfo", "serverGroups", "channelGroups", "manageServerGroups",
  "addToWhisperlist", "chooseClientIcon", "copySection",
]);
const moderationActions = new Set(["moveMemberHere", "kickFromChannel", "kickFromServer", "banMember"]);
const notificationCenterActions = new Set(["requestTalkPower", "cancelTalkPower"]);

export const MEMBER_PERMISSION_HINT = Object.freeze({
  canBeKickedFromServer: 1,
  canBeKickedFromChannel: 2,
  canBeBanned: 4,
  canBeMoved: 8,
  canReceiveTextMessages: 16,
  canBePoked: 32,
  canBeWhispered: 64,
  canBeComplained: 128,
});

export function memberAllowsPermissionHint(member, flag) {
  const rawHints = member?.permissionHints;
  const hints = Number(rawHints);
  return Number.isSafeInteger(hints) && (hints === -1 || (hints & flag) !== 0);
}

export function channelAllowsPermissionHint(channel, flag) {
  const rawHints = channel?.permissionHints;
  if (rawHints == null || rawHints === "") return true;
  const hints = Number(rawHints);
  return !Number.isSafeInteger(hints) ||
    hints === -1 ||
    (hints & flag) !== 0;
}

export function freezeMenuAttachment(event) {
  const supplied = event?.attachment;
  if (Number.isFinite(supplied?.x) && Number.isFinite(supplied?.y)) {
    if (Object.hasOwn(supplied, "attachment")) return supplied;
    const attachment = freezeMenuAnchor(
      supplied.x,
      supplied.y,
      supplied.attachment ?? event?.currentTarget ?? null,
    );
    return attachment;
  }

  const fromPointer =
    event?.type === "contextmenu" &&
    Number.isFinite(event.clientX) &&
    Number.isFinite(event.clientY);
  if (fromPointer) {
    return freezeMenuAnchor(
      event.clientX,
      event.clientY,
      event.currentTarget ?? null,
    );
  }

  const rect = event?.currentTarget?.getBoundingClientRect?.();
  if (Number.isFinite(rect?.left) && Number.isFinite(rect?.bottom)) {
    return freezeMenuAnchor(rect.left, rect.bottom, event.currentTarget);
  }

  if (Number.isFinite(event?.clientX) && Number.isFinite(event?.clientY)) {
    return freezeMenuAnchor(
      event.clientX,
      event.clientY,
      event.currentTarget ?? null,
    );
  }
  return null;
}

function freezeMenuAnchor(x, y, attachment) {
  const anchor = { x, y };
  Object.defineProperty(anchor, "attachment", {
    value: attachment,
    enumerable: false,
  });
  return Object.freeze(anchor);
}

export async function runFieldDialogOperation(operation, fallbackMessage) {
  try {
    const result = await operation();
    if (result === false) return { ok: false, message: fallbackMessage };
    if (result && typeof result === "object") {
      if (result.error) {
        return { ok: false, message: typeof result.error === "string" ? result.error : fallbackMessage };
      }
      if (result.code !== undefined && result.code !== null && Number(result.code) !== 0) {
        return { ok: false, message: result.message || fallbackMessage };
      }
    }
    return { ok: true, message: "" };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error || "");
    return { ok: false, message: message || fallbackMessage };
  }
}

export function freezeMemberTargets(members) {
  const seen = new Set();
  const frozen = [];
  for (const member of Array.isArray(members) ? members : []) {
    if (member?.type !== 0 || member.id === undefined || member.id === null) continue;
    const id = String(member.id);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    frozen.push(Object.freeze({
      ...member,
      type: 0,
      id,
      uid: String(member.uid ?? ""),
      cid: String(member.cid ?? ""),
      nickname: String(member.nickname ?? ""),
      isSelf: member.isSelf === true,
    }));
  }
  return Object.freeze(frozen);
}

export function memberPermissionActions(permissions) {
  const actions = permissions?.permissions?.actions ?? permissions?.actions;
  return actions instanceof Set ? new Set(actions) : new Set(Array.isArray(actions) ? actions : []);
}

export function buildMemberMultiSelectionPlan({
  targets = [],
  permissions = [],
  ownChannelId = null,
  representativeTargetId = null,
  representativeTarget = null,
  representativePermissions = null,
} = {}) {
  const frozenTargets = freezeMemberTargets(targets);
  const resolvedOwnChannelId = ownChannelId ?? frozenTargets.find(target => target.isSelf)?.cid ?? null;
  const actionSets = frozenTargets.map((_, index) => memberPermissionActions(permissions[index]));
  const representativeIndex = frozenTargets.findIndex(target =>
    String(target.id) === String(representativeTargetId)
  );
  const useRepresentativePermissions =
    representativeTargetId !== null && representativeTargetId !== undefined ||
    representativeTarget !== null && representativeTarget !== undefined;
  const representative = useRepresentativePermissions
    ? representativeIndex >= 0
      ? frozenTargets[representativeIndex]
      : freezeMemberTargets([representativeTarget])[0] ?? null
    : frozenTargets[0];
  const representativeActions = useRepresentativePermissions
    ? memberPermissionActions(
      representativePermissions ??
      (representativeIndex >= 0 ? permissions[representativeIndex] : null),
    )
    : actionSets[0] ?? new Set();
  const nonSelfTargets = frozenTargets.filter(target => !target.isSelf);
  const moveCandidates = frozenTargets.filter(target =>
    !target.isSelf && target.cid !== resolvedOwnChannelId
  );
  const targetIds = target => target.id;
  const permissionTargets = permissionAction => {
    const allowedTargets = [];
    const deniedTargets = [];
    frozenTargets.forEach((target, index) => {
      if (target.isSelf) return;
      const bucket = actionSets[index].has(permissionAction) ? allowedTargets : deniedTargets;
      bucket.push(target);
    });
    return { allowedTargets, deniedTargets };
  };

  const move = permissionTargets("moveMemberHere");
  move.allowedTargets = move.allowedTargets.filter(target => target.cid !== resolvedOwnChannelId);
  move.deniedTargets = move.deniedTargets.filter(target => target.cid !== resolvedOwnChannelId);
  const permissionByTargetId = new Map(frozenTargets.map((target, index) => {
    const entry = permissions[index];
    const permissionResult = entry?.permissions ?? entry;
    return [target.id, permissionResult?.moveMemberHerePasswordRequired === true];
  }));
  const movePasswordRequired = move.allowedTargets.some(target =>
    permissionByTargetId.get(target.id) === true
  );
  const kickFromChannel = permissionTargets("kickFromChannel");
  const kickFromServer = permissionTargets("kickFromServer");
  const ban = permissionTargets("banMember");

  return {
    count: frozenTargets.length,
    chatVisible: frozenTargets.length <= 10,
    targets: frozenTargets,
    sections: [
      {
        kind: "multi",
        visible: frozenTargets.length > 1,
        actions: [{
          kind: "deselect",
          count: frozenTargets.length,
          targets: frozenTargets.map(targetIds),
        }],
      },
      {
        kind: "whispering",
        visible: nonSelfTargets.length > 0,
        actions: [{
          kind: "addToWhisperlist",
          targets: nonSelfTargets.map(targetIds),
        }],
      },
      {
        kind: "chats",
        visible: frozenTargets.length <= 10 && nonSelfTargets.length > 0,
        actions: [
          { kind: "pokeSelected", displayCount: frozenTargets.length, targets: nonSelfTargets.map(targetIds) },
          { kind: "messageSelected", displayCount: frozenTargets.length, targets: nonSelfTargets.map(targetIds) },
        ],
      },
      {
        kind: "moderation",
        visible: frozenTargets.length > 1,
        actions: [
          {
            kind: "moveSelected",
            permissionAction: "moveMemberHere",
            passwordRequired: movePasswordRequired,
            visible: moveCandidates.length > 0 && (
              useRepresentativePermissions
                ? representative?.isSelf !== true &&
                  representativeActions.has("moveMemberHere")
                : move.allowedTargets.length > 0
            ),
            ...move,
          },
          {
            kind: "kickSelectedFromChannel",
            permissionAction: "kickFromChannel",
            visible: nonSelfTargets.length > 0,
            ...kickFromChannel,
          },
          {
            kind: "kickSelectedFromServer",
            permissionAction: "kickFromServer",
            visible: useRepresentativePermissions
              ? representative?.isSelf !== true &&
                representativeActions.has("kickFromServer")
              : kickFromServer.allowedTargets.length > 0,
            ...kickFromServer,
          },
          {
            kind: "banSelected",
            permissionAction: "banMember",
            visible: useRepresentativePermissions
              ? representative?.isSelf !== true &&
                representativeActions.has("banMember")
              : ban.allowedTargets.length > 0,
            ...ban,
          },
        ].filter(action => action.visible),
      },
    ].filter(section => section.visible && section.actions.length > 0),
  };
}

export function summarizeMemberBatch(results) {
  const entries = Array.isArray(results) ? results : [];
  return entries.reduce((summary, result) => {
    summary.total++;
    if (result?.status === "success") summary.success++;
    else if (result?.status === "permissionDenied") summary.denied++;
    else summary.failed++;
    if (result?.message) summary.messages.push(result.message);
    return summary;
  }, { total: 0, success: 0, denied: 0, failed: 0, messages: [] });
}

export function memberBatchFailures(
  targets = [],
  results = [],
  {
    permissionDeniedMessage = "Permission denied",
    fallbackMessage = "Request failed",
    identityRuleFailedMessage = "Identity ban rule {rule} failed: {message}",
    identityRuleLabels = { mytsid: "myTS ID", name: "nickname", uid: "UID" },
  } = {},
) {
  const byId = new Map(
    (Array.isArray(targets) ? targets : []).map(target => [String(target.id), target]),
  );
  const entries = Array.isArray(results) ? results : [];
  const baseFailures = entries
    .filter(result => result?.status !== "success")
    .map(result => {
      const target = byId.get(String(result.targetId));
      const name = target?.nickname || String(result.targetId);
      const reason = result.status === "permissionDenied"
        ? permissionDeniedMessage
        : result.message || fallbackMessage;
      return {
        targetId: String(result.targetId),
        status: result.status,
        message: `${name}: ${reason}`,
      };
    });
  const identityFailures = entries.flatMap(result => {
    const target = byId.get(String(result.targetId));
    const name = target?.nickname || String(result.targetId);
    return (Array.isArray(result?.identityRules) ? result.identityRules : [])
      .filter(rule => rule?.attempted === true && rule?.succeeded !== true)
      .map(rule => {
        const ruleName = identityRuleLabels[rule.field] || rule.field;
        const reason = rule.error || fallbackMessage;
        const message = identityRuleFailedMessage
          .replace("{rule}", ruleName)
          .replace("{message}", reason);
        return {
          targetId: String(result.targetId),
          status: "identityRuleFailed",
          field: rule.field,
          message: `${name}: ${message}`,
        };
      });
  });
  return [...baseFailures, ...identityFailures];
}

export async function runMemberBatch({
  allowedTargets = [],
  deniedTargets = [],
  operation,
  fallbackMessage = "",
} = {}) {
  if (typeof operation !== "function") throw new TypeError("operation must be a function");
  const results = [];
  for (const target of deniedTargets) {
    results.push({ targetId: target.id, status: "permissionDenied" });
  }
  for (const target of allowedTargets) {
    try {
      const result = await operation(target);
      if (result === false) {
        results.push({ targetId: target.id, status: "failed", message: fallbackMessage });
        continue;
      }
      if (result && typeof result === "object") {
        if (
          result.error ||
          result.outcomeUnknown === true ||
          result.banMemberResult?.baseSucceeded === false
        ) {
          results.push({
            targetId: target.id,
            status: "failed",
            message: typeof result.error === "string" && result.error
              ? result.error
              : fallbackMessage,
          });
          continue;
        }
        if (result.code !== undefined && result.code !== null && Number(result.code) !== 0) {
          results.push({
            targetId: target.id,
            status: "failed",
            message: result.message || fallbackMessage,
          });
          continue;
        }
      }
      const identityRules = result && typeof result === "object" &&
        Array.isArray(result.banMemberResult?.identityRules)
        ? result.banMemberResult.identityRules
        : [];
      results.push({
        targetId: target.id,
        status: "success",
        ...(identityRules.length ? { identityRules } : {}),
      });
    } catch (error) {
      results.push({
        targetId: target.id,
        status: "failed",
        message: error instanceof Error ? error.message : String(error || fallbackMessage),
      });
    }
  }
  return results;
}

export function retainFailedMemberTargets(action, results) {
  const failedTargetIds = new Set(
    (Array.isArray(results) ? results : [])
      .filter(result => result?.status === "failed")
      .map(result => String(result.targetId)),
  );
  action.allowedTargets = (Array.isArray(action.allowedTargets) ? action.allowedTargets : [])
    .filter(target => failedTargetIds.has(String(target.id)));
  action.deniedTargets = [];
  return action;
}

export function shouldReopenChannelMenuAfterDialog(action, outcome) {
  return action === "deleteChannel" && (outcome === "cancel" || outcome === "failure");
}

function canManageGroups(_kind, options = []) {
  return options.some(option => option.allowed && !option.isDefault);
}

export function escapeBelongsToPageSizePicker(event) {
  if (event.key !== "Escape" && event.key !== "Esc") return false;
  return Boolean(event.target?.closest?.(".ts-select-small.multiselect--active"));
}

function snapshotObject(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : null;
}

const snapshotLimits = Object.freeze({
  bytes: 16 * 1024 * 1024,
  catalogs: 64,
  channels: 4_096,
  channelDepth: 64,
  groups: 2_048,
  permissions: 32_768,
  members: 16_384,
  icons: 64,
  iconBytes: 8 * 1024 * 1024,
  iconTotalBytes: 16 * 1024 * 1024,
});

function snapshotArray(value) {
  return Array.isArray(value) ? value : [];
}

function snapshotTextBytes(value) {
  return typeof TextEncoder === "function" ? new TextEncoder().encode(value).byteLength : value.length * 2;
}

function validSnapshotPermission(value) {
  const permission = snapshotObject(value);
  return Boolean(
    permission &&
    typeof permission.id === "string" &&
    permission.id.trim() &&
    Number.isFinite(Number(permission.value)),
  );
}

function validSnapshotGroup(value) {
  const group = snapshotObject(value);
  return Boolean(
    group &&
    typeof group.name === "string" &&
    snapshotArray(group.permissions).every(validSnapshotPermission) &&
    snapshotArray(group.members).every(member =>
      snapshotObject(member) &&
      typeof member.uid === "string" &&
      typeof member.nickname === "string",
    ),
  );
}

function countSnapshotChannels(channels, depth, state) {
  for (const value of snapshotArray(channels)) {
    const channel = snapshotObject(value);
    if (
      !channel ||
      typeof channel.name !== "string" ||
      !channel.name.trim() ||
      depth > snapshotLimits.channelDepth ||
      !snapshotArray(channel.permissions).every(validSnapshotPermission)
    ) {
      return false;
    }
    state.count += 1;
    state.permissions += snapshotArray(channel.permissions).length;
    if (state.count > snapshotLimits.channels || state.permissions > snapshotLimits.permissions) return false;
    if (!countSnapshotChannels(channel.channels, depth + 1, state)) return false;
  }
  return true;
}

function validateServerSnapshotDocument(documentValue) {
  if (
    documentValue.type !== "teamspeak.server.snapshot" ||
    typeof documentValue.schemaVersion !== "string" ||
    !documentValue.schemaVersion.trim() ||
    (documentValue.meta !== undefined && !snapshotObject(documentValue.meta)) ||
    (documentValue.vars !== undefined && !snapshotObject(documentValue.vars)) ||
    !Array.isArray(documentValue.catalog) ||
    documentValue.catalog.length < 1 ||
    documentValue.catalog.length > snapshotLimits.catalogs
  ) {
    return false;
  }
  let channels = 0;
  let groups = 0;
  let permissions = 0;
  let members = 0;
  let icons = 0;
  let iconTotalBytes = 0;
  for (const value of documentValue.catalog) {
    const catalog = snapshotObject(value);
    if (!catalog || typeof catalog.id !== "string" || !catalog.id.trim()) return false;
    if (catalog.server !== undefined && !snapshotObject(catalog.server)) return false;
    const channelState = { count: 0, permissions: 0 };
    if (!countSnapshotChannels(catalog.channels, 1, channelState)) return false;
    channels += channelState.count;
    permissions += channelState.permissions;
    const serverGroups = snapshotArray(catalog.serverGroups);
    const channelGroups = snapshotArray(catalog.channelGroups);
    groups += serverGroups.length + channelGroups.length;
    if (!serverGroups.every(validSnapshotGroup) || !channelGroups.every(validSnapshotGroup)) return false;
    for (const group of [...serverGroups, ...channelGroups]) {
      permissions += snapshotArray(group.permissions).length;
      members += snapshotArray(group.members).length;
    }
    for (const value of snapshotArray(catalog.icons)) {
      const icon = snapshotObject(value);
      if (!icon || typeof icon.id !== "string" || typeof icon.data !== "string" ||
          typeof icon.mimeType !== "string" || !/^image\//i.test(icon.mimeType)) {
        return false;
      }
      const bytes = Math.ceil(icon.data.length * 3 / 4);
      if (bytes > snapshotLimits.iconBytes) return false;
      icons += 1;
      iconTotalBytes += bytes;
    }
  }
  return channels <= snapshotLimits.channels &&
    groups <= snapshotLimits.groups &&
    permissions <= snapshotLimits.permissions &&
    members <= snapshotLimits.members &&
    icons <= snapshotLimits.icons &&
    iconTotalBytes <= snapshotLimits.iconTotalBytes;
}

export function normalizeServerSnapshotCapabilities(value) {
  const source = snapshotObject(value) || {};
  const capabilities = snapshotObject(source.capabilities) || source;
  const numericLimit = property => {
    const candidate = Number(capabilities[property]);
    return Number.isFinite(candidate) ? Math.trunc(candidate) : 0;
  };
  return {
    create: capabilities.create === true,
    deploy: capabilities.deploy === true,
    revert: capabilities.revert === true,
    maxIconBytes: numericLimit("maxIconBytes"),
    maxDocumentBytes: numericLimit("maxDocumentBytes"),
  };
}

function snapshotBase64Bytes(value) {
  if (typeof value !== "string") return 0;
  const encoded = value.replace(/^data:[^,]*,/i, "").replace(/\s+/g, "");
  if (!encoded) return 0;
  const padding = encoded.endsWith("==") ? 2 : encoded.endsWith("=") ? 1 : 0;
  return Math.max(0, Math.floor(encoded.length * 3 / 4) - padding);
}

export function serverSnapshotSelectedIconBytes(documentValue, selectionValue = {}) {
  const settings = snapshotObject(selectionValue) || {};
  const compiled = compileServerSnapshotDeployment(documentValue, {
    selection: snapshotObject(settings.selection) || settings,
    includeReferencedIcons: settings.includeReferencedIcons === true,
    assignServerGroupMembers: settings.assignServerGroupMembers,
  });
  return snapshotArray(compiled?.catalog)
    .flatMap(entry => snapshotArray(snapshotObject(entry)?.icons))
    .reduce((maximum, value) => {
      const icon = snapshotObject(value);
      return Math.max(maximum, snapshotBase64Bytes(icon?.data));
    }, 0);
}

export function parseServerSnapshotDocument(text) {
  if (typeof text !== "string" || !text.trim()) return { document: null, error: "invalid" };
  if (snapshotTextBytes(text) > snapshotLimits.bytes) return { document: null, error: "too-large" };
  try {
    const document = JSON.parse(text);
    return snapshotObject(document) && validateServerSnapshotDocument(document)
      ? { document, error: null }
      : { document: null, error: "invalid" };
  } catch {
    return { document: null, error: "invalid" };
  }
}

export function serverSnapshotFilename(description, fallback = "snapshot") {
  const value = String(description || fallback || "snapshot")
    .replace(/[\\/:*?"<>|]/g, "_")
    .replace(/[\x00-\x1f\x7f]/g, "")
    .trim();
  return `${value || "snapshot"}.json`;
}

export function inspectServerSnapshotOutcome(value) {
  const source = snapshotObject(value) || {};
  const resultCandidates = [
    source.result,
    source.createResult,
    source.applyResult,
    source.revertResult,
    source.loadResult,
  ].map(snapshotObject).filter(Boolean);
  const operation = resultCandidates[0] || null;
  const errors = [
    ...(Array.isArray(source.errors) ? source.errors : []),
    ...resultCandidates.flatMap(candidate =>
      Array.isArray(candidate.errors) ? candidate.errors : [],
    ),
  ];
  const warnings = [
    ...(Array.isArray(source.warnings) ? source.warnings : []),
    ...resultCandidates.flatMap(candidate =>
      Array.isArray(candidate.warnings) ? candidate.warnings : [],
    ),
  ];
  const reportedStatus = source.status || operation?.status;
  const explicitFailure =
    source.ok === false ||
    source.success === false ||
    Boolean(source.error) ||
    Boolean(operation?.error) ||
    operation?.success === false ||
    errors.length > 0;
  const explicitSuccess =
    source.ok === true ||
    source.success === true ||
    operation?.success === true;
  const rawError = source.error || operation?.error || source.message || errors[0];
  return {
    failed: explicitFailure,
    success: explicitSuccess && !explicitFailure,
    cancelled: source.cancelled === true || operation?.cancelled === true,
    error: typeof rawError === "string"
      ? rawError
      : typeof rawError?.message === "string"
        ? rawError.message
        : "",
    document: snapshotObject(source.document) ||
      resultCandidates.map(candidate => snapshotObject(candidate.document)).find(Boolean) ||
      null,
    applyResult: snapshotObject(source.applyResult) ||
      resultCandidates.map(candidate => snapshotObject(candidate.applyResult)).find(Boolean) ||
      null,
    errors,
    warnings,
    status: reportedStatus === "success-with-warnings" || warnings.length
      ? "success-with-warnings"
      : explicitFailure
        ? "error"
        : explicitSuccess
          ? "success"
          : "idle",
    operationId: typeof source.operationId === "string"
      ? source.operationId
      : resultCandidates.map(candidate => candidate.operationId)
        .find(operationId => typeof operationId === "string") || "",
    operation,
  };
}

export function serverSnapshotPreviewCatalogs(documentValue) {
  const source = snapshotObject(documentValue) || {};
  const catalogs = snapshotArray(source.catalog).filter(snapshotObject);
  return {
    serverLayout: catalogs.filter(entry =>
      Object.hasOwn(entry, "server") || Object.hasOwn(entry, "channels"),
    ),
    serverGroups: catalogs.filter(entry => Object.hasOwn(entry, "serverGroups")),
    channelGroups: catalogs.filter(entry => Object.hasOwn(entry, "channelGroups")),
    icons: catalogs.filter(entry => Object.hasOwn(entry, "icons")),
  };
}

export function normalizeServerSnapshotSelection(documentValue, selection = {}) {
  const catalogs = serverSnapshotPreviewCatalogs(documentValue);
  const requested = snapshotObject(selection) || {};
  const firstAvailable = (entries, property) => {
    if (!Object.hasOwn(requested, property)) return entries[0]?.id ?? null;
    const candidate = requested[property];
    return entries.some(entry => entry.id === candidate) ? candidate : null;
  };
  const requestedIconIds = snapshotArray(requested.iconCatalogIds)
    .filter(value => typeof value === "string" && catalogs.icons.some(entry => entry.id === value));
  return {
    serverCatalogId: firstAvailable(catalogs.serverLayout, "serverCatalogId"),
    serverGroupsCatalogId: firstAvailable(catalogs.serverGroups, "serverGroupsCatalogId"),
    channelGroupsCatalogId: firstAvailable(catalogs.channelGroups, "channelGroupsCatalogId"),
    iconCatalogIds: Object.hasOwn(requested, "iconCatalogIds")
      ? [...new Set(requestedIconIds)]
      : catalogs.icons[0]?.id
        ? [catalogs.icons[0].id]
        : [],
  };
}

export function serverSnapshotVariableValues(documentValue) {
  const vars = snapshotObject(snapshotObject(documentValue)?.vars);
  if (!vars) return {};
  return Object.fromEntries(
    Object.entries(vars).map(([name, value]) => [name, value == null ? "" : String(value)]),
  );
}

export function serverSnapshotCreateVariableValues(rows) {
  const values = {};
  for (const rawRow of snapshotArray(rows)) {
    const row = snapshotObject(rawRow);
    const name = typeof row?.name === "string" ? row.name.trim() : "";
    if (!name) continue;
    values[name] = row?.value == null ? "" : String(row.value);
  }
  return values;
}

function snapshotReferencedIconSources(documentValue, selection) {
  const source = snapshotObject(documentValue) || {};
  const catalogs = snapshotArray(source.catalog).filter(snapshotObject);
  const references = new Map();
  const addFromPermissions = (permissions, sourceCatalogId) => {
    for (const rawPermission of snapshotArray(permissions)) {
      const permission = snapshotObject(rawPermission);
      if (!permission || permission.id !== "i_icon_id" || permission.value == null) continue;
      const iconId = String(permission.value);
      if (iconId !== "0" && !references.has(iconId)) {
        references.set(iconId, sourceCatalogId);
      }
    }
  };
  const visitChannels = (channels, sourceCatalogId) => {
    for (const rawChannel of snapshotArray(channels)) {
      const channel = snapshotObject(rawChannel);
      if (!channel) continue;
      addFromPermissions(channel.permissions, sourceCatalogId);
      visitChannels(channel.channels, sourceCatalogId);
    }
  };

  const selectedServer = catalogs.find(entry => entry.id === selection.serverCatalogId);
  if (selectedServer) {
    const serverIcon = snapshotObject(selectedServer.server)?.iconId;
    if (serverIcon != null && String(serverIcon) !== "0") {
      references.set(String(serverIcon), selectedServer.id);
    }
    visitChannels(selectedServer.channels, selectedServer.id);
  }
  for (const [catalogId, property] of [
    [selection.serverGroupsCatalogId, "serverGroups"],
    [selection.channelGroupsCatalogId, "channelGroups"],
  ]) {
    const catalog = catalogs.find(entry => entry.id === catalogId);
    for (const rawGroup of snapshotArray(catalog?.[property])) {
      addFromPermissions(snapshotObject(rawGroup)?.permissions, catalog.id);
    }
  }
  return references;
}

export function compileServerSnapshotDeployment(documentValue, options = {}) {
  const source = snapshotObject(documentValue);
  if (!source) return null;
  const settings = snapshotObject(options) || {};
  const catalogs = serverSnapshotPreviewCatalogs(source);
  const selection = normalizeServerSnapshotSelection(source, settings.selection);
  const sourceCatalog = snapshotArray(source.catalog).filter(snapshotObject);
  const compiled = {
    id: "compiled",
    description: "Combined snapshot from selected catalog entries",
    server: {},
  };
  let hasSelection = false;

  const selectedServer = catalogs.serverLayout.find(entry =>
    entry.id === selection.serverCatalogId,
  );
  if (selectedServer) {
    hasSelection = true;
    compiled.server = snapshotObject(selectedServer.server) || {};
    if (Object.hasOwn(selectedServer, "channels")) compiled.channels = selectedServer.channels;
  }

  const selectedServerGroups = catalogs.serverGroups.find(entry =>
    entry.id === selection.serverGroupsCatalogId,
  );
  if (selectedServerGroups && Object.hasOwn(selectedServerGroups, "serverGroups")) {
    hasSelection = true;
    compiled.serverGroups = settings.assignServerGroupMembers === false
      ? snapshotArray(selectedServerGroups.serverGroups).map(rawGroup => {
        const { members: _members, ...group } = snapshotObject(rawGroup) || {};
        return group;
      })
      : selectedServerGroups.serverGroups;
  }

  const selectedChannelGroups = catalogs.channelGroups.find(entry =>
    entry.id === selection.channelGroupsCatalogId,
  );
  if (selectedChannelGroups && Object.hasOwn(selectedChannelGroups, "channelGroups")) {
    hasSelection = true;
    compiled.channelGroups = selectedChannelGroups.channelGroups;
  }

  const selectedIcons = new Map();
  for (const catalogId of selection.iconCatalogIds) {
    const catalog = catalogs.icons.find(entry => entry.id === catalogId);
    for (const icon of snapshotArray(catalog?.icons).filter(snapshotObject)) {
      selectedIcons.set(String(icon.id), icon);
    }
  }
  if (settings.includeReferencedIcons === true) {
    for (const [iconId, sourceCatalogId] of snapshotReferencedIconSources(source, selection)) {
      if (selectedIcons.has(iconId)) continue;
      const sourceEntry = sourceCatalog.find(entry => entry.id === sourceCatalogId);
      const icon = snapshotArray(sourceEntry?.icons)
        .filter(snapshotObject)
        .find(candidate => String(candidate.id) === iconId) ??
        sourceCatalog
          .flatMap(entry => snapshotArray(entry.icons))
          .filter(snapshotObject)
          .find(candidate => String(candidate.id) === iconId);
      if (icon) selectedIcons.set(iconId, icon);
    }
  }
  if (selectedIcons.size > 0) {
    hasSelection = true;
    compiled.icons = [...selectedIcons.values()];
  }
  if (!hasSelection) return null;
  return {
    ...source,
    catalog: [compiled],
  };
}

export function serverSnapshotApplyStats(applyResult) {
  const value = snapshotObject(applyResult);
  if (!value) return [];
  const count = entry => Array.isArray(entry)
    ? entry.length
    : Number.isFinite(Number(entry))
      ? Math.max(0, Math.trunc(Number(entry)))
      : 0;
  const stats = [
    ["channelIds", "snapshotChannelsCreated"],
    ["serverGroupIds", "snapshotServerGroupsCreated"],
    ["channelGroupIds", "snapshotChannelGroupsCreated"],
    ["iconIds", "snapshotIconsCreated"],
    ["serverGroupMembersAssigned", "snapshotMembersAssigned"],
    ["channelsSkipped", "snapshotChannelsSkipped", true],
    ["serverGroupsSkipped", "snapshotServerGroupsSkipped", true],
    ["channelGroupsSkipped", "snapshotChannelGroupsSkipped", true],
  ];
  return stats.flatMap(([property, labelKey, skipped = false]) => {
    const amount = count(value[property]);
    return amount > 0 ? [{ property, labelKey, count: amount, skipped }] : [];
  });
}

const nativeMenuIconMarkup = {
  contact_normal: `
    <path d="M17 17.75V16.25C17 15.4544 16.6839 14.6913 16.1213 14.1287C15.5587 13.5661 14.7956 13.25 14 13.25H8C7.20435 13.25 6.44129 13.5661 5.87868 14.1287C5.31607 14.6913 5 15.4544 5 16.25V17.75" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M11 10.25C12.6569 10.25 14 8.90685 14 7.25C14 5.59315 12.6569 4.25 11 4.25C9.34315 4.25 8 5.59315 8 7.25C8 8.90685 9.34315 10.25 11 10.25Z" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"/>
  `,
  mode_info: `
    <path d="M11.0004 18.5C15.296 18.5 18.7782 15.1421 18.7782 11C18.7782 6.85786 15.296 3.5 11.0004 3.5C6.70489 3.5 3.22266 6.85786 3.22266 11C3.22266 15.1421 6.70489 18.5 11.0004 18.5Z" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" class="tsv-icon-base-stroke" style="stroke:currentColor"/>
    <path d="M10.998 14V11" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="tsv-icon-base-stroke" style="stroke:currentColor"/>
    <path d="M10.998 8H11.0058" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="tsv-icon-base-stroke" style="stroke:currentColor"/>
  `,
  settings_addons: `
    <path d="M15.3333 4.5C14.7587 4.5 14.2076 4.72827 13.8013 5.1346C13.3949 5.54093 13.1667 6.09203 13.1667 6.66667V15.3333C13.1667 15.908 13.3949 16.4591 13.8013 16.8654C14.2076 17.2717 14.7587 17.5 15.3333 17.5C15.908 17.5 16.4591 17.2717 16.8654 16.8654C17.2717 16.4591 17.5 15.908 17.5 15.3333C17.5 14.7587 17.2717 14.2076 16.8654 13.8013C16.4591 13.3949 15.908 13.1667 15.3333 13.1667H6.66667C6.09203 13.1667 5.54093 13.3949 5.1346 13.8013C4.72827 14.2076 4.5 14.7587 4.5 15.3333C4.5 15.908 4.72827 16.4591 5.1346 16.8654C5.54093 17.2717 6.09203 17.5 6.66667 17.5C7.2413 17.5 7.7924 17.2717 8.19873 16.8654C8.60506 16.4591 8.83333 15.908 8.83333 15.3333V6.66667C8.83333 6.09203 8.60506 5.54093 8.19873 5.1346C7.7924 4.72827 7.2413 4.5 6.66667 4.5C6.09203 4.5 5.54093 4.72827 5.1346 5.1346C4.72827 5.54093 4.5 6.09203 4.5 6.66667C4.5 7.2413 4.72827 7.7924 5.1346 8.19873C5.54093 8.60506 6.09203 8.83333 6.66667 8.83333H15.3333C15.908 8.83333 16.4591 8.60506 16.8654 8.19873C17.2717 7.7924 17.5 7.2413 17.5 6.66667C17.5 6.09203 17.2717 5.54093 16.8654 5.1346C16.4591 4.72827 15.908 4.5 15.3333 4.5Z" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" class="tsv-icon-base-stroke" style="stroke:currentColor"/>
  `,
  mode_recording: `
    <rect x="0" y="0" width="22" height="22" style="fill:none"/>
    <g>
      <path d="M19,11.741L19,18C19,18.552 18.552,19 18,19L4,19C3.448,19 3,18.552 3,18L3,11.741C3.307,11.995 3.642,12.216 4,12.399L4,16C4,16.552 4.448,17 5,17L17,17C17.552,17 18,16.552 18,16L18,12.399C18.358,12.216 18.693,11.995 19,11.741Z" class="tsv-icon-base-fill"/>
      <path d="M10.397,5.25C11.639,7.401 10.901,10.155 8.75,11.397C6.599,12.639 3.845,11.901 2.603,9.75C1.361,7.599 2.099,4.845 4.25,3.603C6.401,2.361 9.155,3.099 10.397,5.25ZM5.406,9.174C5.151,9.008 4.93,8.781 4.768,8.5C4.606,8.219 4.519,7.914 4.503,7.61L3.005,7.693C3.034,8.225 3.185,8.758 3.469,9.25C3.753,9.742 4.139,10.139 4.585,10.43L5.406,9.174ZM8.497,7.61C8.462,8.227 8.143,8.816 7.594,9.174L8.415,10.43C9.375,9.803 9.934,8.772 9.994,7.693L8.497,7.61ZM5.597,5.715C6.182,5.419 6.851,5.437 7.403,5.716L8.08,4.377C7.115,3.89 5.943,3.858 4.92,4.377L5.597,5.715ZM7.366,7C7.09,6.522 6.478,6.358 6,6.634C5.522,6.91 5.358,7.522 5.634,8C5.91,8.478 6.522,8.642 7,8.366C7.478,8.09 7.642,7.478 7.366,7Z" class="tsv-icon-base-fill"/>
      <path d="M19.397,5.25C20.639,7.401 19.901,10.155 17.75,11.397C15.599,12.639 12.845,11.901 11.603,9.75C10.361,7.599 11.099,4.845 13.25,3.603C15.401,2.361 18.155,3.099 19.397,5.25ZM14.406,9.174C14.151,9.008 13.93,8.781 13.768,8.5C13.606,8.219 13.519,7.914 13.503,7.61L12.005,7.693C12.034,8.225 12.185,8.758 12.469,9.25C12.753,9.742 13.139,10.139 13.585,10.43L14.406,9.174ZM17.497,7.61C17.462,8.227 17.143,8.816 16.594,9.174L17.415,10.43C18.375,9.803 18.934,8.772 18.994,7.693L17.497,7.61ZM14.597,5.715C15.182,5.419 15.851,5.437 16.403,5.716L17.08,4.377C16.115,3.89 14.943,3.858 13.92,4.377L14.597,5.715ZM16.366,7C16.09,6.522 15.478,6.358 15,6.634C14.522,6.91 14.358,7.522 14.634,8C14.91,8.478 15.522,8.642 16,8.366C16.478,8.09 16.642,7.478 16.366,7Z" class="tsv-icon-base-fill"/>
      <path d="M8,15C8.276,15 8.5,14.776 8.5,14.5L8.5,13.5C8.5,13.224 8.276,13 8,13L6,13C5.724,13 5.5,13.224 5.5,13.5L5.5,14.5C5.5,14.776 5.724,15 6,15L8,15Z" class="tsv-icon-base-fill"/>
      <path d="M12,15C12.276,15 12.5,14.776 12.5,14.5L12.5,13.5C12.5,13.224 12.276,13 12,13L10,13C9.724,13 9.5,13.224 9.5,13.5L9.5,14.5C9.5,14.776 9.724,15 10,15L12,15Z" class="tsv-icon-base-fill"/>
      <path d="M16,15C16.276,15 16.5,14.776 16.5,14.5L16.5,13.5C16.5,13.224 16.276,13 16,13L14,13C13.724,13 13.5,13.224 13.5,13.5L13.5,14.5C13.5,14.776 13.724,15 14,15L16,15Z" class="tsv-icon-base-fill"/>
    </g>
  `,
  status_recording: `
    <rect x="4.5" y="4.5" width="13" height="13" rx="6.5" class="tsv-icon-base-contrast-fill"/>
    <rect x="4.5" y="4.5" width="13" height="13" rx="6.5" class="tsv-icon-error-stroke"/>
    <circle cx="11" cy="11" r="4" class="tsv-icon-error-fill"/>
  `,
  mode_events: `
    <rect x="0" y="0" width="22" height="22" style="fill:none"/>
    <g>
      <path d="M19,4C19,3.448 18.552,3 18,3L4,3C3.448,3 3,3.448 3,4L3,18C3,18.552 3.448,19 4,19L18,19C18.552,19 19,18.552 19,18L19,4ZM18,5C18,4.448 17.552,4 17,4L5,4C4.448,4 4,4.448 4,5L4,16C4,16.552 4.448,17 5,17L17,17C17.552,17 18,16.552 18,16L18,5Z" class="tsv-icon-base-fill" style="fill:currentColor"/>
      <path d="M8,15C8.276,15 8.5,14.776 8.5,14.5L8.5,13.5C8.5,13.224 8.276,13 8,13L6,13C5.724,13 5.5,13.224 5.5,13.5L5.5,14.5C5.5,14.776 5.724,15 6,15L8,15Z" class="tsv-icon-base-fill" style="fill:currentColor"/>
      <path d="M12,15C12.276,15 12.5,14.776 12.5,14.5L12.5,13.5C12.5,13.224 12.276,13 12,13L10,13C9.724,13 9.5,13.224 9.5,13.5L9.5,14.5C9.5,14.776 9.724,15 10,15L12,15Z" class="tsv-icon-base-fill" style="fill:currentColor"/>
      <path d="M16,15C16.276,15 16.5,14.776 16.5,14.5L16.5,13.5C16.5,13.224 16.276,13 16,13L14,13C13.724,13 13.5,13.224 13.5,13.5L13.5,14.5C13.5,14.776 13.724,15 14,15L16,15Z" class="tsv-icon-base-fill" style="fill:currentColor"/>
      <path d="M11,5C12.932,5 14.5,6.568 14.5,8.5C14.5,10.432 12.932,12 11,12C9.068,12 7.5,10.432 7.5,8.5C7.5,6.568 9.068,5 11,5ZM10.04,8.696C10.014,8.636 10,8.569 10,8.5L10,6.612C10,6.336 10.224,6.112 10.5,6.112C10.776,6.112 11,6.336 11,6.612L11,8.287L12.308,9.547C12.507,9.738 12.513,10.055 12.322,10.254C12.13,10.453 11.813,10.459 11.615,10.267L10.153,8.86C10.103,8.812 10.065,8.756 10.04,8.696Z" class="tsv-icon-base-fill" style="fill:currentColor"/>
    </g>
  `,
};

const nativeMenuIconViewBoxes = Object.freeze({
  client_detailed_normal: "0 0 51 33",
  client_detailed_placeholder: "0 0 33 33",
  server_link_disclosure: "0 0 64 32",
});

function menuIcon(name) {
  const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  icon.setAttribute("viewBox", nativeMenuIconViewBoxes[name] ?? "0 0 22 22");
  icon.setAttribute("name", name.replaceAll("_", "-"));
  icon.setAttribute("aria-hidden", "true");
  if (nativeMenuIconMarkup[name]) {
    icon.setAttribute("role", "presentation");
    icon.setAttribute("width", "22");
    icon.setAttribute("height", "22");
    icon.setAttribute("shape-rendering", "geometricPrecision");
    if (name === "mode_info" || name === "settings_addons" || name === "status_recording") {
      icon.setAttribute("style", "fill:none;");
    }
    else icon.setAttribute("style", "clip-rule:evenodd;fill-rule:evenodd;stroke-linejoin:round;stroke-miterlimit:2;");
    icon.innerHTML = nativeMenuIconMarkup[name];
    return icon;
  }
  if (name === "PrivilegeKey") {
    icon.setAttribute("fill", "none");
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", "M18.1471 3 16.4413 4.68199M16.4413 4.68199 19 7.20498 16.0148 10.1485 13.4561 7.62548M16.4413 4.68199 13.4561 7.62548M9.95069 11.082C10.3911 11.5104 10.7412 12.0206 10.9808 12.583C11.2204 13.1454 11.3448 13.749 11.3469 14.359C11.349 14.9691 11.2287 15.5735 10.9929 16.1375C10.7571 16.7014 10.4105 17.2139 9.97299 17.6452C9.53553 18.0766 9.01585 18.4184 8.44387 18.6509C7.8719 18.8834 7.25893 19.002 6.64026 19C6.02159 18.9979 5.40945 18.8752 4.83906 18.639C4.26868 18.4027 3.75134 18.0575 3.31681 17.6232C2.46231 16.7509 1.98949 15.5825 2.00018 14.3697C2.01087 13.1569 2.50421 11.9968 3.37395 11.1392C4.2437 10.2816 5.42025 9.7951 6.65021 9.78456C7.88016 9.77402 9.06511 10.2402 9.94984 11.0828L9.95069 11.082ZM9.95069 11.082 13.4561 7.62548");
    path.setAttribute("stroke", "currentColor");
    path.setAttribute("stroke-width", "1.75");
    path.setAttribute("stroke-linecap", "round");
    path.setAttribute("stroke-linejoin", "round");
    icon.append(path);
    return icon;
  }
  if (isClientStatusIcon(name)) {
    appendClientStatusIcon(icon, name);
    return icon;
  }
  const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
  use.setAttribute("href", "/ts-icons.svg#" + name);
  icon.append(use);
  return icon;
}

function clientMenuTitleMedia(client, fallbackSymbol = "client_placeholder") {
  const src = memberAvatarUrl(client);
  return src ? { src, fallbackSymbol } : { symbol: fallbackSymbol };
}

function menuTitleMediaNode(media, fallbackSymbol = "client_placeholder") {
  const symbol = media?.symbol || media?.fallbackSymbol || fallbackSymbol;
  const src = safeMediaUrl(media?.src, { allowDataImage: true });
  if (!src) return menuIcon(symbol);
  const image = document.createElement("img");
  image.alt = "";
  image.src = src;
  image.width = 22;
  image.height = 22;
  image.style.inlineSize = "22px";
  image.style.blockSize = "22px";
  image.style.flex = "none";
  image.style.objectFit = "cover";
  image.style.borderRadius = "50%";
  image.addEventListener("error", () => {
    image.replaceWith(menuIcon(symbol));
  }, { once: true });
  return image;
}

function clientDetailedMenuTitleStack(media) {
  const stack = document.createElement("div");
  stack.className =
    "tsv-icon tsv-icon-stack tsv-icon-primary workspace-menu-title-icon-stack";

  const itemStack = document.createElement("div");
  itemStack.className = "tsv-icon tsv-item-icon-stack";

  const background = menuIcon("client_detailed_normal");
  background.setAttribute("name", "client-detailed");
  background.setAttribute("viewBox", "0 0 51 33");
  background.setAttribute("width", "22");
  background.setAttribute("height", "14.235294117647058");
  background.classList.add("workspace-menu-title-client-background");

  const avatar = document.createElement("div");
  avatar.className = "tsv-magnify tsv-scale tsv-avatar workspace-menu-title-avatar";
  avatar.setAttribute("aria-hidden", "true");
  const src = safeMediaUrl(media?.src, { allowDataImage: true });
  if (src) {
    const image = document.createElement("img");
    image.alt = "";
    image.src = src;
    image.draggable = false;
    image.referrerPolicy = "no-referrer";
    image.addEventListener("error", () => {
      image.replaceWith(menuIcon("client_detailed_placeholder"));
    }, { once: true });
    avatar.append(image);
  } else {
    avatar.append(menuIcon("client_detailed_placeholder"));
  }

  itemStack.append(background, avatar);
  stack.append(itemStack);
  return stack;
}

function clientMenuTitleStack(media) {
  const stack = document.createElement("span");
  stack.className = "workspace-menu-title-media-stack";

  const background = menuIcon("client_detailed_normal");
  background.setAttribute("name", "client-detailed");
  background.setAttribute("viewBox", "0 0 51 33");
  background.setAttribute("width", "22");
  background.setAttribute("height", "14.235294117647058");
  background.classList.add("workspace-menu-title-client-background");

  const avatar = document.createElement("span");
  avatar.className = "workspace-menu-title-avatar";
  avatar.setAttribute("aria-hidden", "true");
  const src = safeMediaUrl(media?.src, { allowDataImage: true });
  if (src) {
    const image = document.createElement("img");
    image.alt = "";
    image.src = src;
    image.draggable = false;
    image.referrerPolicy = "no-referrer";
    image.addEventListener("error", () => {
      image.replaceWith(menuIcon("client_detailed_placeholder"));
    }, { once: true });
    avatar.append(image);
  } else {
    avatar.append(menuIcon("client_detailed_placeholder"));
  }

  stack.append(background, avatar);
  return stack;
}

function multiMemberTitleRow(title, titleMedia) {
  const row = document.createElement("li");
  row.className = [
    "tsv-item",
    "tsv-item-active-secondary",
    "tsv-is-visually-disabled",
    "tsv-selectable",
    "ts-context-menu-title",
    "ts-context-menu-input",
    "workspace-menu-title",
  ].join(" ");

  const container = document.createElement("div");
  container.className = "tsv-item-container tsv-action";

  const content = document.createElement("div");
  content.className = "tsv-item-content";

  const text = document.createElement("div");
  text.className = "tsv-item-text tsv-flex-grow";

  const truncatedText = document.createElement("div");
  truncatedText.className = "tsv-text-truncate";
  truncatedText.textContent = title;

  const accessory = document.createElement("div");
  accessory.className = "tsv-item-accessory";

  const highlight = document.createElement("div");
  highlight.className = "tsv-item-highlight";

  text.append(truncatedText);
  content.append(clientDetailedMenuTitleStack(titleMedia), text);
  container.append(content);
  row.append(container, accessory, highlight);
  return row;
}

const actionFields = {
  createTemporaryChannel: ["name", 40, "name", true],
  createPermanentChannel: ["name", 40, "name", true],
  renameChannel: ["name", 40, "name", true],
  editChannelTopic: ["topic", 255, "topic"],
  editChannelDescription: ["description", 8192, "description"],
  banMember: ["reason", 80],
};

export const BAN_DURATION_MODES = Object.freeze([
  Object.freeze({ seconds: 1, label: "seconds" }),
  Object.freeze({ seconds: 60, label: "minutes" }),
  Object.freeze({ seconds: 3600, label: "hours" }),
  Object.freeze({ seconds: 86400, label: "days" }),
  Object.freeze({ seconds: 604800, label: "weeks" }),
  Object.freeze({ seconds: 2592000, label: "months" }),
  Object.freeze({ seconds: 31536000, label: "years" }),
  Object.freeze({ seconds: 0, label: "permanent" }),
]);

export function resolveBanDuration(amount, unitSeconds) {
  const unit = Number(unitSeconds);
  if (!BAN_DURATION_MODES.some(mode => mode.seconds === unit)) return null;
  if (unit === 0) return 0;
  if (typeof amount !== "string" || amount.trim() === "") return null;
  const numericAmount = Number(amount);
  if (!Number.isFinite(numericAmount)) return null;
  const duration = numericAmount * unit;
  return Number.isSafeInteger(duration) ? duration : null;
}

export function enabledServerManagementKeys(entries, capabilities) {
  const enabled = [];
  for (const entry of entries ?? []) {
    if (capabilities?.[entry?.key] === true) enabled.push(entry.key);
  }
  return enabled;
}

export function createNativeMenuRow(
  documentRef,
  {
    key,
    label = "",
    icon,
    accessory,
    accessoryOnly = false,
    destructive = false,
    className = "",
    interactive = true,
    stay = false,
    action,
  },
  close = () => {},
) {
  const row = documentRef.createElement("li");
  row.className = [
    "tsv-item",
    "tsv-item-active-secondary",
    "tsv-selectable",
    accessoryOnly ? "tsv-item-accessory-only" : "",
    destructive ? "tsv-is-destructive" : "",
    className,
  ].filter(Boolean).join(" ");
  if (interactive) {
    row.setAttribute("role", "menuitem");
    row.tabIndex = -1;
  }
  if (key) row.dataset.action = key;

  const container = documentRef.createElement("div");
  container.className = "tsv-item-container tsv-action";
  const content = documentRef.createElement("div");
  content.className = "tsv-item-content";
  const iconContainer = documentRef.createElement("div");
  iconContainer.className = "icon-container";
  if (icon) {
    icon.classList.add("tsv-icon", "tsv-icon-primary");
    iconContainer.append(icon);
  }
  const text = documentRef.createElement("div");
  text.className = "tsv-item-text tsv-flex-grow";
  const truncated = documentRef.createElement("div");
  truncated.className = "tsv-text-truncate";
  truncated.textContent = label;
  text.append(truncated);
  content.append(iconContainer, text);
  container.append(content);

  const accessoryContainer = documentRef.createElement("div");
  accessoryContainer.className = "tsv-item-accessory";
  if (accessory) accessoryContainer.append(accessory);
  const highlight = documentRef.createElement("div");
  highlight.className = "tsv-item-highlight";
  row.append(container, accessoryContainer, highlight);

  if (action) {
    row.addEventListener("click", event => {
      if (!stay) close();
      action(event);
    });
  }
  return { element: row, container, content, accessory: accessoryContainer, highlight };
}

export function setupWorkspaceActions(api) {
  const dialog = document.createElement("dialog");
  dialog.className = "workspace-dialog";
  dialog.setAttribute("aria-labelledby", "workspace-dialog-title");
  dialog.innerHTML = '<form><header><h2 id="workspace-dialog-title"></h2></header>'
    + '<div class="workspace-dialog-body"></div><footer></footer></form>';
  const form = dialog.querySelector("form");
  const heading = dialog.querySelector("h2");
  const body = dialog.querySelector(".workspace-dialog-body");
  const footer = dialog.querySelector("footer");
  document.body.append(dialog);

  const passwordPanel = document.createElement("dialog");
  passwordPanel.className = "workspace-channel-password";
  passwordPanel.setAttribute("aria-labelledby", "workspace-channel-password-title");
  passwordPanel.innerHTML = '<form><button class="password-cancel" type="button">'
    + '<svg viewBox="0 0 22 22" aria-hidden="true"><use href="/ts-icons.svg#window_close"></use></svg><span></span></button>'
    + '<h2 id="workspace-channel-password-title"></h2><p class="password-hint"></p>'
    + '<div class="password-field"><input type="password" required autocomplete="off" maxlength="128" autofocus>'
    + '<button class="password-visibility" type="button"><svg viewBox="0 0 22 22" aria-hidden="true"><use href="/ts-icons.svg#visible"></use></svg></button></div>'
    + '<p class="password-error" role="status" hidden></p><button class="password-join" type="submit"></button></form>';
  const passwordForm = passwordPanel.querySelector("form");
  const passwordInput = passwordForm.querySelector("input");
  const passwordSubmit = passwordForm.querySelector(".password-join");
  const passwordCancel = passwordForm.querySelector(".password-cancel");
  const passwordVisibility = passwordForm.querySelector(".password-visibility");
  const passwordError = passwordForm.querySelector(".password-error");
  let passwordChannel = null;
  let passwordPending = false;
  let passwordPoint = null;
  let finishMovePassword;
  document.body.append(passwordPanel);

  const menu = document.createElement("div");
  menu.className = "workspace-action-menu";
  menu.setAttribute("role", "menu");
  menu.tabIndex = -1;
  menu.hidden = true;
  document.body.append(menu);

  const deletePopup = document.createElement("div");
  deletePopup.className = "ts-context-menu workspace-delete-confirmation-popup";
  deletePopup.hidden = true;

  const deleteConfirmation = document.createElement("div");
  deleteConfirmation.className = "tsv-user-input-dialog tsv-list tsv-list-compact tsv-no-padding workspace-delete-confirmation";
  deleteConfirmation.hidden = true;
  deleteConfirmation.setAttribute("aria-labelledby", "workspace-delete-confirmation-title");
  deleteConfirmation.setAttribute("aria-describedby", "workspace-delete-confirmation-subtitle");
  deleteConfirmation.innerHTML = '<ul><li class="tsv-item tsv-item-active-secondary">'
    + '<div class="tsv-item-container tsv-action tsv-action-primary" role="button" tabindex="0" data-action="cancelDeleteChannel">'
    + '<div class="tsv-item-content">'
    + '<svg viewBox="0 0 16 16" width="22" height="22" aria-hidden="true"><use href="/ts-icons.svg#item_close"></use></svg>'
    + '<div class="tsv-item-text tsv-flex-grow"><div class="tsv-text-truncate"></div></div>'
    + '</div></div><div class="tsv-item-accessory" aria-hidden="true"></div>'
    + '<div class="tsv-item-highlight" aria-hidden="true"></div></li></ul>'
    + '<div class="tsv-user-input-dialog-title" id="workspace-delete-confirmation-title"></div>'
    + '<div class="tsv-user-input-dialog-subtitle" id="workspace-delete-confirmation-subtitle"><pre></pre></div>'
    + '<div class="tsv-user-input-dialog-action"><div class="tsv-button tsv-button-filled-warning" role="button" tabindex="0" data-action="confirmDeleteChannel">'
    + '<div class="tsv-button-content tsv-flex tsv-flex-snd-center"></div></div></div>';
  const deleteCancel = deleteConfirmation.querySelector('[data-action="cancelDeleteChannel"]');
  const deleteCancelLabel = deleteCancel.querySelector(".tsv-text-truncate");
  const deletePrompt = deleteConfirmation.querySelector("pre");
  const deleteConfirm = deleteConfirmation.querySelector('[data-action="confirmDeleteChannel"]');
  const deleteConfirmLabel = deleteConfirm.querySelector(".tsv-button-content");
  deletePopup.append(deleteConfirmation);
  document.body.append(deletePopup);

  const memberInputPopup = document.createElement("div");
  memberInputPopup.className = [
    "ts-context-menu",
    "workspace-delete-confirmation-popup",
    "workspace-member-input-popup",
  ].join(" ");
  memberInputPopup.hidden = true;

  const memberInputDialog = document.createElement("div");
  memberInputDialog.className = [
    "tsv-user-input-dialog",
    "tsv-list",
    "tsv-list-compact",
    "tsv-no-padding",
    "workspace-delete-confirmation",
    "workspace-member-input",
  ].join(" ");
  memberInputDialog.hidden = true;
  memberInputDialog.setAttribute("aria-labelledby", "workspace-member-input-title");
  memberInputDialog.setAttribute("aria-describedby", "workspace-member-input-subtitle");
  memberInputDialog.innerHTML = '<ul><li class="tsv-item tsv-item-active-secondary">'
    + '<div class="tsv-item-container tsv-action tsv-action-primary" role="button" tabindex="0" data-action="cancelMemberInput">'
    + '<div class="tsv-item-content">'
    + '<svg viewBox="0 0 22 22" width="22" height="22" aria-hidden="true"><use href="/ts-icons.svg#navigation_back"></use></svg>'
    + '<div class="tsv-item-text tsv-flex-grow"><div class="tsv-text-truncate"></div></div>'
    + '</div></div><div class="tsv-item-accessory" aria-hidden="true"></div>'
    + '<div class="tsv-item-highlight" aria-hidden="true"></div></li></ul>'
    + '<div class="tsv-user-input-dialog-title" id="workspace-member-input-title"></div>'
    + '<div class="tsv-user-input-dialog-subtitle" id="workspace-member-input-subtitle"><pre></pre></div>'
    + '<form class="workspace-member-input-form">'
    + '<div class="tsv-user-input-dialog-option"><input class="workspace-member-input-field" autocomplete="off"></div>'
    + '<div class="tsv-user-input-dialog-error" role="alert" hidden></div>'
    + '<div class="tsv-user-input-dialog-action"><button class="tsv-button" type="submit" data-action="confirmMemberInput">'
    + '<span class="tsv-button-content tsv-flex tsv-flex-snd-center"></span></button></div></form>';
  const memberInputCancel = memberInputDialog.querySelector('[data-action="cancelMemberInput"]');
  const memberInputCancelLabel = memberInputCancel.querySelector(".tsv-text-truncate");
  const memberInputTitle = memberInputDialog.querySelector(".tsv-user-input-dialog-title");
  const memberInputSubtitle = memberInputDialog.querySelector(".tsv-user-input-dialog-subtitle pre");
  const memberInputForm = memberInputDialog.querySelector(".workspace-member-input-form");
  const memberInputField = memberInputForm.querySelector(".workspace-member-input-field");
  const memberInputError = memberInputForm.querySelector(".tsv-user-input-dialog-error");
  const memberInputConfirm = memberInputForm.querySelector('[data-action="confirmMemberInput"]');
  const memberInputConfirmLabel = memberInputConfirm.querySelector(".tsv-button-content");
  memberInputPopup.append(memberInputDialog);
  document.body.append(memberInputPopup);

  const whisperTypePopup = document.createElement("div");
  whisperTypePopup.className = "ts-context-menu workspace-delete-confirmation-popup workspace-whisper-type-confirmation-popup";
  whisperTypePopup.hidden = true;

  const whisperTypeConfirmation = document.createElement("div");
  whisperTypeConfirmation.className = "tsv-user-input-dialog tsv-list tsv-list-compact tsv-no-padding workspace-delete-confirmation workspace-whisper-type-confirmation";
  whisperTypeConfirmation.hidden = true;
  whisperTypeConfirmation.setAttribute("aria-labelledby", "workspace-whisper-type-confirmation-title");
  whisperTypeConfirmation.setAttribute("aria-describedby", "workspace-whisper-type-confirmation-subtitle");
  whisperTypeConfirmation.innerHTML = '<ul><li class="tsv-item tsv-item-active-secondary">'
    + '<div class="tsv-item-container tsv-action tsv-action-primary" role="button" tabindex="0" data-action="cancelWhisperType">'
    + '<div class="tsv-item-content">'
    + '<svg viewBox="0 0 16 16" width="22" height="22" aria-hidden="true"><use href="/ts-icons.svg#item_close"></use></svg>'
    + '<div class="tsv-item-text tsv-flex-grow"><div class="tsv-text-truncate"></div></div>'
    + '</div></div><div class="tsv-item-accessory" aria-hidden="true"></div>'
    + '<div class="tsv-item-highlight" aria-hidden="true"></div></li></ul>'
    + '<div class="tsv-user-input-dialog-title" id="workspace-whisper-type-confirmation-title"></div>'
    + '<div class="tsv-user-input-dialog-subtitle" id="workspace-whisper-type-confirmation-subtitle"><pre></pre></div>'
    + '<div class="tsv-user-input-dialog-action"><div class="tsv-button tsv-button-filled-warning" role="button" tabindex="0" data-action="confirmWhisperType">'
    + '<div class="tsv-button-content tsv-flex tsv-flex-snd-center"></div></div></div>';
  const whisperTypeCancel = whisperTypeConfirmation.querySelector('[data-action="cancelWhisperType"]');
  const whisperTypeCancelLabel = whisperTypeCancel.querySelector(".tsv-text-truncate");
  const whisperTypePrompt = whisperTypeConfirmation.querySelector("pre");
  const whisperTypeConfirm = whisperTypeConfirmation.querySelector('[data-action="confirmWhisperType"]');
  const whisperTypeConfirmLabel = whisperTypeConfirm.querySelector(".tsv-button-content");
  whisperTypePopup.append(whisperTypeConfirmation);
  document.body.append(whisperTypePopup);

  // Original client.action.group.remove.warning dialog (TSWarningDialog).
  const groupRemovePopup = document.createElement("div");
  groupRemovePopup.className = "ts-context-menu workspace-delete-confirmation-popup workspace-group-remove-popup";
  groupRemovePopup.hidden = true;

  const groupRemoveConfirmation = document.createElement("div");
  groupRemoveConfirmation.className = "tsv-user-input-dialog tsv-list tsv-list-compact tsv-no-padding workspace-delete-confirmation workspace-group-remove-confirmation";
  groupRemoveConfirmation.hidden = true;
  groupRemoveConfirmation.setAttribute("aria-labelledby", "workspace-group-remove-title");
  groupRemoveConfirmation.setAttribute("aria-describedby", "workspace-group-remove-subtitle");
  groupRemoveConfirmation.innerHTML = '<ul><li class="tsv-item tsv-item-active-secondary">'
    + '<div class="tsv-item-container tsv-action tsv-action-primary" role="button" tabindex="0" data-action="cancelMemberGroupRemove">'
    + '<div class="tsv-item-content">'
    + '<svg viewBox="0 0 16 16" width="22" height="22" aria-hidden="true"><use href="/ts-icons.svg#item_close"></use></svg>'
    + '<div class="tsv-item-text tsv-flex-grow"><div class="tsv-text-truncate"></div></div>'
    + '</div></div><div class="tsv-item-accessory" aria-hidden="true"></div>'
    + '<div class="tsv-item-highlight" aria-hidden="true"></div></li></ul>'
    + '<div class="tsv-user-input-dialog-title" id="workspace-group-remove-title"></div>'
    + '<div class="tsv-user-input-dialog-subtitle" id="workspace-group-remove-subtitle"><pre></pre></div>'
    + '<div class="tsv-user-input-dialog-action"><div class="tsv-button tsv-button-filled-warning" role="button" tabindex="0" data-action="confirmMemberGroupRemove">'
    + '<div class="tsv-button-content tsv-flex tsv-flex-snd-center"></div></div></div>';
  const groupRemoveCancel = groupRemoveConfirmation.querySelector('[data-action="cancelMemberGroupRemove"]');
  const groupRemoveCancelLabel = groupRemoveCancel.querySelector(".tsv-text-truncate");
  const groupRemoveTitle = groupRemoveConfirmation.querySelector(".tsv-user-input-dialog-title");
  const groupRemovePrompt = groupRemoveConfirmation.querySelector("pre");
  const groupRemoveConfirm = groupRemoveConfirmation.querySelector('[data-action="confirmMemberGroupRemove"]');
  const groupRemoveConfirmLabel = groupRemoveConfirm.querySelector(".tsv-button-content");
  groupRemovePopup.append(groupRemoveConfirmation);
  document.body.append(groupRemovePopup);

  const copy = key => {
    const language = api.language() === "zh_Hans" ? "zh" : api.language();
    return (labels[language] || labels.en)[key]
      ?? (managementLabels[language] || managementLabels.en)[key];
  };
  const privilegeKeyDialog = document.getElementById("privilege-key-dialog");
  const privilegeKeyTitle = document.getElementById("privilege-key-title");
  const privilegeKeyInfo = document.getElementById("privilege-key-info");
  const privilegeKeyForm = document.getElementById("privilege-key-form");
  const privilegeKeyInput = document.getElementById("privilege-key-input");
  const privilegeKeyError = document.getElementById("privilege-key-error");
  const privilegeKeyCancel = document.getElementById("privilege-key-cancel");
  const privilegeKeyApply = document.getElementById("privilege-key-apply");
  let privilegeKeyMode = "use";
  let privilegeKeyPending = false;
  let privilegeKeyRequest = 0;
  let privilegeKeyReturnFocus = null;
  let privilegeKeyOnDismiss = null;
  let privilegeKeyOnSuccess = null;

  function normalizePrivilegeKeyInput(value) {
    const trimmed = String(value ?? "").trim();
    const key = trimmed.startsWith("token=") ? trimmed.slice("token=".length) : trimmed;
    return key.length > 0 && key.length <= 40 && !/[\u0000-\u001f\u007f]/.test(key) ? key : null;
  }

  function privilegeKeyFailureMessage(failure, code) {
    if (failure === "invalid") return copy("privilegeKeyInvalid");
    if (failure === "defaultGroup") return copy("privilegeKeyDefaultGroup");
    if (failure === "timeout") return copy("privilegeKeyTimeout");
    if (failure === "disconnected") return copy("privilegeKeyDisconnected");
    if (failure === "serverError" && Number.isSafeInteger(code)) {
      return copy("privilegeKeyServerError").replace("{code}", String(code));
    }
    return copy("privilegeKeyUnavailable");
  }

  function setPrivilegeKeyError(failure, code) {
    if (!privilegeKeyError || !privilegeKeyInput) return;
    privilegeKeyError.textContent = failure ? privilegeKeyFailureMessage(failure, code) : "";
    privilegeKeyError.hidden = !failure;
    privilegeKeyInput.toggleAttribute("aria-invalid", Boolean(failure));
  }

  function syncPrivilegeKeyDialog() {
    if (!privilegeKeyInput || !privilegeKeyApply || !privilegeKeyCancel) return;
    privilegeKeyInput.readOnly = privilegeKeyPending;
    privilegeKeyApply.disabled = privilegeKeyPending || privilegeKeyInput.value.trim().length === 0;
    privilegeKeyCancel.disabled = privilegeKeyPending;
  }

  function refreshPrivilegeKeyDialogCopy() {
    if (!privilegeKeyTitle || !privilegeKeyInfo || !privilegeKeyInput ||
        !privilegeKeyCancel || !privilegeKeyApply) return;
    privilegeKeyTitle.textContent = copy(
      privilegeKeyMode === "firstJoin" ? "firstJoinPrivilegeKeyTitle" : "usePrivilegeKeyTitle",
    );
    privilegeKeyInfo.textContent = copy(
      privilegeKeyMode === "firstJoin" ? "firstJoinPrivilegeKeyInfo" : "usePrivilegeKeyInfo",
    );
    privilegeKeyInput.placeholder = copy("privilegeKeyPlaceholder");
    privilegeKeyCancel.querySelector(".tsv-button-content").textContent = copy("cancel");
    privilegeKeyApply.querySelector(".tsv-button-content").textContent = copy("apply");
  }

  function closePrivilegeKeyDialog({ cancelled = false, restoreFocus = true } = {}) {
    if (!privilegeKeyDialog || privilegeKeyDialog.hidden) return;
    const onDismiss = cancelled ? privilegeKeyOnDismiss : null;
    const returnFocus = privilegeKeyReturnFocus;
    privilegeKeyRequest += 1;
    privilegeKeyPending = false;
    privilegeKeyDialog.hidden = true;
    privilegeKeyOnDismiss = null;
    privilegeKeyOnSuccess = null;
    privilegeKeyReturnFocus = null;
    if (privilegeKeyInput) privilegeKeyInput.value = "";
    setPrivilegeKeyError("");
    syncPrivilegeKeyDialog();
    if (restoreFocus && returnFocus && typeof returnFocus.focus === "function") {
      returnFocus.focus({ preventScroll: true });
    }
    if (typeof onDismiss === "function") onDismiss();
  }

  function openPrivilegeKeyDialog(modeValue = "use", options = {}) {
    if (!privilegeKeyDialog || !privilegeKeyInput) return false;
    if (privilegeKeyPending) return false;
    closeMenu();
    privilegeKeyMode = modeValue === "firstJoin" ? "firstJoin" : "use";
    privilegeKeyReturnFocus = options.returnFocus ??
      (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    privilegeKeyOnDismiss = typeof options.onDismiss === "function" ? options.onDismiss : null;
    privilegeKeyOnSuccess = typeof options.onSuccess === "function" ? options.onSuccess : null;
    privilegeKeyInput.value = "";
    setPrivilegeKeyError("");
    refreshPrivilegeKeyDialogCopy();
    syncPrivilegeKeyDialog();
    privilegeKeyDialog.hidden = false;
    requestAnimationFrame(() => {
      if (!privilegeKeyDialog.hidden) privilegeKeyInput.focus({ preventScroll: true });
    });
    return true;
  }

  async function submitPrivilegeKey(event) {
    event.preventDefault();
    if (privilegeKeyPending || !privilegeKeyDialog || privilegeKeyDialog.hidden ||
        !privilegeKeyInput || typeof api.usePrivilegeKey !== "function") return;
    let key = normalizePrivilegeKeyInput(privilegeKeyInput.value);
    privilegeKeyInput.value = "";
    if (!key) {
      setPrivilegeKeyError("invalid");
      syncPrivilegeKeyDialog();
      privilegeKeyInput.focus({ preventScroll: true });
      return;
    }

    privilegeKeyPending = true;
    setPrivilegeKeyError("");
    syncPrivilegeKeyDialog();
    const request = ++privilegeKeyRequest;
    let result;
    try {
      result = await api.usePrivilegeKey(key);
    } catch {
      result = { success: false, error: "unavailable" };
    } finally {
      key = "";
    }
    if (request !== privilegeKeyRequest || privilegeKeyDialog.hidden) return;
    privilegeKeyPending = false;
    if (result?.success === true) {
      if (result.outcome === "duplicate") {
        closePrivilegeKeyDialog({ restoreFocus: false });
        return;
      }
      const onSuccess = privilegeKeyOnSuccess;
      closePrivilegeKeyDialog({ restoreFocus: false });
      api.notify?.(copy("privilegeKeyApplied"), "privilege-key-applied", { level: "announcement" });
      if (typeof onSuccess === "function") onSuccess();
      return;
    }
    setPrivilegeKeyError(
      result?.failure || result?.error || "unavailable",
      result?.code,
    );
    syncPrivilegeKeyDialog();
    privilegeKeyInput.focus({ preventScroll: true });
  }

  privilegeKeyForm?.addEventListener("submit", submitPrivilegeKey);
  privilegeKeyInput?.addEventListener("input", () => {
    setPrivilegeKeyError("");
    syncPrivilegeKeyDialog();
  });
  privilegeKeyCancel?.addEventListener("click", () => {
    closePrivilegeKeyDialog({ cancelled: true });
  });
  privilegeKeyDialog?.addEventListener("keydown", event => {
    if (event.key !== "Escape" || privilegeKeyPending) return;
    event.preventDefault();
    closePrivilegeKeyDialog({ cancelled: true });
  });
  let trigger = null;
  let submit = null;
  let dialogPending = false;
  let mode = null;
  let menuVersion = 0;
  let multiSelectionRequest = 0;
  let memberMenuRequest = 0;
  let channelMenuRequest = 0;
  let menuPoint;
  let deleteConfirmationPoint;
  let deleteConfirmationOnClose;
  let deleteConfirmationPending = false;
  let memberInputPoint;
  let memberInputState;
  let whisperTypeConfirmationPoint;
  let whisperTypeConfirmationTarget = null;
  let whisperTypeConfirmationList = null;
  let groupRemovePoint;
  let groupRemovePending = false;
  let groupRemoveResolve = null;
  let activeMenu = null;
  let activeMenuCancel = null;
  let menuIconPreviews;
  let connectionTimer;
  let disposeConnectionSampler;

  function banDurationControls() {
    const group = document.createElement("div");
    group.className = "workspace-ban-duration";
    const amountLabel = document.createElement("label");
    amountLabel.textContent = copy("durationAmount");
    const amount = document.createElement("input");
    amount.type = "text";
    amount.inputMode = "numeric";
    amount.autocomplete = "off";
    amount.maxLength = 10;
    amountLabel.append(amount);
    const unitLabel = document.createElement("label");
    unitLabel.textContent = copy("duration");
    const unit = document.createElement("select");
    for (const mode of BAN_DURATION_MODES) {
      unit.add(new Option(copy(mode.label), String(mode.seconds)));
    }
    unit.value = "60";
    unitLabel.append(unit);
    group.append(amountLabel, unitLabel);

    let primary = null;
    const duration = () => resolveBanDuration(amount.value, unit.value);
    const sync = () => {
      const permanent = unit.value === "0";
      amount.disabled = permanent;
      if (permanent) amount.value = "";
      if (primary) primary.disabled = duration() === null;
    };
    amount.addEventListener("input", sync);
    unit.addEventListener("change", sync);

    return {
      element: group,
      duration,
      bindPrimary(button) {
        primary = button;
        sync();
      },
    };
  }

  function stopConnectionSampler() {
    clearTimeout(connectionTimer);
    connectionTimer = undefined;
    disposeConnectionSampler?.();
    disposeConnectionSampler = undefined;
  }

  function button(key, action) {
    const node = document.createElement("button");
    node.type = "button";
    node.textContent = copy(key);
    if (action) node.addEventListener("click", action);
    return node;
  }

  function nativeMenuRow(options) {
    return createNativeMenuRow(document, options, () => closeMenu(true));
  }

  function closeMenu() {
    activeMenu?.cancelVolumeDrag?.();
    multiSelectionRequest++;
    memberMenuRequest++;
    channelMenuRequest++;
    menuVersion++;
    if (menu.hidden) {
      trigger = null;
      activeMenu = null;
      return;
    }
    const cancel = activeMenuCancel;
    activeMenuCancel = null;
    stopConnectionSampler();
    menuIconPreviews?.dispose();
    menuIconPreviews = undefined;
    menu.hidden = true;
    trigger = null;
    activeMenu = null;
    cancel?.();
  }

  function menuButton(key, action, stay = false) {
    const node = button(key, event => {
      if (!stay) closeMenu(true);
      action(event);
    });
    node.dataset.action = key;
    node.setAttribute("role", "menuitem");
    if (menuIcons[key]) node.prepend(menuIcon(menuIcons[key]));
    if (submenuActions.has(key)) {
      const arrow = menuIcon("navigation_forward");
      arrow.classList.add("workspace-menu-accessory");
      node.append(arrow);
    }
    if (destructiveActions.has(key)) node.classList.add("is-destructive");
    return node;
  }

  function menuAction(entry) {
    if (Array.isArray(entry)) return menuButton(entry[0], entry[1], entry[2]);
    const {
      kind,
      label,
      icon,
      destructive,
      action,
      stay = false,
      role = "menuitem",
      checked,
      className,
      badgeCount,
      recordingStatus,
    } = entry;
    const node = document.createElement("button");
    node.type = "button";
    node.textContent = label;
    node.addEventListener("click", event => {
      if (!stay) closeMenu(true);
      action(event);
    });
    node.dataset.action = kind;
    node.setAttribute("role", role);
    if (checked !== undefined) node.setAttribute("aria-checked", String(checked));
    if (icon) node.prepend(menuIcon(icon));
    if (submenuActions.has(kind)) {
      const arrow = menuIcon("navigation_forward");
      arrow.classList.add("workspace-menu-accessory");
      node.append(arrow);
    }
    if (badgeCount !== undefined) {
      const badge = document.createElement("span");
      badge.className = "workspace-menu-badge";
      badge.textContent = String(badgeCount);
      badge.setAttribute("aria-hidden", "true");
      node.append(badge);
    }
    if (recordingStatus?.isRecording === true) {
      const accessory = document.createElement("span");
      accessory.className = "workspace-menu-accessory workspace-menu-recording-status";
      if (recordingStatus.isPaused === true) {
        accessory.classList.add("no-pulse", "tsv-icon-recording-paused");
      }
      const icon = menuIcon("status_recording");
      icon.classList.add("tsv-icon-status-recording");
      const label = document.createElement("span");
      label.textContent = copy("recordingActive");
      accessory.append(icon, label);
      node.append(accessory);
    }
    if (destructive) node.classList.add("is-destructive");
    if (className) node.classList.add(className);
    return node;
  }

  function groupChoiceIcon(option) {
    const holder = document.createElement("span");
    holder.className = "workspace-menu-group-icon";
    holder.setAttribute("aria-hidden", "true");
    const iconId = Number(option.iconId);
    if (validIconId(iconId) && typeof api.prepareServerIcon === "function") {
      menuIconPreviews ??= createServerIconPreviews(api.prepareServerIcon);
      void showServerIcon(holder, menuIconPreviews.get, iconId);
    }
    return holder;
  }

  function positionMenu() {
    if (!menuPoint) return;
    menu.style.left = Math.max(10, Math.min(menuPoint.x, innerWidth - menu.offsetWidth - 10)) + "px";
    menu.style.top = Math.max(10, Math.min(menuPoint.y, innerHeight - menu.offsetHeight - 10)) + "px";
  }

  function positionDeleteConfirmation() {
    if (deletePopup.hidden || !deleteConfirmationPoint) return;
    deletePopup.style.left = Math.max(10, Math.min(
      deleteConfirmationPoint.x,
      innerWidth - deletePopup.offsetWidth - 10,
    )) + "px";
    deletePopup.style.top = Math.max(10, Math.min(
      deleteConfirmationPoint.y,
      innerHeight - deletePopup.offsetHeight - 10,
    )) + "px";
  }

  function positionMemberInputPopup() {
    if (memberInputPopup.hidden || !memberInputPoint) return;
    memberInputPopup.style.left = Math.max(10, Math.min(
      memberInputPoint.x,
      innerWidth - memberInputPopup.offsetWidth - 10,
    )) + "px";
    memberInputPopup.style.top = Math.max(10, Math.min(
      memberInputPoint.y,
      innerHeight - memberInputPopup.offsetHeight - 10,
    )) + "px";
  }

  function positionWhisperTypeConfirmation() {
    if (whisperTypePopup.hidden || !whisperTypeConfirmationPoint) return;
    whisperTypePopup.style.left = Math.max(10, Math.min(
      whisperTypeConfirmationPoint.x,
      innerWidth - whisperTypePopup.offsetWidth - 10,
    )) + "px";
    whisperTypePopup.style.top = Math.max(10, Math.min(
      whisperTypeConfirmationPoint.y,
      innerHeight - whisperTypePopup.offsetHeight - 10,
    )) + "px";
  }

  function section(label, options) {
    if (!options.length) return null;
    const group = document.createElement("div");
    group.className = "workspace-menu-section";
    if (!label) group.classList.add("workspace-menu-section-titleless");
    group.setAttribute("role", "group");
    if (label) {
      const title = document.createElement("div");
      title.className = "workspace-menu-section-title";
      title.textContent = copy(label);
      group.setAttribute("aria-label", title.textContent);
      if (submenuActions.has(label)) {
        title.append(menuIcon("navigation_forward"));
        title.lastElementChild.classList.add("workspace-menu-accessory");
        group.classList.add("workspace-menu-section-expandable");
      }
      group.append(title);
    }
    group.append(...options.map(menuAction));
    return group;
  }

  function displayMenu() {
    activeMenu.cancelVolumeDrag?.();
    delete activeMenu.cancelVolumeDrag;
    stopConnectionSampler();
    activeMenu.subview = false;
    delete menu.dataset.view;
    menu.dataset.kind = activeMenu.kind || "";
    const focused = menu.contains(document.activeElement) ? document.activeElement.dataset.action : null;
    const { title, kind, actions, sections, status, titleMedia } = activeMenu;
    const multiMember = kind === "member" &&
      sections.some(([label]) => label === "multi");
    if (multiMember) menu.dataset.menuPreset = "multi-member";
    else delete menu.dataset.menuPreset;
    let titleRow;
    if (title) {
      if (multiMember) {
        titleRow = multiMemberTitleRow(title, titleMedia);
      } else {
        titleRow = document.createElement("div");
        titleRow.className = "workspace-menu-title";
        const name = document.createElement("span");
        name.textContent = title;
        const glyph = { channel: "channel", member: "client_placeholder", server: "server" }[kind];
        titleRow.append(
          kind === "member"
            ? clientMenuTitleStack(titleMedia)
            : menuTitleMediaNode(titleMedia, glyph),
          name,
        );
      }
    }
    const parts = [
      ...(title ? [titleRow] : []),
      section(null, actions),
      ...sections.map(([label, rows]) => section(label, rows)),
    ].filter(Boolean);
    if (status?.message) {
      const statusBlock = document.createElement("div");
      statusBlock.className = "workspace-menu-section workspace-menu-section-titleless workspace-menu-status";
      const message = document.createElement("p");
      message.setAttribute("role", "alert");
      message.textContent = status.message;
      statusBlock.append(message);
      if (typeof status.retry === "function") {
        statusBlock.append(menuButton("retryPermissions", status.retry, true));
      }
      parts.push(statusBlock);
    }
    if ((kind === "channel" && !menu.dataset.view) || multiMember) {
      const surface = document.createElement("div");
      surface.className = "workspace-menu-surface";
      surface.setAttribute("role", "presentation");
      surface.append(...parts);
      menu.replaceChildren(surface);
    } else {
      menu.replaceChildren(...parts);
    }
    positionMenu();
    if (focused) menu.querySelector("[data-action=" + focused + "]")?.focus({ preventScroll: true });
  }

  function openMenu(
    event,
    title,
    kind,
    actions,
    sections = [],
    allowEmpty = false,
    status = null,
    titleMedia = null,
  ) {
    if (!actions.length && !sections.length && !allowEmpty) return;
    event.preventDefault();
    event.stopPropagation();
    closeMenu();
    hideMemberInputPopup();
    const frozenAnchor = event.attachment;
    trigger = frozenAnchor?.attachment ?? event.currentTarget;
    activeMenu = { title, kind, actions, sections, status, titleMedia };
    menu.setAttribute("aria-label", title || kind || "Menu");
    menu.hidden = false;
    menuPoint = frozenAnchor &&
      Number.isFinite(frozenAnchor.x) &&
      Number.isFinite(frozenAnchor.y)
      ? { x: frozenAnchor.x, y: frozenAnchor.y }
      : freezeMenuAttachment(event);
    displayMenu();
  }

  function hideDeleteConfirmation() {
    deleteConfirmationPending = false;
    deleteConfirmationOnClose = null;
    deleteConfirm.disabled = false;
    deleteConfirm.removeAttribute("aria-busy");
    deletePopup.hidden = true;
    deleteConfirmation.hidden = true;
  }

  function cancelDeleteConfirmation() {
    if (deleteConfirmation.hidden || deleteConfirmationPending) return;
    const onClose = deleteConfirmationOnClose;
    hideDeleteConfirmation();
    onClose?.({ outcome: "cancel", message: "" });
  }

  function positionGroupRemoveConfirmation() {
    if (groupRemovePopup.hidden || !groupRemovePoint) return;
    groupRemovePopup.style.left = Math.max(10, Math.min(
      groupRemovePoint.x,
      innerWidth - groupRemovePopup.offsetWidth - 10,
    )) + "px";
    groupRemovePopup.style.top = Math.max(10, Math.min(
      groupRemovePoint.y,
      innerHeight - groupRemovePopup.offsetHeight - 10,
    )) + "px";
  }

  function hideGroupRemoveConfirmation() {
    groupRemovePending = false;
    groupRemovePopup.hidden = true;
    groupRemoveConfirmation.hidden = true;
    groupRemoveConfirm.disabled = false;
    groupRemoveConfirm.removeAttribute("aria-busy");
  }

  function settleGroupRemove(result) {
    const resolve = groupRemoveResolve;
    groupRemoveResolve = null;
    hideGroupRemoveConfirmation();
    resolve?.(result);
  }

  function cancelGroupRemoveConfirmation() {
    if (groupRemoveConfirmation.hidden || groupRemovePending) return;
    settleGroupRemove({ cancelled: true });
  }

  function removeMemberGroup(event, client, permissions, group) {
    // Original remove_server_group / remove_channel_group: warning dialog, then
    // ServerGroupRemoveClient or SetChannelGroup with the default channel group.
    if (!client || !group) return Promise.resolve({ error: copy("unavailable") });
    const isChannel = group.kind === "channel";
    const target = { kind: "member", id: client.id, uid: client.uid };
    const value = isChannel
      ? group.defaultChannelGroupId
      : group.entry?.id ?? group.id;
    if (!value || !target.id) return Promise.resolve({ error: copy("unavailable") });
    const groupName = group.entry?.name || String(group.id);

    return new Promise(resolve => {
      groupRemoveResolve = resolve;
      groupRemovePending = false;
      groupRemovePoint = freezeMenuAttachment(event);
      groupRemoveCancelLabel.textContent = copy("cancel");
      groupRemoveTitle.textContent = copy("warning");
      groupRemovePrompt.textContent = copy("removeGroupWarning")
        .replaceAll("{client}", client.nickname || "")
        .replaceAll("{group}", groupName);
      groupRemoveConfirmLabel.textContent = copy("confirm");
      groupRemoveConfirm.disabled = false;
      groupRemoveConfirm.removeAttribute("aria-busy");
      groupRemovePopup.hidden = false;
      groupRemoveConfirmation.hidden = false;
      positionGroupRemoveConfirmation();
      groupRemoveCancel.focus({ preventScroll: true });

      groupRemoveConfirm.onclick = () => {
        if (groupRemovePending || groupRemoveConfirmation.hidden) return;
        groupRemovePending = true;
        groupRemoveConfirm.disabled = true;
        groupRemoveConfirm.setAttribute("aria-busy", "true");
        const action = isChannel ? "setChannelGroup" : "unassignServerGroup";
        void api.applyAction(target, action, value).then(result => {
          if (result?.error) {
            settleGroupRemove({ error: result.error, code: result.code });
            return;
          }
          settleGroupRemove({ ok: true, result });
        }, error => {
          settleGroupRemove({
            error: error instanceof Error ? error.message : String(error || ""),
            code: Number.isSafeInteger(error?.code) ? error.code : undefined,
          });
        });
      };
      groupRemoveCancel.onclick = cancelGroupRemoveConfirmation;
      groupRemoveCancel.onkeydown = keyEvent => {
        if (keyEvent.key !== "Enter" && keyEvent.key !== " ") return;
        keyEvent.preventDefault();
        cancelGroupRemoveConfirmation();
      };
      groupRemoveConfirm.onkeydown = keyEvent => {
        if (keyEvent.key !== "Enter" && keyEvent.key !== " ") return;
        keyEvent.preventDefault();
        groupRemoveConfirm.click();
      };
      groupRemoveConfirmation.onkeydown = keyEvent => {
        if (keyEvent.key !== "Escape" && keyEvent.key !== "Esc") return;
        keyEvent.preventDefault();
        keyEvent.stopPropagation();
        cancelGroupRemoveConfirmation();
      };
      groupRemoveConfirmation.setAttribute("tabindex", "-1");
      groupRemoveConfirmation.focus({ preventScroll: true });
    });
  }

  function hideMemberInputPopup() {
    memberInputPopup.hidden = true;
    memberInputDialog.hidden = true;
    memberInputState = null;
    memberInputField.value = "";
    memberInputField.readOnly = false;
    memberInputError.hidden = true;
    memberInputError.textContent = "";
    memberInputForm.removeAttribute("aria-busy");
  }

  function openMemberInputPopup({
    title, subtitle, actionTitle, placeholder, operation, point = menuPoint,
    password = false, warning = false, maxLength, waitForResult = false, onBack,
  }) {
    closeMenu();
    hideMemberInputPopup();
    memberInputPoint = point ? { ...point } : null;
    memberInputState = { operation, password, waitForResult, onBack, attempts: 0 };
    memberInputTitle.textContent = title;
    memberInputSubtitle.textContent = subtitle;
    memberInputCancelLabel.textContent = copy("cancel");
    memberInputConfirmLabel.textContent = actionTitle;
    memberInputField.type = password ? "password" : "text";
    memberInputField.placeholder = placeholder;
    memberInputField.setAttribute("aria-label", placeholder);
    memberInputField.maxLength = maxLength;
    memberInputField.required = password;
    memberInputConfirm.disabled = password;
    memberInputConfirm.className = warning ? "tsv-button tsv-button-filled-warning" : "tsv-button tsv-button-filled-primary";
    memberInputPopup.classList.toggle("is-warning", warning);
    memberInputPopup.hidden = false;
    memberInputDialog.hidden = false;
    positionMemberInputPopup();
    memberInputField.focus({ preventScroll: true });
  }

  function openMovePasswordPopup(options) {
    openMemberInputPopup({ ...options, password: true, maxLength: 128 });
  }

  function openMemberMessagePopup(kind, { client, count, operation, onBack }) {
    const kick = kind === "kick.channel" || kind === "kick.server";
    const text = key => api.translateKey("client.action." + key);
    const title = client
      ? text((kick ? "kick" : kind) + ".user").replace("{name}", () => client.nickname || String(client.id))
      : text(kind + ".multi").replace("{count}", String(count));
    openMemberInputPopup({
      title,
      subtitle: text(kind + ".information"),
      placeholder: text(kick ? "reason.placeholder" : "message.placeholder"),
      actionTitle: kind === "message" ? text("message.button").split("|")[0].trim() : text(kind + ".title"),
      maxLength: kick ? 80 : kind === "poke" ? 100 : 8192,
      warning: kick,
      waitForResult: kind === "poke" && Boolean(client),
      operation,
      onBack,
    });
  }

  memberInputField.addEventListener("input", () => {
    memberInputConfirm.disabled = memberInputField.required && memberInputField.value.length === 0;
  });
  memberInputForm.addEventListener("submit", async event => {
    event.preventDefault();
    const current = memberInputState;
    if (!current || memberInputConfirm.disabled) return;
    const value = memberInputField.value.slice(0, memberInputField.maxLength);
    if (!current.waitForResult) {
      hideMemberInputPopup();
      const result = await runFieldDialogOperation(() => current.operation(value), copy("unavailable"));
      if (!result.ok && !current.password) api.notifyError?.(result.message, "member-action");
      return;
    }
    memberInputConfirm.disabled = true;
    memberInputField.readOnly = true;
    memberInputForm.setAttribute("aria-busy", "true");
    const result = await runFieldDialogOperation(() => current.operation(value), copy("unavailable"));
    if (current !== memberInputState) return;
    if (result.ok) {
      hideMemberInputPopup();
      return;
    }
    current.attempts++;
    const prefix = current.attempts > 1 ? "(" + current.attempts + "x) " : "";
    memberInputError.textContent = prefix + "An error occurred: " + result.message;
    memberInputError.hidden = false;
    memberInputForm.removeAttribute("aria-busy");
    memberInputField.readOnly = false;
    memberInputConfirm.disabled = false;
    positionMemberInputPopup();
    memberInputField.focus({ preventScroll: true });
  });
  memberInputCancel.onclick = () => {
    const onBack = memberInputState?.onBack;
    hideMemberInputPopup();
    onBack?.();
  };
  memberInputCancel.onkeydown = event => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    memberInputCancel.click();
  };

  function hideWhisperTypeConfirmation() {
    whisperTypeConfirmationTarget = null;
    whisperTypeConfirmationList = null;
    whisperTypePopup.hidden = true;
    whisperTypeConfirmation.hidden = true;
  }

  function cancelWhisperTypeConfirmation() {
    if (whisperTypeConfirmation.hidden) return;
    hideWhisperTypeConfirmation();
  }

  function addWhisperTargets(list, targets) {
    if (!Array.isArray(targets)) {
      api.addWhisperTarget(list?.id ?? null, targets);
      return null;
    }
    if (!targets.length) return list ?? null;
    if (list?.id) {
      for (const target of targets) api.addWhisperTarget(list.id, target);
      return list;
    }
    const existingIds = new Set(api.whisperLists().map(option => option.id));
    api.addWhisperTarget(null, targets[0]);
    const created = api.whisperLists().find(option => !existingIds.has(option.id));
    if (created) {
      for (const target of targets.slice(1)) api.addWhisperTarget(created.id, target);
    }
    return created ?? null;
  }

  function openWhisperTypeConfirmation(target, list, point) {
    whisperTypeConfirmationPoint = point ? { ...point } : menuPoint ? { ...menuPoint } : null;
    whisperTypeConfirmationTarget = target;
    whisperTypeConfirmationList = list;
    whisperTypeCancelLabel.textContent = copy("cancel");
    whisperTypeConfirmation.querySelector(".tsv-user-input-dialog-title").textContent = copy("warning");
    whisperTypePrompt.textContent = copy("whisperTypeWarning");
    whisperTypeConfirmLabel.textContent = copy("confirm");
    whisperTypePopup.hidden = false;
    whisperTypeConfirmation.hidden = false;
    positionWhisperTypeConfirmation();
    whisperTypeCancel.focus({ preventScroll: true });

    whisperTypeConfirm.onclick = () => {
      if (whisperTypeConfirmation.hidden) return;
      const selectedTargets = whisperTypeConfirmationTarget;
      const selectedTarget = Array.isArray(selectedTargets) ? selectedTargets[0] : selectedTargets;
      const selectedList = whisperTypeConfirmationList;
      hideWhisperTypeConfirmation();
      if (selectedTarget && selectedList) api.addWhisperTarget(selectedList.id, selectedTarget);
      if (selectedList && Array.isArray(selectedTargets)) {
        for (const target of selectedTargets.slice(1)) api.addWhisperTarget(selectedList.id, target);
      }
    };
    whisperTypeCancel.onclick = cancelWhisperTypeConfirmation;
    whisperTypeCancel.onkeydown = event => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      cancelWhisperTypeConfirmation();
    };
    whisperTypeConfirm.onkeydown = event => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      whisperTypeConfirm.click();
    };
  }

  function openChannelDeleteConfirmation(target, item, onDeleteClose, point) {
    openDeleteConfirmation({
      prompt: copy("deletePrompt").replace("{name}", () => item.name || String(item.id)),
      point,
      onDeleteClose,
      operation: () => api.applyAction(target, "deleteChannel"),
    });
  }

  function openDeleteConfirmation({ prompt, onDeleteClose, point, operation, back = false }) {
    deleteConfirmationPending = false;
    deleteConfirmationPoint = point ? { ...point } : menuPoint ? { ...menuPoint } : null;
    deleteConfirmationOnClose = typeof onDeleteClose === "function" ? onDeleteClose : null;
    deleteCancelLabel.textContent = copy("cancel");
    deleteConfirmation.querySelector(".tsv-user-input-dialog-title").textContent = copy("warning");
    deletePrompt.textContent = prompt;
    const icon = deleteCancel.querySelector("svg");
    icon.setAttribute("viewBox", back ? "0 0 22 22" : "0 0 16 16");
    icon.querySelector("use").setAttribute("href", "/ts-icons.svg#" + (back ? "navigation_back" : "item_close"));
    deleteConfirmLabel.textContent = copy("confirm");
    deleteConfirm.disabled = false;
    deletePopup.hidden = false;
    deleteConfirmation.hidden = false;
    positionDeleteConfirmation();
    deleteCancel.focus({ preventScroll: true });

    const confirm = () => {
      if (deleteConfirmationPending || deleteConfirmation.hidden) return;
      deleteConfirmationPending = true;
      deleteConfirm.disabled = true;
      deleteConfirm.setAttribute("aria-busy", "true");
      const onClose = deleteConfirmationOnClose;
      const requestVersion = menuVersion;
      const isCurrent = () => deleteConfirm.onclick === confirm && requestVersion === menuVersion;
      deletePopup.hidden = true;
      deleteConfirmation.hidden = true;
      const fail = (message, code) => {
        if (onClose) {
          void Promise.resolve()
            .then(() => api.refreshWorkspace?.())
            .catch(() => {})
            .then(() => {
              if (!isCurrent()) return;
              hideDeleteConfirmation();
              onClose({ outcome: "failure", message: message || copy("deleteChannelFailed"), code });
            });
        }
      };
      void Promise.resolve().then(operation).then(result => {
        if (!result?.error) {
          if (isCurrent()) hideDeleteConfirmation();
          return;
        }
        fail(result.error, result.code);
      }, error => {
        fail(
          error instanceof Error ? error.message : String(error || ""),
          Number.isSafeInteger(error?.code) ? error.code : undefined,
        );
      });
    };
    deleteConfirm.onclick = confirm;
    deleteCancel.onclick = cancelDeleteConfirmation;
    deleteCancel.onkeydown = event => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      cancelDeleteConfirmation();
    };
    deleteConfirm.onkeydown = event => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      deleteConfirm.click();
    };
  }

  function disableMenuActions(keys) {
    for (const key of keys) {
      const node = menu.querySelector(`[data-action="${key}"]`);
      if (node) node.disabled = true;
    }
  }
  function managementDialog(target, item, action, { onDeleteClose, point } = {}) {
    if (action === "deleteChannel") {
      openChannelDeleteConfirmation(target, item, onDeleteClose, point);
      return;
    }
    const content = document.createElement("div");
    content.className = "workspace-management-fields";
    const error = document.createElement("p");
    error.setAttribute("role", "alert");
    error.hidden = true;
    let input;
    let banDuration;
    const config = actionFields[action];
    if (config) {
      const [labelText, limit, property, required] = config;
      const label = document.createElement("label");
      label.textContent = copy(labelText);
      input = document.createElement(action === "editChannelDescription" ? "textarea" : "input");
      input.maxLength = limit;
      input.required = Boolean(required);
      input.value = property && !action.startsWith("create") ? item[property] ?? "" : "";
      label.append(input);
      content.append(label);
    } else {
      const text = document.createElement("p");
      text.textContent = action === "deleteChannel"
        ? copy("deletePrompt").replace("{name}", () => item.name || String(item.id))
        : item.nickname;
      content.append(text);
    }
    if (action === "banMember") {
      banDuration = banDurationControls();
      content.append(banDuration.element);
    }
    content.append(error);
    mode = "management";
    let pending = false;
    let operationOutcome = null;
    const reopenAfterDeleteFailure = message => {
      operationOutcome = "failure";
      dialog.close();
      void Promise.resolve()
        .then(() => api.refreshWorkspace?.())
        .catch(() => {})
        .then(() => onDeleteClose({
          outcome: "failure",
          message: message || copy("deleteChannelFailed"),
        }));
    };
    openDialog(copy(action) + " · " + (item.name ?? item.nickname), content, () => {
      if (pending) return false;
      pending = true;
      error.hidden = true;
      const submitButton = footer.querySelector("button[type=submit]");
      submitButton.disabled = true;
      void api.applyAction(target, action, input?.value, banDuration?.duration() ?? undefined).then(result => {
        if (!dialog.open || !content.isConnected) return;
        if (!result.error) {
          operationOutcome = "success";
          dialog.close();
          return;
        }
        if (shouldReopenChannelMenuAfterDialog(action, "failure") && typeof onDeleteClose === "function") {
          reopenAfterDeleteFailure(result.error);
          return;
        }
        pending = false;
        submitButton.disabled = false;
        error.textContent = result.error;
        error.hidden = false;
      }, requestError => {
        if (
          !dialog.open ||
          !content.isConnected ||
          !shouldReopenChannelMenuAfterDialog(action, "failure") ||
          typeof onDeleteClose !== "function"
        ) {
          return;
        }
        const message = requestError instanceof Error
          ? requestError.message
          : String(requestError || "");
        reopenAfterDeleteFailure(message);
      });
      return false;
    }, "confirm");
    banDuration?.bindPrimary(footer.querySelector("button[type=submit]"));
    if (shouldReopenChannelMenuAfterDialog(action, "cancel") && typeof onDeleteClose === "function") {
      dialog.addEventListener("close", () => {
        if (operationOutcome) return;
        onDeleteClose({ outcome: "cancel", message: "" });
      }, { once: true });
    }
    input?.focus();
  }

  function volumeMenu(client) {
    activeMenu.subview = true;
    menu.dataset.view = "volume";
    const back = nativeMenuRow({
      key: "back",
      label: copy("back"),
      icon: menuIcon("navigation_back"),
      stay: true,
      action() {
        displayMenu();
        menu.querySelector("[data-action=changeVolume]")?.focus({ preventScroll: true });
      },
    }).element;
    const title = document.createElement("p");
    title.className = "workspace-menu-volume-title ts-style-caption";
    title.textContent = copy("changeVolume");
    const fader = document.createElement("div");
    fader.className = "workspace-menu-volume-fader";
    const track = document.createElement("span");
    track.className = "workspace-menu-volume-track workspace-menu-volume-track-fill";
    const placeholderTrack = document.createElement("span");
    placeholderTrack.className = "workspace-menu-volume-track";
    const placeholder = document.createElement("span");
    placeholder.className = "workspace-menu-volume-segment workspace-menu-volume-segment-placeholder";
    placeholderTrack.append(placeholder);
    const valueTrack = document.createElement("span");
    valueTrack.className = "workspace-menu-volume-track workspace-menu-volume-track-value";
    const valueSegment = document.createElement("span");
    valueSegment.className = "workspace-menu-volume-segment";
    const valueSegmentFill = document.createElement("span");
    valueSegmentFill.className = "workspace-menu-volume-segment-value";
    valueSegment.append(valueSegmentFill);
    valueTrack.append(valueSegment);
    valueTrack.setAttribute("aria-hidden", "true");
    const zeroMark = document.createElement("span");
    zeroMark.className = "workspace-menu-volume-zero";
    zeroMark.style.left = `${AUDIO_FADER_ZERO_UI}%`;
    zeroMark.setAttribute("aria-hidden", "true");
    const slider = document.createElement("input");
    slider.type = "range";
    slider.className = "workspace-menu-volume-input";
    slider.min = "0";
    slider.max = "100";
    slider.step = "1";
    slider.setAttribute("aria-label", copy("changeVolume"));
    const knob = document.createElement("span");
    knob.className = "workspace-menu-volume-knob";
    knob.setAttribute("aria-hidden", "true");
    knob.innerHTML =
      '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">' +
        '<path class="workspace-menu-volume-knob-outer" d="M14.782 4.979c.163-.221.188-.515.064-.76a.73.73 0 0 0-.649-.399H1.803a.73.73 0 0 0-.649.399c-.124.245-.099.539.064.76l6.197 8.407A.718.718 0 0 0 8 13.682c.231 0 .448-.11.585-.296l6.197-8.407Z"/>' +
        '<path class="workspace-menu-volume-knob-inner" d="M12.371 6.205c.163-.22.187-.514.063-.759a.724.724 0 0 0-.649-.399H4.215c-.275 0-.526.154-.649.399-.124.245-.1.539.063.759l3.786 5.136A.718.718 0 0 0 8 11.637c.231 0 .448-.11.585-.296l3.786-5.136Z"/>' +
      '</svg>';
    const bubble = document.createElement("output");
    bubble.className = "workspace-menu-volume-bubble";
    bubble.setAttribute("aria-live", "off");
    knob.append(bubble);
    const knobTrack = document.createElement("span");
    knobTrack.className = "workspace-menu-volume-track workspace-menu-volume-track-knob";
    knobTrack.append(knob);
    fader.append(track, placeholderTrack, valueTrack, knobTrack, zeroMark, slider);
    const holder = nativeMenuRow({
      label: "",
      icon: menuIcon("settings_audio"),
      accessory: fader,
      accessoryOnly: true,
      className: "workspace-menu-volume",
      interactive: false,
    }).element;
    const section = document.createElement("div");
    section.className = "workspace-menu-section ts-tool-section";
    section.setAttribute("role", "group");
    section.setAttribute("aria-label", copy("changeVolume"));
    let muteBusy = false;
    let muteRow = null;
    let interaction = createAudioFaderInteractionState({
      db: api.memberAudio(client).volumeDb,
    });
    const updateVolumeView = (volumeDb) => {
      const position = dbToUi(volumeDb);
      const label = formatDb(volumeDb);
      const compactLabel = formatDbCompact(volumeDb).replace(/^\+/, "");
      slider.value = String(position);
      slider.setAttribute("aria-valuetext", label);
      bubble.value = compactLabel;
      bubble.textContent = compactLabel;
      fader.style.setProperty("--workspace-menu-volume-position", `${position}%`);
    };
    const refresh = () => {
      const { volumeDb, muted } = api.memberAudio(client);
      interaction = createAudioFaderInteractionState({ db: volumeDb });
      updateVolumeView(volumeDb);
      const key = muted ? "unmuteVolume" : "muteVolume";
      const nextMuteRow = nativeMenuRow({
        key,
        label: copy(key),
        icon: menuIcon(key),
        action: async () => {
          if (muteBusy) return;
          muteBusy = true;
          try {
            await api.toggleMute(client);
            refresh();
          } finally {
            muteBusy = false;
          }
        },
      });
      const hasFocus = !menu.hidden && muteRow?.element.contains(document.activeElement);
      if (muteRow) muteRow.element.replaceWith(nextMuteRow.element);
      else holder.after(nextMuteRow.element);
      muteRow = nextMuteRow;
      if (hasFocus) nextMuteRow.element.focus({ preventScroll: true });
    };
    const applyFaderActions = (actions) => {
      for (const action of actions) {
        if (action.type !== "live" && action.type !== "commit") continue;
        updateVolumeView(action.db);
        const changes = {
          volume: dbToGain(action.db),
          volumeDb: action.db,
        };
        if (action.type === "commit") api.commitMemberAudio(client, changes);
        else api.setMemberAudioLive(client, changes, slider);
      }
    };
    bindMemberAudioControl(slider, client, refresh);
    const setSliderPositionFromPointer = (event) => {
      const bounds = fader.getBoundingClientRect();
      const available = Math.max(1, bounds.width - 6);
      const position = Math.max(
        0,
        Math.min(100, Math.round(((event.clientX - bounds.left - 3) / available) * 100)),
      );
      slider.value = String(position);
      slider.dispatchEvent(new Event("input", { bubbles: true }));
    };
    let dragPointerId = null;
    fader.addEventListener("pointerdown", event => {
      if (event.button !== 0) return;
      dragPointerId = event.pointerId;
      fader.setPointerCapture(event.pointerId);
      fader.classList.add("is-dragging");
      slider.dispatchEvent(new PointerEvent("pointerdown", {
        bubbles: false,
        altKey: event.altKey,
      }));
      setSliderPositionFromPointer(event);
    });
    fader.addEventListener("pointermove", event => {
      if (event.pointerId !== dragPointerId) return;
      setSliderPositionFromPointer(event);
    });
    const finishPointerDrag = event => {
      if (event.pointerId !== dragPointerId) return;
      setSliderPositionFromPointer(event);
      slider.dispatchEvent(new Event("change", { bubbles: true }));
      dragPointerId = null;
      fader.classList.remove("is-dragging");
      if (fader.hasPointerCapture(event.pointerId)) fader.releasePointerCapture(event.pointerId);
    };
    fader.addEventListener("pointerup", finishPointerDrag);
    const cancelVolumeDrag = () => {
      const pointerId = dragPointerId;
      dragPointerId = null;
      if (pointerId !== null && fader.hasPointerCapture(pointerId)) fader.releasePointerCapture(pointerId);
      const { volumeDb } = api.memberAudio(client);
      if (pointerId !== null || interaction.currentDb !== volumeDb) api.setMemberAudioLive(client, {});
      interaction = createAudioFaderInteractionState({ db: volumeDb });
      updateVolumeView(volumeDb);
      fader.classList.remove("is-dragging");
    };
    activeMenu.cancelVolumeDrag = cancelVolumeDrag;
    for (const type of ["pointercancel", "lostpointercapture"]) {
      fader.addEventListener(type, event => {
        if (event.pointerId === dragPointerId) cancelVolumeDrag();
      });
    }
    slider.addEventListener("pointerdown", event => {
      fader.classList.add("is-dragging");
      interaction = reduceAudioFaderEvent(interaction, {
        type: "pointerdown",
        altKey: event.altKey,
      }).state;
    });
    slider.addEventListener("input", () => {
      const result = reduceAudioFaderEvent(interaction, {
        type: "input",
        position: Number(slider.value),
      });
      interaction = result.state;
      applyFaderActions(result.actions);
    });
    slider.addEventListener("change", () => {
      const result = reduceAudioFaderEvent(interaction, {
        type: "change",
        position: Number(slider.value),
      });
      interaction = result.state;
      applyFaderActions(result.actions);
      updateVolumeView(interaction.currentDb);
      fader.classList.remove("is-dragging");
    });
    slider.addEventListener("blur", cancelVolumeDrag);
    const reset = nativeMenuRow({
      key: "resetVolume",
      label: copy("resetVolume"),
      icon: menuIcon("resetVolume"),
      destructive: true,
      stay: true,
      action() {
        api.commitMemberAudio(client, {
          volume: 1,
          volumeDb: 0,
          muted: false,
        });
        refresh();
      },
    }).element;
    section.append(title, holder, reset);
    const list = document.createElement("div");
    list.className = "workspace-volume-list tsv-tool-menu tsv-list tsv-list-compact tsv-no-padding";
    list.append(back, section);
    menu.replaceChildren(list);
    refresh();
    positionMenu();
    menu.focus({ preventScroll: true });
  }

  function connectionMenu(client) {
    activeMenu.subview = true;
    menu.dataset.view = "connection-info";
    const version = menuVersion;
    const back = menuButton("back", () => {
      displayMenu();
      menu.querySelector('[data-action="connectionInfo"]')?.focus({ preventScroll: true });
    }, true);
    const section = document.createElement("div");
    section.className = "workspace-menu-section";
    const navigation = document.createElement("div");
    navigation.className = "workspace-menu-back-row";
    const close = button("close", () => closeMenu(true));
    close.setAttribute("aria-label", copy("close"));
    close.setAttribute("role", "menuitem");
    close.replaceChildren(menuIcon("item_close"));
    navigation.append(back, close);
    const list = document.createElement("div");
    list.className = "workspace-menu-connection-item";
    const status = document.createElement("p");
    status.setAttribute("role", "status");
    status.textContent = copy("loadingConnection");
    section.append(navigation, list, status);
    menu.replaceChildren(section);
    positionMenu();
    back.focus({ preventScroll: true });
    const samplingStart = performance.now();
    const isOpen = () => version === menuVersion && section.isConnected && !menu.hidden;
    let requestPending = false;
    let sampleNumber = 0;
    const refresh = async (sampleAt) => {
      const result = await api.readConnectionInfo({ kind: "member", id: client.id, uid: client.uid });
      if (!isOpen()) return;
      if (result.info) {
        const { renderConnectionInfo, disposeConnectionInfo } = await import("./connection-info.js");
        if (!isOpen()) return;
        renderConnectionInfo(list, result.info, api.language(), {
          sampleAt,
          frequency: 1,
          graphHeight: typeof api.connectionGraphHeight === "function"
            ? api.connectionGraphHeight()
            : 50,
          showPropertyList: true,
        });
        disposeConnectionSampler = () => disposeConnectionInfo(list);
        status.hidden = true;
      } else if (!list.childElementCount) {
        status.hidden = false;
        status.textContent = result.error || copy("unavailable");
      }
      positionMenu();
    };
    const sample = () => {
      if (!isOpen()) return;
      const now = performance.now();
      sampleNumber = Math.max(sampleNumber, Math.floor((now - samplingStart) / 1000));
      const sampleAt = samplingStart + sampleNumber++ * 1000;
      connectionTimer = setTimeout(sample, Math.max(0, samplingStart + sampleNumber * 1000 - performance.now()));
      if (requestPending) return;
      requestPending = true;
      void refresh(sampleAt).finally(() => { requestPending = false; });
    };
    sample();
  }

  const permissionWorkspace = document.getElementById("permissions-workspace");
  const serverPermissionsPanel = document.getElementById("server-permissions-workspace");
  const serverInformationPanel = document.getElementById("server-information-workspace");
  const createChannelButton = document.getElementById("create-channel-button");
  const serverSnapshotPanel = document.getElementById("server-snapshot-workspace");
  const serverIconsPanel = document.getElementById("server-icons-workspace");
  const serverBansPanel = document.getElementById("server-bans-workspace");
  const serverClientListPanel = document.getElementById("server-client-list-workspace");
  const tempPasswordsPanel = document.getElementById("server-temp-passwords-workspace");
  const privilegeKeysPanel = document.getElementById("server-privilege-keys-workspace");
  const recordingPanel = document.getElementById("recording-workspace");
  const channelFiles = setupChannelFiles({ ...api, askMovePassword }, document.getElementById("channel-files-workspace"));
  let permissionReturnFocus;
  let permissionPreviews;
  let serverIconsWorkspace;
  let serverBansWorkspace;
  let serverClientListWorkspace;
  let tempPasswordsWorkspace;
  let privilegeKeysWorkspace;
  let serverPermissionsWorkspace;
  let serverInformation;
  let serverCreateCapabilities;
  let serverSnapshotWorkspace;
  let recordingWorkspace;
  const recordingSaves = new Set();
  let localRecordingStatus = null;
  let currentServerTitle = "";

  function closeRecording(restore = true) {
    if (!recordingWorkspace) return;
    recordingWorkspace.hide();
    recordingPanel.hidden = true;
    delete recordingPanel.closest(".screen").dataset.recordingOpen;
    if (restore) document.getElementById("show-server-info").focus({ preventScroll: true });
  }

  function destroyRecording(restore = true) {
    if (!recordingWorkspace) return;
    const workspace = recordingWorkspace;
    closeRecording(restore);
    recordingWorkspace = undefined;
    recordingPanel.replaceChildren();
    localRecordingStatus = null;
    const save = workspace.dispose();
    recordingSaves.add(save);
    void save.catch(error => console.error("Failed to save disconnected recording", error))
      .finally(() => recordingSaves.delete(save));
  }

  function closeOtherWorkspacesForRecording() {
    closeMenu();
    if (dialog.open) dialog.close();
    closeServerInformation(false);
    closeServerPermissions(false);
    closePermissions();
    closeServerSnapshot(false);
    closeServerIcons(false);
    closeServerBans(false);
    closeServerClientList(false);
    closeTemporaryPasswords(false);
    closePrivilegeKeys(false);
    channelFiles.close();
  }

  function ensureRecordingWorkspace() {
    if (recordingWorkspace) return recordingWorkspace;
    const workspace = createRecordingWorkspace({
      panel: recordingPanel,
      language: api.language,
      api,
      close: closeRecording,
      onStatusChange(status) {
        if (recordingWorkspace !== workspace) return;
        localRecordingStatus = status && typeof status === "object" ? { ...status } : null;
        api.recordingStatusChanged?.(status);
      },
      openWorkspace: openLocalRecording,
    });
    recordingWorkspace = workspace;
    recordingWorkspace.start();
    return recordingWorkspace;
  }

  function openLocalRecording() {
    const workspace = ensureRecordingWorkspace();
    closeOtherWorkspacesForRecording();
    recordingPanel.hidden = false;
    recordingPanel.closest(".screen").dataset.recordingOpen = "";
    return workspace.show();
  }

  function recordingHotkey(action) {
    const workspace = ensureRecordingWorkspace();
    if (action === "start") return workspace.startHotkey();
    if (action === "stop") return workspace.stopHotkey();
    if (action === "togglePause") return workspace.togglePauseHotkey();
    return false;
  }

  function closeServerInformation(restore = true) {
    if (!serverInformation) return;
    serverInformation.dispose();
    serverInformation = undefined;
    serverInformationPanel.hidden = true;
    serverInformationPanel.replaceChildren();
    delete serverInformationPanel.closest(".screen").dataset.serverInformationOpen;
    if (restore) document.getElementById("show-server-info").focus({ preventScroll: true });
  }

  function canOpenServerSnapshot() {
    return typeof api.canOpenServerSnapshot === "function" && api.canOpenServerSnapshot() === true;
  }

  function closeServerSnapshot(restore = true) {
    if (!serverSnapshotWorkspace) return;
    serverSnapshotWorkspace.dispose();
    serverSnapshotWorkspace = undefined;
    serverSnapshotPanel.hidden = true;
    serverSnapshotPanel.replaceChildren();
    delete serverSnapshotPanel.closest(".screen").dataset.serverSnapshotOpen;
    if (restore) document.getElementById("show-server-info").focus({ preventScroll: true });
  }

  function openServerSnapshot(serverName = "") {
    if (!canOpenServerSnapshot() || serverSnapshotWorkspace) return;
    closeRecording(false);
    dialog.close();
    closeMenu();
    closeServerInformation(false);
    closeServerPermissions(false);
    closeServerIcons(false);
    closeServerBans(false);
    closeServerClientList(false);
    closeTemporaryPasswords(false);
    closePrivilegeKeys(false);
    closePermissions();
    channelFiles.close();
    serverSnapshotWorkspace = createServerSnapshotWorkspace(serverName);
    serverSnapshotPanel.hidden = false;
    serverSnapshotPanel.closest(".screen").dataset.serverSnapshotOpen = "";
    serverSnapshotWorkspace.start();
  }

  serverSnapshotPanel.addEventListener("keydown", event => {
    if (event.key === "Escape" && !event.defaultPrevented && !event.target.closest("dialog[open]")) {
      closeServerSnapshot();
    }
  });

  function createServerSnapshotWorkspace(serverName) {
    const root = document.createElement("div");
    root.className = "tsv-view ts-server-snapshot";
    let createVariableRows = [{
      name: "ServerName",
      value: typeof serverName === "string" ? serverName : "",
    }];

    const header = document.createElement("header");
    header.className = "ts-sticky-bar ts-bar-background tsv-header-safe-area ts-scrolled-to-top server-snapshot-header";

    const back = document.createElement("button");
    back.type = "button";
    back.className = "server-snapshot-back";
    back.setAttribute("aria-label", copy("back"));
    back.setAttribute("title", copy("back"));
    back.append(menuIcon("navigation_back"));

    const heading = document.createElement("h2");
    heading.id = "server-snapshot-workspace-title";
    heading.tabIndex = -1;
    const headingText = document.createElement("span");
    headingText.textContent = copy("serverSnapshots");
    heading.append(menuIcon("mode_events"), headingText);

    const createButton = document.createElement("button");
    createButton.type = "button";
    createButton.className = "server-snapshot-create-action";
    createButton.disabled = true;
    const createButtonText = document.createElement("span");
    createButtonText.textContent = copy("snapshotCreateAction");
    createButton.append(createButtonText);
    header.append(back, heading, createButton);

    const scroll = document.createElement("div");
    scroll.className = "tsv-view tsv-body tsv-clearance tsv-scroll-area server-snapshot-scroll";
    scroll.tabIndex = 0;

    const content = document.createElement("div");
    content.className = "tsv-readability ts-widget-container server-snapshot-content";

    const intro = document.createElement("p");
    intro.className = "server-snapshot-intro";
    intro.textContent = copy("snapshotDescription");

    const error = document.createElement("p");
    error.className = "server-snapshot-error";
    error.setAttribute("role", "alert");
    error.hidden = true;

    const iconLimitWarning = document.createElement("p");
    iconLimitWarning.className = "server-snapshot-warning server-snapshot-icon-limit-warning";
    iconLimitWarning.setAttribute("role", "alert");
    iconLimitWarning.hidden = true;

    const loading = document.createElement("p");
    loading.className = "server-snapshot-loading";
    loading.setAttribute("role", "status");
    loading.setAttribute("aria-live", "polite");
    loading.hidden = true;
    loading.append(menuIcon("refresh"));
    const loadingText = document.createElement("span");
    loading.append(loadingText);

    const progress = document.createElement("div");
    progress.className = "server-snapshot-progress";
    progress.hidden = true;
    progress.setAttribute("role", "progressbar");
    progress.setAttribute("aria-valuemin", "0");
    progress.setAttribute("aria-valuemax", "100");
    progress.setAttribute("aria-valuenow", "0");
    const progressTrack = document.createElement("div");
    progressTrack.className = "server-snapshot-progress-track";
    progressTrack.setAttribute("aria-hidden", "true");
    const progressSegments = [];
    for (let index = 0; index < 25; index += 1) {
      const segment = document.createElement("span");
      progressTrack.append(segment);
      progressSegments.push(segment);
    }
    const progressMessage = document.createElement("p");
    progressMessage.className = "server-snapshot-progress-message";
    progressMessage.setAttribute("aria-live", "polite");
    const progressCancel = document.createElement("button");
    progressCancel.type = "button";
    progressCancel.className = "server-snapshot-secondary server-snapshot-progress-cancel";
    progressCancel.hidden = true;
    progressCancel.append(menuIcon("item_close"));
    const progressCancelText = document.createElement("span");
    progressCancelText.textContent = copy("cancel");
    progressCancel.append(progressCancelText);
    progress.append(progressTrack, progressMessage, progressCancel);

    const empty = document.createElement("p");
    empty.className = "server-snapshot-empty";
    empty.setAttribute("role", "status");
    empty.textContent = copy("snapshotEmpty");
    empty.hidden = true;

    const createSection = document.createElement("section");
    createSection.className = "ts-widget-wrapper ts-snapshot-create-section";
    const createFieldset = document.createElement("fieldset");
    createFieldset.className = "ts-widget full ts-widget-container server-snapshot-card";
    createFieldset.disabled = true;
    const createLegend = document.createElement("legend");
    createLegend.className = "ts-card-caption";
    const createLegendTitle = document.createElement("span");
    createLegendTitle.textContent = copy("snapshotCreate");
    const createLegendCopy = document.createElement("p");
    createLegendCopy.className = "tsv-font-subtitle";
    createLegendCopy.textContent = copy("snapshotCreateDescription");
    createLegend.append(createLegendTitle, createLegendCopy);

    const descriptionLabel = document.createElement("label");
    descriptionLabel.className = "server-snapshot-description";
    const descriptionLabelText = document.createElement("span");
    descriptionLabelText.textContent = copy("snapshotDescriptionField");
    const descriptionInput = document.createElement("textarea");
    descriptionInput.rows = 2;
    descriptionInput.maxLength = 2048;
    descriptionInput.placeholder = copy("snapshotDescriptionField");
    const descriptionHint = document.createElement("small");
    descriptionHint.textContent = copy("snapshotDescriptionSubtitle");
    descriptionLabel.append(descriptionLabelText, descriptionInput, descriptionHint);

    const createVariablesSection = document.createElement("section");
    createVariablesSection.className = "server-snapshot-variables server-snapshot-create-variables";
    const createVariablesTitle = document.createElement("h3");
    createVariablesTitle.textContent = copy("snapshotVariables");
    const createVariablesDescription = document.createElement("p");
    createVariablesDescription.textContent = copy("snapshotCreateVariablesDescription");
    const createVariablesList = document.createElement("div");
    createVariablesList.className = "server-snapshot-create-variable-list";
    const createVariablesAdd = document.createElement("button");
    createVariablesAdd.type = "button";
    createVariablesAdd.className = "server-snapshot-secondary server-snapshot-add-variable";
    createVariablesAdd.append(menuIcon("settings_addons"));
    const createVariablesAddText = document.createElement("span");
    createVariablesAddText.textContent = copy("snapshotAddVariable");
    createVariablesAdd.append(createVariablesAddText);
    createVariablesSection.append(
      createVariablesTitle,
      createVariablesDescription,
      createVariablesList,
      createVariablesAdd,
    );

    const toggles = {};
    function appendToggle(parent, property, labelKey, descriptionKey) {
      const label = document.createElement("label");
      label.className = "ts-card-setting-container server-snapshot-toggle";
      const input = document.createElement("input");
      input.type = "checkbox";
      input.checked = true;
      input.dataset.snapshotOption = property;
      const copyBlock = document.createElement("span");
      const labelText = document.createElement("span");
      labelText.textContent = copy(labelKey);
      const labelDescription = document.createElement("small");
      labelDescription.textContent = copy(descriptionKey);
      copyBlock.append(labelText, labelDescription);
      label.append(input, copyBlock);
      parent.append(label);
      toggles[property] = input;
      return input;
    }

    const serverContent = document.createElement("div");
    serverContent.className = "ts-card ts-homebase-navigation-card server-snapshot-group";
    const serverContentTitle = document.createElement("h3");
    serverContentTitle.textContent = copy("snapshotServerContent");
    const serverContentDescription = document.createElement("p");
    serverContentDescription.textContent = copy("snapshotServerContentDescription");
    serverContent.append(serverContentTitle, serverContentDescription);
    appendToggle(
      serverContent,
      "includeServerSettings",
      "snapshotIncludeServerSettings",
      "snapshotIncludeServerSettingsDescription",
    );
    appendToggle(
      serverContent,
      "includeChannels",
      "snapshotIncludeChannels",
      "snapshotIncludeChannelsDescription",
    );
    appendToggle(
      serverContent,
      "includeIcons",
      "snapshotIncludeIcons",
      "snapshotIncludeIconsDescription",
    );

    const permissionsContent = document.createElement("div");
    permissionsContent.className = "ts-card ts-homebase-navigation-card server-snapshot-group";
    const permissionsTitle = document.createElement("h3");
    permissionsTitle.textContent = copy("snapshotPermissionsClients");
    const permissionsDescription = document.createElement("p");
    permissionsDescription.textContent = copy("snapshotPermissionsClientsDescription");
    permissionsContent.append(permissionsTitle, permissionsDescription);
    const serverGroupsToggle = appendToggle(
      permissionsContent,
      "includeServerGroups",
      "snapshotIncludeServerGroups",
      "snapshotIncludeServerGroupsDescription",
    );
    const serverGroupMembersToggle = appendToggle(
      permissionsContent,
      "includeServerGroupMembers",
      "snapshotIncludeServerGroupMembers",
      "snapshotIncludeServerGroupMembersDescription",
    );
    appendToggle(
      permissionsContent,
      "includeChannelGroups",
      "snapshotIncludeChannelGroups",
      "snapshotIncludeChannelGroupsDescription",
    );
    serverGroupsToggle.addEventListener("change", refreshControls);

    createFieldset.append(
      createLegend,
      descriptionLabel,
      createVariablesSection,
      serverContent,
      permissionsContent,
    );
    createSection.append(createFieldset);

    const deploySection = document.createElement("section");
    deploySection.className = "ts-widget-wrapper ts-snapshot-deploy-section";
    const deployFieldset = document.createElement("fieldset");
    deployFieldset.className = "ts-widget full ts-widget-container server-snapshot-card";
    deployFieldset.disabled = true;
    const deployLegend = document.createElement("legend");
    deployLegend.className = "ts-card-caption";
    const deployTitle = document.createElement("span");
    deployTitle.textContent = copy("snapshotDeploy");
    const deployDescription = document.createElement("p");
    deployDescription.className = "tsv-font-subtitle";
    deployDescription.textContent = copy("snapshotDeployDescription");
    deployLegend.append(deployTitle, deployDescription);

    const fileInput = document.createElement("input");
    fileInput.type = "file";
    fileInput.accept = ".json,application/json";
    fileInput.hidden = true;
    fileInput.setAttribute("aria-label", copy("snapshotFileInput"));

    const dropzone = document.createElement("button");
    dropzone.type = "button";
    dropzone.className = "server-snapshot-dropzone";
    dropzone.append(menuIcon("upload"));
    const dropzoneText = document.createElement("span");
    dropzoneText.textContent = copy("snapshotDropHere");
    dropzone.append(dropzoneText);

    const fileStatus = document.createElement("p");
    fileStatus.className = "server-snapshot-file-status";
    fileStatus.setAttribute("role", "status");
    fileStatus.setAttribute("aria-live", "polite");
    fileStatus.textContent = copy("snapshotNoFile");

    const snapshotSummary = document.createElement("dl");
    snapshotSummary.className = "server-snapshot-summary";
    snapshotSummary.hidden = true;

    const variablesSection = document.createElement("section");
    variablesSection.className = "server-snapshot-variables";
    variablesSection.hidden = true;
    const variablesTitle = document.createElement("h3");
    variablesTitle.textContent = copy("snapshotVariables");
    const variablesDescription = document.createElement("p");
    variablesDescription.textContent = copy("snapshotVariablesDescription");
    const variablesList = document.createElement("div");
    variablesList.className = "server-snapshot-variable-list";
    variablesSection.append(variablesTitle, variablesDescription, variablesList);

    const deploySelectionSection = document.createElement("section");
    deploySelectionSection.className = "server-snapshot-selection";
    deploySelectionSection.hidden = true;
    const deploySelectionTitle = document.createElement("h3");
    deploySelectionTitle.textContent = copy("snapshotDeploySelection");
    const deploySelectionEmpty = document.createElement("p");
    deploySelectionEmpty.className = "server-snapshot-selection-empty";
    deploySelectionEmpty.textContent = copy("snapshotNothingSelected");
    const catalogPreviews = document.createElement("div");
    catalogPreviews.className = "server-snapshot-catalog-previews";
    deploySelectionSection.append(deploySelectionTitle, deploySelectionEmpty, catalogPreviews);

    const referencedIconsLabel = document.createElement("label");
    referencedIconsLabel.className = "ts-card-setting-container server-snapshot-toggle";
    const referencedIconsInput = document.createElement("input");
    referencedIconsInput.type = "checkbox";
    referencedIconsInput.dataset.snapshotDeployOption = "includeReferencedIcons";
    const referencedIconsCopy = document.createElement("span");
    const referencedIconsTitle = document.createElement("span");
    referencedIconsTitle.textContent = copy("snapshotIncludeReferencedIcons");
    const referencedIconsDescription = document.createElement("small");
    referencedIconsDescription.textContent = copy("snapshotIncludeReferencedIconsInfo");
    referencedIconsCopy.append(referencedIconsTitle, referencedIconsDescription);
    referencedIconsLabel.append(referencedIconsInput, referencedIconsCopy);

    const assignMembersLabel = document.createElement("label");
    assignMembersLabel.className = "ts-card-setting-container server-snapshot-toggle";
    assignMembersLabel.hidden = true;
    const assignMembersInput = document.createElement("input");
    assignMembersInput.type = "checkbox";
    assignMembersInput.checked = true;
    assignMembersInput.dataset.snapshotDeployOption = "assignServerGroupMembers";
    const assignMembersCopy = document.createElement("span");
    const assignMembersTitle = document.createElement("span");
    assignMembersTitle.textContent = copy("snapshotAssignMembers");
    const assignMembersDescription = document.createElement("small");
    assignMembersCopy.append(assignMembersTitle, assignMembersDescription);
    assignMembersLabel.append(assignMembersInput, assignMembersCopy);

    const conflictLabel = document.createElement("label");
    conflictLabel.className = "server-snapshot-conflict";
    const conflictText = document.createElement("span");
    conflictText.textContent = copy("snapshotConflictResolution");
    const conflictInfo = document.createElement("small");
    conflictInfo.textContent = copy("snapshotConflictResolutionInfo");
    const conflict = document.createElement("select");
    for (const [value, key] of [
      ["rename_existing", "snapshotConflictRenameOld"],
      ["rename_new", "snapshotConflictRenameNew"],
      ["skip", "snapshotConflictSkip"],
    ]) {
      conflict.add(new Option(copy(key), value));
    }
    conflict.value = "rename_existing";
    conflictLabel.append(conflictText, conflict, conflictInfo);

    const deploy = document.createElement("button");
    deploy.type = "button";
    deploy.className = "server-snapshot-primary";
    deploy.disabled = true;
    deploy.append(menuIcon("item_accept"));
    const deployText = document.createElement("span");
    deployText.textContent = copy("snapshotApply");
    deploy.append(deployText);

    deployFieldset.append(
      deployLegend,
      fileInput,
      dropzone,
      fileStatus,
      snapshotSummary,
      variablesSection,
      deploySelectionSection,
      referencedIconsLabel,
      assignMembersLabel,
      conflictLabel,
      deploy,
    );
    deploySection.append(deployFieldset);

    const resultSection = document.createElement("section");
    resultSection.className = "server-snapshot-result";
    resultSection.setAttribute("aria-labelledby", "server-snapshot-result-title");
    resultSection.hidden = true;
    const resultTitle = document.createElement("h3");
    resultTitle.id = "server-snapshot-result-title";
    resultTitle.textContent = copy("snapshotOperationResult");
    const resultStatus = document.createElement("p");
    resultStatus.className = "server-snapshot-result-status";
    resultStatus.setAttribute("role", "status");
    resultStatus.setAttribute("aria-live", "polite");
    const resultStats = document.createElement("dl");
    resultStats.className = "server-snapshot-result-stats";
    resultStats.hidden = true;
    const resultFeedback = document.createElement("div");
    resultFeedback.className = "server-snapshot-result-feedback";
    const resultErrors = document.createElement("section");
    resultErrors.className = "server-snapshot-result-column server-snapshot-result-errors";
    const resultErrorsTitle = document.createElement("h4");
    resultErrorsTitle.textContent = copy("snapshotErrors");
    const resultErrorsList = document.createElement("ul");
    resultErrors.append(resultErrorsTitle, resultErrorsList);
    const resultWarnings = document.createElement("section");
    resultWarnings.className = "server-snapshot-result-column server-snapshot-result-warnings";
    const resultWarningsTitle = document.createElement("h4");
    resultWarningsTitle.textContent = copy("snapshotWarnings");
    const resultWarningsList = document.createElement("ul");
    resultWarnings.append(resultWarningsTitle, resultWarningsList);
    resultFeedback.append(resultErrors, resultWarnings);
    const revert = document.createElement("button");
    revert.type = "button";
    revert.className = "server-snapshot-secondary";
    revert.hidden = true;
    revert.disabled = true;
    revert.append(menuIcon("reset"));
    const revertText = document.createElement("span");
    revertText.textContent = copy("snapshotRevert");
    revert.append(revertText);
    resultSection.append(resultTitle, resultStatus, resultStats, resultFeedback, revert);

    content.append(
      intro,
      loading,
      progress,
      error,
      iconLimitWarning,
      empty,
      createSection,
      deploySection,
      resultSection,
    );
    scroll.append(content);
    root.append(header, scroll);
    serverSnapshotPanel.append(root);

    let capabilities = normalizeServerSnapshotCapabilities({});
    let snapshotDocument = null;
    let lastApplyResult = null;
    let lastApplyOperationId = "";
    let busyOperation = "";
    let operationEpoch = 0;
    let cancelRequestPending = false;
    let deploySelection = normalizeServerSnapshotSelection(null);
    let snapshotVariables = {};
    let hasDeploySelection = false;
    let disposed = false;

    function showError(message) {
      error.textContent = message;
      error.hidden = false;
    }

    function clearError() {
      error.textContent = "";
      error.hidden = true;
    }

    function updateProgress(value) {
      const source = snapshotObject(value) || {};
      const percent = Math.max(0, Math.min(100, Number(source.progress) || 0));
      progress.hidden = false;
      progress.setAttribute("aria-valuenow", String(Math.round(percent)));
      progressSegments.forEach((segment, index) => {
        segment.dataset.active = String(index * 4 < percent);
      });
      progressMessage.textContent = typeof source.message === "string"
        ? source.message
        : copy("snapshotWorking");
    }

    function clearProgress() {
      progress.hidden = true;
      progress.setAttribute("aria-valuenow", "0");
      progressMessage.textContent = "";
      for (const segment of progressSegments) segment.dataset.active = "false";
    }

    function snapshotIssueText(item) {
      return typeof item === "string"
        ? item
        : [item?.type, item?.identifier, item?.message, item?.details]
          .filter(Boolean)
          .join(" · ");
    }

    function renderIssueColumn(column, list, items) {
      list.replaceChildren();
      for (const item of items) {
        const row = document.createElement("li");
        row.textContent = snapshotIssueText(item);
        list.append(row);
      }
      column.hidden = list.childElementCount === 0;
    }

    function renderApplyStats(applyResult) {
      resultStats.replaceChildren();
      const stats = serverSnapshotApplyStats(applyResult);
      for (const stat of stats) {
        const term = document.createElement("dt");
        term.textContent = copy(stat.labelKey).replace("{count}", String(stat.count));
        const detail = document.createElement("dd");
        detail.textContent = String(stat.count);
        if (stat.skipped) term.dataset.skipped = "true";
        resultStats.append(term, detail);
      }
      resultStats.hidden = stats.length === 0;
    }

    function showOutcome(outcome, successMessage, failureMessage) {
      resultSection.hidden = false;
      const success = outcome.success && !outcome.failed;
      const withWarnings = success && outcome.warnings.length > 0;
      resultStatus.dataset.state = withWarnings ? "success-with-warnings" : success ? "success" : "error";
      resultStatus.textContent = success
        ? withWarnings
          ? `${successMessage} (${copy("snapshotWithWarnings")})`
          : successMessage
        : (outcome.error || failureMessage);
      renderIssueColumn(resultErrors, resultErrorsList, outcome.errors);
      renderIssueColumn(resultWarnings, resultWarningsList, outcome.warnings);
      renderApplyStats(outcome.applyResult);
      if (!success) showError(outcome.error || failureMessage);
    }

    function refreshControls() {
      const busy = Boolean(busyOperation);
      const cancellingCreate = busyOperation === "create" &&
        typeof api.cancelServerSnapshot === "function";
      const selectedIconBytes = serverSnapshotSelectedIconBytes(snapshotDocument, {
        selection: deploySelection,
        includeReferencedIcons: referencedIconsInput.checked,
        assignServerGroupMembers: assignMembersInput.checked,
      });
      const iconTooLarge = capabilities.maxIconBytes >= 0 &&
        selectedIconBytes > capabilities.maxIconBytes;
      iconLimitWarning.hidden = !iconTooLarge;
      iconLimitWarning.textContent = iconTooLarge
        ? copy("snapshotIconTooLarge")
          .replace("{current}", String(selectedIconBytes))
          .replace("{max}", String(capabilities.maxIconBytes))
        : "";
      root.setAttribute("aria-busy", String(busy));
      loading.hidden = !busy;
      loadingText.textContent = busyOperation === "load" ? copy("snapshotLoading") : copy("snapshotWorking");
      createButton.disabled = cancellingCreate
        ? cancelRequestPending
        : busy || !capabilities.create;
      createButton.classList.toggle("is-cancel", cancellingCreate);
      createButton.replaceChildren();
      if (cancellingCreate) createButton.append(menuIcon("item_close"));
      createButton.append(createButtonText);
      createButtonText.textContent = cancellingCreate
        ? copy("cancel")
        : copy("snapshotCreateAction");
      createFieldset.disabled = busy || !capabilities.create;
      deployFieldset.disabled = busy || !capabilities.deploy;
      fileInput.disabled = busy || !capabilities.deploy;
      dropzone.disabled = busy || !capabilities.deploy;
      conflict.disabled = busy || !capabilities.deploy;
      referencedIconsInput.disabled = busy || !capabilities.deploy;
      assignMembersInput.disabled = busy || !capabilities.deploy;
      deploy.disabled = busy || !capabilities.deploy || !snapshotDocument ||
        !hasDeploySelection || iconTooLarge;
      serverGroupMembersToggle.disabled =
        busy || !capabilities.create || !serverGroupsToggle.checked;
      revert.disabled = busy || !capabilities.revert || !lastApplyResult ||
        !lastApplyOperationId;
      const canCancelMutation = ["deploy", "revert"].includes(busyOperation) &&
        typeof api.cancelServerSnapshot === "function";
      progressCancel.hidden = !canCancelMutation;
      progressCancel.disabled = cancelRequestPending;
    }

    function setCapabilities(value) {
      const declared = normalizeServerSnapshotCapabilities(value);
      capabilities = {
        create: declared.create && typeof api.createServerSnapshot === "function",
        deploy: declared.deploy && typeof api.deployServerSnapshot === "function",
        revert: declared.revert && typeof api.revertServerSnapshot === "function",
        maxIconBytes: declared.maxIconBytes,
        maxDocumentBytes: declared.maxDocumentBytes,
      };
      refreshControls();
    }

    function renderVariables(documentValue) {
      const vars = snapshotObject(documentValue?.vars);
      const names = Object.keys(snapshotVariables);
      variablesList.replaceChildren();
      variablesSection.hidden = !vars || names.length === 0;
      for (const name of names) {
        const label = document.createElement("label");
        label.className = "server-snapshot-variable";
        const marker = document.createElement("code");
        marker.textContent = `\${${name}}`;
        const input = document.createElement("input");
        input.type = "text";
        input.value = snapshotVariables[name];
        input.dataset.snapshotVariable = name;
        input.setAttribute("aria-label", marker.textContent);
        input.addEventListener("input", () => {
          snapshotVariables[name] = input.value;
        });
        label.append(marker, input);
        variablesList.append(label);
      }
    }

    function renderCreateVariables() {
      if (createVariableRows.length === 0) createVariableRows.push({ name: "", value: "" });
      createVariablesList.replaceChildren();
      createVariableRows.forEach((row, index) => {
        const line = document.createElement("div");
        line.className = "server-snapshot-create-variable";

        const name = document.createElement("input");
        name.type = "text";
        name.value = row.name;
        name.maxLength = 128;
        name.autocomplete = "off";
        name.placeholder = copy("snapshotVariableName");
        name.setAttribute("aria-label", copy("snapshotVariableName"));
        name.dataset.createVariableName = String(index);
        name.addEventListener("input", () => {
          createVariableRows[index].name = name.value;
        });

        const value = document.createElement("input");
        value.type = "text";
        value.value = row.value;
        value.maxLength = 4096;
        value.autocomplete = "off";
        value.placeholder = copy("snapshotVariableValue");
        value.setAttribute("aria-label", copy("snapshotVariableValue"));
        value.dataset.createVariableValue = String(index);
        value.addEventListener("input", () => {
          createVariableRows[index].value = value.value;
        });

        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "server-snapshot-variable-remove";
        remove.setAttribute("aria-label", copy("snapshotRemoveVariable"));
        remove.setAttribute("title", copy("snapshotRemoveVariable"));
        remove.append(menuIcon("item_close"));
        remove.addEventListener("click", () => {
          if (createVariableRows.length === 1) {
            createVariableRows[0] = { name: "", value: "" };
          } else {
            createVariableRows.splice(index, 1);
          }
          renderCreateVariables();
          createVariablesAdd.focus({ preventScroll: true });
        });

        line.append(name, value, remove);
        createVariablesList.append(line);
      });
    }

    function previewChannelTree(channels, parent = document.createElement("ul")) {
      parent.className ||= "server-snapshot-channel-tree";
      for (const rawChannel of snapshotArray(channels)) {
        const channel = snapshotObject(rawChannel);
        if (!channel) continue;
        const row = document.createElement("li");
        const name = document.createElement("span");
        name.textContent = String(channel.name || copy("snapshotNothingSelected"));
        row.append(name);
        if (snapshotArray(channel.channels).length > 0) {
          row.append(previewChannelTree(channel.channels));
        }
        parent.append(row);
      }
      return parent;
    }

    function previewGroupList(groups, kind) {
      const list = document.createElement("ul");
      list.className = "server-snapshot-group-preview";
      for (const rawGroup of snapshotArray(groups)) {
        const group = snapshotObject(rawGroup);
        if (!group) continue;
        const row = document.createElement("li");
        const name = document.createElement("span");
        name.textContent = String(group.name || `#${group.id ?? ""}`);
        row.append(name);
        if (kind === "server" && snapshotArray(group.members).length > 0) {
          const members = document.createElement("small");
          members.textContent = copy("snapshotMembersAssigned")
            .replace("{count}", String(snapshotArray(group.members).length));
          row.append(members);
        }
        list.append(row);
      }
      return list;
    }

    function previewIconList(icons) {
      const list = document.createElement("div");
      list.className = "server-snapshot-icon-preview";
      for (const rawIcon of snapshotArray(icons)) {
        const icon = snapshotObject(rawIcon);
        if (!icon) continue;
        const cell = document.createElement("span");
        const mimeType = typeof icon.mimeType === "string" && icon.mimeType.startsWith("image/")
          ? icon.mimeType
          : "";
        if (mimeType && typeof icon.data === "string") {
          const image = document.createElement("img");
          image.alt = "";
          image.src = icon.data.startsWith("data:")
            ? icon.data
            : `data:${mimeType};base64,${icon.data}`;
          cell.append(image);
        }
        cell.title = String(icon.id ?? "");
        list.append(cell);
      }
      return list;
    }

    function renderCatalogSection(titleKey, kind, entries) {
      if (entries.length === 0) return null;
      const section = document.createElement("section");
      section.className = "server-snapshot-catalog-section";
      section.dataset.snapshotCatalog = kind;
      const title = document.createElement("h4");
      title.textContent = copy(titleKey);
      const collection = document.createElement("div");
      collection.className = "server-snapshot-catalog-collection";

      for (const entry of entries) {
        const selected = kind === "icons"
          ? deploySelection.iconCatalogIds.includes(entry.id)
          : deploySelection[`${kind === "serverLayout" ? "server" : kind}CatalogId`] === entry.id;
        const card = document.createElement("button");
        card.type = "button";
        card.className = "server-snapshot-catalog-card";
        card.dataset.catalogId = String(entry.id);
        card.dataset.selected = String(selected);
        card.setAttribute("aria-pressed", String(selected));
        const cardHeader = document.createElement("header");
        const catalogName = document.createElement("strong");
        catalogName.textContent = String(entry.id || "");
        cardHeader.append(catalogName);
        if (entry.description) {
          const description = document.createElement("span");
          description.textContent = String(entry.description);
          cardHeader.append(description);
        }
        const preview = document.createElement("div");
        preview.className = "server-snapshot-catalog-preview";
        if (kind === "serverLayout") {
          const serverName = snapshotObject(entry.server)?.name;
          if (serverName) {
            const root = document.createElement("strong");
            root.className = "server-snapshot-server-root";
            root.textContent = String(serverName);
            preview.append(root);
          }
          preview.append(previewChannelTree(entry.channels));
        } else if (kind === "serverGroups") {
          preview.append(previewGroupList(entry.serverGroups, "server"));
        } else if (kind === "channelGroups") {
          preview.append(previewGroupList(entry.channelGroups, "channel"));
        } else {
          preview.append(previewIconList(entry.icons));
        }
        card.append(cardHeader, preview);
        card.addEventListener("click", () => {
          if (kind === "icons") {
            deploySelection.iconCatalogIds = selected
              ? deploySelection.iconCatalogIds.filter(id => id !== entry.id)
              : [...deploySelection.iconCatalogIds, entry.id];
          } else if (kind === "serverLayout") {
            deploySelection.serverCatalogId = selected ? null : entry.id;
          } else if (kind === "serverGroups") {
            deploySelection.serverGroupsCatalogId = selected ? null : entry.id;
          } else {
            deploySelection.channelGroupsCatalogId = selected ? null : entry.id;
          }
          renderDeployConfiguration();
          refreshControls();
        });
        collection.append(card);
      }
      section.append(title, collection);
      return section;
    }

    function renderDeployConfiguration() {
      const catalogs = serverSnapshotPreviewCatalogs(snapshotDocument);
      deploySelectionSection.hidden = !snapshotDocument;
      catalogPreviews.replaceChildren();
      const sections = [
        renderCatalogSection("snapshotServerLayout", "serverLayout", catalogs.serverLayout),
        renderCatalogSection("snapshotServerGroups", "serverGroups", catalogs.serverGroups),
        renderCatalogSection("snapshotChannelGroups", "channelGroups", catalogs.channelGroups),
        renderCatalogSection("snapshotServerIcons", "icons", catalogs.icons),
      ].filter(Boolean);
      catalogPreviews.append(...sections);
      deploySelectionEmpty.hidden = sections.length > 0;
      const selectedGroups = catalogs.serverGroups.find(entry =>
        entry.id === deploySelection.serverGroupsCatalogId,
      );
      const selectedMemberCount = snapshotArray(selectedGroups?.serverGroups)
        .reduce((total, rawGroup) => total + snapshotArray(snapshotObject(rawGroup)?.members).length, 0);
      assignMembersLabel.hidden = selectedMemberCount === 0;
      assignMembersDescription.textContent = copy("snapshotAssignMembersInfo")
        .replace("{count}", String(selectedMemberCount));
      hasDeploySelection = Boolean(compileServerSnapshotDeployment(snapshotDocument, {
        selection: deploySelection,
        includeReferencedIcons: referencedIconsInput.checked,
        assignServerGroupMembers: assignMembersInput.checked,
      }));
    }

    function renderSnapshotSummary(documentValue) {
      snapshotSummary.replaceChildren();
      const meta = snapshotObject(documentValue.meta) || {};
      const values = [
        [copy("snapshotDescriptionField"), meta.description],
        [copy("snapshotCreatedBy"), meta.createdBy],
        [copy("snapshotCreatedAt"), meta.createdAt],
      ].filter(([, value]) => value);
      if (!values.length) {
        const row = document.createElement("div");
        const value = document.createElement("dd");
        value.textContent = copy("snapshotFileLoaded");
        row.append(document.createElement("dt"), value);
        row.firstElementChild.hidden = true;
        snapshotSummary.append(row);
      } else {
        for (const [label, value] of values) {
          const term = document.createElement("dt");
          term.textContent = label;
          const description = document.createElement("dd");
          description.textContent = String(value);
          snapshotSummary.append(term, description);
        }
      }
      snapshotSummary.hidden = false;
      empty.hidden = true;
    }

    function prepareSnapshotDocument(documentValue) {
      snapshotDocument = documentValue;
      lastApplyResult = null;
      lastApplyOperationId = "";
      snapshotVariables = serverSnapshotVariableValues(documentValue);
      deploySelection = normalizeServerSnapshotSelection(documentValue);
      conflict.value = "rename_existing";
      referencedIconsInput.checked = false;
      assignMembersInput.checked = true;
      renderVariables(documentValue);
      renderSnapshotSummary(documentValue);
      renderDeployConfiguration();
      resultSection.hidden = true;
      resultStats.hidden = true;
      resultErrors.hidden = true;
      resultWarnings.hidden = true;
      revert.hidden = true;
      fileStatus.textContent = copy("snapshotFileLoaded");
      fileStatus.dataset.state = "success";
    }

    function clearSnapshotDocument() {
      snapshotDocument = null;
      lastApplyResult = null;
      lastApplyOperationId = "";
      snapshotVariables = {};
      deploySelection = normalizeServerSnapshotSelection(null);
      hasDeploySelection = false;
      snapshotSummary.hidden = true;
      variablesSection.hidden = true;
      variablesList.replaceChildren();
      deploySelectionSection.hidden = true;
      catalogPreviews.replaceChildren();
      resultSection.hidden = true;
      resultStats.hidden = true;
      resultErrors.hidden = true;
      resultWarnings.hidden = true;
      revert.hidden = true;
    }

    async function loadCapabilities() {
      if (typeof api.loadServerSnapshot !== "function") {
        empty.hidden = false;
        showError(copy("snapshotProtocolUnavailable"));
        return;
      }
      busyOperation = "load";
      clearError();
      clearProgress();
      refreshControls();
      try {
        const loaded = await api.loadServerSnapshot();
        if (disposed) return;
        const outcome = inspectServerSnapshotOutcome(loaded);
        setCapabilities(loaded);
        if (outcome.failed || outcome.error) {
          showError(outcome.error || copy("snapshotUnavailable"));
        } else {
          empty.hidden = false;
        }
      } catch (operationError) {
        if (!disposed) {
          showError(operationError instanceof Error
            ? operationError.message
            : copy("snapshotUnavailable"));
        }
      } finally {
        if (!disposed) {
          busyOperation = "";
          refreshControls();
        }
      }
    }

    function downloadSnapshot(documentValue) {
      try {
        const blob = new Blob([JSON.stringify(documentValue, null, 2)], {
          type: "application/json",
        });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = serverSnapshotFilename(descriptionInput.value);
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 0);
      } catch {
        // The bridge result remains visible even if the browser blocks the download.
      }
    }

    async function createSnapshot() {
      if (busyOperation || !capabilities.create) return;
      clearError();
      clearProgress();
      const epoch = ++operationEpoch;
      busyOperation = "create";
      refreshControls();
      try {
        const createVariables = serverSnapshotCreateVariableValues(createVariableRows);
        const outcome = inspectServerSnapshotOutcome(await api.createServerSnapshot({
          description: descriptionInput.value.trim() || undefined,
          vars: Object.keys(createVariables).length > 0 ? createVariables : undefined,
          includeServerSettings: toggles.includeServerSettings.checked,
          includeChannels: toggles.includeChannels.checked,
          includeServerGroups: toggles.includeServerGroups.checked,
          includeServerGroupMembers:
            toggles.includeServerGroups.checked && toggles.includeServerGroupMembers.checked,
          includeChannelGroups: toggles.includeChannelGroups.checked,
          includeIcons: toggles.includeIcons.checked,
        }, updateProgress));
        if (disposed || epoch !== operationEpoch) return;
        if (outcome.cancelled) {
          showOutcome(
            {
              success: true,
              failed: false,
              cancelled: true,
              error: "",
              errors: [],
              warnings: [],
              applyResult: null,
            },
            copy("snapshotCancelled"),
            copy("snapshotCancelRequestFailed"),
          );
          return;
        }
        if (!outcome.success || !outcome.document) {
          showOutcome(
            {
              ...outcome,
              success: false,
              error: outcome.error || copy("snapshotProtocolUnavailable"),
            },
            copy("snapshotCreated"),
            copy("snapshotCreatedFailed"),
          );
          return;
        }
        prepareSnapshotDocument(outcome.document);
        downloadSnapshot(outcome.document);
        showOutcome(outcome, copy("snapshotCreated"), copy("snapshotCreatedFailed"));
      } catch (operationError) {
        if (!disposed && epoch === operationEpoch) {
          showOutcome(
            {
              success: false,
              failed: true,
              error: operationError instanceof Error ? operationError.message : "",
              errors: [],
              warnings: [],
            },
            copy("snapshotCreated"),
            copy("snapshotCreatedFailed"),
          );
        }
      } finally {
        if (!disposed && epoch === operationEpoch) {
          busyOperation = "";
          clearProgress();
          refreshControls();
        }
      }
    }

    async function cancelCreateSnapshot() {
      if (busyOperation !== "create" || cancelRequestPending) return;
      if (typeof api.cancelServerSnapshot !== "function") {
        showError(copy("snapshotProtocolUnavailable"));
        return;
      }
      cancelRequestPending = true;
      clearError();
      progressMessage.textContent = copy("snapshotCancelPending");
      refreshControls();
      try {
        const reply = await api.cancelServerSnapshot();
        if (disposed || busyOperation !== "create") return;
        const payload = snapshotObject(reply?.value) || snapshotObject(reply) || {};
        const outcome = inspectServerSnapshotOutcome(payload);
        if (reply?.error) {
          progressMessage.textContent = copy("snapshotWorking");
          showError(`${copy("snapshotCancelRequestFailed")} ${reply.error}`);
          return;
        }
        if (!outcome.success || outcome.failed) {
          progressMessage.textContent = copy("snapshotWorking");
          showError(outcome.error
            ? `${copy("snapshotCancelRequestFailed")} ${outcome.error}`
            : copy("snapshotCancelRequestFailed"));
          return;
        }
        operationEpoch += 1;
        busyOperation = "";
        clearProgress();
        showOutcome(
          {
            success: true,
            failed: false,
            error: "",
            errors: [],
            warnings: [],
            applyResult: null,
          },
          copy("snapshotCancelled"),
          copy("snapshotCancelRequestFailed"),
        );
      } catch (operationError) {
        if (!disposed && busyOperation === "create") {
          progressMessage.textContent = copy("snapshotWorking");
          const message = operationError instanceof Error ? operationError.message : "";
          showError(message
            ? `${copy("snapshotCancelRequestFailed")} ${message}`
            : copy("snapshotCancelRequestFailed"));
        }
      } finally {
        cancelRequestPending = false;
        if (!disposed) refreshControls();
      }
    }

    async function cancelSnapshotMutation() {
      if (!["deploy", "revert"].includes(busyOperation) || cancelRequestPending) return;
      if (typeof api.cancelServerSnapshot !== "function") {
        showError(copy("snapshotProtocolUnavailable"));
        return;
      }
      cancelRequestPending = true;
      clearError();
      progressMessage.textContent = copy("snapshotCancelPending");
      refreshControls();
      try {
        const reply = await api.cancelServerSnapshot();
        if (disposed || !busyOperation) return;
        const payload = snapshotObject(reply?.value) || snapshotObject(reply) || {};
        const outcome = inspectServerSnapshotOutcome(payload);
        if (reply?.error || (!outcome.success && !outcome.cancelled)) {
          progressMessage.textContent = copy("snapshotWorking");
          showError(reply?.error
            ? `${copy("snapshotCancelRequestFailed")} ${reply.error}`
            : copy("snapshotCancelRequestFailed"));
          return;
        }
        progressMessage.textContent = copy("snapshotCancelPending");
      } catch (operationError) {
        if (!disposed && busyOperation) {
          progressMessage.textContent = copy("snapshotWorking");
          const message = operationError instanceof Error ? operationError.message : "";
          showError(message
            ? `${copy("snapshotCancelRequestFailed")} ${message}`
            : copy("snapshotCancelRequestFailed"));
        }
      } finally {
        cancelRequestPending = false;
        if (!disposed) refreshControls();
      }
    }

    async function loadSnapshotFile(file) {
      if (!file || busyOperation || !capabilities.deploy) return;
      const extensionAllowed = file.name.toLowerCase().endsWith(".json");
      if (!extensionAllowed && file.type !== "application/json") {
        clearSnapshotDocument();
        fileStatus.textContent = copy("snapshotInvalidFile");
        fileStatus.dataset.state = "error";
        showError(copy("snapshotInvalidFile"));
        refreshControls();
        return;
      }
      try {
        const parsed = parseServerSnapshotDocument(await file.text());
        if (!parsed.document) {
          clearSnapshotDocument();
          fileStatus.textContent = copy("snapshotInvalidFile");
          fileStatus.dataset.state = "error";
          showError(copy("snapshotInvalidFile"));
          refreshControls();
          return;
        }
        prepareSnapshotDocument(parsed.document);
        clearError();
        refreshControls();
      } catch {
        clearSnapshotDocument();
        fileStatus.textContent = copy("snapshotInvalidFile");
        fileStatus.dataset.state = "error";
        showError(copy("snapshotInvalidFile"));
        refreshControls();
      }
    }

    async function deploySnapshot() {
      if (busyOperation || !capabilities.deploy || !snapshotDocument) return;
      const compiledDocument = compileServerSnapshotDeployment(snapshotDocument, {
        selection: deploySelection,
        includeReferencedIcons: referencedIconsInput.checked,
        assignServerGroupMembers: assignMembersInput.checked,
      });
      if (!compiledDocument) {
        showError(copy("snapshotSelectContent"));
        return;
      }
      if (typeof window.confirm === "function" && !window.confirm(copy("snapshotApplyConfirmation"))) return;
      clearError();
      clearProgress();
      busyOperation = "deploy";
      refreshControls();
      try {
        const outcome = inspectServerSnapshotOutcome(await api.deployServerSnapshot(
          snapshotDocument,
          {
            conflictResolution: conflict.value,
            variables: { ...snapshotVariables },
            selection: {
              serverCatalogId: deploySelection.serverCatalogId,
              serverGroupsCatalogId: deploySelection.serverGroupsCatalogId,
              channelGroupsCatalogId: deploySelection.channelGroupsCatalogId,
              iconCatalogIds: [...deploySelection.iconCatalogIds],
            },
            includeReferencedIcons: referencedIconsInput.checked,
            assignServerGroupMembers: assignMembersInput.checked,
          },
          updateProgress,
        ));
        if (disposed) return;
        if (outcome.applyResult && outcome.operationId) {
          lastApplyResult = outcome.applyResult;
          lastApplyOperationId = outcome.operationId;
          revert.hidden = !capabilities.revert;
        }
        if (outcome.cancelled) {
          showOutcome(
            {
              ...outcome,
              success: true,
              failed: false,
              error: "",
            },
            copy("snapshotCancelled"),
            copy("snapshotAppliedFailed"),
          );
          return;
        }
        if (!outcome.success || outcome.failed) {
          showOutcome(
            outcome,
            copy("snapshotApplied"),
            copy("snapshotAppliedFailed"),
          );
          return;
        }
        revert.hidden = !lastApplyResult || !lastApplyOperationId || !capabilities.revert;
        showOutcome(outcome, copy("snapshotApplied"), copy("snapshotAppliedFailed"));
      } catch (operationError) {
        if (!disposed) {
          showOutcome(
            {
              success: false,
              failed: true,
              error: operationError instanceof Error ? operationError.message : "",
              errors: [],
              warnings: [],
            },
            copy("snapshotApplied"),
            copy("snapshotAppliedFailed"),
          );
        }
      } finally {
        if (!disposed) {
          busyOperation = "";
          clearProgress();
          refreshControls();
        }
      }
    }

    async function revertSnapshot() {
      if (busyOperation || !capabilities.revert || !lastApplyResult ||
          !lastApplyOperationId) return;
      clearError();
      clearProgress();
      busyOperation = "revert";
      refreshControls();
      try {
        const outcome = inspectServerSnapshotOutcome(
          await api.revertServerSnapshot(lastApplyOperationId, updateProgress),
        );
        if (disposed) return;
        if (outcome.success && !outcome.failed && !outcome.cancelled) {
          lastApplyResult = null;
          lastApplyOperationId = "";
        }
        revert.hidden = !lastApplyResult || !lastApplyOperationId;
        showOutcome(
          outcome.cancelled
            ? {
              ...outcome,
              success: true,
              failed: false,
              error: "",
            }
            : outcome,
          outcome.cancelled ? copy("snapshotCancelled") : copy("snapshotReverted"),
          copy("snapshotRevertedFailed"),
        );
      } catch (operationError) {
        if (!disposed) {
          showOutcome(
            {
              success: false,
              failed: true,
              error: operationError instanceof Error ? operationError.message : "",
              errors: [],
              warnings: [],
            },
            copy("snapshotReverted"),
            copy("snapshotRevertedFailed"),
          );
        }
      } finally {
        if (!disposed) {
          busyOperation = "";
          clearProgress();
          refreshControls();
        }
      }
    }

    back.addEventListener("click", () => closeServerSnapshot());
    createButton.addEventListener("click", () => {
      if (busyOperation === "create") {
        void cancelCreateSnapshot();
      } else {
        void createSnapshot();
      }
    });
    referencedIconsInput.addEventListener("change", () => {
      renderDeployConfiguration();
      refreshControls();
    });
    assignMembersInput.addEventListener("change", () => {
      renderDeployConfiguration();
      refreshControls();
    });
    dropzone.addEventListener("click", () => fileInput.click());
    fileInput.addEventListener("change", () => void loadSnapshotFile(fileInput.files?.[0]));
    deploy.addEventListener("click", deploySnapshot);
    revert.addEventListener("click", revertSnapshot);
    createVariablesAdd.addEventListener("click", () => {
      createVariableRows.push({ name: "", value: "" });
      renderCreateVariables();
      const inputs = createVariablesList.querySelectorAll("[data-create-variable-name]");
      inputs[inputs.length - 1]?.focus({ preventScroll: true });
    });
    progressCancel.addEventListener("click", () => void cancelSnapshotMutation());
    dropzone.addEventListener("dragover", event => {
      if (!event.dataTransfer?.types?.includes("Files")) return;
      event.preventDefault();
      event.stopPropagation();
      dropzone.classList.add("is-dragover");
    });
    dropzone.addEventListener("dragleave", () => dropzone.classList.remove("is-dragover"));
    dropzone.addEventListener("drop", event => {
      event.preventDefault();
      event.stopPropagation();
      dropzone.classList.remove("is-dragover");
      void loadSnapshotFile(event.dataTransfer?.files?.[0]);
    });

    return {
      start() {
        back.focus({ preventScroll: true });
        renderCreateVariables();
        void loadCapabilities();
      },
      dispose() {
        disposed = true;
        root.replaceChildren();
      },
    };
  }

  function closeServerPermissions(restore = true) {
    if (!serverPermissionsWorkspace) return;
    closeMenu();
    permissionPreviews?.dispose();
    permissionPreviews = undefined;
    serverPermissionsWorkspace.destroy();
    serverPermissionsWorkspace = undefined;
    serverPermissionsPanel.hidden = true;
    serverPermissionsPanel.replaceChildren();
    delete serverPermissionsPanel.closest(".screen").dataset.serverPermissionsOpen;
    if (restore) document.getElementById("show-server-info").focus({ preventScroll: true });
  }

  function openServerPermissions() {
    if (!api.canOpenServerPermissions() || serverPermissionsWorkspace) return;
    closeRecording(false);
    dialog.close();
    closeMenu();
    closeServerInformation(false);
    closeServerSnapshot(false);
    closePermissions();
    closeServerIcons(false);
    closeServerBans(false);
    closeServerClientList(false);
    closeTemporaryPasswords(false);
    closePrivilegeKeys(false);
    channelFiles.close();
    permissionPreviews = createServerIconPreviews(api.prepareServerIcon);
    serverPermissionsWorkspace = createPermissionGroupsWorkspace({
      container: serverPermissionsPanel,
      language: api.language(),
      api: {
        readGroupOverview: api.readServerPermissionGroupOverview,
        readGroups: api.readServerPermissionGroups,
        readPermissions: api.readServerPermissions,
        writePermission: api.writeServerPermission,
        createGroup: api.createServerPermissionGroup,
        renameGroup: api.renameServerPermissionGroup,
        deleteGroup: api.deleteServerPermissionGroup,
        setDefaultGroup: api.setServerPermissionDefaultGroup,
        readGroupMembers: api.readServerPermissionGroupMembers,
        removeGroupMember: api.removeServerPermissionGroupMember,
        onGroupsChanged: api.onPermissionGroupsChanged,
        watchPermissionGroups: api.watchPermissionGroups,
        prepareServerIcon: api.prepareServerIcon,
        chooseIcon: choosePermissionIcon,
        openRowMenu: openPermissionRowMenu,
        openOptionsMenu: openPermissionOptionsMenu,
        showIcon: (container, id) => showServerIcon(container, permissionPreviews.get, id),
        notifyError: api.notifyError,
        channels: api.permissionTargetChannels,
        clients: api.permissionTargetClients,
        openChannelPermissions,
        openClientPermissions(client) {
          const live = api.member(client.id);
          if (!live) return;
          openPermissionsWorkspace(
            { kind: "member", id: live.id, uid: live.uid },
            live,
            "client",
          );
        },
        openChannelClientPermissions(client) {
          const live = api.member(client.id);
          if (!live) return;
          openPermissionsWorkspace(
            { kind: "member", id: live.id, uid: live.uid },
            live,
            "channelClient",
          );
        },
      },
      close: () => closeServerPermissions(),
    });
    serverPermissionsPanel.hidden = false;
    serverPermissionsPanel.closest(".screen").dataset.serverPermissionsOpen = "";
  }

  serverPermissionsPanel.addEventListener("keydown", event => {
    if (event.key === "Escape" && !event.defaultPrevented) closeServerPermissions();
  });

  serverInformationPanel.addEventListener("keydown", event => {
    if (event.key === "Escape" && !event.defaultPrevented && !escapeBelongsToPageSizePicker(event)) {
      serverInformation?.back();
    }
  });

  function openServerToolMenu(view, anchor, location, name, content) {
    closeMenu();
    trigger = anchor;
    const box = anchor.getBoundingClientRect();
    menuPoint = location ?? { x: box.left, y: box.bottom };
    menu.dataset.view = view;
    menu.setAttribute("aria-label", name);
    menu.replaceChildren(content);
    menu.hidden = false;
    positionMenu();
    (menu.querySelector("button:not(:disabled)") ?? menu).focus({ preventScroll: true });
  }

  function closeTemporaryPasswords(restore = true) {
    if (!tempPasswordsWorkspace) return;
    if (menu.dataset.view === "temp-password-channel") closeMenu();
    tempPasswordsWorkspace.dispose();
    tempPasswordsWorkspace = undefined;
    tempPasswordsPanel.hidden = true;
    tempPasswordsPanel.replaceChildren();
    delete tempPasswordsPanel.closest(".screen").dataset.serverTempPasswordsOpen;
    if (restore) document.getElementById("show-server-info").focus({ preventScroll: true });
  }

  function openTemporaryPasswords() {
    if (!api.canOpenTemporaryPasswords() || tempPasswordsWorkspace) return;
    closeRecording(false);
    dialog.close();
    closeServerInformation(false);
    closeServerSnapshot(false);
    closeServerPermissions(false);
    closePermissions();
    closeServerIcons(false);
    closeServerBans(false);
    closePrivilegeKeys(false);
    closeServerClientList(false);
    channelFiles.close();
    tempPasswordsWorkspace = createTemporaryPasswords({
      panel: tempPasswordsPanel, api, menuIcon, close: closeTemporaryPasswords, closeMenu,
      openMenu: (anchor, point, name, content) => openServerToolMenu("temp-password-channel", anchor, point, name, content),
    });
    tempPasswordsPanel.hidden = false;
    tempPasswordsPanel.closest(".screen").dataset.serverTempPasswordsOpen = "";
    tempPasswordsWorkspace.start();
  }

  tempPasswordsPanel.addEventListener("keydown", event => {
    if (event.key === "Escape" && !event.defaultPrevented && !event.target.closest("dialog[open]")) tempPasswordsWorkspace?.back();
  });

  function closePrivilegeKeys(restore = true) {
    if (!privilegeKeysWorkspace) return;
    if (menu.dataset.view?.startsWith("privilege-key")) closeMenu();
    privilegeKeysWorkspace.dispose();
    privilegeKeysWorkspace = undefined;
    privilegeKeysPanel.hidden = true;
    privilegeKeysPanel.replaceChildren();
    delete privilegeKeysPanel.closest(".screen").dataset.serverPrivilegeKeysOpen;
    if (restore) document.getElementById("show-server-info").focus({ preventScroll: true });
  }

  function openPrivilegeKeys() {
    if (!api.canOpenPrivilegeKeys() || privilegeKeysWorkspace) return;
    closeRecording(false);
    dialog.close();
    closeServerInformation(false);
    closeServerSnapshot(false);
    closeServerPermissions(false);
    closePermissions();
    closeServerIcons(false);
    closeServerBans(false);
    closeTemporaryPasswords(false);
    closeServerClientList(false);
    channelFiles.close();
    privilegeKeysWorkspace = createPrivilegeKeysWorkspace({
      panel: privilegeKeysPanel, api, menuIcon, close: closePrivilegeKeys, closeMenu,
      openMenu: (anchor, point, name, content) => openServerToolMenu("privilege-key-group", anchor, point, name, content),
    });
    privilegeKeysPanel.hidden = false;
    privilegeKeysPanel.closest(".screen").dataset.serverPrivilegeKeysOpen = "";
    privilegeKeysWorkspace.start();
  }

  privilegeKeysPanel.addEventListener("keydown", event => {
    if (event.key === "Escape" && !event.defaultPrevented && !event.target.closest("dialog[open]")) privilegeKeysWorkspace?.back();
  });

  function closeServerBans(restore = true) {
    if (!serverBansWorkspace) return;
    serverBansWorkspace.dispose();
    serverBansWorkspace = undefined;
    serverBansPanel.hidden = true;
    serverBansPanel.replaceChildren();
    delete serverBansPanel.closest(".screen").dataset.serverBansOpen;
    if (restore) document.getElementById("show-server-info").focus({ preventScroll: true });
  }

  function openServerBans() {
    if (!api.canOpenServerBans() || serverBansWorkspace) return;
    closeRecording(false);
    dialog.close();
    closeServerInformation(false);
    closeServerSnapshot(false);
    closeServerPermissions(false);
    closePermissions();
    closeServerIcons(false);
    closeTemporaryPasswords(false);
    closePrivilegeKeys(false);
    closeServerClientList(false);
    channelFiles.close();
    serverBansWorkspace = createServerBansWorkspace({ panel: serverBansPanel, api, menuIcon, close: closeServerBans });
    serverBansPanel.hidden = false;
    serverBansPanel.closest(".screen").dataset.serverBansOpen = "";
    serverBansWorkspace.start();
  }

  serverBansPanel.addEventListener("keydown", event => {
    if (event.key === "Escape" && !event.defaultPrevented && !event.target.closest("dialog[open]")) serverBansWorkspace?.back();
  });

  function closeServerClientList(restore = true) {
    if (!serverClientListWorkspace) return;
    serverClientListWorkspace.dispose();
    serverClientListWorkspace = undefined;
    serverClientListPanel.hidden = true;
    serverClientListPanel.replaceChildren();
    delete serverClientListPanel.closest(".screen").dataset.serverClientListOpen;
    if (restore) document.getElementById("show-server-info").focus({ preventScroll: true });
  }

  function openServerClientList() {
    if (!api.canOpenServerClientList() || serverClientListWorkspace) return;
    closeRecording(false);
    dialog.close();
    closeMenu();
    closeServerInformation(false);
    closeServerSnapshot(false);
    closeServerPermissions(false);
    closePermissions();
    closeServerIcons(false);
    closeServerBans(false);
    closeTemporaryPasswords(false);
    closePrivilegeKeys(false);
    closeServerClientList(false);
    channelFiles.close();
    serverClientListWorkspace = createServerClientListWorkspace({
      panel: serverClientListPanel,
      api,
      menuIcon,
      close: closeServerClientList,
      openMenu,
      openPermissions: (target, nickname) => openPermissionsWorkspace(
        { ...target, nickname },
        { ...target, nickname },
        "client",
      ),
      chooseClientIcon,
    });
    serverClientListPanel.hidden = false;
    serverClientListPanel.closest(".screen").dataset.serverClientListOpen = "";
    serverClientListWorkspace.start();
  }

  serverClientListPanel.addEventListener("keydown", event => {
    if (
      event.key === "Escape" &&
      !event.defaultPrevented &&
      !event.target.closest("dialog[open]") &&
      !escapeBelongsToPageSizePicker(event)
    ) {
      serverClientListWorkspace?.back();
    }
  });

  function closeServerIcons(restore = true) {
    if (!serverIconsWorkspace) return;
    if (menu.dataset.view === "server-icon-management") closeMenu();
    serverIconsWorkspace.dispose();
    serverIconsWorkspace = undefined;
    serverIconsPanel.hidden = true;
    serverIconsPanel.replaceChildren();
    delete serverIconsPanel.closest(".screen").dataset.serverIconsOpen;
    if (restore) document.getElementById("show-server-info").focus({ preventScroll: true });
  }

  function openServerIcons() {
    if (!api.canOpenServerIcons() || serverIconsWorkspace) return;
    closeRecording(false);
    dialog.close();
    closeServerInformation(false);
    closeServerSnapshot(false);
    closeServerPermissions(false);
    closePermissions();
    closeServerBans(false);
    closeTemporaryPasswords(false);
    closePrivilegeKeys(false);
    closeServerClientList(false);
    channelFiles.close();
    serverIconsWorkspace = createServerIconsWorkspace({
      panel: serverIconsPanel, api, close: closeServerIcons, menuIcon, closeMenu,
      openMenu: (anchor, point, name, content) => openServerToolMenu("server-icon-management", anchor, point, name, content),
    });
    serverIconsPanel.hidden = false;
    serverIconsPanel.closest(".screen").dataset.serverIconsOpen = "";
    serverIconsWorkspace.start();
  }

  serverIconsPanel.addEventListener("keydown", event => {
    if (event.key === "Escape" && !event.defaultPrevented) closeServerIcons();
  });

  function closePermissions() {
    if (permissionWorkspace.hidden) return;
    if (
      menu.dataset.view === "permission-options" ||
      menu.dataset.view === "permission-row" ||
      menu.dataset.view === "permission-icons"
    ) closeMenu();
    permissionPreviews?.dispose();
    permissionPreviews = undefined;
    permissionWorkspace.hidden = true;
    permissionWorkspace.replaceChildren();
    delete permissionWorkspace.closest(".screen").dataset.permissionsOpen;
    if (permissionReturnFocus?.isConnected) permissionReturnFocus.focus({ preventScroll: true });
    permissionReturnFocus = null;
  }
  permissionWorkspace.addEventListener("keydown", event => {
    if (event.key === "Escape" && !event.defaultPrevented) closePermissions();
  });

  function openPermissionRowMenu(event, actions) {
    event.preventDefault();
    event.stopPropagation();
    closeMenu();
    trigger = event.currentTarget;
    const rect = trigger.getBoundingClientRect();
    const fromPointer = event.type === "contextmenu" && (event.clientX || event.clientY);
    menuPoint = { x: fromPointer ? event.clientX : rect.left, y: fromPointer ? event.clientY : rect.bottom };
    menu.dataset.view = "permission-row";
    menu.setAttribute("aria-label", copy("permissionsWorkspace"));
    const entries = section(null, actions);
    entries.querySelector('[data-action="removePermission"]')?.classList.add("is-destructive");
    menu.replaceChildren(entries);
    menu.hidden = false;
    positionMenu();
    (fromPointer ? menu : entries.firstElementChild).focus({ preventScroll: true });
  }

  function openPermissionOptionsMenu(anchor, point, entries) {
    if (!anchor?.isConnected || !entries.length) return;
    closeMenu();
    trigger = anchor;
    menuPoint = {
      x: Math.max(4, point?.x ?? anchor.getBoundingClientRect().right),
      y: Math.max(4, point?.y ?? anchor.getBoundingClientRect().bottom),
    };
    menu.dataset.view = "permission-options";
    menu.setAttribute("aria-label", copy("permissionsWorkspace"));
    const group = section(null, entries);
    menu.replaceChildren(group);
    menu.hidden = false;
    positionMenu();
    group.querySelector("[role]")?.focus({ preventScroll: true });
  }

  async function choosePermissionIcon(anchor, current, select, point, onCancel) {
    if (!anchor.isConnected || typeof api.prepareServerIcon !== "function") return;
    permissionPreviews ??= createServerIconPreviews(api.prepareServerIcon);
    const previews = permissionPreviews;
    closeMenu();
    trigger = anchor;
    activeMenuCancel = typeof onCancel === "function" ? onCancel : null;
    const box = anchor.getBoundingClientRect();
    menuPoint = point
      ? { x: point.x, y: point.y }
      : { x: box.right - 200, y: box.bottom };
    menu.dataset.view = "permission-icons";
    menu.setAttribute("aria-label", copy("serverIcons"));
    const picker = document.createElement("div");
    picker.className = "workspace-icon-picker";
    const header = document.createElement("header");
    const commit = id => {
      activeMenuCancel = null;
      closeMenu(true);
      select(id);
    };
    const clear = button("removeIcon", () => commit(0));
    clear.setAttribute("aria-label", copy("removeIcon"));
    clear.title = copy("removeIcon");
    clear.replaceChildren(menuIcon("item_close"));
    clear.setAttribute("role", "menuitem");
    const files = document.createElement("input");
    files.type = "file";
    files.hidden = true;
    files.accept = "image/png,image/jpeg,image/svg+xml";
    files.multiple = true;
    const upload = button("uploadIcon", () => files.click());
    upload.setAttribute("role", "menuitem");
    upload.setAttribute("aria-label", copy("uploadIcon"));
    upload.title = copy("uploadIcon");
    upload.replaceChildren(menuIcon("upload"));
    header.append(upload, clear, files);
    const status = document.createElement("p");
    status.setAttribute("role", "status");
    status.textContent = copy("loadingIcons");
    const grid = document.createElement("div");
    grid.className = "workspace-icon-picker-grid";
    picker.append(header, status, grid);
    menu.replaceChildren(picker);
    menu.hidden = false;
    positionMenu();
    menu.focus({ preventScroll: true });
    const visible = () => !menu.hidden && picker.isConnected && previews === permissionPreviews;
    async function loadIcons() {
      upload.disabled = true;
      clear.disabled = true;
      grid.replaceChildren();
      status.hidden = false;
      status.textContent = copy("loadingIcons");
      const result = await api.readServerIcons?.();
      if (!visible()) return;
      clear.disabled = false;
      upload.disabled = result == null;
      if (!Array.isArray(result?.icons)) {
        status.textContent = result?.error || copy("iconListUnavailable");
        positionMenu();
        return;
      }
      const ids = [...new Set(result.icons.filter(validIconId))];
      status.hidden = ids.length > 0;
      status.textContent = copy("noIcons");
      for (const id of ids) {
        const item = button("serverIcons", () => commit(id));
        item.setAttribute("role", "menuitemradio");
        item.setAttribute("aria-checked", String(id === current));
        item.setAttribute("aria-label", copy("serverIcons") + " " + id);
        item.title = String(id);
        item.replaceChildren(menuIcon("server_icons"));
        grid.append(item);
        void showServerIcon(item, previews.get, id);
      }
      positionMenu();
    }
    files.addEventListener("change", async () => {
      const selected = Array.from(files.files);
      files.value = "";
      if (!selected.length || !visible()) return;
      upload.disabled = true;
      clear.disabled = true;
      status.hidden = false;
      status.textContent = copy("loadingIcons");
      let failure;
      for (const file of selected) {
        if (!visible()) break;
        try { await uploadServerIcon(file, api.prepareServerIconUpload, previews.signal); }
        catch (error) { failure ??= error; }
      }
      if (!visible()) return;
      await loadIcons();
      if (failure && visible()) {
        status.hidden = false;
        status.textContent = copy("iconUploadFailed") + " " + failure.message;
        positionMenu();
      }
    });
    await loadIcons();
  }

  function chooseClientIcon(anchor, target, current) {
    if (!anchor?.isConnected) return Promise.resolve({ error: copy("unavailable") });
    closeMenu();
    permissionPreviews?.dispose();
    permissionPreviews = createServerIconPreviews(api.prepareServerIcon);
    return new Promise(resolve => {
      void choosePermissionIcon(anchor, current, id => {
        void api.assignServerIcon(target, id).then(resolve).catch(error => {
          resolve({ error: error instanceof Error ? error.message : String(error) });
        });
      }, undefined, () => resolve({ cancelled: true }));
    });
  }

  function chooseChannelIcon(anchor, current) {
    if (!anchor?.isConnected || typeof api.prepareServerIcon !== "function") {
      return Promise.resolve({ error: copy("unavailable") });
    }
    closeMenu();
    permissionPreviews?.dispose();
    permissionPreviews = createServerIconPreviews(api.prepareServerIcon);
    return new Promise(resolve => {
      void choosePermissionIcon(
        anchor,
        current,
        iconId => resolve({ iconId }),
        undefined,
        () => resolve({ cancelled: true }),
      );
    });
  }

  function openPermissionsWorkspace(target, client, scope) {
    closeRecording(false);
    closeServerInformation(false);
    closeServerSnapshot(false);
    closeServerPermissions(false);
    channelFiles.close();
    closeServerIcons(false);
    closeServerBans(false);
    closeTemporaryPasswords(false);
    closePrivilegeKeys(false);
    const wasOpen = !permissionWorkspace.hidden;
    if (!wasOpen) permissionReturnFocus = document.activeElement;
    permissionPreviews?.dispose();
    const previews = createServerIconPreviews(api.prepareServerIcon);
    permissionPreviews = previews;
    const key = scope === "client" ? "clientPermissions" : "channelClientPermissions";
    const targetTitle = scope === "channelClient"
      ? api.channelName(client.cid) + " / " + client.nickname
      : client.nickname;
    const { panel, load } = createClientPermissions({
      client: target, scope, channelId: scope === "channelClient" ? client.cid : undefined,
      language: api.language(), targetTitle,
      targetIcon: "contacts",
      onBack: closePermissions,
      read: api.readClientPermissions, write: api.writeClientPermission,
      openRowMenu: openPermissionRowMenu,
      openOptionsMenu: openPermissionOptionsMenu,
      chooseIcon: choosePermissionIcon,
      showIcon: (container, id) => showServerIcon(container, previews.get, id),
      notify: api.notify,
    });
    const targetIconElement = panel.querySelector(
      ".server-permissions-navigation-title > svg",
    );
    const targetIconId = Number(client.iconId);
    if (targetIconElement && Number.isInteger(targetIconId) && targetIconId > 0) {
      void showServerIcon(targetIconElement, previews.get, targetIconId);
    }
    const header = document.createElement("header");
    const heading = document.createElement("h2");
    heading.id = "permissions-workspace-title";
    heading.tabIndex = -1;
    heading.textContent = document.getElementById("server-name").textContent || copy("permissionsWorkspace");
    const back = button("returnFromPermissions", closePermissions);
    back.title = copy("returnFromPermissions");
    back.setAttribute("aria-label", copy("returnFromPermissions"));
    back.replaceChildren(menuIcon("navigation_back"));
    header.append(back, menuIcon("server"), heading, menuIcon("mode_server_permissions"));
    permissionWorkspace.dataset.scope = scope;
    permissionWorkspace.setAttribute("aria-label", copy(key));
    permissionWorkspace.replaceChildren(header, panel);
    permissionWorkspace.hidden = false;
    permissionWorkspace.closest(".screen").dataset.permissionsOpen = "";
    heading.focus({ preventScroll: true });
    void load();
  }

  function whisperMenu(target) {
    activeMenu.subview = true;
    menu.dataset.view = "whisper-lists";
    const point = menuPoint ? { ...menuPoint } : null;
    const back = menuButton("back", () => {
      displayMenu();
      menu.querySelector('[data-action="addToWhisperlist"]')?.focus({ preventScroll: true });
    }, true);
    const container = document.createElement("div");
    container.className = "workspace-menu-section";
    const create = menuButton("newWhisperlist", () => api.addWhisperTarget(null, target));
    container.append(back, create);
    for (const option of api.whisperLists()) {
      const control = button("addToWhisperlist", () => {
        closeMenu(true);
        if (option.targetMode === "group") {
          openWhisperTypeConfirmation(target, option, point);
          return;
        }
        api.addWhisperTarget(option.id, target);
      });
      control.setAttribute("role", "menuitem");
      control.textContent = option.name;
      control.prepend(menuIcon("mode_server_compact"));
      container.append(control);
    }
    menu.replaceChildren(container);
    positionMenu();
    back.focus({ preventScroll: true });
  }

  function multiWhisperMenu(targets) {
    activeMenu.subview = true;
    menu.dataset.view = "whisper-lists";
    const point = menuPoint ? { ...menuPoint } : null;
    const frozenTargets = freezeMemberTargets(targets)
      .filter(target => !target.isSelf)
      .map(target => ({ kind: "member", id: target.uid, name: target.nickname }));
    const back = menuButton("back", () => {
      displayMenu();
      menu.querySelector('[data-action="addToWhisperlist"]')?.focus({ preventScroll: true });
    }, true);
    const container = document.createElement("div");
    container.className = "workspace-menu-section";
    const create = menuButton("newWhisperlist", () => addWhisperTargets(null, frozenTargets));
    container.append(back, create);
    for (const option of api.whisperLists()) {
      const control = button("addToWhisperlist", () => {
        closeMenu(true);
        if (option.targetMode === "group") {
          openWhisperTypeConfirmation(frozenTargets, option, point);
          return;
        }
        addWhisperTargets(option, frozenTargets);
      });
      control.setAttribute("role", "menuitem");
      control.textContent = option.name;
      control.prepend(menuIcon("mode_server_compact"));
      container.append(control);
    }
    menu.replaceChildren(container);
    positionMenu();
    back.focus({ preventScroll: true });
  }

  function groupMenu(target, kind, options, focusId, message) {
    activeMenu.subview = true;
    menu.dataset.view = kind === "server" ? "server-groups" : "channel-group";
    const scope = kind === "server" ? "serverGroups" : "channelGroups";
    const version = menuVersion;
    const back = menuButton("back", () => {
      displayMenu();
      menu.querySelector("[data-action=" + scope + "]")?.focus({ preventScroll: true });
    }, true);
    const backSection = document.createElement("div");
    backSection.className = "workspace-menu-section workspace-menu-section-titleless";
    backSection.setAttribute("role", "group");
    backSection.append(back);
    const container = document.createElement("div");
    container.className = "workspace-menu-section";
    container.setAttribute("role", "group");
    container.setAttribute("aria-label", copy(scope));
    const title = document.createElement("div");
    title.className = "workspace-menu-section-title";
    title.textContent = copy(scope);
    container.append(title);
    const errorMessage = document.createElement("p");
    errorMessage.className = "workspace-menu-error";
    errorMessage.setAttribute("role", "alert");
    errorMessage.textContent = message || "";
    errorMessage.hidden = !message;
    let pending = false;
    const reloadGroups = async () => {
      if (pending) return;
      pending = true;
      errorMessage.hidden = true;
      try {
        const refreshed = await api.readPermissions(target);
        if (menu.hidden || version !== menuVersion || !container.isConnected) return;
        const latest = refreshed.permissions?.groups?.[kind];
        if (latest) {
          activeMenu.groups = refreshed.permissions.groups;
          groupMenu(target, kind, latest, focusId);
          return;
        }
        groupMenu(target, kind, [], null, refreshed.error || copy("permissionRequestFailed"));
      } catch (error) {
        if (menu.hidden || version !== menuVersion || !container.isConnected) return;
        groupMenu(target, kind, [], null, error instanceof Error ? error.message : copy("permissionRequestFailed"));
      }
    };
    const choiceControls = [];
    const setChecked = (control, checked) => {
      control.setAttribute("aria-checked", String(checked));
      const previousAccessory = control.querySelector(".workspace-menu-accessory");
      const accessory = menuIcon(checked ? "checkbox_checked" : "checkbox_unchecked");
      accessory.classList.add("workspace-menu-accessory");
      if (previousAccessory) previousAccessory.replaceWith(accessory);
      else control.append(accessory);
    };
    const restoreChoices = (states) => {
      for (const { option, checked } of states) {
        option.selected = checked;
        const entry = choiceControls.find(candidate => candidate.option === option);
        if (!entry) continue;
        setChecked(entry.control, checked);
        entry.control.disabled = !option.allowed;
      }
    };
    const applyOptimisticChoices = (option, checked) => {
      if (kind === "server") {
        option.selected = checked;
        setChecked(choiceControls.find(entry => entry.option === option)?.control, checked);
        return;
      }
      for (const entry of choiceControls) {
        entry.option.selected = entry.option === option && checked;
        setChecked(entry.control, entry.option.selected);
      }
    };
    for (const option of options.filter(option => !option.isDefault)) {
      const control = document.createElement("button");
      control.type = "button";
      const toggle = kind === "server";
      control.setAttribute("role", toggle ? "menuitemcheckbox" : "menuitemradio");
      control.setAttribute("aria-checked", String(option.selected));
      control.dataset.group = option.id;
      control.className = "workspace-menu-group-choice";
      control.textContent = option.name;
      control.prepend(groupChoiceIcon(option));
      const accessory = menuIcon(option.selected ? "checkbox_checked" : "checkbox_unchecked");
      accessory.classList.add("workspace-menu-accessory");
      control.append(accessory);
      control.classList.toggle("is-visually-disabled", option.visuallyDisabled === true);
      control.disabled = !option.allowed;
      control.addEventListener("click", async () => {
        if (pending) return;
        pending = true;
        control.disabled = true;
        errorMessage.hidden = true;
        const wasSelected = option.selected;
        const action = toggle ? wasSelected ? "unassignServerGroup" : "assignServerGroup" : "setChannelGroup";
        const value = kind === "channel" && wasSelected
          ? activeMenu.groups?.defaultChannelGroupId
          : option.id;
        if (!value) {
          pending = false;
          control.disabled = !option.allowed;
          return;
        }
        const previousChoices = choiceControls.map(entry => ({
          option: entry.option,
          checked: entry.option.selected,
        }));
        applyOptimisticChoices(option, !wasSelected);
        let result;
        try {
          result = await api.applyAction(target, action, value);
        } catch {
          if (menu.hidden || version !== menuVersion || !container.isConnected) return;
          pending = false;
          restoreChoices(previousChoices);
          return;
        }
        if (menu.hidden || version !== menuVersion || !container.isConnected) return;
        if (!result || result.error) {
          pending = false;
          restoreChoices(previousChoices);
          return;
        }
        pending = false;
        control.disabled = !option.allowed;
        api.refreshDetails(target);
      });
      choiceControls.push({ option, control });
      container.append(control);
    }
    container.append(errorMessage);
    if (message) container.append(menuButton("retryPermissions", reloadGroups, true));
    menu.replaceChildren(backSection, container);
    positionMenu();
    const next = [...container.querySelectorAll("[data-group]:not(:disabled)")].find(node => node.dataset.group === focusId);
    (next || back).focus({ preventScroll: true });
  }

  function singleServerGroupMenu(target, client, options, groupId) {
    activeMenu.subview = true;
    menu.dataset.view = "event-server-group";
    const version = menuVersion;
    const container = document.createElement("div");
    container.className = "workspace-menu-section";
    container.setAttribute("role", "group");
    container.setAttribute("aria-label", copy("serverGroups"));

    const titleRow = document.createElement("div");
    titleRow.className = "workspace-menu-title";
    const name = document.createElement("span");
    name.textContent = client.nickname;
    titleRow.append(
      menuTitleMediaNode(clientMenuTitleMedia(client, "settings_account"), "settings_account"),
      name,
    );
    container.append(titleRow);

    container.append(menuButton("manageServerGroups", () => {
      // Native TS6 opens this server's permission-group workspace while the
      // current connection context remains active.
      openServerPermissions();
    }));

    const currentGroup = options.find(option => option.selected && String(option.id) === String(groupId));
    if (currentGroup) {
      const control = document.createElement("button");
      control.type = "button";
      control.setAttribute("role", "menuitemcheckbox");
      control.setAttribute("aria-checked", "true");
      control.dataset.group = currentGroup.id;
      control.className = "workspace-menu-group-choice";
      control.textContent = currentGroup.name;
      control.prepend(groupChoiceIcon(currentGroup));
      const accessory = menuIcon("checkbox_checked");
      accessory.classList.add("workspace-menu-accessory");
      control.append(accessory);
      control.disabled = !currentGroup.allowed;
      let pending = false;
      const setSingleChecked = checked => {
        control.setAttribute("aria-checked", String(checked));
        const previousAccessory = control.querySelector(".workspace-menu-accessory");
        const nextAccessory = menuIcon(checked ? "checkbox_checked" : "checkbox_unchecked");
        nextAccessory.classList.add("workspace-menu-accessory");
        if (previousAccessory) previousAccessory.replaceWith(nextAccessory);
        else control.append(nextAccessory);
      };
      control.addEventListener("click", async () => {
        if (control.disabled || pending) return;
        pending = true;
        control.disabled = true;
        setSingleChecked(false);
        let result;
        try {
          result = await api.applyAction(target, "unassignServerGroup", currentGroup.id);
        } catch {
          if (menu.hidden || version !== menuVersion || !container.isConnected) return;
          pending = false;
          control.disabled = !currentGroup.allowed;
          setSingleChecked(true);
          return;
        }
        if (menu.hidden || version !== menuVersion || !container.isConnected) return;
        if (!result || result.error) {
          pending = false;
          control.disabled = !currentGroup.allowed;
          setSingleChecked(true);
          return;
        }
        pending = false;
        control.disabled = !currentGroup.allowed;
        currentGroup.selected = false;
        api.refreshDetails(target);
      });
      container.append(control);
    }

    menu.replaceChildren(container);
    positionMenu();
    container.querySelector("[role=menuitemcheckbox]:not(:disabled), [role=menuitem]")?.focus({ preventScroll: true });
  }

  function snapshotGroupsMenu(target, client, kind, options = []) {
    activeMenu.subview = true;
    menu.dataset.view = kind === "server" ? "event-server-groups" : "event-channel-groups";
    const scope = kind === "server" ? "serverGroups" : "channelGroups";
    const back = menuButton("back", () => {
      displayMenu();
      menu.querySelector(`[data-action="${scope}"]`)?.focus({ preventScroll: true });
    }, true);
    const backSection = document.createElement("div");
    backSection.className = "workspace-menu-section workspace-menu-section-titleless";
    backSection.setAttribute("role", "group");
    backSection.append(back);
    const container = document.createElement("div");
    container.className = "workspace-menu-section";
    container.setAttribute("role", "group");
    container.setAttribute("aria-label", copy(scope));
    const title = document.createElement("div");
    title.className = "workspace-menu-title";
    const titleName = document.createElement("span");
    titleName.textContent = `${client.nickname || copy("client")} · ${copy(scope)}`;
    title.append(
      menuTitleMediaNode(clientMenuTitleMedia(client, "settings_account"), "settings_account"),
      titleName,
    );
    title.setAttribute("aria-label", titleName.textContent);
    container.append(title);
    if (!options.length) {
      const unavailable = menuButton("unavailable", () => {}, true);
      unavailable.disabled = true;
      container.append(unavailable);
    } else {
      for (const option of options) {
        const control = document.createElement("button");
        control.type = "button";
        control.setAttribute("role", kind === "server" ? "menuitemcheckbox" : "menuitemradio");
        control.setAttribute("aria-checked", "true");
        control.dataset.group = String(option.id);
        control.className = "workspace-menu-group-choice";
        control.textContent = option.name || `#${option.id}`;
        control.prepend(groupChoiceIcon(option));
        const accessory = menuIcon("checkbox_checked");
        accessory.classList.add("workspace-menu-accessory");
        control.append(accessory);
        control.disabled = true;
        container.append(control);
      }
    }
    menu.replaceChildren(backSection, container);
    positionMenu();
    back.focus({ preventScroll: true });
  }

  function applyManagementResult(menuState, target, item, result) {
    menuState.status = null;
    const actions = result.permissions?.actions ?? [];
    const current = result.channel || result.client || item;
    if (
      target.kind === "member" &&
      current.isSelf === true &&
      actions.includes("toggleChannelCommander") &&
      !menuState.actions.some(entry =>
        Array.isArray(entry)
          ? entry[0] === "channelCommander"
          : entry?.kind === "channelCommander",
      )
    ) {
      const removing = current.isChannelCommander === true;
      const errorKey = removing
        ? "channelCommanderErrorRemove"
        : "channelCommanderErrorGrant";
      const fail = message => {
        const template = copy(errorKey);
        api.notifyError?.(
          template.replace("{msg}", message || copy("permissionRequestFailed")),
          "channelCommander",
        );
      };
      menuState.actions.unshift({
        kind: "channelCommander",
        label: copy("channelCommander"),
        icon: "channel_commander",
        className: removing ? undefined : "channel-commander",
        destructive: removing,
        action() {
          void api.applyAction(
            target,
            "toggleChannelCommander",
            removing ? "0" : "1",
          ).then(result => {
            if (result?.error) fail(result.error);
          }, error => {
            fail(error instanceof Error ? error.message : String(error || ""));
          });
        },
      });
    }
    const editActions = actions.filter(action =>
      ["renameChannel", "editChannelTopic", "editChannelDescription", "editChannel"].includes(action)
    );
    if (editActions.length) menuState.actions.push(["edit", () => api.editChannel(item.id, result)]);
    const groups = result.permissions?.groups;
    menuState.groups = groups;
    const groupControls = ["server", "channel"].filter(kind => canManageGroups(kind, groups?.[kind])).map(kind => [
      kind === "server" ? "serverGroups" : "channelGroups",
      () => groupMenu(target, kind, menuState.groups[kind]),
      true,
    ]);
    for (const scope of result.permissions?.clientPermissionScopes ?? []) {
      groupControls.push([scope === "client" ? "clientPermissions" : "channelClientPermissions",
        () => openPermissionsWorkspace(target, current, scope)]);
    }
    if (actions.includes("deleteChannel")) {
      menuState.actions.push(["deleteChannel", () => managementDialog(target, current, "deleteChannel")]);
    }
    const settings = actions.filter(action =>
      copy(action) &&
      !notificationCenterActions.has(action) &&
      !editActions.includes(action) &&
      action !== "deleteChannel"
    );
    const controls = settings.map(action => {
      if (
        action === "moveMemberHere" &&
        result.permissions?.moveMemberHerePasswordRequired === true
      ) {
        return [
          action,
          () => openMovePasswordPopup({
            title: copy("moveToSelfUser").replace(
              "{name}",
              () => item.nickname || String(item.id),
            ),
            subtitle: copy("moveToSelfPasswordProtected"),
            actionTitle: copy("moveUser"),
            placeholder: copy("channelPassword"),
            operation: password => api.applyAction(target, action, password),
            point: menuPoint,
          }),
        ];
      }
      if (action === "kickFromChannel" || action === "kickFromServer") {
        const kind = action === "kickFromChannel" ? "kick.channel" : "kick.server";
        return [action, () => openMemberMessagePopup(kind, {
          client: item,
          operation: value => api.applyAction(target, action, value),
          onBack: menuState.onBack,
        })];
      }
      return [action, () => managementDialog(target, current, action)];
    });
    const moderation = controls.filter(([action]) => moderationActions.has(action));
    const management = controls.filter(([action]) => !moderationActions.has(action));
    if (groupControls.length) menuState.sections.unshift(["permissions", groupControls]);
    if (moderation.length) {
      const actionIndex = menuState.sections.findIndex(([name]) => name === "actions");
      menuState.sections.splice(actionIndex >= 0 ? actionIndex : menuState.sections.length, 0, ["moderation", moderation]);
    }
    if (management.length) menuState.sections.push(["management", management]);
    return menuState;
  }

  function extendManagementMenu(target, item) {
    const version = menuVersion;
    const read = () => {
      void api.readPermissions(target).then(result => {
        if (menu.hidden || version !== menuVersion) return;
        if (!result || result.error || !result.permissions) {
          activeMenu.status = {
            message: result?.error || copy("permissionRequestFailed"),
            retry: () => {
              if (menu.hidden || version !== menuVersion) return;
              read();
            },
          };
          if (!activeMenu.subview) displayMenu();
          return;
        }
        applyManagementResult(activeMenu, target, item, result);
        if (!activeMenu.subview) displayMenu();
      }).catch(error => {
        if (menu.hidden || version !== menuVersion) return;
        activeMenu.status = {
          message: error instanceof Error ? error.message : copy("permissionRequestFailed"),
          retry: () => {
            if (menu.hidden || version !== menuVersion) return;
            read();
          },
        };
        if (!activeMenu.subview) displayMenu();
      });
    };
    read();
  }
  menu.addEventListener("keydown", event => {
    if (event.key === "Tab") {
      closeMenu();
      return;
    }
    if (event.target instanceof HTMLInputElement) return;
    if (
      (event.key === "Enter" || event.key === " ") &&
      document.activeElement?.tagName === "LI"
    ) {
      event.preventDefault();
      document.activeElement.click();
      return;
    }
    if (event.key === "ArrowRight") {
      const action = document.activeElement?.dataset?.action;
      if (!action || !submenuActions.has(action)) return;
      event.preventDefault();
      document.activeElement.click();
      return;
    }
    if (event.key === "ArrowLeft" && activeMenu?.subview) {
      const back = menu.querySelector('[data-action="back"]:not(:disabled)');
      if (!back) return;
      event.preventDefault();
      back.click();
      return;
    }
    const items = Array.from(menu.querySelectorAll(
      "li[role^=menuitem]:not(:disabled), button[role^=menuitem]:not(:disabled)",
    ));
    if (!items.length) return;
    const current = items.indexOf(document.activeElement);
    const index = {
      ArrowDown: (current + 1) % items.length,
      ArrowUp: (current - 1 + items.length) % items.length,
      Home: 0,
      End: items.length - 1,
    }[event.key];
    if (index === undefined) return;
    event.preventDefault();
    items[index].focus();
  });
  document.addEventListener("pointerdown", event => {
    if (!menu.contains(event.target)) closeMenu();
    if (!memberInputPopup.hidden && !memberInputPopup.contains(event.target)) {
      hideMemberInputPopup();
    }
    if (!deletePopup.hidden && !deletePopup.contains(event.target)) {
      cancelDeleteConfirmation();
    }
    if (!whisperTypePopup.hidden && !whisperTypePopup.contains(event.target)) {
      cancelWhisperTypeConfirmation();
    }
    if (!groupRemovePopup.hidden && !groupRemovePopup.contains(event.target)) {
      cancelGroupRemoveConfirmation();
    }
  });
  document.addEventListener("keyup", event => {
    if (event.key !== "Escape") return;
    if (!memberInputPopup.hidden) {
      event.preventDefault();
      hideMemberInputPopup();
      return;
    }
    if (!whisperTypePopup.hidden) {
      event.preventDefault();
      cancelWhisperTypeConfirmation();
      return;
    }
    if (!deletePopup.hidden) {
      event.preventDefault();
      cancelDeleteConfirmation();
      return;
    }
    if (!menu.hidden) {
      event.preventDefault();
      closeMenu();
    }
  });
  window.addEventListener("resize", () => {
    closeMenu();
    positionMemberInputPopup();
    positionDeleteConfirmation();
    positionWhisperTypeConfirmation();
  });

  function openDialog(title, content, operation, submitKey) {
    closeMenu();
    hideMemberInputPopup();
    heading.textContent = title;
    body.replaceChildren(content);
    footer.replaceChildren(button(operation ? "cancel" : "close", () => dialog.close()));
    if (operation) {
      const primary = button(submitKey);
      primary.type = "submit";
      footer.append(primary);
    }
    submit = operation;
    dialogPending = false;
    if (!dialog.open) dialog.showModal();
  }

  form.addEventListener("submit", event => {
    event.preventDefault();
    if (!submit || dialogPending) return;
    const result = submit();
    if (result && typeof result.then === "function") {
      dialogPending = true;
      void result.then(accepted => {
        dialogPending = false;
        if (accepted && dialog.open) dialog.close();
      }, () => {
        dialogPending = false;
      });
      return;
    }
    if (result) dialog.close();
  });

  dialog.addEventListener("cancel", event => {
    if (dialogPending) event.preventDefault();
  });

  dialog.addEventListener("close", () => {
    if (dialog.open) return;
    dialogPending = false;
    delete dialog.dataset.view;
    mode = null;
    submit = null;
    body.replaceChildren();
  });

  function fieldDialog(
    title,
    prompt,
    type,
    limit,
    submitKey,
    operation,
    { allowEmpty = false, description = "", value = "" } = {},
  ) {
    mode = "field";
    const label = document.createElement("label");
    label.textContent = copy(prompt);
    const input = document.createElement("input");
    input.type = type;
    input.required = !allowEmpty;
    input.autocomplete = "off";
    input.maxLength = limit;
    input.value = value;
    input.setAttribute("aria-describedby", "workspace-dialog-warning");
    label.append(input);
    const warning = document.createElement("p");
    warning.id = "workspace-dialog-warning";
    warning.setAttribute("role", "alert");
    warning.hidden = true;
    const content = document.createDocumentFragment();
    content.append(label);
    if (description) {
      const help = document.createElement("p");
      help.textContent = description;
      content.append(help);
    }
    content.append(warning);
    openDialog(title, content, async () => {
      const value = type === "password" ? input.value : input.value.trim();
      if (!value && !allowEmpty) {
        input.focus();
        return false;
      }
      warning.hidden = true;
      input.removeAttribute("aria-invalid");
      const controls = [...form.querySelectorAll("input, textarea, select, button")];
      const disabled = new Map(controls.map(control => [control, control.disabled]));
      for (const control of controls) control.disabled = true;
      form.setAttribute("aria-busy", "true");
      const outcome = await runFieldDialogOperation(() => operation(value), copy("unavailable"));
      if (!dialog.open || !input.isConnected) return false;
      for (const [control, wasDisabled] of disabled) control.disabled = wasDisabled;
      form.removeAttribute("aria-busy");
      if (outcome.ok) return true;
      warning.textContent = outcome.message;
      warning.hidden = false;
      input.setAttribute("aria-invalid", "true");
      input.focus({ preventScroll: true });
      return false;
    }, submitKey);
    input.focus();
  }

  function serverManagement() {
    if (!api.canOpenServerPermissions() && !api.canOpenServerIcons() && !api.canOpenServerBans() &&
        !api.canOpenServerClientList() &&
        !api.canOpenTemporaryPasswords() && !api.canOpenPrivilegeKeys() &&
        !canOpenServerSnapshot()) return null;
    const content = document.createElement("section");
    content.className = "ts-card ts-widget tsv-bar-v ts-server-management-actions server-management-card";
    content.hidden = true;
    const title = document.createElement("div");
    title.className = "ts-card-subtitle";
    title.textContent = copy("management");
    const tools = document.createElement("div");
    tools.className = "server-management-buttons";
    const configs = [
      [api.canOpenServerPermissions(), "serverPermissions", "mode_server_permissions", openServerPermissions],
      [api.canOpenServerBans(), "serverBans", "mode_server_bans", openServerBans],
      [api.canOpenPrivilegeKeys(), "usePrivilegeKey", "PrivilegeKey", () => openPrivilegeKeyDialog()],
      [api.canOpenPrivilegeKeys(), "privilegeKeys", "PrivilegeKey", openPrivilegeKeys],
      [api.canOpenTemporaryPasswords(), "temporaryPasswords", "lock_opened", openTemporaryPasswords],
      [api.canOpenServerIcons(), "serverIcons", "server_icons", openServerIcons],
      [api.canOpenServerClientList(), "clientList", "groups", openServerClientList],
      [
        canOpenServerSnapshot(),
        "serverSnapshots",
        "settings_addons",
        () => openServerSnapshot(currentServerTitle),
      ],
    ];
    const entries = configs.filter(([enabled]) => enabled).map(([, key, glyph, open]) => {
      const entry = button(key, open);
      entry.prepend(menuIcon(glyph));
      entry.className = "server-icons-entry";
      entry.disabled = true;
      tools.append(entry);
      return { key, entry };
    });
    content.append(title, tools);
    void serverToolCapabilities().then(capabilities => {
      if (!tools.isConnected || !serverInformation) return;
      const enabled = new Set(enabledServerManagementKeys(entries, capabilities));
      content.hidden = enabled.size === 0;
      for (const { key, entry } of entries) {
        const allowed = enabled.has(key);
        entry.disabled = !allowed;
        if (!allowed) entry.remove();
      }
    });
    return content;
  }

  async function serverManagementItems(title) {
    if (!api.canOpenServerPermissions() && !api.canOpenServerIcons() && !api.canOpenServerBans() &&
        !api.canOpenServerClientList() && !api.canOpenTemporaryPasswords() &&
        !api.canOpenPrivilegeKeys() && !canOpenServerSnapshot()) return [];
    const capabilities = await serverToolCapabilities();
    const items = [];
    if (capabilities.usePrivilegeKey) {
      items.push(["usePrivilegeKey", () => openPrivilegeKeyDialog()]);
    }
    if (capabilities.serverPermissions) items.push(["serverPermissions", openServerPermissions]);
    if (capabilities.serverBans) items.push(["showBanList", openServerBans]);
    if (capabilities.privilegeKeys) items.push(["showPrivilegeKeys", openPrivilegeKeys]);
    if (capabilities.temporaryPasswords) items.push(["showTemporaryPasswords", openTemporaryPasswords]);
    if (capabilities.serverIcons) items.push(["serverIcons", openServerIcons]);
    if (capabilities.clientList) items.push(["showClientList", openServerClientList]);
    if (capabilities.serverSnapshots) {
      items.push(["serverSnapshots", () => openServerSnapshot(title)]);
    }
    return items;
  }

  function openServerMenu(event, title, actions, management) {
    openMenu(event, title, "server", actions);
    if (!management) return;
    const opened = activeMenu;
    void management().then(items => {
      if (activeMenu !== opened || !items.length) return;
      opened.sections.push(["management", items]);
      displayMenu();
    });
  }

  async function serverToolCapabilities() {
    if (typeof api.serverMenuCapabilities === "function") {
      const result = await api.serverMenuCapabilities().catch(() => ({}));
      if (result?.capabilities) return result.capabilities;
      return {
        serverPermissions: false,
        serverBans: false,
        privilegeKeys: false,
        usePrivilegeKey: false,
        temporaryPasswords: false,
        serverIcons: false,
        clientList: false,
        serverSnapshots: false,
      };
    }
    const [serverPermissions, bans, passwords, privilegeKeys, icons, clients] = await Promise.all([
      api.canOpenServerPermissions()
        ? Promise.all([
            api.readServerPermissionGroups("serverGroup"),
            api.readServerPermissionGroups("channelGroup"),
          ]).then(results => results.some(result => result?.capabilities?.list === true))
          .catch(() => false)
        : false,
      api.canOpenServerBans() ? api.serverBans({ action: "capabilities" }) : {},
      api.canOpenTemporaryPasswords() ? api.temporaryPasswords({ action: "capabilities" }) : {},
      api.canOpenPrivilegeKeys() ? api.privilegeKeys({ action: "capabilities" }) : {},
      api.canOpenServerIcons() ? api.serverIconManagement() : {},
      api.canOpenServerClientList() ? api.serverClientList({ action: "capabilities" }) : {},
    ]);
    return {
      serverPermissions,
      serverBans: bans.capabilities?.list === true,
      temporaryPasswords: passwords.capabilities?.list === true,
      privilegeKeys: privilegeKeys.capabilities?.list === true || privilegeKeys.capabilities?.create === true,
      usePrivilegeKey: privilegeKeys.capabilities?.use === true,
      serverIcons: icons.allowed === true,
      clientList: clients.capabilities?.list === true,
      serverSnapshots: canOpenServerSnapshot() && typeof api.loadServerSnapshot === "function",
    };
  }

  function syncPassword() {
    passwordSubmit.disabled = passwordPending || passwordInput.value.length === 0;
    passwordInput.readOnly = passwordPending;
    passwordCancel.disabled = passwordPending;
    passwordVisibility.disabled = passwordPending;
  }

  function setPasswordVisibility(visible) {
    passwordInput.type = visible ? "text" : "password";
    passwordVisibility.querySelector("use").setAttribute("href", "/ts-icons.svg#" + (visible ? "visible" : "hidden"));
    passwordVisibility.setAttribute("aria-pressed", String(visible));
    passwordVisibility.setAttribute("aria-label", copy(visible ? "hidePassword" : "showPassword"));
  }

  function placePassword() {
    if (!passwordPanel.open) return;
    const anchor = Array.from(document.querySelectorAll(".channel-item"))
      .find(item => item.dataset.cid === passwordChannel);
    const rect = anchor?.getBoundingClientRect();
    const centered = !rect?.width || !rect?.height;
    const left = passwordPoint?.x ?? (centered ? (innerWidth - passwordPanel.offsetWidth) / 2 : rect.left + 10);
    const top = passwordPoint?.y ?? (centered ? (innerHeight - passwordPanel.offsetHeight) / 2 : rect.bottom + 4);
    passwordPanel.style.left = Math.max(4, Math.min(left, innerWidth - passwordPanel.offsetWidth - 4)) + "px";
    passwordPanel.style.top = Math.max(4, Math.min(top, innerHeight - passwordPanel.offsetHeight - 4)) + "px";
  }

  function closePassword(value) {
    if (!passwordPanel.open) return;
    passwordPanel.close();
    passwordChannel = null;
    passwordPending = false;
    passwordPoint = null;
    passwordInput.value = "";
    passwordError.hidden = true;
    const finish = finishMovePassword;
    finishMovePassword = undefined;
    finish?.(value);
  }

  function promptChannelPassword(channel, point, move = false) {
    closeMenu();
    closePassword();
    passwordChannel = channel.id;
    passwordPoint = point;
    passwordPanel.toggleAttribute("data-file-move", move);
    passwordForm.querySelector("h2").textContent = copy("passwordTitle");
    passwordForm.querySelector(".password-hint").textContent = copy(move ? "moveFilesPasswordHint" : "passwordHint").replace("{channel}", () => channel.name);
    passwordInput.placeholder = copy("password");
    passwordInput.setAttribute("aria-label", copy("password"));
    passwordCancel.querySelector("span").textContent = copy("cancel");
    passwordCancel.querySelector("use").setAttribute("href", "/ts-icons.svg#" + (move ? "item_close" : "window_close"));
    passwordSubmit.textContent = copy(move ? "moveFiles" : "submitPassword");
    setPasswordVisibility(false);
    syncPassword();
    passwordPanel.show();
    placePassword();
    passwordInput.focus({ preventScroll: true });
  }

  function askMovePassword(channel, point, signal) {
    if (signal.aborted) return Promise.resolve(undefined);
    promptChannelPassword(channel, point, true);
    return new Promise(resolve => {
      const abort = () => closePassword();
      finishMovePassword = value => {
        signal.removeEventListener("abort", abort);
        resolve(value);
      };
      signal.addEventListener("abort", abort, { once: true });
    });
  }

  function passwordFailed(cid, reason, invalid) {
    if (!passwordPanel.open || passwordChannel !== cid || finishMovePassword) return false;
    passwordPending = false;
    passwordInput.value = "";
    passwordError.textContent = invalid ? copy("invalidPassword") : reason;
    passwordError.hidden = false;
    syncPassword();
    placePassword();
    passwordInput.focus({ preventScroll: true });
    return true;
  }

  passwordInput.addEventListener("input", syncPassword);
  passwordCancel.addEventListener("click", () => closePassword());
  passwordVisibility.addEventListener("click", () => {
    setPasswordVisibility(passwordInput.type === "password");
    passwordInput.focus({ preventScroll: true });
  });
  passwordForm.addEventListener("submit", event => {
    event.preventDefault();
    if (passwordPending || !passwordInput.value || !passwordChannel) return;
    if (finishMovePassword) {
      closePassword(passwordInput.value);
      return;
    }
    if (api.join(passwordChannel, passwordInput.value)) {
      passwordPending = true;
      syncPassword();
    }
  });
  passwordPanel.addEventListener("keydown", event => {
    if (event.key === "Escape" && !passwordPending) {
      event.preventDefault();
      closePassword();
    }
  });
  document.addEventListener("pointerdown", event => {
    if (!passwordPending && !passwordPanel.contains(event.target)) closePassword();
  });
  window.addEventListener("resize", placePassword);

  function openChannelPermissions(channel) {
    if (!channel?.id || typeof api.readChannelPermissions !== "function") return false;
    closeRecording(false);
    closeMenu();
    closeServerInformation(false);
    closeServerSnapshot(false);
    closeServerPermissions(false);
    closePermissions();
    closeServerIcons(false);
    closeServerBans(false);
    closeServerClientList(false);
    closeTemporaryPasswords(false);
    closePrivilegeKeys(false);
    channelFiles.close();
    permissionPreviews = createServerIconPreviews(api.prepareServerIcon);
    serverPermissionsWorkspace = createPermissionGroupsWorkspace({
      container: serverPermissionsPanel,
      language: api.language(),
      fixedTarget: {
        scope: "channel",
        channelId: String(channel.id),
        name: channel.name || String(channel.id),
      },
      api: {
        readGroupOverview: api.readServerPermissionGroupOverview,
        readGroups: api.readServerPermissionGroups,
        readPermissions: api.readServerPermissions,
        writePermission: api.writeServerPermission,
        readFixedPermissions: (fixedTarget, force) => api.readChannelPermissions(
          { kind: "channel", id: String(fixedTarget.channelId ?? channel.id) },
          fixedTarget.channelId ?? channel.id,
          force,
        ),
        writeFixedPermission: (fixedTarget, edit) => api.writeChannelPermission(
          { kind: "channel", id: String(fixedTarget.channelId ?? channel.id) },
          fixedTarget.channelId ?? channel.id,
          edit,
        ),
        onGroupsChanged: api.onPermissionGroupsChanged,
        watchPermissionGroups: api.watchPermissionGroups,
        prepareServerIcon: api.prepareServerIcon,
        chooseIcon: choosePermissionIcon,
        openRowMenu: openPermissionRowMenu,
        openOptionsMenu: openPermissionOptionsMenu,
        showIcon: (container, id) => showServerIcon(container, permissionPreviews.get, id),
      },
      close: () => closeServerPermissions(),
    });
    serverPermissionsPanel.hidden = false;
    serverPermissionsPanel.closest(".screen").dataset.serverPermissionsOpen = "";
    return true;
  }

  function openCreateChannelMenu(channel, capabilities, mode, returnFocus) {
    const root = mode === "root";
    const nativeMode = root ? 2 : mode === "child" ? 0 : 1;
    const allowsPassword = capabilities?.canCreatePassword === true;
    const enforcesPassword = capabilities?.createPasswordRequired === true;
    const canCreatePermanent = capabilities?.canCreatePermanent === true;
    const canCreateSemiPermanent = capabilities?.canCreateSemiPermanent === true;
    const canSetSortOrder = root && capabilities?.canCreateWithSortOrder === true;
    activeMenu.subview = true;
    menu.dataset.view = "create-channel";
    menu.dataset.channelCreateMode = String(nativeMode);
    delete menu.dataset.channelCreateName;

    const back = menuButton("cancel", () => {
      if (root) {
        closeMenu(true);
        returnFocus?.focus({ preventScroll: true });
        return;
      }
      activeMenu.subview = false;
      delete menu.dataset.view;
      delete menu.dataset.channelCreateMode;
      displayMenu();
      menu.querySelector('[data-action="' + (nativeMode === 0 ? "createSubchannel" : "insertChannelBelow") + '"]')
        ?.focus({ preventScroll: true });
    }, true);
    back.replaceChildren(menuIcon("item_close"), document.createTextNode(copy("cancel")));
    const backSection = document.createElement("div");
    backSection.className = "workspace-menu-section workspace-menu-section-titleless";
    backSection.append(back);

    const form = document.createElement("form");
    form.className = "workspace-menu-create-channel";
    form.noValidate = true;
    let fieldContainer = form;
    let actionContainer = form;
    let createCard = null;
    let dragBlocked = false;
    if (root) {
      const card = document.createElement("div");
      card.className = "ts-card ts-widget workspace-menu-create-card";
      createCard = card;
      const headerRow = document.createElement("div");
      headerRow.className = "ts-create-channel-header workspace-menu-create-header-row";
      const header = document.createElement("h5");
      header.className = "workspace-menu-create-header";
      header.textContent = copy("newChannel");
      const dragIcon = menuIcon("drag_indicator");
      dragIcon.classList.add("ts-create-channel-drag");
      dragIcon.setAttribute("aria-hidden", "true");
      headerRow.append(header, dragIcon);
      const details = document.createElement("div");
      details.className = "ts-create-channel-details workspace-menu-create-details";
      const channelIcon = menuIcon("channel");
      channelIcon.classList.add("ts-create-channel-details-icon");
      channelIcon.setAttribute("aria-hidden", "true");
      fieldContainer = document.createElement("div");
      fieldContainer.className = "ts-create-channel-details-actual workspace-menu-create-details-actual";
      details.append(channelIcon, fieldContainer);
      card.append(headerRow, details);
      form.append(card);
      actionContainer = card;
      fieldContainer.addEventListener("mousedown", () => {
        dragBlocked = true;
        window.addEventListener("mouseup", () => {
          dragBlocked = false;
        }, { once: true });
      });
      fieldContainer.addEventListener("mouseup", () => {
        dragBlocked = false;
      });
    }
    const nameRow = document.createElement("label");
    nameRow.className = "workspace-menu-create-field";
    const nameInput = document.createElement("input");
    nameInput.type = "text";
    nameInput.maxLength = 40;
    nameInput.required = true;
    nameInput.placeholder = copy("channelName");
    nameInput.setAttribute("aria-label", copy("channelName"));
    nameRow.append(nameInput);
    fieldContainer.append(nameRow);

    let passwordInput = null;
    if (allowsPassword) {
      const passwordRow = document.createElement("label");
      passwordRow.className = "workspace-menu-create-field";
      passwordInput = document.createElement("input");
      passwordInput.type = "password";
      passwordInput.required = enforcesPassword;
      passwordInput.placeholder = enforcesPassword ? copy("passwordRequired") : copy("password");
      passwordInput.setAttribute("aria-label", enforcesPassword ? copy("passwordRequired") : copy("password"));
      passwordRow.append(passwordInput);
      fieldContainer.append(passwordRow);
    }

    let permanentToggle = null;
    let semiPermanentToggle = null;
    let channelIsPermanent = canCreatePermanent;
    let channelIsSemiPermanent = canCreateSemiPermanent;
    let temporaryWarning = null;
    const syncTemporaryWarning = () => {
      if (temporaryWarning) {
        temporaryWarning.hidden = channelIsPermanent || channelIsSemiPermanent;
      }
    };
    const addToggle = (key, checked, setter) => {
      const toggle = document.createElement("button");
      toggle.type = "button";
      toggle.className = "workspace-menu-create-toggle";
      toggle.setAttribute("role", "switch");
      toggle.setAttribute("aria-checked", String(checked));
      toggle.append(menuIcon("checkbox_checked"), document.createTextNode(copy(key)));
      const update = value => {
        toggle.setAttribute("aria-checked", String(value));
        toggle.querySelector("use")?.setAttribute(
          "href",
          "/ts-icons.svg#" + (value ? "checkbox_checked" : "checkbox_unchecked"),
        );
        setter(value);
      };
      update(checked);
      toggle.addEventListener("click", () => update(toggle.getAttribute("aria-checked") !== "true"));
      fieldContainer.append(toggle);
      return toggle;
    };
    if (canCreatePermanent) {
      permanentToggle = addToggle("permanent", true, value => {
        channelIsPermanent = value;
        channelIsSemiPermanent = value ? false : canCreateSemiPermanent;
        syncTemporaryWarning();
      });
    } else if (canCreateSemiPermanent) {
      semiPermanentToggle = addToggle("semiPermanent", true, value => {
        channelIsSemiPermanent = value;
        channelIsPermanent = canCreatePermanent;
        syncTemporaryWarning();
      });
    }

    if (!root) {
      const subtitle = document.createElement("p");
      subtitle.className = "workspace-menu-create-subtitle";
      subtitle.textContent = (nativeMode === 0 ? copy("createAsChild") : copy("createBelow")) +
        " '" + (channel.name || "") + "'.";
      fieldContainer.append(subtitle);
    }

    const create = document.createElement("button");
    create.type = "submit";
    create.className = "workspace-menu-create-submit";
    create.textContent = copy("create");
    create.disabled = true;
    create.hidden = canSetSortOrder;
    actionContainer.append(create);

    const placementButtons = [];
    if (canSetSortOrder) {
      const placement = document.createElement("div");
      placement.className = "workspace-menu-create-placement";
      const label = document.createElement("p");
      label.textContent = copy("createAt");
      const row = document.createElement("div");
      row.className = "workspace-menu-create-placement-buttons";
      for (const [placementMode, labelKey] of [["top", "createTop"], ["bottom", "createBottom"]]) {
        const choice = document.createElement("button");
        choice.type = "button";
        choice.className = "workspace-menu-create-submit";
        choice.dataset.placement = placementMode;
        choice.textContent = copy(labelKey);
        choice.disabled = true;
        row.append(choice);
        placementButtons.push(choice);
      }
      placement.append(label, row);
      actionContainer.append(placement);
    }
    temporaryWarning = document.createElement("p");
    temporaryWarning.className = "workspace-menu-create-warning";
    temporaryWarning.textContent = copy("temporaryWarning");
    actionContainer.append(temporaryWarning);
    syncTemporaryWarning();
    if (canSetSortOrder) {
      const hint = document.createElement("p");
      hint.className = "workspace-menu-create-drag-hint";
      hint.textContent = copy("createByDragging");
      actionContainer.append(hint);
    }
    const errorMessage = document.createElement("p");
    errorMessage.className = "workspace-menu-create-error";
    errorMessage.setAttribute("role", "alert");
    errorMessage.hidden = true;
    actionContainer.append(errorMessage);

    let pending = false;
    const canDrag = () => Boolean(
      createCard &&
      canSetSortOrder &&
      !dragBlocked &&
      nameInput.value.length > 0 &&
      (!enforcesPassword || (passwordInput?.value.length ?? 0) > 0)
    );
    const syncValidity = () => {
      const disabled = pending ||
        nameInput.value.length === 0 ||
        (enforcesPassword && (passwordInput?.value.length ?? 0) === 0);
      create.disabled = disabled;
      for (const button of placementButtons) button.disabled = disabled;
      if (createCard) {
        createCard.draggable = canDrag();
        createCard.classList.toggle("allow-drag", createCard.draggable);
      }
    };
    nameInput.addEventListener("input", syncValidity);
    passwordInput?.addEventListener("input", syncValidity);
    nameInput.addEventListener("keydown", event => {
      if (event.key === "Enter" && !event.isComposing) {
        event.preventDefault();
        form.requestSubmit();
      }
    });
    passwordInput?.addEventListener("keydown", event => {
      if (event.key === "Enter" && !event.isComposing) {
        event.preventDefault();
        form.requestSubmit();
      }
    });
    const submitCreate = placement => {
      if (pending ||
          nameInput.value.length === 0 ||
          (enforcesPassword && (passwordInput?.value.length ?? 0) === 0)) return;
      const name = nameInput.value;
      pending = true;
      errorMessage.hidden = true;
      syncValidity();
      void api.createChannel(channel, {
        mode,
        placement,
        name,
        password: passwordInput?.value || "",
        permanent: channelIsPermanent,
        semiPermanent: channelIsSemiPermanent,
      }).then(result => {
        if (menu.hidden || !form.isConnected) return;
        if (!result?.error) {
          closeMenu(true);
          return;
        }
        pending = false;
        errorMessage.textContent = result.error;
        errorMessage.hidden = false;
        syncValidity();
      }).catch(error => {
        if (menu.hidden || !form.isConnected) return;
        pending = false;
        errorMessage.textContent = error instanceof Error ? error.message : String(error);
        errorMessage.hidden = false;
        syncValidity();
      });
    };
    form.addEventListener("submit", event => {
      event.preventDefault();
      submitCreate(canSetSortOrder ? "bottom" : undefined);
    });
    for (const choice of placementButtons) {
      choice.addEventListener("click", () => submitCreate(choice.dataset.placement));
    }
    createCard?.addEventListener("dragstart", event => {
      if (event.target !== createCard || !event.dataTransfer) return;
      if (!canDrag()) {
        event.preventDefault();
        return;
      }
      event.stopPropagation();
      const payload = {
        type: "channel-create",
        name: nameInput.value,
        isPassword: Boolean(passwordInput?.value),
        password: passwordInput?.value || "",
        isPermanent: channelIsPermanent,
        isSemiPermanent: channelIsSemiPermanent,
      };
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/plain", JSON.stringify(payload));
      event.dataTransfer.setData("x-ts-dnd-type/channel-create", "channel-create");
      event.dataTransfer.setData("x-ts-dnd-type-id", "channel-create");
      event.dataTransfer.setData("x-ts-channel-name", payload.name);
      event.dataTransfer.setData("x-ts-channel-ispassword", String(payload.isPassword));
      event.dataTransfer.setData("x-ts-channel-password", payload.password);
      event.dataTransfer.setData("x-ts-channel-ispermanent", String(payload.isPermanent));
      event.dataTransfer.setData("x-ts-channel-issemipermanent", String(payload.isSemiPermanent));
      menu.dataset.channelCreateName = payload.name;
      createCard.classList.add("is-dragging");
    });
    createCard?.addEventListener("dragend", () => {
      createCard.classList.remove("is-dragging");
      api.treeDragEnd?.();
    });

    menu.replaceChildren(backSection, form);
    positionMenu();
    syncValidity();
    queueMicrotask(() => {
      nameInput.focus({ preventScroll: true });
      nameInput.select();
    });
  }

  let serverCreateRequest = 0;
  async function readServerCreateCapabilities() {
    const result = await api.readPermissions({ kind: "server", id: "0" });
    return result?.permissions?.available === true
      ? result.permissions.root
      : undefined;
  }

  async function refreshServerCreateCapabilities() {
    const request = ++serverCreateRequest;
    serverCreateCapabilities = undefined;
    const label = copy("createChannel");
    if (createChannelButton) {
      createChannelButton.disabled = true;
      createChannelButton.setAttribute("aria-label", label);
      createChannelButton.title = label;
      const text = createChannelButton.querySelector("span");
      if (text) text.textContent = label;
    }
    try {
      const capabilities = await readServerCreateCapabilities();
      if (request !== serverCreateRequest) return false;
      serverCreateCapabilities = capabilities;
      if (createChannelButton) {
        createChannelButton.hidden = false;
        createChannelButton.disabled = capabilities?.canCreate !== true;
      }
      return capabilities?.canCreate === true;
    } catch {
      if (request !== serverCreateRequest) return false;
      serverCreateCapabilities = undefined;
      if (createChannelButton) {
        createChannelButton.hidden = true;
        createChannelButton.disabled = true;
      }
      return false;
    }
  }

  function openRootCreateChannelMenu(event) {
    event.preventDefault();
    event.stopPropagation();
    const trigger = event.currentTarget;
    const attachment = freezeMenuAttachment(event);
    const capabilities = serverCreateCapabilities;
    if (capabilities?.canCreate !== true) return false;
    const replay = {
      type: "click",
      clientX: 0,
      clientY: 0,
      currentTarget: trigger,
      attachment,
      preventDefault() {},
      stopPropagation() {},
    };
    openMenu(replay, currentServerTitle || copy("createChannel"), "server", [], [], true);
    openCreateChannelMenu(undefined, capabilities, "root", trigger);
    return true;
  }

  createChannelButton?.addEventListener("click", event => {
    openRootCreateChannelMenu(event);
  });

  function openChannelFiles(channel) {
    if (!api.canBrowseFiles()) return false;
    closeRecording(false);
    closeMenu();
    closeServerInformation(false);
    closeServerSnapshot(false);
    closeServerPermissions(false);
    closePermissions();
    closeServerIcons(false);
    closeServerBans(false);
    closeTemporaryPasswords(false);
    closePrivilegeKeys(false);
    channelFiles.open(channel);
    return true;
  }

  function openChannelInvite(channel) {
    const content = document.createElement("section");
    content.className = "workspace-channel-invite";

    const destination = document.createElement("div");
    destination.className = "workspace-channel-invite-destination";
    const label = document.createElement("span");
    label.textContent = copy("inviteDestination");
    const name = document.createElement("strong");
    name.textContent = channel.name;
    destination.append(label, name);

    const description = document.createElement("p");
    description.textContent = copy("inviteCreateDescription");
    const create = button("createInvite");
    create.className = "workspace-channel-invite-create";
    create.prepend(menuIcon("share"));

    const result = document.createElement("div");
    result.className = "workspace-channel-invite-result";
    result.hidden = true;
    const resultTitle = document.createElement("p");
    resultTitle.textContent = copy("inviteLinkTitle");
    const field = document.createElement("div");
    field.className = "workspace-channel-invite-field";
    const input = document.createElement("input");
    input.type = "url";
    input.readOnly = true;
    input.autocomplete = "off";
    const copyButton = button("inviteCopy", async () => {
      input.focus({ preventScroll: true });
      input.select();
      try {
        await navigator.clipboard.writeText(input.value);
      } catch (_) {
        if (!document.execCommand("copy")) return;
      }
      copyButton.textContent = copy("inviteCopied");
      copyButton.classList.add("is-complete");
    });
    copyButton.prepend(menuIcon("item_copy"));
    const shareButton = button("inviteShare");
    shareButton.prepend(menuIcon("share"));
    field.append(input, copyButton, shareButton);
    const warning = document.createElement("p");
    warning.className = "workspace-channel-invite-warning";
    warning.setAttribute("role", "alert");
    warning.hidden = true;
    result.append(resultTitle, field, warning);
    content.append(destination, description, create, result);

    let inviteUrl = "";
    create.addEventListener("click", async () => {
      try {
        inviteUrl = api.channelInviteUrl(channel);
        if (!inviteUrl) throw new Error(copy("inviteCreateFailed"));
      } catch (error) {
        warning.textContent = error instanceof Error ? error.message : copy("inviteCreateFailed");
        warning.hidden = false;
        result.hidden = false;
        return;
      }
      input.value = inviteUrl;
      warning.hidden = true;
      result.hidden = false;
      destination.hidden = true;
      description.hidden = true;
      create.hidden = true;
      shareButton.hidden = typeof navigator.share !== "function";
      input.focus({ preventScroll: true });
      input.select();
    });

    shareButton.addEventListener("click", async () => {
      if (!inviteUrl || typeof navigator.share !== "function") return;
      try {
        await navigator.share({
          title: channel.name,
          text: copy("inviteDestination"),
          url: inviteUrl,
        });
      } catch (error) {
        if (error?.name === "AbortError") return;
        warning.textContent = error instanceof Error ? error.message : copy("inviteCreateFailed");
        warning.hidden = false;
      }
    });

    openDialog(copy("createInvite"), content, null);
    create.focus({ preventScroll: true });
    return true;
  }

  async function channelContextMenu(event, channel, display = {}) {
    event.preventDefault?.();
    event.stopPropagation?.();
    const trigger = event.currentTarget;
    const attachment = freezeMenuAttachment(event);
    const request = ++channelMenuRequest;
    const replay = {
      type: event.type || "contextmenu",
      clientX: event.clientX,
      clientY: event.clientY,
      currentTarget: trigger,
      attachment,
      preventDefault() {},
      stopPropagation() {},
    };
    if (channel.isRemoved) {
      const unavailable = ["unavailable", () => {}, true];
      openMenu(replay, channel.name, "channel", [unavailable], [], true);
      const action = menu.querySelector('[data-action="unavailable"]');
      if (action) action.disabled = true;
      if (display.channelMenuStatus) {
        activeMenu.status = { message: display.channelMenuStatus };
        displayMenu();
      }
      return;
    }

    let result;
    try {
      result = await api.readPermissions({ kind: "channel", id: channel.id });
    } catch (error) {
      result = { error: error instanceof Error ? error.message : String(error) };
    }
    if (request !== channelMenuRequest) return;
    if (!result || result.error || !result.permissions) {
      const actions = [["showDetails", () => api.showChannel(channel.id)]];
      actions.push(["createInvite", () => openChannelInvite(channel)]);
      openMenu(replay, channel.name, "channel", actions);
      activeMenu.status = {
        message: display.channelMenuStatus || result?.error || copy("permissionRequestFailed"),
        retry: () => {
          closeMenu();
          void channelContextMenu(replay, channel);
        },
      };
      displayMenu();
      return;
    }

    const current = result.channel || channel;
    const capabilities = result.permissions.channel || {};
    const allowedActions = new Set(result.permissions.actions || []);
    const actions = [];
    if (!api.isCurrentChannel(channel.id)) {
      const point = attachment ? { ...attachment } : null;
      actions.push(["joinShort", () => api.join(channel.id, undefined, point)]);
    }
    if (display.findInTree === true) {
      actions.push(["findChannel", () => api.findChannel(channel)]);
    }
    actions.push(["showDetails", () => api.showChannel(channel.id)]);
    if (capabilities.canBrowseFiles === true) {
      actions.push(["browseFiles", () => openChannelFiles(channel)]);
    }
    actions.push(["createInvite", () => openChannelInvite(channel)]);
    if (allowedActions.has("editChannel")) {
      actions.push(["edit", () => api.editChannel(channel.id, result)]);
    }
    const canDelete = capabilities.canDelete === true;
    if (canDelete) {
      const deletePoint = attachment ? { ...attachment } : null;
      actions.push(["deleteChannelAction", event => {
        managementDialog(
          { kind: "channel", id: channel.id },
          current,
          "deleteChannel",
          {
            // Native TS6 reuses the original channel context-menu event when it
            // opens the confirmation, so the popup is anchored to the channel
            // row even though the user clicked the Delete menu entry later.
            point: deletePoint,
            onDeleteClose({ outcome, message, code }) {
              if (outcome === "failure") {
                console.error(
                  "Couldn't delete channel:",
                  `${message || copy("deleteChannelFailed")} ${code ?? "undefined"}`,
                );
              }
              void channelContextMenu(replay, channel, display);
            },
          },
        );
      }]);
    }

    const sections = [];
    if (api.canWhisper()) {
      sections.push(["whispering", [
        ["addToWhisperlist", () => whisperMenu({ kind: "channel", id: channel.id, name: channel.name }), true],
      ]]);
    }
    const management = [];
    if (capabilities.canOpenPermissions === true) {
      management.push(["channelPermissions", () => openChannelPermissions(channel)]);
    }
    if (capabilities.canCreateChild === true) {
      management.push(["createSubchannel", () => openCreateChannelMenu(channel, capabilities, "child"), true]);
    }
    if (capabilities.canInsertBelow === true) {
      management.push(["insertChannelBelow", () => openCreateChannelMenu(channel, capabilities, "below"), true]);
    }
    if (management.length) sections.push(["management", management]);
    sections.push(["tools", [
      ["localRecording", () => {
        if (typeof api.openLocalRecording === "function") api.openLocalRecording(channel);
      }, true],
    ]]);
    openMenu(replay, channel.name, "channel", actions, sections);
    const renderRecordingState = () => {
      const recording = menu.querySelector('[data-action="localRecording"]');
      if (!recording) return;
      recording.querySelector(".workspace-menu-recording-status")?.remove();
      if (typeof api.openLocalRecording !== "function") {
        recording.disabled = true;
        return;
      }
      if (
        typeof localRecordingStatus !== "object" ||
        localRecordingStatus?.isRecording !== true
      ) return;
      const accessory = document.createElement("span");
      accessory.className = "workspace-menu-accessory workspace-menu-recording-status";
      if (localRecordingStatus.isPaused === true) {
        accessory.classList.add("no-pulse", "tsv-icon-recording-paused");
      }
      const icon = menuIcon("status_recording");
      icon.classList.add("tsv-icon-status-recording");
      const label = document.createElement("span");
      label.textContent = copy("recordingActive");
      accessory.append(icon, label);
      recording.append(accessory);
    };
    renderRecordingState();
    activeMenu.permissions = result.permissions;
    if (display.channelMenuStatus) {
      activeMenu.status = { message: display.channelMenuStatus };
      displayMenu();
      renderRecordingState();
    }
  }

  function batchLabel(key, values = {}) {
    const template = copy(key);
    if (typeof template !== "string") return "";
    return template.replace(/\{(\w+)\}/g, (match, name) =>
      Object.hasOwn(values, name) ? String(values[name]) : match
    );
  }

  function memberActionTarget(member) {
    const target = { kind: "member", id: member.id, uid: member.uid };
    return target;
  }

  function resolveMultiTargets(targets, ids) {
    const byId = new Map(targets.map(target => [target.id, target]));
    return ids.map(id => byId.get(String(id))).filter(Boolean);
  }

  function reportMemberBatchFailures(targets, results) {
    const reportableResults = (Array.isArray(results) ? results : [])
      .filter(result => result?.status !== "permissionDenied");
    const failures = memberBatchFailures(targets, reportableResults, {
      permissionDeniedMessage: copy("permissionDenied"),
      fallbackMessage: copy("unavailable"),
      identityRuleFailedMessage: copy("banIdentityRuleFailed"),
      identityRuleLabels: {
        mytsid: copy("banRuleMytsid"),
        name: copy("banRuleName"),
        uid: copy("banRuleUid"),
      },
    });
    for (const failure of failures) {
      api.notifyError?.(failure.message, "member-batch");
    }
  }

  async function runMultiTargetAction(
    action,
    targets,
    password,
    { retainOnFailure = false } = {},
  ) {
    const allowedTargets = resolveMultiTargets(targets, action.allowedTargets.map(target => target.id));
    const deniedTargets = resolveMultiTargets(targets, action.deniedTargets.map(target => target.id));
    const results = await runMemberBatch({
      allowedTargets,
      deniedTargets,
      fallbackMessage: copy("unavailable"),
      operation: target => api.applyAction(
        memberActionTarget(target),
        action.permissionAction,
        password,
      ),
    });
    reportMemberBatchFailures(targets, results);
    if (retainOnFailure) {
      retainFailedMemberTargets(action, results);
      const failure = results.find(result =>
        result.status === "failed" && result.message
      );
      if (failure) throw new Error(failure.message);
    }
    return results;
  }

  function openMultiBanDialog(action, targets) {
    const count = action.allowedTargets.length + action.deniedTargets.length;
    const actionLabel = batchLabel(action.kind, { count });
    const dialogTitle = `${actionLabel} · ${count}`;
    const content = document.createElement("div");
    content.className = "workspace-management-fields";
    const reasonLabel = document.createElement("label");
    reasonLabel.textContent = copy("reason");
    const reason = document.createElement("textarea");
    reason.maxLength = 80;
    reasonLabel.append(reason);
    const banDuration = banDurationControls();
    content.append(reasonLabel, banDuration.element);
    openDialog(dialogTitle, content, async () => {
      const allowedTargets = resolveMultiTargets(
        targets,
        action.allowedTargets.map(target => target.id),
      );
      const deniedTargets = resolveMultiTargets(
        targets,
        action.deniedTargets.map(target => target.id),
      );
      const results = await runMemberBatch({
        allowedTargets,
        deniedTargets,
        fallbackMessage: copy("unavailable"),
        operation: target => api.applyAction(
          memberActionTarget(target),
          "banMember",
          reason.value,
          banDuration.duration(),
        ),
      });
      reportMemberBatchFailures(targets, results);
      return true;
    }, "confirm");
    banDuration.bindPrimary(footer.querySelector("button[type=submit]"));
    reason.focus({ preventScroll: true });
  }

  function multiSelectionMenuSections(plan, targets, onBack) {
    const sections = [];
    for (const sectionPlan of plan.sections) {
      if (sectionPlan.kind === "multi") {
        sections.push(["multi", [{
          kind: "deselect",
          label: copy("deselect"),
          icon: menuIcons.deselect,
          action: api.clearTreeSelection,
        }]]);
        continue;
      }
      if (sectionPlan.kind === "whispering") {
        sections.push(["whispering", [{
          kind: "addToWhisperlist",
          label: copy("addToWhisperlist"),
          icon: menuIcons.addToWhisperlist,
          stay: true,
          action: () => multiWhisperMenu(targets.filter(target => !target.isSelf)),
        }]]);
        continue;
      }
      if (sectionPlan.kind === "chats") {
        const displayCount = sectionPlan.actions[0].displayCount ?? targets.length;
        const chatTargets = resolveMultiTargets(
          targets,
          sectionPlan.actions[0].targets,
        );
        const chatAction = (kind, operation) => {
          const key = kind + "Selected";
          return {
            kind: key,
            label: copy(key),
            icon: menuIcons[key],
            action: () => openMemberMessagePopup(kind, {
              count: displayCount,
              onBack,
              async operation(value) {
                const results = await runMemberBatch({
                  allowedTargets: chatTargets,
                  fallbackMessage: copy("unavailable"),
                  operation: target => operation(target, value),
                });
                reportMemberBatchFailures(targets, results);
              },
            }),
          };
        };
        sections.push(["chats", [chatAction("poke", api.poke), chatAction("message", api.tell)]]);
        continue;
      }
      if (sectionPlan.kind !== "moderation") continue;
      const rows = [];
      for (const action of sectionPlan.actions) {
        const count = action.allowedTargets.length + action.deniedTargets.length;
        const actionLabel = batchLabel(action.kind, { count });
        if (action.kind === "moveSelected") {
          rows.push({
            kind: "moveSelected",
            label: copy("moveSelected"),
            icon: menuIcons.moveSelected,
            action: () => {
              if (action.passwordRequired === true) {
                openMovePasswordPopup({
                  title: copy("moveToSelfTitle"),
                  subtitle: copy("moveToSelfPasswordProtected"),
                  actionTitle: copy("moveUsers"),
                  placeholder: copy("channelPassword"),
                  operation: value => runMultiTargetAction(
                    action,
                    targets,
                    value,
                    { retainOnFailure: true },
                  ),
                  point: menuPoint,
                });
                return;
              }
              void runMultiTargetAction(action, targets);
            },
          });
        } else if (action.kind === "kickSelectedFromChannel") {
          rows.push({
            kind: "kickSelectedFromChannel",
            label: copy("kickFromChannel"),
            icon: menuIcons.kickSelectedFromChannel,
            destructive: true,
            action: () => openMemberMessagePopup("kick.channel", {
              count: targets.length,
              onBack,
              operation: value => runMultiTargetAction(action, targets, value),
            }),
          });
        } else if (action.kind === "kickSelectedFromServer") {
          rows.push({
            kind: "kickSelectedFromServer",
            label: copy("kickFromServer"),
            icon: menuIcons.kickSelectedFromServer,
            destructive: true,
            action: () => openMemberMessagePopup("kick.server", {
              count: targets.length,
              onBack,
              operation: value => runMultiTargetAction(action, targets, value),
            }),
          });
        } else if (action.kind === "banSelected") {
          rows.push({
            kind: "banSelected",
            label: actionLabel,
            icon: menuIcons.banSelected,
            destructive: true,
            action: () => openMultiBanDialog(action, targets),
          });
        }
      }
      if (rows.length) sections.push(["moderation", rows]);
    }
    return sections;
  }

  function openMemberMultiSelectionMenu(event, client, selection) {
    const targets = freezeMemberTargets(selection);
    if (targets.length <= 1) return false;
    event.preventDefault();
    event.stopPropagation();
    closeMenu();
    const request = ++multiSelectionRequest;
    const attachment = freezeMenuAttachment(event);
    const point = {
      type: "contextmenu",
      clientX: event.clientX,
      clientY: event.clientY,
      currentTarget: event.currentTarget,
      target: event.target,
      attachment,
    };
    const ownClient = api.member?.(api.currentClientId?.());
    const ownChannelId = ownClient?.cid ?? targets.find(target => target.isSelf)?.cid ?? null;
    const representativeIncluded = targets.some(target =>
      String(target.id) === String(client.id) &&
      String(target.uid) === String(client.uid)
    );
    const permissionTargets = representativeIncluded ? targets : [...targets, client];
    void Promise.allSettled(
      permissionTargets.map(target => api.readPermissions({
        kind: "member",
        id: target.id,
        uid: target.uid,
      })),
    ).then(results => {
      if (request !== multiSelectionRequest) return;
      const permissions = results.map(result =>
        result.status === "fulfilled" ? result.value : null
      );
      const representativePermissions = representativeIncluded
        ? permissions[targets.findIndex(target =>
            String(target.id) === String(client.id) &&
            String(target.uid) === String(client.uid)
          )]
        : permissions.at(-1);
      const plan = buildMemberMultiSelectionPlan({
        targets,
        permissions: permissions.slice(0, targets.length),
        ownChannelId,
        representativeTargetId: client.id,
        representativeTarget: client,
        representativePermissions,
      });
      const permissionFailed = results.some(result => result.status === "rejected" || result.value?.error);
      const menuEvent = {
        ...point,
        preventDefault() {},
        stopPropagation() {},
      };
      openMenu(
        menuEvent,
        client.nickname,
        "member",
        [],
        multiSelectionMenuSections(plan, targets, () => openMemberMultiSelectionMenu(menuEvent, client, targets)),
      );
      if (permissionFailed && !menu.hidden) {
        activeMenu.status = { message: copy("permissionRequestFailed") };
        displayMenu();
      }
    }).catch(error => {
      console.error("Failed to render the member multi-selection menu", error);
      if (request === multiSelectionRequest) closeMenu();
    });
    return true;
  }

  async function memberContextMenu(event, client, { eventContext = false } = {}) {
    if (client.type !== 0) return false;
    event.preventDefault();
    event.stopPropagation();
    const menuEvent = {
      type: event.type,
      clientX: event.clientX,
      clientY: event.clientY,
      currentTarget: event.currentTarget,
      target: event.target,
      attachment: freezeMenuAttachment(event),
      preventDefault() {},
      stopPropagation() {},
    };
    const onBack = () => {
      if (resolveCurrentClient()) void memberContextMenu(menuEvent, client, { eventContext });
    };
    const buildBaseMenu = () => {
      const canPoke = memberAllowsPermissionHint(
        client,
        MEMBER_PERMISSION_HINT.canBePoked,
      );
      const actions = !client.isSelf ? [
        ...(canPoke
          ? [["poke", () => openMemberMessagePopup("poke", {
            client,
            operation: value => api.poke(client, value),
            onBack,
          })]]
          : []),
        ["changeVolume", () => volumeMenu(client), true],
        ["connectionInfo", () => connectionMenu(client), true],
      ] : [["connectionInfo", () => connectionMenu(client), true]];
      const sections = [];
      if (!client.isSelf) sections.push(["whispering", [
        ["addToWhisperlist", () => whisperMenu({ kind: "member", id: client.uid, name: client.nickname }), true],
      ]]);
      return { actions, sections };
    };
    const currentSelection = api.selectedMembers();
    const selected = currentSelection.length > 1
      ? freezeMemberTargets(currentSelection)
      : currentSelection;
    if (selected.length > 1) {
      openMemberMultiSelectionMenu(menuEvent, client, selected);
      return true;
    }
    let target = { kind: "member", id: client.id, uid: client.uid };
    const resolveCurrentClient = () => {
      const resolver = eventContext
        ? api.eventMemberByIdentity || api.memberByIdentity
        : api.memberByIdentity;
      if (typeof resolver !== "function") return client;
      const liveClient = resolver(client.id, client.uid);
      if (!liveClient) return null;
      client = liveClient;
      target = { kind: "member", id: client.id, uid: client.uid };
      return client;
    };
    let request = 0;
    const readResult = async () => {
      try {
        return await api.readPermissions(target);
      } catch (error) {
        return {
          error: error instanceof Error ? error.message : copy("permissionRequestFailed"),
        };
      }
    };
    let result = null;
    const stateFromResult = () => {
      const base = buildBaseMenu();
      const state = { ...base, status: null, groups: undefined, onBack };
      if (result?.permissions && !result.error) {
        applyManagementResult(state, target, client, result);
      }
      if (client.isSelf === true) {
        const avatar = api.ownAvatarActions?.(client);
        if (avatar && result?.permissions?.member?.canSetAvatar === true) {
          state.actions.push({
            kind: "setServerAvatar",
            label: api.translateKey("client.avatar.set"),
            icon: menuIcons.setServerAvatar,
            action: avatar.choose,
          });
        }
        if (avatar && (avatar.hasAvatar || result?.client?.flagAvatar)) {
          state.actions.push({
            kind: "removeServerAvatar",
            label: api.translateKey("client.avatar.delete"),
            icon: menuIcons.removeServerAvatar,
            destructive: true,
            action: () => openDeleteConfirmation({
              prompt: api.translateKey("client.avatar.delete.warning"),
              back: true,
              operation: avatar.remove,
              onDeleteClose: onBack,
            }),
          });
        }
        state.sections.push(["tools", [{
          kind: "localRecording",
          label: copy("localRecording"),
          icon: menuIcons.localRecording,
          action() {
            if (typeof api.openLocalRecording === "function") api.openLocalRecording();
          },
          recordingStatus: typeof localRecordingStatus === "object"
            ? localRecordingStatus
            : null,
        }]]);
      }
      if (eventContext) {
        const eventActions = [];
        const channelJoinAllowed = typeof api.channelPermissionHints === "function"
          ? channelAllowsPermissionHint(
            { permissionHints: api.channelPermissionHints(client.cid) },
            1,
          )
          : false;
        if (
          client.cid != null &&
          api.isCurrentChannel?.(client.cid) !== true &&
          channelJoinAllowed &&
          typeof api.join === "function"
        ) {
          eventActions.push(["joinMember", () => api.join(client.cid)]);
        }
        if (typeof api.findMember === "function") {
          eventActions.push(["findMember", () => api.findMember(client)]);
        }
        if (eventActions.length) state.sections.push(["actions", eventActions]);
      }
      state.titleMedia = clientMenuTitleMedia(client);
      return state;
    };
    const reload = () => {
      if (menu.hidden) return;
      const retryRequest = ++memberMenuRequest;
      const retryVersion = menuVersion;
      if (!resolveCurrentClient()) {
        closeMenu();
        return;
      }
      void readResult()
        .then(nextResult => {
          if (
            menu.hidden ||
            retryVersion !== menuVersion ||
            retryRequest !== memberMenuRequest
          ) return;
          result = nextResult;
          if (!resolveCurrentClient()) {
            closeMenu();
            return;
          }
          const next = stateFromResult();
          if (!result?.permissions || result.error) {
            next.status = {
              message: result?.error || copy("permissionRequestFailed"),
              retry: reload,
            };
          }
          activeMenu.title = client.nickname;
          activeMenu.titleMedia = next.titleMedia;
          activeMenu.actions = next.actions;
          activeMenu.sections = next.sections;
          activeMenu.status = next.status;
          activeMenu.groups = next.groups;
          if (!activeMenu.subview) displayMenu();
        })
        .catch(error => {
          console.error("Failed to refresh the event member menu", error);
          if (retryVersion === menuVersion && retryRequest === memberMenuRequest) closeMenu();
        });
    };

    if (eventContext) {
      if (!resolveCurrentClient()) return false;
      const state = stateFromResult();
      openMenu(
        menuEvent,
        client.nickname,
        "member",
        state.actions,
        state.sections,
        false,
        state.status,
        state.titleMedia,
      );
      activeMenu.groups = state.groups;
      request = ++memberMenuRequest;
      const version = menuVersion;
      void readResult()
        .then(nextResult => {
          if (
            request !== memberMenuRequest ||
            menu.hidden ||
            version !== menuVersion
          ) return;
          result = nextResult;
          if (!resolveCurrentClient()) {
            closeMenu();
            return;
          }
          const next = stateFromResult();
          if (!result?.permissions || result.error) {
            next.status = {
              message: result?.error || copy("permissionRequestFailed"),
              retry: reload,
            };
          }
          activeMenu.title = client.nickname;
          activeMenu.titleMedia = next.titleMedia;
          activeMenu.actions = next.actions;
          activeMenu.sections = next.sections;
          activeMenu.status = next.status;
          activeMenu.groups = next.groups;
          if (!activeMenu.subview) displayMenu();
        })
        .catch(error => {
          console.error("Failed to load event member permissions", error);
          if (request === memberMenuRequest && version === menuVersion) closeMenu();
        });
      return true;
    }

    closeMenu();
    request = ++memberMenuRequest;
    result = await readResult();
    if (request !== memberMenuRequest) return false;
    if (!resolveCurrentClient()) return false;
    const state = stateFromResult();
    if (!result?.permissions || result.error) {
      state.status = {
        message: result?.error || copy("permissionRequestFailed"),
        retry: reload,
      };
    }
    openMenu(
      menuEvent,
      client.nickname,
      "member",
      state.actions,
      state.sections,
      false,
      state.status,
      state.titleMedia,
    );
    activeMenu.groups = state.groups;
    return true;
  }

  function currentAwayClient() {
    return typeof api.currentSelfClient === "function" ? api.currentSelfClient() : null;
  }

  function showAwayFailure(result) {
    const message = typeof result?.error === "string" && result.error
      ? result.error
      : copy("unavailable");
    const content = document.createElement("p");
    content.textContent = message;
    openDialog(copy("away"), content, null);
  }

  async function toggleAway() {
    const self = currentAwayClient();
    if (!self || typeof api.setAway !== "function") {
      return { failure: "unavailable", error: copy("unavailable") };
    }
    try {
      const result = await api.setAway(self.away !== true);
      return result && typeof result === "object"
        ? result
        : { failure: "unavailable", error: copy("unavailable") };
    } catch (error) {
      return {
        failure: "unavailable",
        error: error instanceof Error ? error.message : copy("unavailable"),
      };
    }
  }

  return {
    label: copy,
    readMemberPermissions(target) {
      return api.readPermissions(target, { talkPowerOnly: true });
    },
    applyAction(target, action, value, duration) {
      return api.applyAction(target, action, value, duration);
    },
    openChannelFiles,
    openLocalRecording,
    closeLocalRecording: closeRecording,
    openRecordingMenu(anchor) {
      return recordingWorkspace?.openMenu(anchor) ?? false;
    },
    updateRecordingContext() {
      recordingWorkspace?.updateContext();
    },
    recordingHotkey,
    toggleAway,
    bindFileTreeDrop: channelFiles.bindTreeDrop,
    channel: channelContextMenu,
    chooseChannelIcon,
    promptChannelPassword,
    passwordFailed,
    openPrivilegeKeyPrompt: options => openPrivilegeKeyDialog("firstJoin", options),
    openPrivilegeKeyDialog,
    closePrivilegeKeyDialog,
    openConnection(event, client) {
      if (client.type !== 0) return false;
      event.preventDefault?.();
      event.stopPropagation?.();
      const attachment = freezeMenuAttachment(event);
      const replay = {
        type: "contextmenu",
        clientX: event.clientX,
        clientY: event.clientY,
        currentTarget: event.currentTarget,
        attachment,
        preventDefault() {},
        stopPropagation() {},
      };
      openMenu(replay, client.nickname, "member", [], [], true);
      connectionMenu(client);
      return true;
    },
    openPrivateChat(client) {
      if (client.type !== 0 || client.isSelf) return false;
      return api.openPrivateChat(client);
    },
    completeChannelJoin(cid) {
      if (cid === passwordChannel && !finishMovePassword) closePassword();
    },
    member(event, client) {
      return memberContextMenu(event, client);
    },
    eventMember(event, client) {
      if (client.type !== 0) return false;
      const liveClient = typeof api.eventMemberByIdentity === "function"
        ? api.eventMemberByIdentity(client.id, client.uid)
        : typeof api.memberByIdentity === "function"
          ? api.memberByIdentity(client.id, client.uid)
        : typeof api.member === "function"
          ? api.member(client.id)
          : null;
      if (!liveClient) return false;
      void memberContextMenu(event, liveClient, { eventContext: true }).catch(error => {
        console.error("Failed to open the event member menu", error);
        closeMenu();
      });
      return true;
    },
    groups(event, client, options) {
      const target = { kind: "member", id: client.id, uid: client.uid };
      const actions = ["server", "channel"].filter(kind => canManageGroups(kind, options[kind])).map(kind => [
        kind === "server" ? "serverGroups" : "channelGroups",
        () => groupMenu(target, kind, activeMenu.groups[kind]),
        true,
      ]);
      if (!actions.length) return;
      openMenu(event, client.nickname, "member", actions);
      activeMenu.groups = options;
    },
    removeMemberGroup(event, client, permissions, group) {
      return removeMemberGroup(event, client, permissions, group);
    },
    async eventServerGroup(event, client, groupId, record) {
      if (client.type !== 0) return false;
      const target = { kind: "member", id: client.id, uid: client.uid };
      openMenu(
        event,
        client.nickname,
        "member",
        [["manageServerGroups", () => {}]],
        [],
        false,
        null,
        clientMenuTitleMedia(client, "settings_account"),
      );
      const result = await api.readPermissions(target);
      if (menu.hidden || !result.permissions?.groups?.server) return false;
      activeMenu.groups = result.permissions.groups;
      singleServerGroupMenu(target, client, result.permissions.groups.server, groupId);
      return true;
    },
    eventServerGroupSnapshot(event, client, groupId) {
      if (client.type !== 0 || client.id == null || !client.uid) return false;
      const target = { kind: "member", id: client.id, uid: client.uid };
      const known = client.serverGroupDetails ?? [];
      const selected = known.some(option => String(option.id) === String(groupId))
        ? known.filter(option => String(option.id) === String(groupId))
        : [{ id: groupId, name: `#${groupId}` }];
      openMenu(event, client.nickname || copy("client"), "member", [
        ["manageServerGroups", () => snapshotGroupsMenu(target, client, "server", known), true],
      ], [], true, null, clientMenuTitleMedia(client, "settings_account"));
      snapshotGroupsMenu(target, client, "server", selected);
      return true;
    },
    showServer(info, fallbackName, { sharedDetail = false } = {}) {
      if (sharedDetail && recordingPanel && !recordingPanel.hidden) return null;
      if (serverInformation) {
        serverInformation.update(info);
        serverInformationPanel.hidden = false;
        return serverInformation;
      }
      closeRecording(false);
      currentServerTitle = String(info?.name || fallbackName || "");
      closeMenu();
      if (dialog.open) dialog.close();
      closeServerSnapshot(false);
      closeServerPermissions(false);
      closePermissions();
      closeServerIcons(false);
      closeServerBans(false);
      closeServerClientList(false);
      closeTemporaryPasswords(false);
      closePrivilegeKeys(false);
      channelFiles.close();
      serverInformation = createServerInformation({
        panel: serverInformationPanel, api, menuIcon, close: closeServerInformation, management: serverManagement,
      });
      serverInformationPanel.hidden = false;
      if (!sharedDetail) serverInformationPanel.closest(".screen").dataset.serverInformationOpen = "";
      serverInformation.start(info, fallbackName || copy("info"));
      return serverInformation;
    },
    serverInformationMode(mode, options = {}) {
      return serverInformation?.setMode(mode, options) ?? null;
    },
    serverMenu(event, title, showInfo, hideDetails) {
      const actions = typeof showInfo === "function" ? [["info", showInfo]] : [];
      if (hideDetails) actions.push(["hideDetails", hideDetails]);
      const self = currentAwayClient();
      if (self && typeof api.setAway === "function") {
        actions.push([
          self.away === true ? "available" : "away",
          () => {
            void toggleAway().then(result => {
              if (result?.error) showAwayFailure(result);
            });
          },
        ]);
        actions.push(["setAwayMessage", () => {
          fieldDialog(
            copy("setAwayMessage"),
            "awayMessage",
            "text",
            80,
            "apply",
            message => api.setAway(true, message),
            {
              allowEmpty: true,
              description: copy("awayMessageDescription"),
              value: typeof self.awayMessage === "string" ? self.awayMessage : "",
            },
          );
        }]);
      }
      if (typeof api.disconnectServer === "function") {
        actions.push(["disconnect", () => api.disconnectServer()]);
      }
      if (!actions.length) return;
      openServerMenu(event, title, actions, () => serverManagementItems(title));
    },
    serverManagementItems,
    openServerMenu,
    updateServer(info) {
      if (typeof info?.name === "string" && info.name) currentServerTitle = info.name;
      if (serverIconsWorkspace && info?.iconId !== undefined) serverIconsWorkspace.updateServerIcon(Number(info.iconId) >>> 0);
      serverInformation?.update(info);
    },
    refreshServerCreation: refreshServerCreateCapabilities,
    completeChannelDrop(name) {
      if (menu.dataset.view !== "create-channel") return false;
      const expected = (menu.dataset.channelCreateName || "").trim();
      if (!expected || expected !== String(name || "").trim()) return false;
      closeMenu(true);
      return true;
    },
    closeMenu,
    closePermissions,
    closeServerPermissions,
    closeServerInformation,
    closeServerSnapshot,
    closeServerIcons,
    closeServerBans,
    closeServerClientList,
    closeTemporaryPasswords,
    closePrivilegeKeys,
    closeChannelFiles: channelFiles.close,
    closeRecording,
    pendingRecordingSave() {
      return recordingSaves.size ? Promise.allSettled(recordingSaves) : null;
    },
    close() {
      serverCreateRequest += 1;
      serverCreateCapabilities = undefined;
      if (createChannelButton) {
        createChannelButton.hidden = true;
        createChannelButton.disabled = true;
      }
      closeMenu();
      hideMemberInputPopup();
      hideDeleteConfirmation();
      hideWhisperTypeConfirmation();
      closePassword();
      closePrivilegeKeyDialog({ restoreFocus: false });
      closePermissions();
      closeServerPermissions(false);
      closeServerInformation(false);
      closeServerSnapshot(false);
      closeServerIcons(false);
      closeServerBans(false);
      closeServerClientList(false);
      closeTemporaryPasswords(false);
      closePrivilegeKeys(false);
      destroyRecording(false);
      channelFiles.reset();
      if (dialog.open) dialog.close();
    },
  };
}
