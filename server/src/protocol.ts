// WebSocket message contracts shared between the browser client and the
// Node.js bridge. JSON messages are sent as text frames; voice is sent as
// binary frames.

import type { ClientPermissionEdit, ClientPermissionReport, ClientPermissionScope } from "./client-permissions.js";
import type { ConnectionInfo, ServerConnectionInfo } from "./connection-info.js";
import type { ChannelFileEntry, ChannelFileFailure } from "./channel-files.js";
import type {
  ChannelPermissionReport,
  GroupPermissionEdit,
  GroupPermissionDefaultIds,
  GroupPermissionGroup,
  GroupPermissionReport,
  GroupPermissionScope,
} from "./server-permissions.js";
import type {
  GroupManagementCapabilities,
  GroupManagementFailure,
  GroupPermissionMember,
} from "./group-management.js";
import type {
  ServerClientListCapabilities,
  ServerClientListEntry,
  ServerClientListOperation,
} from "./server-client-list.js";
import type {
  ServerSnapshotConflictResolution,
  ServerSnapshotCreateOptions,
  ServerSnapshotDeploymentSelection,
  ServerSnapshotDocument,
} from "./server-snapshot.js";
import type {
  ServerSnapshotApplyOutput,
  ServerSnapshotCreateResult,
  ServerSnapshotProgress,
  ServerSnapshotRevertOutput,
} from "./server-snapshot-live.js";

export type PermissionEditFailure =
  | "denied"
  | "timeout"
  | "disconnected"
  | "unavailable"
  | "outcomeUnknown";

export type WhisperGroupKind = "serverGroup" | "channelGroup" | "channelCommander" | "allClients";
export type WhisperGroupRange =
  | "allChannels"
  | "currentChannel"
  | "parentChannel"
  | "allParentChannels"
  | "channelFamily"
  | "parentChannelFamily"
  | "subChannels";

export type WhisperGroupTarget =
  | { kind: "serverGroup" | "channelGroup"; targetId: string; range: WhisperGroupRange }
  | { kind: "channelCommander" | "allClients"; targetId?: never; range: WhisperGroupRange };

export interface WhisperGroups {
  server: TeamSpeakGroupEntry[];
  channel: TeamSpeakGroupEntry[];
}

export type ServerIconTarget =
  | { kind: "server" }
  | { kind: "serverGroup" | "channelGroup" | "channel"; id: string }
  | { kind: "member"; id: number; uid: string }
  | { kind: "clientDatabase"; databaseId: string; uid?: string; nickname?: string };

export interface ServerBanCapabilities {
  list: boolean;
  create: boolean;
  deleteAny: boolean;
  deleteOwn: boolean;
  maxDuration: number;
}

export interface ServerBanFields {
  name: string;
  ip: string;
  myTsId: string;
  uid: string;
  reason: string;
  duration: number;
}

export interface ServerBan extends ServerBanFields {
  id: string;
  created: number;
  author: string;
  own: boolean;
  enforced: number;
}

export type ServerBanOperation =
  | { action: "capabilities" }
  | { action: "list"; offset: number; limit: number }
  | { action: "create"; fields: ServerBanFields; expiresAt?: number }
  | { action: "edit"; id: string; offset: number; limit: number; fields: ServerBanFields; originalDurationRemainder?: number }
  | { action: "delete"; id: string }
  | { action: "clear"; confirmed: true };

export interface TemporaryPasswordCapabilities {
  list: boolean;
  create: boolean;
  deleteAny: boolean;
  deleteOwn: boolean;
}

export interface TemporaryPasswordEntry {
  password: string;
  description: string;
  creator: string;
  own: boolean;
  start: number;
  end: number;
  channelId: string;
}

export type TemporaryPasswordOperation =
  | { action: "capabilities" }
  | { action: "list" }
  | { action: "create"; password: string; description: string; channelId: string; channelPassword: string; duration: number }
  | { action: "delete"; password: string };

export type TemporaryPasswordFailure =
  "denied" | "invalid" | "channelPasswordRequired" | "wrongChannelPassword" | "duplicate" | "unavailable" | "outcomeUnknown";

export interface PrivilegeKeyCapabilities {
  list: boolean;
  create: boolean;
  delete: boolean;
  use: boolean;
}

export interface ServerMenuCapabilities {
  serverPermissions: boolean;
  serverBans: boolean;
  privilegeKeys: boolean;
  usePrivilegeKey: boolean;
  temporaryPasswords: boolean;
  serverIcons: boolean;
  clientList: boolean;
  serverSnapshots: boolean;
}

export interface PrivilegeKeyGroup {
  id: string;
  name: string;
  type: number;
  neededMemberAddPower: number;
  isDefault: boolean;
  iconId?: number;
}

export interface PrivilegeKeyGroups {
  available: boolean;
  memberAddPower?: number;
  server: PrivilegeKeyGroup[];
  channel: PrivilegeKeyGroup[];
}

export type ServerPermissionGroupActionRequest =
  | { scope: GroupPermissionScope; action: "create"; name: string }
  | { scope: GroupPermissionScope; action: "rename"; groupId: string; name: string }
  | { scope: GroupPermissionScope; action: "delete"; groupId: string }
  | {
      scope: GroupPermissionScope;
      action: "setDefault";
      groupId: string;
      field?: "server" | "channel" | "channelAdmin";
    }
  | { scope: GroupPermissionScope; action: "removeMember"; groupId: string; databaseId: string };

export interface PrivilegeKeyEntry {
  key: string;
  type: 0 | 1;
  groupId: string;
  groupName: string;
  groupIconId?: number;
  channelId?: string;
  channelName?: string;
  description: string;
  created: number;
}

export type PrivilegeKeyOperation =
  | { action: "capabilities" }
  | { action: "list" }
  | { action: "create"; type: 0 | 1; groupId: string; channelId?: string; description: string }
  | { action: "delete"; key: string };

export type PrivilegeKeyManagementFailure = "denied" | "invalid" | "unavailable" | "outcomeUnknown";

