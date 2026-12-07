import { Response, NextFunction } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma';
import { AuthenticatedRequest } from '../middleware/auth';
import { AppError } from '../middleware/error';
import { generateOpaqueToken } from '../utils/crypto';
import { serializeMessage, serializeTransfer, serializeUser } from '../utils/serialize';
import { getIO } from '../sockets/io';

async function requireRoomMember(roomId: string, userId: string) {
  const member = await prisma.roomMember.findUnique({
    where: { roomId_userId: { roomId, userId } },
  });
  if (!member) throw new AppError('You do not have access to this private room.', 403);
  return member;
}

export async function listRooms(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const memberships = await prisma.roomMember.findMany({
      where: { userId: req.userId! },
      include: {
        room: {
          include: { _count: { select: { members: true } } },
        },
      },
      orderBy: { room: { updatedAt: 'desc' } },
    });

    res.json({
      rooms: memberships.map((m) => ({
        id: m.room.id,
        slug: m.room.slug,
        name: m.room.name,
        description: m.room.description,
        imageUrl: m.room.imageUrl,
        isPrivate: m.room.isPrivate,
        memberCount: m.room._count.members,
        myRole: m.role,
        createdAt: m.room.createdAt.toISOString(),
      })),
    });
  } catch (err) {
    next(err);
  }
}

export async function createRoom(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const schema = z.object({
      name: z.string().min(2, 'Room name must be at least 2 characters').max(64).trim(),
      description: z.string().max(240).optional().nullable(),
      imageUrl: z.string().max(500000).optional().nullable(),
    });
    const data = schema.parse(req.body);
    const slug = `room-${generateOpaqueToken(6).toLowerCase()}`;

    const room = await prisma.privateRoom.create({
      data: {
        slug,
        name: data.name,
        description: data.description || null,
        imageUrl: data.imageUrl || null,
        isPrivate: true,
        creatorId: req.userId!,
        members: {
          create: { userId: req.userId!, role: 'owner' },
        },
      },
      include: { _count: { select: { members: true } } },
    });

    res.status(201).json({
      room: {
        id: room.id,
        slug: room.slug,
        name: room.name,
        description: room.description,
        imageUrl: room.imageUrl,
        isPrivate: room.isPrivate,
        memberCount: room._count.members,
        myRole: 'owner',
        createdAt: room.createdAt.toISOString(),
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function getRoomDetails(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const roomId = String(req.params.id);
    const membership = await requireRoomMember(roomId, req.userId!);

    const room = await prisma.privateRoom.findUnique({
      where: { id: roomId },
      include: {
        members: { include: { user: true }, orderBy: { joinedAt: 'asc' } },
      },
    });
    if (!room) throw new AppError('Room not found', 404);

    const messages = await prisma.message.findMany({
      where: { roomId },
      include: { sender: true, attachments: true },
      orderBy: { createdAt: 'asc' },
      take: 100,
    });

    const transfers = await prisma.transfer.findMany({
      where: { roomId },
      include: { files: true, sender: true, receiver: true },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    res.json({
      room: {
        id: room.id,
        slug: room.slug,
        name: room.name,
        description: room.description,
        imageUrl: room.imageUrl,
        isPrivate: room.isPrivate,
        memberCount: room.members.length,
        myRole: membership.role,
        createdAt: room.createdAt.toISOString(),
      },
      members: room.members.map((m) => ({
        id: m.id,
        userId: m.userId,
        role: m.role,
        joinedAt: m.joinedAt.toISOString(),
        user: serializeUser(m.user),
      })),
      messages: messages.map(serializeMessage),
      transfers: transfers.map(serializeTransfer),
    });
  } catch (err) {
    next(err);
  }
}

export async function sendRoomMessage(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const roomId = String(req.params.id);
    await requireRoomMember(roomId, req.userId!);

    const schema = z.object({
      content: z.string().min(1).max(4000),
      messageType: z.enum(['text', 'file', 'voice']).default('text'),
      attachments: z
        .array(
          z.object({
            fileName: z.string().min(1),
            mimeType: z.string().min(1),
            sizeBytes: z.union([z.number(), z.string()]),
            transferId: z.string().uuid().optional().nullable(),
          })
        )
        .optional(),
    });
    const data = schema.parse(req.body);

    const message = await prisma.message.create({
      data: {
        roomId,
        senderId: req.userId!,
        content: data.content,
        messageType: data.messageType,
        deliveryStatus: 'sent',
        attachments: data.attachments
          ? {
              create: data.attachments.map((a) => ({
                fileName: a.fileName,
                mimeType: a.mimeType,
                sizeBytes: BigInt(a.sizeBytes),
                transferId: a.transferId || null,
              })),
            }
          : undefined,
      },
      include: { sender: true, attachments: true },
    });

    await prisma.privateRoom.update({
      where: { id: roomId },
      data: { updatedAt: new Date() },
    });

    const serialized = serializeMessage(message);
    const io = getIO();
    if (io) {
      io.to(`room:${roomId}`).emit('room:message', serialized);
    }

    res.status(201).json({ message: serialized });
  } catch (err) {
    next(err);
  }
}

export async function addRoomMember(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const roomId = String(req.params.id);
    const actor = await requireRoomMember(roomId, req.userId!);
    if (actor.role !== 'owner' && actor.role !== 'admin') {
      throw new AppError('Only room owners or admins can invite members.', 403);
    }

    const { username, role } = z
      .object({
        username: z.string().min(1).toLowerCase().trim(),
        role: z.enum(['admin', 'member']).default('member'),
      })
      .parse(req.body);

    const target = await prisma.user.findUnique({ where: { username } });
    if (!target) throw new AppError('User not found', 404);

    const member = await prisma.roomMember.upsert({
      where: { roomId_userId: { roomId, userId: target.id } },
      update: { role },
      create: { roomId, userId: target.id, role },
      include: { user: true },
    });

    res.status(201).json({
      member: {
        id: member.id,
        userId: member.userId,
        role: member.role,
        joinedAt: member.joinedAt.toISOString(),
        user: serializeUser(member.user),
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function removeRoomMember(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const roomId = String(req.params.id);
    const targetUserId = String(req.params.userId);
    const actor = await requireRoomMember(roomId, req.userId!);

    const isSelf = targetUserId === req.userId!;
    if (!isSelf && actor.role !== 'owner' && actor.role !== 'admin') {
      throw new AppError('Only room owners or admins can remove members.', 403);
    }

    const target = await prisma.roomMember.findUnique({
      where: { roomId_userId: { roomId, userId: targetUserId } },
    });
    if (!target) throw new AppError('Member not found', 404);
    if (target.role === 'owner' && !isSelf) {
      throw new AppError('Cannot remove the room owner.', 403);
    }

    await prisma.roomMember.delete({ where: { id: target.id } });
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
}

export async function deleteRoom(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const roomId = String(req.params.id);
    const actor = await requireRoomMember(roomId, req.userId!);
    if (actor.role !== 'owner') {
      throw new AppError('Only the room owner can delete this room.', 403);
    }

    await prisma.privateRoom.delete({ where: { id: roomId } });
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
}
