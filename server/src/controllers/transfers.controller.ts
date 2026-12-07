import { Response, NextFunction } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma';
import { env } from '../config/env';
import { AuthenticatedRequest } from '../middleware/auth';
import { AppError } from '../middleware/error';
import { serializeTransfer } from '../utils/serialize';
import { getIO } from '../sockets/io';
import type { IceServerConfig } from '@unlimited/shared';

export async function getIceConfig(
  _req: AuthenticatedRequest,
  res: Response
) {
  const iceServers: IceServerConfig[] = env.stunServers.map((url) => ({ urls: url }));
  if (env.turnUrls.length > 0) {
    iceServers.push({
      urls: env.turnUrls,
      username: env.turnUsername || undefined,
      credential: env.turnCredential || undefined,
    });
  }

  res.json({
    iceServers,
    turnConfigured: env.turnUrls.length > 0,
  });
}

export async function listTransfers(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const transfers = await prisma.transfer.findMany({
      where: {
        OR: [{ senderId: req.userId! }, { receiverId: req.userId! }],
      },
      include: { files: true, sender: true, receiver: true },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });

    res.json({ transfers: transfers.map(serializeTransfer) });
  } catch (err) {
    next(err);
  }
}

export async function createTransfer(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const schema = z.object({
      receiverId: z.string().uuid().optional().nullable(),
      roomId: z.string().uuid().optional().nullable(),
      conversationId: z.string().uuid().optional().nullable(),
      scope: z.enum(['nearby', 'global', 'room', 'chat']).default('global'),
      connectionMode: z
        .enum(['p2p_webrtc', 'local_network', 'relay_fallback'])
        .default('p2p_webrtc'),
      files: z
        .array(
          z.object({
            originalName: z.string().min(1).max(512),
            mimeType: z.string().min(1).max(255),
            sizeBytes: z.union([z.number().nonnegative(), z.string()]),
            sha256Hash: z.string().max(128).optional().nullable(),
            chunkSize: z.number().int().positive(),
            totalChunks: z.number().int().nonnegative(),
          })
        )
        .min(1),
    });

    const data = schema.parse(req.body);
    const totalSizeBytes = data.files.reduce(
      (acc, f) => acc + BigInt(f.sizeBytes),
      BigInt(0)
    );

    const transfer = await prisma.transfer.create({
      data: {
        senderId: req.userId!,
        receiverId: data.receiverId || null,
        roomId: data.roomId || null,
        conversationId: data.conversationId || null,
        scope: data.scope,
        connectionMode: data.connectionMode,
        status: data.receiverId ? 'waiting_approval' : 'pending',
        totalSizeBytes,
        files: {
          create: data.files.map((f) => ({
            originalName: f.originalName,
            mimeType: f.mimeType,
            sizeBytes: BigInt(f.sizeBytes),
            sha256Hash: f.sha256Hash || null,
            chunkSize: f.chunkSize,
            totalChunks: f.totalChunks,
          })),
        },
      },
      include: { files: true, sender: true, receiver: true },
    });

    const serialized = serializeTransfer(transfer);

    if (data.receiverId) {
      await prisma.notification.create({
        data: {
          userId: data.receiverId,
          type: 'transfer_request',
          title: 'Incoming File Transfer',
          body: `${transfer.sender.displayName} wants to send ${data.files.length} file(s).`,
          metadata: { transferId: transfer.id },
        },
      });

      const io = getIO();
      if (io) {
        io.to(`user:${data.receiverId}`).emit('transfer:request', serialized);
      }
    }

    res.status(201).json({ transfer: serialized });
  } catch (err) {
    next(err);
  }
}

export async function updateTransferStatus(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const id = String(req.params.id);
    const schema = z.object({
      status: z
        .enum([
          'pending',
          'connecting',
          'waiting_approval',
          'transferring',
          'paused',
          'reconnecting',
          'completed',
          'failed',
          'cancelled',
        ])
        .optional(),
      connectionMode: z.enum(['p2p_webrtc', 'local_network', 'relay_fallback']).optional(),
      transferredBytes: z.union([z.number(), z.string()]).optional(),
      speedBytesPerSec: z.number().int().nonnegative().optional(),
      etaSeconds: z.number().int().nonnegative().nullable().optional(),
    });
    const data = schema.parse(req.body);

    const existing = await prisma.transfer.findUnique({ where: { id } });
    if (
      !existing ||
      (existing.senderId !== req.userId! && existing.receiverId !== req.userId!)
    ) {
      throw new AppError('Transfer not found or unauthorized', 403);
    }

    const updated = await prisma.transfer.update({
      where: { id },
      data: {
        status: data.status,
        connectionMode: data.connectionMode,
        transferredBytes:
          data.transferredBytes !== undefined ? BigInt(data.transferredBytes) : undefined,
        speedBytesPerSec: data.speedBytesPerSec,
        etaSeconds: data.etaSeconds,
        startedAt:
          data.status === 'transferring' && !existing.startedAt ? new Date() : undefined,
        completedAt: data.status === 'completed' ? new Date() : undefined,
      },
      include: { files: true, sender: true, receiver: true },
    });

    const serialized = serializeTransfer(updated);
    const io = getIO();
    if (io) {
      io.to(`user:${updated.senderId}`).emit('transfer:updated', serialized);
      if (updated.receiverId) {
        io.to(`user:${updated.receiverId}`).emit('transfer:updated', serialized);
      }
    }

    res.json({ transfer: serialized });
  } catch (err) {
    next(err);
  }
}

export async function deleteTransfer(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const id = String(req.params.id);
    const existing = await prisma.transfer.findUnique({ where: { id } });
    if (
      !existing ||
      (existing.senderId !== req.userId! && existing.receiverId !== req.userId!)
    ) {
      throw new AppError('Transfer not found or unauthorized', 403);
    }

    await prisma.transfer.delete({ where: { id } });
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
}