export interface ServerSnapshotCapabilities {
  create: boolean;
  deploy: boolean;
  revert: boolean;
  createServerSettings: boolean;
  createChannels: boolean;
  createServerGroups: boolean;
  createChannelGroups: boolean;
  manageIcons: boolean;
  assignServerGroupMembers: boolean;
  maxIconBytes: number;
  maxDocumentBytes: number;
}

export type ServerSnapshotOperationOutput =
  | ServerSnapshotCreateResult
  | ServerSnapshotApplyOutput
  | ServerSnapshotRevertOutput;

export type ServerSnapshotResultValue =
  | { capabilities: ServerSnapshotCapabilities }
  | ServerSnapshotCreateResult
  | (ServerSnapshotApplyOutput & { operationId: string })
  | (ServerSnapshotRevertOutput & { operationId: string })
  | {
      success: true;
      cancelled: true;
      operationId: string;
      /** The executor's final output, including partial side effects. */
      result?: ServerSnapshotOperationOutput;
    };

// ---- Client -> Server (JSON) ------------------------------------------------

export type ClientMessage =
  | {
      type: "connect";
      addr: string;
      nickname: string;
      identity?: string;
      serverPassword?: string;
      defaultChannel?: string;
      defaultChannelPassword?: string;
      whisperReceiveMode?: number;
      voiceSequenceFrames?: boolean;
    }
  | { type: "disconnect" }
  | { type: "refresh" }
  | { type: "serverInfo"; refresh?: boolean }
  | { type: "serverWelcome"; requestId: number; action: "capabilities" | "read" }
  | { type: "serverWelcome"; requestId: number; action: "save"; value: string; expected: string }
  | { type: "serverSettings"; requestId: number; action: "read" }
  | { type: "serverSettings"; requestId: number; action: "save"; changes: ServerSettingsValues; expected: ServerSettingsValues;
      passwordChange?: { value: string; expectedRequired: boolean; revision: number } }
  | { type: "privilegeKey"; requestId: number; key: string }
  | { type: "join"; cid: string; password?: string; requestId?: number }
  | { type: "setNickname"; nickname: string; requestId: number }
  | { type: "identityStatus"; requestId: number }
  | { type: "identityCreate"; requestId: number }
  | { type: "identityInspect"; requestId: number; identities: string[] }
  | { type: "improveIdentity"; requestId: number; targetLevel: number }
  | { type: "cancelIdentityImprove"; requestId: number }
  | { type: "chat"; targetMode: number; target: string; message: string; requestId?: number; uid?: string }
  | { type: "poke"; clid: number; message: string; requestId?: number; uid?: string }
  | { type: "itemDetails"; target: WorkspaceTarget; requestId: number; includePermissions?: boolean; talkPowerOnly?: boolean }
  | {
      type: "itemAction";
      target: WorkspaceTarget;
      requestId: number;
      action: WorkspaceAction;
      value?: string;
      duration?: number;
      args?: WorkspaceCreateChannelOptions;
      channelEdit?: WorkspaceChannelEditDraft;
    }
  | { type: "clientPermissions"; target: WorkspaceClientTarget; requestId: number; scope: ClientPermissionScope; channelId?: string }
  | { type: "clientPermissionEdit"; target: WorkspaceClientTarget; requestId: number; scope: ClientPermissionScope; channelId?: string; edit: ClientPermissionEdit }
  | { type: "channelPermissions"; requestId: number; channelId: string }
  | { type: "channelPermissionEdit"; requestId: number; channelId: string; edit: GroupPermissionEdit }
  | { type: "serverIcons"; requestId: number }
  | { type: "prepareServerIcon"; requestId: number; iconId: number }
  | { type: "prepareServerIconUpload"; requestId: number; iconId: number; size: number }
  | { type: "serverIconManagement"; requestId: number; groups?: true }
  | { type: "assignServerIcon"; requestId: number; target: ServerIconTarget; iconId: number }
  | { type: "deleteServerIcon"; requestId: number; iconId: number }
  | { type: "serverPermissionGroups"; requestId: number; scope: GroupPermissionScope }
  | ({ type: "serverPermissionGroupAction"; requestId: number } & ServerPermissionGroupActionRequest)
  | { type: "serverPermissionMembers"; requestId: number; scope: GroupPermissionScope; groupId: string }
  | { type: "watchPermissionGroups"; active: boolean }
  | { type: "serverPermissions"; requestId: number; scope: GroupPermissionScope; groupId: string }
  | { type: "serverPermissionEdit"; requestId: number; scope: GroupPermissionScope; groupId: string; edit: GroupPermissionEdit }
  | { type: "serverBans"; requestId: number; operation: ServerBanOperation }
  | { type: "serverClientList"; requestId: number; operation: ServerClientListOperation }
  | { type: "serverTempPasswords"; requestId: number; operation: TemporaryPasswordOperation }
  | { type: "privilegeKeys"; requestId: number; operation: PrivilegeKeyOperation }
  | { type: "serverMenuCapabilities"; requestId: number }
  | { type: "serverSnapshot/capabilities"; requestId: number }
  | {
      type: "serverSnapshot/create";
      requestId: number;
      operationId: string;
      options: ServerSnapshotCreateOptions;
    }
  | {
      type: "serverSnapshot/apply";
      requestId: number;
      operationId: string;
      document: ServerSnapshotDocument;
      variables?: Record<string, string>;
      conflictResolution: ServerSnapshotConflictResolution;
      selection?: ServerSnapshotDeploymentSelection;
      includeReferencedIcons?: boolean;
      assignServerGroupMembers?: boolean;
    }
  | { type: "serverSnapshot/cancel"; requestId: number; operationId: string }
  | { type: "serverSnapshot/revert"; requestId: number; operationId: string }
  | { type: "serverConnectionInfo"; requestId: number }
  | { type: "connectionInfo"; target: WorkspaceMemberTarget; requestId: number }
  | { type: "readChannelFiles" | "createChannelFolder"; target: { kind: "channel"; id: string }; path: string; password?: string; requestId: number }
  | {
      type: "moveChannelFile";
      target: { kind: "channel"; id: string };
      path: string;
      destinationPath: string;
      destinationChannelId?: string;
      password?: string;
      destinationPassword?: string;
      requestId: number;
    }
  | { type: "deleteChannelFile"; target: { kind: "channel"; id: string }; path: string; additionalPaths?: string[]; password?: string; requestId: number }
  | { type: "prepareChannelDownload"; target: { kind: "channel"; id: string }; path: string; password?: string; requestId: number; resumable?: true; offset?: number; fileVersion?: string }
  | { type: "prepareChannelUpload"; target: { kind: "channel"; id: string }; path: string; password?: string; requestId: number; size: number; resumable?: true; uploadId?: string }
  | { type: "prepareClientAvatarUpload"; requestId: number; size: number; contentType: "image/png" | "image/jpeg" }
  | { type: "deleteClientAvatar"; requestId: number }
  | { type: "pauseChannelUpload"; requestId: number }
  | { type: "discardPausedChannelUpload"; uploadId: string }
  | { type: "cancelChannelDownload"; requestId: number }
  | { type: "setChannelTransferLimits"; requestId: number; uploadBps: number; downloadBps: number }
  | { type: "whisperGroups"; requestId: number }
  | {
      type: "setWhisperTargets";
      requestId: number;
      route: number;
      clientUids: string[];
      channelIds: string[];
      group?: WhisperGroupTarget;
    }
  | { type: "setWhisperReceiveMode"; requestId: number; mode: number }
  | {
      type: "treeDrop";
      requestId: number;
      destination: string;
      members: { id: number; uid: string }[];
      channels?: string[];
      placement?: "before" | "after" | "inside";
    }
  | {
      type: "audioState";
      requestId?: number;
      client_input_muted?: boolean;
      client_output_muted?: boolean;
      client_is_recording?: boolean;
      client_input_hardware?: boolean;
      client_output_hardware?: boolean;
    }
  | { type: "setAway"; requestId: number; away: boolean; message?: string }
  | { type: "micState"; muted: boolean }
  | { type: "startTalking" }
  | { type: "stopTalking" };

