import type { PublicUser } from '@unlimited/shared';

export function serializeUser(user: {
  id: string;
  email: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  bio: string | null;
  isOnline: boolean;
  lastSeenAt: Date;
  twoFactorEnabled: boolean;
  createdAt: Date;
}): PublicUser {
  return {
    id: user.id,
    email: user.email,
    username: user.username,
    displayName: user.displayName,
    avatarUrl: user.avatarUrl,
    bio: user.bio,
    isOnline: user.isOnline,
    lastSeenAt: user.lastSeenAt.toISOString(),
    twoFactorEnabled: user.twoFactorEnabled,
    createdAt: user.createdAt.toISOString(),
  };
}

export function serializeTransfer(t: any) {
  return {
    id: t.id,
    senderId: t.senderId,
    receiverId: t.receiverId,
    roomId: t.roomId,
    conversationId: t.conversationId,
    scope: t.scope,
    connectionMode: t.connectionMode,
    status: t.status,
    totalSizeBytes: t.totalSizeBytes.toString(),
    transferredBytes: t.transferredBytes.toString(),
    speedBytesPerSec: t.speedBytesPerSec,
    etaSeconds: t.etaSeconds,
    startedAt: t.startedAt ? t.startedAt.toISOString() : null,
    completedAt: t.completedAt ? t.completedAt.toISOString() : null,
    createdAt: t.createdAt.toISOString(),
    files: (t.files || []).map((f: any) => ({
      id: f.id,
      originalName: f.originalName,
      mimeType: f.mimeType,
      sizeBytes: f.sizeBytes.toString(),
      sha256Hash: f.sha256Hash,
      chunkSize: f.chunkSize,
      totalChunks: f.totalChunks,
      completedChunks: f.completedChunks,
    })),
    sender: t.sender
      ? {
          id: t.sender.id,
          username: t.sender.username,
          displayName: t.sender.displayName,
          avatarUrl: t.sender.avatarUrl,
        }
      : undefined,
    receiver: t.receiver
      ? {
          id: t.receiver.id,
          username: t.receiver.username,
          displayName: t.receiver.displayName,
          avatarUrl: t.receiver.avatarUrl,
        }
      : null,
  };
}

export function serializeMessage(m: any) {
  return {
    id: m.id,
    conversationId: m.conversationId,
    roomId: m.roomId,
    senderId: m.senderId,
    content: m.deletedAt ? 'This message was deleted' : m.content,
    messageType: m.messageType,
    deliveryStatus: m.deliveryStatus,
    deletedAt: m.deletedAt ? m.deletedAt.toISOString() : null,
    createdAt: m.createdAt.toISOString(),
    sender: m.sender
      ? {
          id: m.sender.id,
          username: m.sender.username,
          displayName: m.sender.displayName,
          avatarUrl: m.sender.avatarUrl,
        }
      : undefined,
    attachments: (m.attachments || []).map((a: any) => ({
      id: a.id,
      fileName: a.fileName,
      mimeType: a.mimeType,
      sizeBytes: a.sizeBytes.toString(),
      transferId: a.transferId,
      url: a.url,
    })),
  };
}
