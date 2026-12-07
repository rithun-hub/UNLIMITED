import { Response, NextFunction } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma';
import { AuthenticatedRequest } from '../middleware/auth';
import { AppError } from '../middleware/error';
import { generateOpaqueToken, hashPassword, verifyPassword } from '../utils/crypto';
import { serializeTransfer, serializeUser } from '../utils/serialize';

export async function createQrInvitation(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const schema = z.object({
      type: z.enum(['nearby_pair', 'global_transfer', 'room_invite', 'user_profile']),
      roomId: z.string().uuid().optional(),
      transferId: z.string().uuid().optional(),
      password: z.string().min(4).max(64).optional(),
      expiresInMinutes: z.number().int().min(1).max(43200).optional(), // up to 30 days
      maxUses: z.number().int().min(1).max(1000).optional(),
      metadata: z.record(z.unknown()).optional(),
    });
    const data = schema.parse(req.body);

    if (data.type === 'room_invite' && data.roomId) {
      const membership = await prisma.roomMember.findUnique({
        where: { roomId_userId: { roomId: data.roomId, userId: req.userId! } },
      });
      if (!membership || (membership.role !== 'owner' && membership.role !== 'admin')) {
        throw new AppError('Only room owners or admins can create room QR invitations.', 403);
      }
    }

    if (data.type === 'global_transfer' && data.transferId) {
      const transfer = await prisma.transfer.findUnique({ where: { id: data.transferId } });
      if (!transfer || transfer.senderId !== req.userId!) {
        throw new AppError('Transfer not found or unauthorized', 403);
      }
    }

    const token = generateOpaqueToken(24);
    const passwordHash = data.password ? await hashPassword(data.password) : null;
    const expiresAt = data.expiresInMinutes
      ? new Date(Date.now() + data.expiresInMinutes * 60 * 1000)
      : data.type === 'user_profile'
      ? null
      : new Date(Date.now() + 24 * 60 * 60 * 1000);

    const invitation = await prisma.qrInvitation.create({
      data: {
        token,
        type: data.type,
        creatorId: req.userId!,
        roomId: data.roomId || null,
        transferId: data.transferId || null,
        passwordHash,
        maxUses: data.maxUses || null,
        expiresAt,
        metadata: (data.metadata as any) || null,
      },
    });

    res.status(201).json({
      invitation: {
        id: invitation.id,
        token: invitation.token,
        type: invitation.type,
        hasPassword: Boolean(invitation.passwordHash),
        expiresAt: invitation.expiresAt ? invitation.expiresAt.toISOString() : null,
        revokedAt: null,
        maxUses: invitation.maxUses,
        useCount: invitation.useCount,
        metadata: invitation.metadata,
        createdAt: invitation.createdAt.toISOString(),
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function listMyQrInvitations(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const invitations = await prisma.qrInvitation.findMany({
      where: { creatorId: req.userId! },
      orderBy: { createdAt: 'desc' },
      take: 30,
    });

    res.json({
      invitations: invitations.map((inv) => ({
        id: inv.id,
        token: inv.token,
        type: inv.type,
        hasPassword: Boolean(inv.passwordHash),
        expiresAt: inv.expiresAt ? inv.expiresAt.toISOString() : null,
        revokedAt: inv.revokedAt ? inv.revokedAt.toISOString() : null,
        maxUses: inv.maxUses,
        useCount: inv.useCount,
        metadata: inv.metadata,
        createdAt: inv.createdAt.toISOString(),
      })),
    });
  } catch (err) {
    next(err);
  }
}

export async function resolveQrInvitation(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const token = String(req.params.token);
    const password = typeof req.body?.password === 'string' ? req.body.password : undefined;

    const inv = await prisma.qrInvitation.findUnique({
      where: { token },
      include: {
        creator: true,
        room: true,
        transfer: { include: { files: true, sender: true, receiver: true } },
      },
    });

    if (!inv) throw new AppError('Invitation not found.', 404);
    if (inv.revokedAt) throw new AppError('This invitation has been revoked.', 410);
    if (inv.expiresAt && inv.expiresAt < new Date()) {
      throw new AppError('This invitation has expired.', 410);
    }
    if (inv.maxUses && inv.useCount >= inv.maxUses) {
      throw new AppError('This invitation has reached its usage limit.', 410);
    }

    if (inv.passwordHash) {
      if (!password) {
        res.status(200).json({ requiresPassword: true, type: inv.type });
        return;
      }
      const valid = await verifyPassword(password, inv.passwordHash);
      if (!valid) throw new AppError('Incorrect invitation password.', 401);
    }

    await prisma.qrInvitation.update({
      where: { id: inv.id },
      data: { useCount: { increment: 1 } },
    });

    let joinedRoomId: string | null = null;
    if (inv.type === 'room_invite' && inv.roomId) {
      await prisma.roomMember.upsert({
        where: { roomId_userId: { roomId: inv.roomId, userId: req.userId! } },
        update: {},
        create: { roomId: inv.roomId, userId: req.userId!, role: 'member' },
      });
      joinedRoomId = inv.roomId;
    }

    if (inv.type === 'global_transfer' && inv.transferId && inv.transfer) {
      if (inv.transfer.receiverId && inv.transfer.receiverId !== req.userId!) {
        throw new AppError('This transfer invitation has already been claimed.', 403);
      }
      if (!inv.transfer.receiverId) {
        await prisma.transfer.update({
          where: { id: inv.transferId },
          data: { receiverId: req.userId!, status: 'waiting_approval' },
        });
      }
    }

    res.json({
      invitation: {
        id: inv.id,
        token: inv.token,
        type: inv.type,
        metadata: inv.metadata,
        creator: serializeUser(inv.creator),
        room: inv.room
          ? { id: inv.room.id, name: inv.room.name, description: inv.room.description }
          : null,
        joinedRoomId,
        transfer: inv.transfer ? serializeTransfer(inv.transfer) : null,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function revokeQrInvitation(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const id = String(req.params.id);
    const inv = await prisma.qrInvitation.findFirst({
      where: { id, creatorId: req.userId! },
    });
    if (!inv) throw new AppError('Invitation not found', 404);

    await prisma.qrInvitation.update({
      where: { id: inv.id },
      data: { revokedAt: new Date() },
    });
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
}