// ---- Server -> Client (JSON) ------------------------------------------------

export interface ChannelEntry {
  id: string;
  parentID: string;
  name: string;
  namePhonetic?: string;
  topic?: string;
  description?: string;
  maxClients?: number;
  maxFamilyClients?: number;
  maxClientsUnlimited?: boolean;
  maxFamilyClientsUnlimited?: boolean;
  maxFamilyClientsInherited?: boolean;
  codec?: number;
  codecQuality?: number;
  codecLatencyFactor?: number;
  /** Raw channel_codec_is_unencrypted value from TS3. */
  codecIsUnencrypted?: boolean;
  encrypted?: boolean;
  passwordProtected?: boolean;
  permanent?: boolean;
  semiPermanent?: boolean;
  subscribed?: boolean;
  isDefault?: boolean;
  forcedSilence?: boolean;
  /** Live channel permission `i_channel_needed_join_power`; absent means 0. */
  neededJoinPower?: number;
  neededTalkPower?: number;
  neededModifyPower?: number;
  neededDeletePower?: number;
  iconId?: string;
  bannerUrl?: string;
  bannerGfxUrl?: string;
  bannerMode?: number;
  order?: string;
  deleteDelay?: number;
  storageQuota?: number;
  permissionHints?: string;
  uniqueIdentifier?: string;
}

export interface TeamSpeakGroupEntry {
  id: string;
  name: string;
  kind: "server" | "channel";
  type: number;
  iconId?: number;
  sortId?: string;
  nameMode?: number;
  /** Explicit group icon supplied by the server. Never synthesized from iconId. */
  iconUrl?: string;
  /** Native TS6 field name for the same explicit group icon. */
  icon_url?: string;
}

export interface ClientEntry {
  id: number;
  nickname: string;
  cid: string;
  uid: string;
  type: number;
  serverGroups: string[];
  isSelf: boolean;
  talking: boolean;
  channelGroupId?: string;
  channelGroupInheritedChannelId?: string;
  connectedMs?: number;
  createdAt?: number;
  lastConnected?: number;
  totalConnections?: number;
  location?: string;
  hasMyTeamSpeak?: boolean;
  myTeamSpeakId?: string;
  myTeamSpeakAvatar?: string;
  userTag?: string;
  metaData?: string;
  description?: string;
  nicknamePhonetic?: string;
  platform?: string;
  version?: string;
  away?: boolean;
  awayMessage?: string;
  inputMuted?: boolean;
  outputMuted?: boolean;
  outputOnlyMuted?: boolean;
  inputHardware?: boolean;
  outputHardware?: boolean;
  inputDeactivated?: boolean;
  isRecording?: boolean;
  isStreaming?: boolean;
  talkPower?: number;
  isTalker?: boolean;
  /** Unix timestamp in seconds while a Talk Power request is pending. */
  talkRequest?: number | boolean;
  isPrioritySpeaker?: boolean;
  iconId?: string;
  isChannelCommander?: boolean;
  isContact?: boolean;
  badges?: string[];
  signedBadges?: string[];
  flagAvatar?: string;
  avatarUrl?: string;
  permissionHints?: string;
  neededServerQueryViewPower?: number;
  monthBytesUploaded?: number;
  monthBytesDownloaded?: number;
  totalBytesUploaded?: number;
  totalBytesDownloaded?: number;
  unreadMessages?: number;
  idleTime?: number;
  talkRequestMsg?: string;
  integrations?: string;
  activeIntegrationsInfo?: string;
  volumeModificator?: number;
  defaultChannel?: string;
  defaultToken?: string;
  dbId?: string;
}

export type WorkspaceMemberTarget = { kind: "member"; id: number; uid?: string };
export type WorkspaceClientTarget =
  | WorkspaceMemberTarget
  | { kind: "clientDatabase"; databaseId: string; uid?: string; nickname?: string };
