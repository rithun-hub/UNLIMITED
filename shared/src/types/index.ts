export type DeviceType = 'desktop' | 'laptop' | 'mobile' | 'tablet' | 'web';
export type ConnectionMode = 'p2p_webrtc' | 'local_network' | 'relay_fallback';
export type TransferStatus =
  | 'pending'
  | 'connecting'
  | 'waiting_approval'
  | 'transferring'
  | 'paused'
  | 'reconnecting'
  | 'completed'
  | 'failed'
  | 'cancelled';

export type TransferDirection = 'send' | 'receive';
export type TransferScope = 'nearby' | 'global' | 'room' | 'chat';

export interface PublicUser {
  id: string;
  email: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  bio: string | null;
  isOnline: boolean;
  lastSeenAt: string;
  twoFactorEnabled: boolean;
  createdAt: string;
}

export interface DeviceInfo {
  id: string;
  userId: string;
  deviceName: string;
  deviceType: DeviceType;
  os: string;
  browser: string | null;
  isOnline: boolean;
  localIpHint: string | null;
  lastActiveAt: string;
  createdAt: string;
  isCurrent?: boolean;
}

export interface TransferFileItem {
  id: string;
  originalName: string;
  mimeType: string;
  sizeBytes: string; // serialized BigInt
  sha256Hash: string | null;
  chunkSize: number;
  totalChunks: number;
  completedChunks: number;
}

export interface TransferRecord {
  id: string;
  senderId: string;
  receiverId: string | null;
  roomId: string | null;
  conversationId: string | null;
  scope: TransferScope;
  connectionMode: ConnectionMode;
  status: TransferStatus;
  totalSizeBytes: string;
  transferredBytes: string;
  speedBytesPerSec: number;
  etaSeconds: number | null;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  files: TransferFileItem[];
  sender?: Pick<PublicUser, 'id' | 'username' | 'displayName' | 'avatarUrl'>;
  receiver?: Pick<PublicUser, 'id' | 'username' | 'displayName' | 'avatarUrl'> | null;
}

export interface MessageAttachment {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: string;
  transferId: string | null;
  url: string | null;
}

export interface ChatMessage {
  id: string;
  conversationId: string | null;
  roomId: string | null;
  senderId: string;
  content: string;
  messageType: 'text' | 'file' | 'voice' | 'system';
  deliveryStatus: 'sent' | 'delivered' | 'read';
  deletedAt: string | null;
  createdAt: string;
  sender: Pick<PublicUser, 'id' | 'username' | 'displayName' | 'avatarUrl'>;
  attachments?: MessageAttachment[];
}

export interface ConversationSummary {
  id: string;
  updatedAt: string;
  otherUser: PublicUser;
  lastMessage: ChatMessage | null;
  unreadCount: number;
}

export type RoomRole = 'owner' | 'admin' | 'member';

export interface PrivateRoomSummary {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  imageUrl: string | null;
  isPrivate: boolean;
  memberCount: number;
  myRole: RoomRole;
  createdAt: string;
}

export interface RoomMemberInfo {
  id: string;
  userId: string;
  role: RoomRole;
  joinedAt: string;
  user: PublicUser;
}

export interface NotificationItem {
  id: string;
  type:
    | 'transfer_request'
    | 'transfer_accepted'
    | 'transfer_completed'
    | 'transfer_failed'
    | 'new_message'
    | 'room_invite'
    | 'room_member_change'
    | 'device_request';
  title: string;
  body: string;
  metadata: Record<string, unknown> | null;
  isRead: boolean;
  createdAt: string;
}

export interface QrInvitationInfo {
  id: string;
  token: string;
  type: 'nearby_pair' | 'global_transfer' | 'room_invite' | 'user_profile';
  hasPassword: boolean;
  expiresAt: string | null;
  revokedAt: string | null;
  maxUses: number | null;
  useCount: number;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

export interface IceServerConfig {
  urls: string | string[];
  username?: string;
  credential?: string;
}
