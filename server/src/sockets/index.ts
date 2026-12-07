import http from 'http';
import { Server, Socket } from 'socket.io';
import { env } from '../config/env';
import { prisma } from '../config/prisma';
import { verifyAccessToken } from '../utils/crypto';
import { setIO } from './io';

interface AuthedSocket extends Socket {
  userId?: string;
  deviceId?: string;
  sessionId?: string;
}

interface NearbyPeer {
  userId: string;
  deviceId: string;
  username: string;
  displayName: string;
  deviceName: string;
  deviceType: string;
  os: string;
  socketId: string;
  ipHint: string;
}

const nearbyPeers = new Map<string, NearbyPeer>();
const transferAuthCache = new Map<string, { senderId: string; receiverId: string | null }>();

async function isTransferParticipant(transferId: string, userId: string): Promise<boolean> {
  let cached = transferAuthCache.get(transferId);
  if (!cached) {
    const t = await prisma.transfer.findUnique({
      where: { id: transferId },
      select: { senderId: true, receiverId: true },
    });
    if (!t) return false;
    cached = { senderId: t.senderId, receiverId: t.receiverId };
    transferAuthCache.set(transferId, cached);
  }
  return cached.senderId === userId || cached.receiverId === userId;
}

export function initSocketIO(server: http.Server): Server {
  const io = new Server(server, {
    cors: {
      origin: env.corsOrigins,
      credentials: true,
    },
    maxHttpBufferSize: 4 * 1024 * 1024, // 4 MB for relay fallback chunks
  });

  setIO(io);

  io.use(async (socket: AuthedSocket, next) => {
    try {
      const token =
        (socket.handshake.auth?.token as string | undefined) ||
        socket.handshake.headers.authorization?.replace('Bearer ', '');

      if (!token) {
        return next(new Error('Authentication required'));
      }

      const payload = verifyAccessToken(token);
      const session = await prisma.session.findUnique({
        where: { id: payload.sessionId },
        select: { id: true, revokedAt: true, expiresAt: true },
      });

      if (!session || session.revokedAt || session.expiresAt < new Date()) {
        return next(new Error('Session expired'));
      }

      socket.userId = payload.sub;
      socket.sessionId = payload.sessionId;
      socket.deviceId = payload.deviceId;
      next();
    } catch {
      next(new Error('Invalid token'));
    }
  });

  io.on('connection', async (socket: AuthedSocket) => {
    const userId = socket.userId!;
    socket.join(`user:${userId}`);

    await prisma.user.update({
      where: { id: userId },
      data: { isOnline: true, lastSeenAt: new Date() },
    });

    if (socket.deviceId) {
      await prisma.device
        .update({
          where: { id: socket.deviceId },
          data: { isOnline: true, lastActiveAt: new Date() },
        })
        .catch(() => {});
    }

    // Join user's private rooms for real-time room messages
    const memberships = await prisma.roomMember.findMany({
      where: { userId },
      select: { roomId: true },
    });
    for (const m of memberships) {
      socket.join(`room:${m.roomId}`);
    }

    // Nearby discovery registration
    socket.on('nearby:announce', async () => {
      const user = await prisma.user.findUnique({
        where: { id: userId },
        include: { preferences: true },
      });
      if (!user || user.preferences?.discoverableNearby === false) return;

      const device = socket.deviceId
        ? await prisma.device.findUnique({ where: { id: socket.deviceId } })
        : null;

      const ipHint =
        (socket.handshake.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
        socket.handshake.address ||
        'local';

      const peer: NearbyPeer = {
        userId: user.id,
        deviceId: device?.id || socket.id,
        username: user.username,
        displayName: user.displayName,
        deviceName: device?.deviceName || 'Web Browser',
        deviceType: device?.deviceType || 'web',
        os: device?.os || 'Web',
        socketId: socket.id,
        ipHint,
      };

      nearbyPeers.set(socket.id, peer);
      socket.join('nearby:discoverable');
      io.to('nearby:discoverable').emit('nearby:peers', Array.from(nearbyPeers.values()));
    });

    socket.on('nearby:leave', () => {
      nearbyPeers.delete(socket.id);
      socket.leave('nearby:discoverable');
      io.to('nearby:discoverable').emit('nearby:peers', Array.from(nearbyPeers.values()));
    });

    // Room subscriptions
    socket.on('room:join', async (roomId: string) => {
      const member = await prisma.roomMember.findUnique({
        where: { roomId_userId: { roomId, userId } },
      });
      if (member) socket.join(`room:${roomId}`);
    });

    // Typing indicator
    socket.on('chat:typing', (payload: { targetUserId?: string; roomId?: string; isTyping: boolean }) => {
      if (payload.targetUserId) {
        io.to(`user:${payload.targetUserId}`).emit('chat:typing', {
          userId,
          isTyping: payload.isTyping,
        });
      } else if (payload.roomId) {
        socket.to(`room:${payload.roomId}`).emit('chat:typing', {
          userId,
          roomId: payload.roomId,
          isTyping: payload.isTyping,
        });
      }
    });

    // WebRTC Signaling
    socket.on('webrtc:offer', (data: { targetUserId: string; transferId: string; sdp: unknown }) => {
      io.to(`user:${data.targetUserId}`).emit('webrtc:offer', {
        fromUserId: userId,
        transferId: data.transferId,
        sdp: data.sdp,
      });
    });

    socket.on('webrtc:answer', (data: { targetUserId: string; transferId: string; sdp: unknown }) => {
      io.to(`user:${data.targetUserId}`).emit('webrtc:answer', {
        fromUserId: userId,
        transferId: data.transferId,
        sdp: data.sdp,
      });
    });

    socket.on('webrtc:ice-candidate', (data: { targetUserId: string; transferId: string; candidate: unknown }) => {
      io.to(`user:${data.targetUserId}`).emit('webrtc:ice-candidate', {
        fromUserId: userId,
        transferId: data.transferId,
        candidate: data.candidate,
      });
    });

    // Transfer control signals
    socket.on('transfer:control', (data: { targetUserId: string; transferId: string; action: string }) => {
      io.to(`user:${data.targetUserId}`).emit('transfer:control', {
        fromUserId: userId,
        transferId: data.transferId,
        action: data.action,
      });
    });

    // Relay fallback chunk forwarding (streamed in-memory, never stored on server)
    socket.on(
      'relay:chunk',
      async (data: {
        targetUserId: string;
        transferId: string;
        fileIndex: number;
        chunkIndex: number;
        totalChunks: number;
        fileName: string;
        mimeType: string;
        fileSize: number;
        sha256Hash?: string | null;
        chunk: ArrayBuffer;
      }) => {
        const authorized = await isTransferParticipant(data.transferId, userId);
        if (!authorized) return;
        io.to(`user:${data.targetUserId}`).emit('relay:chunk', {
          ...data,
          fromUserId: userId,
        });
      }
    );

    socket.on('disconnect', async () => {
      if (nearbyPeers.has(socket.id)) {
        nearbyPeers.delete(socket.id);
        io.to('nearby:discoverable').emit('nearby:peers', Array.from(nearbyPeers.values()));
      }

      if (socket.deviceId) {
        await prisma.device
          .update({
            where: { id: socket.deviceId },
            data: { isOnline: false, lastActiveAt: new Date() },
          })
          .catch(() => {});
      }

      const remaining = await io.in(`user:${userId}`).fetchSockets();
      if (remaining.length === 0) {
        await prisma.user
          .update({
            where: { id: userId },
            data: { isOnline: false, lastSeenAt: new Date() },
          })
          .catch(() => {});
      }
    });
  });

  return io;
}