export type WorkspaceRootTarget = { kind: "server"; id: "0" };
export type WorkspaceServerTarget = WorkspaceRootTarget;
export type WorkspaceTarget = WorkspaceRootTarget | { kind: "channel"; id: string } | WorkspaceMemberTarget;
export type WorkspaceAction =
  | "createChannel" | "createTemporaryChannel" | "createPermanentChannel"
  | "renameChannel" | "editChannelTopic" | "editChannelDescription" | "editChannel" | "deleteChannel"
  | "moveMemberHere" | "kickFromChannel" | "kickFromServer" | "banMember"
  | "assignServerGroup" | "unassignServerGroup" | "setChannelGroup"
  | "editClientDescription"
  | "requestTalkPower" | "cancelTalkPower" | "grantTalkPower" | "rejectTalkPower"
  | "toggleChannelCommander";
export type WorkspaceChannelCodec = 0 | 1 | 2 | 3 | 4 | 5;
export type WorkspaceChannelType = "permanent" | "semiPermanent" | "temporary";
export type WorkspaceChannelEditField =
  | "name" | "namePhonetic" | "topic" | "description" | "password"
  | "bannerGfxUrl" | "bannerMode" | "iconId"
  | "codec" | "codecQuality" | "codecIsUnencrypted"
  | "neededJoinPower" | "neededTalkPower"
  | "permanent" | "semiPermanent" | "isDefault" | "deleteDelay"
  | "maxClients" | "maxClientsUnlimited"
  | "maxFamilyClients" | "maxFamilyClientsUnlimited" | "maxFamilyClientsInherited"
  | "storageQuota";
export interface WorkspaceChannelEditDraft {
  name?: string;
  namePhonetic?: string;
  topic?: string;
  description?: string;
  password?: string;
  bannerGfxUrl?: string;
  bannerMode?: 0 | 1 | 2;
  iconId?: number;
  codec?: WorkspaceChannelCodec;
  codecQuality?: number;
  codecIsUnencrypted?: boolean;
  neededJoinPower?: number;
  neededTalkPower?: number;
  permanent?: boolean;
  semiPermanent?: boolean;
  isDefault?: boolean;
  deleteDelay?: number;
  maxClients?: number;
  maxClientsUnlimited?: boolean;
  maxFamilyClients?: number;
  maxFamilyClientsUnlimited?: boolean;
  maxFamilyClientsInherited?: boolean;
  storageQuota?: number;
}
export type WorkspaceChannelEditPropertyErrorField = WorkspaceChannelEditField | "flush" | "-1";
export interface WorkspaceChannelEditPropertyError {
  field: WorkspaceChannelEditPropertyErrorField;
  /** Native TeamSpeak channel property name when the failure is field-specific. */
  property?: string;
  code?: number;
  message: string;
}
export interface WorkspaceChannelEditResult {
  /** Full submitted draft, matching the native setChannelProperties result. */
  properties: WorkspaceChannelEditDraft;
  appliedFields: WorkspaceChannelEditField[];
  propertyErrors: WorkspaceChannelEditPropertyError[];
  outcomeUnknown?: true;
}
export type WorkspaceBanIdentityField = "mytsid" | "name" | "uid";
export interface WorkspaceBanIdentityRuleResult {
  field: WorkspaceBanIdentityField;
  /** The rule was selected from the live target and reached the send path. */
  attempted: boolean;
  succeeded: boolean;
  code?: number;
  error?: string;
  outcomeUnknown?: true;
}
export interface WorkspaceBanMemberResult {
  /** The base banclient result is authoritative for whether the member was banned. */
  baseSucceeded: boolean;
  /** Fixed order myTS ID, nickname, UID. Unattempted rules remain explicit. */
  identityRules: WorkspaceBanIdentityRuleResult[];
  outcomeUnknown?: true;
}
export interface WorkspaceChannelEditingPermissions {
  available: boolean;
  fields: WorkspaceChannelEditField[];
  /** Hidden backend action exposed only to clients with channel permission access. */
  canModifyJoinPower: boolean;
  codecs: WorkspaceChannelCodec[];
  types: WorkspaceChannelType[];
  maxCodecQuality?: number;
  fileTransfer: boolean;
  codecEncryptionMode?: number;
}
export interface WorkspaceCreateChannelOptions {
  /** TeamSpeak root channel parent is always "0". */
  parentId?: string;
  /** "0" creates at the top; omission creates at the bottom. */
  order?: string;
  name: string;
  password?: string;
  permanent?: boolean;
  semiPermanent?: boolean;
}
export interface WorkspaceRootPermissions {
  canCreate: boolean;
  canCreateWithSortOrder: boolean;
  canCreatePassword: boolean;
  createPasswordRequired: boolean;
  canCreatePermanent: boolean;
  canCreateSemiPermanent: boolean;
  canCreateTemporary: boolean;
}
export interface WorkspaceChannelPermissions {
  canBrowseFiles: boolean;
  canModify: boolean;
  canDelete: boolean;
  canOpenPermissions: boolean;
  canCreateChild: boolean;
  canInsertBelow: boolean;
  canCreatePassword: boolean;
  createPasswordRequired: boolean;
  canCreatePermanent: boolean;
  canCreateSemiPermanent: boolean;
  canCreateTemporary: boolean;
  editing?: WorkspaceChannelEditingPermissions;
}
export interface WorkspaceMemberPermissions {
  canBeKickedFromServer: boolean;
  canBeKickedFromChannel: boolean;
  canBeBanned: boolean;
  canBeMoved: boolean;
  canReceiveTextMessages: boolean;
  canBePoked: boolean;
  canSetAvatar?: boolean;
  canBeWhispered: boolean;
  canBeComplained: boolean;
  canJoinChannel: boolean;
  /** True only when the live b_client_ban_create value is exactly "1". */
  canCreateBanIdentities: boolean;
  /**
   * True only for another live client in the current channel with a pending
   * Talk Power request when the connection's b_client_set_flag_talker value is
   * exactly "1". This gates both grantTalkPower and rejectTalkPower.
   */
  canGrantTalkPower: boolean;
}
export interface WorkspaceGroupOption {
  id: string;
  /** TeamSpeak's group name from the live group or assignment query. */
  name: string;
  selected: boolean;
  /** Add/remove permission for a server group, or switch permission for a channel group. */
  allowed: boolean;
  isDefault?: boolean;
  /** Live TS3 group metadata consumed by the native-style group icon renderer. */
  iconId?: number;
  /** Safely filtered explicit group icon URL from the live TS3 group metadata. */
  iconUrl?: string;
  sortId?: string;
  nameMode?: number;
  permanent?: boolean;
  type?: number | null;
  /** Channel whose direct assignment is inherited by this member, when applicable. */
  inheritedChannelId?: string;
  /** Native menu uses muted text for the current resolved channel group. */
  visuallyDisabled?: boolean;
}
export interface WorkspaceGroups {
  /** False means authoritative choices were unavailable and no group writes are offered. */
  available: boolean;
  server: WorkspaceGroupOption[];
  channel: WorkspaceGroupOption[];
  /** Default channel group used when the selected non-default group is unchecked. */
  defaultChannelGroupId?: string;
  /** Whether the actor may reset this member to the default channel group. */
  canResetChannelGroup?: boolean;
}
export interface WorkspacePermissions {
  available: boolean;
  actions: WorkspaceAction[];
  /**
   * True when moving a member into this client's own channel requires the
   * channel password because the client lacks b_channel_join_ignore_password.
   */
  moveMemberHerePasswordRequired?: boolean;
  groups?: WorkspaceGroups;
  clientPermissionScopes?: ClientPermissionScope[];
  root?: WorkspaceRootPermissions;
  channel?: WorkspaceChannelPermissions;
  member?: WorkspaceMemberPermissions;
  /**
   * The current client's configured ban limit in seconds. A value of -1 permits
   * permanent bans only. The property is absent when TS3 has not supplied it.
   */
  maxBanDuration?: number;
}

export interface ServerInfo {
  /** Numeric virtual server ID from virtualserver_id. */
  serverId?: string;
  name: string;
  namePhonetic?: string;
  webListEnabled?: boolean;
  reservedSlots?: number;
  defaultServerGroup?: string;
  defaultChannelGroup?: string;
  defaultChannelAdminGroup?: string;
  passwordRequired?: boolean;
  welcomeMessage?: string;
  iconId?: string;
  uid: string;
  version: string;
  platform: string;
  capabilityExtensions?: string;
  clientsOnline: number;
  maxClients: number;
  channelsOnline: number;
  uptime: string;
  queryClientsOnline?: number;
  created?: number;
  voicePort?: number;
  propertiesAvailable?: boolean;
  uploadQuota?: string;
  downloadQuota?: string;
  monthlyUploaded?: string;
  monthlyDownloaded?: string;
  hostButtonUrl?: string;
  hostButtonGfxUrl?: string;
  hostButtonTooltip?: string;
  hostMessage?: string;
  hostMessageMode?: number;
  legacyDownloadBandwidth?: number;
  legacyUploadBandwidth?: number;
  uploadQuotaMiB?: number;
  downloadQuotaMiB?: number;
  minClientsInChannelBeforeForcedSilence?: number;
  neededIdentitySecurityLevel?: number;
  codecEncryptionMode?: number;
  logClient?: boolean;
  logQuery?: boolean;
  logChannel?: boolean;
  logPermissions?: boolean;
  logServer?: boolean;
  logFiletransfer?: boolean;
  antiFloodPointsTickReduce?: number;
  antiFloodPointsNeededCommandBlock?: number;
  antiFloodPointsNeededIpBlock?: number;
  prioritySpeakerDimmModificator?: number;
  channelTempDeleteDelayDefault?: number;
  hostBannerUrl?: string;
  hostBannerGfxUrl?: string;
  hostBannerGfxInterval?: number;
  hostBannerMode?: number;
  licenseType?: number;
  /** Present only when the server explicitly supplied this property. */
  askForPrivilegeKey?: boolean;
}

export type ServerSettingsValues = Partial<Pick<ServerInfo,
  "name" | "namePhonetic" | "webListEnabled" | "maxClients" | "reservedSlots" | "welcomeMessage"
  | "defaultServerGroup" | "defaultChannelGroup" | "defaultChannelAdminGroup"
  | "hostButtonGfxUrl" | "hostButtonUrl" | "hostButtonTooltip" | "hostMessage" | "hostMessageMode"
  | "legacyDownloadBandwidth" | "legacyUploadBandwidth" | "uploadQuotaMiB" | "downloadQuotaMiB"
  | "minClientsInChannelBeforeForcedSilence" | "neededIdentitySecurityLevel" | "codecEncryptionMode"
  | "logClient" | "logQuery" | "logChannel" | "logPermissions" | "logServer" | "logFiletransfer"
  | "antiFloodPointsTickReduce" | "antiFloodPointsNeededCommandBlock" | "antiFloodPointsNeededIpBlock"
  | "prioritySpeakerDimmModificator" | "channelTempDeleteDelayDefault"
  | "hostBannerUrl" | "hostBannerGfxUrl" | "hostBannerGfxInterval" | "hostBannerMode">>;

export interface ServerDefaultGroupOption {
  id: string;
  name: string;
  permanent: boolean;
}

export type ServerDefaultGroups = Partial<Record<"server" | "channel", ServerDefaultGroupOption[]>>;

export type PrivilegeKeyFailure =
  "invalid" | "defaultGroup" | "serverError" | "unavailable" | "timeout" | "disconnected";
export type AwayFailure = "invalid" | "denied" | "timeout" | "disconnected" | "unavailable";
export type ChannelDownloadTransferStatus = "running" | "done" | "error" | "cancelled";

export interface TextMessageEntry {
  invokerID: number;
  invokerName: string;
  invokerUID: string;
  targetMode: number;
  targetID: string;
  message: string;
}

export type ServerMessage =
  | { type: "connectionQueue"; position: number }
  | {
      type: "connected";
      memberMessageResults?: true;
      clid: number;
      cid: string;
      nickname: string;
      uid: string;
      identity: string;
      generation: number;
      whisperScope?: string;
      whisperScopeLegacy?: string;
    }
  | {
      type: "disconnected";
      reason?: string;
      reasonID?: number;
      errorCode?: number;
      reconnect?: boolean;
      kind?: "kicked" | "banned";
      block?: { invoker?: string; duration?: number; permanent?: boolean };
      ban?: { invoker?: string; duration?: number; permanent?: boolean; isAntiflood?: boolean };
    }
  | { type: "error"; message: string }
  | { type: "audioStateResult"; requestId: number; error?: string }
  | {
      type: "setAwayResult";
      requestId: number;
      failure?: AwayFailure;
      error?: string;
      code?: number;
    }
  | {
      type: "connectFailed";
      message: string;
      code?: number;
      extraMessage?: string;
      category:
        | "authentication-identity"
        | "server-password"
        | "initialization"
        | "timeout-transport"
        | "channel-capacity"
        | "server-rejected"
        | "unknown";
      retryable: boolean;
      passwordRequired: boolean;
      serverRejected: boolean;
      address: string;
      ban?: {
        duration: number;
        permanent: boolean;
        isAntiflood: boolean;
        reason?: string;
      };
    }
  | { type: "channels"; channels: ChannelEntry[] }
  | { type: "serverWelcomeResult"; requestId: number; editable?: boolean; value?: string; error?: string; outcomeUnknown?: boolean }
  | { type: "serverSettingsResult"; requestId: number; fields?: ServerSettingsValues;
      defaultGroups?: ServerDefaultGroups; password?: { required: boolean; revision: number };
      error?: string; code?: number; message?: string; failedProperties?: string[]; outcomeUnknown?: boolean }
  | { type: "clients"; clients: ClientEntry[] }
  | {
      type: "channelUpdated";
      channel: ChannelEntry;
      eventType?: "created" | "edited" | "moved";
      detailChanged?: boolean;
      orderChanged?: boolean;
      invoker?: { id?: number; nickname?: string; uid?: string };
    }
  | {
      type: "channelRemoved";
      cid: string;
      channel?: ChannelEntry;
      invoker?: { id?: number; nickname?: string; uid?: string };
    }
  | {
      type: "groupNames";
      server: Record<string, string>;
      channel: Record<string, string>;
      serverDetails?: TeamSpeakGroupEntry[];
      channelDetails?: TeamSpeakGroupEntry[];
    }
  | {
      type: "permissionGroupsChanged";
      source: "group" | "defaults" | "listPermissions" | "catalog";
      catalogs?: {
        server: GroupPermissionGroup[];
        channel: GroupPermissionGroup[];
        defaultsAvailable?: boolean;
        defaultGroupIds?: GroupPermissionDefaultIds;
        groupListPermissions?: {
          serverGroup: boolean;
          channelGroup: boolean;
        };
        listPermissions?: {
          serverGroup: boolean;
          channelGroup: boolean;
        };
      };
    }
  | {
      type: "clientUpdated";
      client: ClientEntry;
      invoker?: { id?: number; nickname?: string; uid?: string };
    }
  | {
      type: "clientGroupChanged";
      kind: "server" | "channel";
      clientId: number;
      groupId: string;
      added: boolean;
      client: ClientEntry;
      invoker?: { id?: number; nickname?: string; uid?: string };
    }
  | { type: "itemDetails"; target: WorkspaceTarget; requestId: number; channel?: ChannelEntry; client?: ClientEntry; permissions?: WorkspacePermissions; detailAvailable: boolean }
  | {
    type: "itemActionResult";
    target: WorkspaceTarget;
    requestId: number;
    action: WorkspaceAction;
    channelEditResult?: WorkspaceChannelEditResult;
    banMemberResult?: WorkspaceBanMemberResult;
    error?: string;
    code?: number;
    outcomeUnknown?: boolean;
  }
  | { type: "clientPermissionsResult"; requestId: number; report?: ClientPermissionReport; error?: string }
  | {
      type: "clientPermissionEditResult";
      requestId: number;
      failure?: PermissionEditFailure;
      code?: number;
      report?: ClientPermissionReport;
      error?: string;
    }
  | {
      type: "identityStatusResult";
      requestId: number;
      currentLevel?: number;
      uid?: string;
      identity?: string;
      error?: string;
    }
  | {
      type: "identityCreateResult";
      requestId: number;
      identity?: string;
      uid?: string;
      level?: number;
      error?: string;
    }
  | {
      type: "identityInspectResult";
      requestId: number;
      identities?: {
        identity: string;
        uid: string;
        level: number;
      }[];
      error?: string;
    }
  | {
      type: "identityImproveProgress";
      requestId: number;
      level: number;
      targetLevel: number;
    }
  | {
      type: "identityImproveResult";
      requestId: number;
      targetLevel?: number;
      level?: number;
      identity?: string;
      cancelled?: true;
      error?: string;
    }
  | { type: "channelPermissionsResult"; requestId: number; channelId: string; report?: ChannelPermissionReport; error?: string }
  | {
      type: "channelPermissionEditResult";
      requestId: number;
      channelId: string;
      failure?: PermissionEditFailure;
      code?: number;
      report?: ChannelPermissionReport;
      error?: string;
    }
  | { type: "serverIconsResult"; requestId: number; icons?: number[]; error?: string }
  | { type: "prepareServerIconResult"; requestId: number; url?: string; error?: string }
  | { type: "serverIconManagementResult"; requestId: number; allowed: boolean; groups?: WhisperGroups }
  | { type: "assignServerIconResult" | "deleteServerIconResult"; requestId: number; error?: string }
  | {
      type: "serverPermissionGroupsResult";
      requestId: number;
      scope: GroupPermissionScope;
      capabilities?: GroupManagementCapabilities;
      groups?: GroupPermissionGroup[];
      error?: string;
    }
  | {
      type: "serverPermissionGroupActionResult";
      requestId: number;
      scope: GroupPermissionScope;
      action: ServerPermissionGroupActionRequest["action"];
      capabilities?: GroupManagementCapabilities;
      groups?: GroupPermissionGroup[];
      groupId?: string;
      failure?: GroupManagementFailure;
      outcomeUnknown?: true;
      error?: string;
    }
  | {
      type: "serverPermissionMembersResult";
      requestId: number;
      scope: GroupPermissionScope;
      groupId: string;
      capabilities?: GroupManagementCapabilities;
      groups?: GroupPermissionGroup[];
      members?: GroupPermissionMember[];
      failure?: GroupManagementFailure;
      error?: string;
    }
  | { type: "serverPermissionsResult"; requestId: number; report?: GroupPermissionReport; error?: string }
  | {
      type: "serverPermissionEditResult";
      requestId: number;
      failure?: "denied" | "timeout" | "disconnected" | "unavailable" | "outcomeUnknown";
      code?: number;
      report?: GroupPermissionReport;
      error?: string;
    }
  | {
      type: "serverSnapshotResult";
      requestId: number;
      value?: ServerSnapshotResultValue;
      operationId?: string;
      cancelled?: true;
      cancelRequested?: true;
      executorFinished?: true;
      error?: string;
    }
  | {
      type: "serverSnapshotProgress";
      requestId: number;
      operationId: string;
      value: ServerSnapshotProgress;
    }
  | { type: "serverBansResult"; requestId: number; capabilities?: ServerBanCapabilities; rows?: ServerBan[]; total?: number; error?: string; originalRemoved?: boolean; outcomeUnknown?: boolean; retryExpiresAt?: number }
  | {
      type: "serverClientListResult";
      requestId: number;
      capabilities?: ServerClientListCapabilities;
      rows?: ServerClientListEntry[];
      total?: number;
      offset?: number;
      limit?: number;
      query?: string;
      by?: "nickname" | "uid";
      deletedId?: string;
      failure?: "empty" | "denied" | "unavailable";
      error?: string;
    }
  | { type: "serverTempPasswordsResult"; requestId: number; capabilities?: TemporaryPasswordCapabilities; rows?: TemporaryPasswordEntry[]; failure?: TemporaryPasswordFailure; code?: string }
  | {
      type: "privilegeKeysResult";
      requestId: number;
      capabilities?: PrivilegeKeyCapabilities;
      groups?: PrivilegeKeyGroups;
      rows?: PrivilegeKeyEntry[];
      failure?: PrivilegeKeyManagementFailure;
      code?: string;
    }
  | {
      type: "serverMenuCapabilitiesResult";
      requestId: number;
      capabilities?: ServerMenuCapabilities;
      error?: string;
    }
  | { type: "serverConnectionInfoResult"; requestId: number; info?: ServerConnectionInfo; error?: string }
  | { type: "connectionInfoResult"; requestId: number; info?: ConnectionInfo; error?: string }
  | {
      type: "readChannelFilesResult";
      requestId: number;
      files?: ChannelFileEntry[];
      path?: string;
      fileError?: ChannelFileFailure;
      /** Raw numeric TS3 error id, omitted when the SDK supplied no numeric id. */
      fileErrorCode?: number;
    }
  | {
      type: "prepareChannelDownloadResult";
      requestId: number;
      url?: string;
      fileError?: ChannelFileFailure;
      /** Raw numeric TS3 error id, omitted when the SDK supplied no numeric id. */
      fileErrorCode?: number;
      /** Present when this bridge can emit channelDownloadTransfer events for the URL. */
      tracking?: true;
      /** Present only when the original session can cancel this download. */
      cancellable?: true;
      offset?: number;
      size?: number;
      fileVersion?: string;
    }
  | {
      type: "channelDownloadTransfer";
      requestId: number;
      status: ChannelDownloadTransferStatus;
      loaded: number;
      size: number;
    }
  | { type: "prepareChannelUploadResult"; requestId: number; url?: string; fileError?: ChannelFileFailure; uploadId?: string; offset?: number }
  | { type: "prepareClientAvatarUploadResult"; requestId: number; url?: string; fileError?: ChannelFileFailure; maxBytes?: number }
  | { type: "deleteClientAvatarResult"; requestId: number; deleted?: boolean; fileError?: ChannelFileFailure }
  | { type: "channelUploadTransfer"; requestId: number; status: "running" | "paused" | "done" | "error" | "pauseRejected"; loaded: number; size: number; fileError?: ChannelFileFailure }
  | { type: "setChannelTransferLimitsResult"; requestId: number; uploadBps: number; downloadBps: number; error?: never }
  | { type: "setChannelTransferLimitsResult"; requestId: number; error: string; uploadBps?: never; downloadBps?: never }
  | {
      type: "createChannelFolderResult";
      requestId: number;
      path?: string;
      fileError?: ChannelFileFailure;
      fileErrorCode?: number;
    }
  | {
      type: "moveChannelFileResult";
      requestId: number;
      path?: string;
      fileError?: ChannelFileFailure;
      fileErrorCode?: number;
    }
  | {
      type: "deleteChannelFileResult";
      requestId: number;
      path?: string;
      fileError?: ChannelFileFailure;
      fileErrorCode?: number;
    }
  | { type: "whisperGroupsResult"; requestId: number; groups?: WhisperGroups; error?: string }
  | { type: "setWhisperTargetsResult"; requestId: number; error?: string }
  | { type: "setWhisperReceiveModeResult"; requestId: number; mode?: number; error?: string }
  | {
      type: "treeDropProgress";
      requestId: number;
      kind: "channel" | "member";
      id: string | number;
      moved: number;
      failed: number;
      error?: string;
      code?: number;
    }
  | {
      type: "treeDropResult";
      requestId: number;
      moved: number;
      failed?: number;
      error?: string;
      code?: number;
    }
  | { type: "serverInfo"; info: ServerInfo }
  | { type: "privilegeKeyPrompt" }
  | {
      type: "privilegeKeyResult";
      requestId: number;
      success: boolean;
      outcome?: "applied" | "duplicate";
      error?: PrivilegeKeyFailure;
      code?: number;
    }
  | { type: "clientEnter"; client: ClientEntry }
  | {
      type: "clientLeave";
      id: number;
      reasonID: number;
      reasonMsg: string;
      client?: ClientEntry;
      channel?: ChannelEntry;
      targetID?: number;
      duration?: number;
      invoker?: { id?: number; nickname?: string; uid?: string };
    }
  | {
      type: "clientMoved";
      id: number;
      cid: string;
      client?: ClientEntry;
      oldChannel?: ChannelEntry;
      channel?: ChannelEntry;
      oldCid?: string;
      invokerID?: number;
      invokerName?: string;
      invokerUID?: string;
      reasonID?: number;
      reasonMsg?: string;
    }
  | {
      type: "clientTalking";
      clid: number;
      uid: string;
      status: 0 | 1 | 2;
      talking: boolean;
      isReceivedWhisper?: boolean;
      generation: number;
    }
  | { type: "whisperReceived"; clid: number; uid: string; generation: number }
  | {
      type: "whisperError";
      generation: number;
      code: string;
      error: string;
      targetCount: number;
    }
  | { type: "textMessage"; msg: TextMessageEntry }
  | { type: "serverEdited"; invoker?: { id?: number; nickname?: string; uid?: string } }
  | { type: "poked"; invokerID?: number; invokerUID?: string; invokerName: string; message: string }
  | { type: "memberMessageResult"; requestId: number; error?: string }
  | { type: "joined"; cid: string; requestId?: number }
  | { type: "setNicknameResult"; requestId: number; nickname?: string; error?: string; code?: number }
  | { type: "joinFailed"; cid: string; message: string; requestId?: number; passwordRequired?: boolean; code?: number };

// ---- Binary voice frames ----------------------------------------------------
//
// Client -> Server:
//   [0x03][raw Opus packet]                         legacy, Opus Music
//   [0x06][codec:uint8][raw Opus packet]            empty payload = end marker
//   [0x05][routing revision:uint32 BE][raw Opus packet] legacy, Opus Music
//   [0x07][routing revision:uint32 BE][codec:uint8][raw Opus packet]
//                                                   empty payload = end marker
// Server -> Client:
//   [0x04][clid:uint16 BE][codec:uint8][raw Opus packet]
//   [0x08][clid:uint16 BE][stream:uint8][codec:uint8][sequence:uint32 BE][raw Opus packet]
//   [0x09][clid:uint16 BE][stream:uint8][codec:uint8][endSequence:uint32 BE]
//                                                   explicit end marker sequence
//
// Sequenced voice streams carry an independent Opus sequence space. Ordinary
// voice uses stream 0 and whispers use stream 1 for the same client ID. The end
// sequence identifies the TS3 terminator packet, so audio frames run through
// endSequence - 1 and the next speech starts at endSequence + 1.

export const MIC_OPUS_FRAME = 0x03;
export const SPEAKER_OPUS_FRAME = 0x04;
export const SPEAKER_OPUS_SEQUENCE_FRAME = 0x08;
export const SPEAKER_OPUS_END_SEQUENCE_FRAME = 0x09;
export const SPEAKER_OPUS_STREAM_VOICE = 0;
export const SPEAKER_OPUS_STREAM_WHISPER = 1;
export type SpeakerOpusStream =
  | typeof SPEAKER_OPUS_STREAM_VOICE
  | typeof SPEAKER_OPUS_STREAM_WHISPER;
export const MIC_WHISPER_FRAME = 0x05;
export const MIC_OPUS_CODEC_FRAME = 0x06;
export const MIC_WHISPER_CODEC_FRAME = 0x07;
export const MAX_SEQUENCED_VOICE_BUFFER_BYTES = 32 * 1024;
const SEQUENCED_VOICE_HEADER_BYTES = 9;

const LEGACY_OPUS_CODEC = 5;

export type ClientVoiceFrame =
  | { kind: "voice"; codec: 4 | 5; opus: Uint8Array }
  | { kind: "whisper"; route: number; codec: 4 | 5; opus: Uint8Array };

function validOpusCodec(codec: number): codec is 4 | 5 {
  return codec === 4 || codec === 5;
}

export function shouldDropQueuedVoiceFrame(
  frame: Uint8Array,
  bufferedAmount: number,
  maxBufferedBytes = MAX_SEQUENCED_VOICE_BUFFER_BYTES,
): boolean {
  if (!Number.isFinite(bufferedAmount) || bufferedAmount < maxBufferedBytes) return false;
  if (
    frame[0] !== SPEAKER_OPUS_SEQUENCE_FRAME ||
    frame.length <= SEQUENCED_VOICE_HEADER_BYTES ||
    !validOpusCodec(frame[4] ?? -1)
  ) {
    return false;
  }
  return (
    frame[3] === SPEAKER_OPUS_STREAM_VOICE ||
    frame[3] === SPEAKER_OPUS_STREAM_WHISPER
  );
}

export function parseClientVoiceFrame(frame: Uint8Array): ClientVoiceFrame | null {
  const opcode = frame[0];
  if (opcode === MIC_OPUS_FRAME) {
    if (frame.length <= 2) return null;
    return {
      kind: "voice",
      codec: LEGACY_OPUS_CODEC,
      opus: frame.subarray(1),
    };
  }
  if (opcode === MIC_OPUS_CODEC_FRAME) {
    if (
      frame.length < 2 ||
      (frame.length > 2 && frame.length < 4) ||
      !validOpusCodec(frame[1] ?? -1)
    ) return null;
    return {
      kind: "voice",
      codec: frame[1] as 4 | 5,
      opus: frame.subarray(2),
    };
  }
  if (opcode === MIC_WHISPER_FRAME) {
    if (frame.length <= 6) return null;
    return {
      kind: "whisper",
      route: new DataView(frame.buffer, frame.byteOffset, frame.byteLength).getUint32(1),
      codec: LEGACY_OPUS_CODEC,
      opus: frame.subarray(5),
    };
  }
  if (opcode === MIC_WHISPER_CODEC_FRAME) {
    if (
      frame.length < 6 ||
      (frame.length > 6 && frame.length < 8) ||
      !validOpusCodec(frame[5] ?? -1)
    ) return null;
    return {
      kind: "whisper",
      route: new DataView(frame.buffer, frame.byteOffset, frame.byteLength).getUint32(1),
      codec: frame[5] as 4 | 5,
      opus: frame.subarray(6),
    };
  }
  return null;
}
