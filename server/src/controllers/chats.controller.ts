import { Response, NextFunction } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma';
import { AuthenticatedRequest } from '../middleware/auth';
import { AppError } from '../middleware/error';
import { serializeMessage, serializeUser } from '../utils/serialize';
import { getIO } from '../sockets/io';

export async function listConversations(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const memberships = await prisma.conversationMember.findMany({
      where: { userId: req.userId! },
      include: {
        conversation: {
          include: {
            members: { include: { user: true } },
            messages: {
              orderBy: { createdAt: 'desc' },
              take: 1,
              include: { sender: true, attachments: true },
            },
          },
        },
      },
      orderBy: { conversation: { updatedAt: 'desc' } },
    });

    const conversations = await Promise.all(
      memberships.map(async (m) => {
        const otherMember = m.conversation.members.find((cm) => cm.userId !== req.userId!);
        const otherUser = otherMember ? serializeUser(otherMember.user) : null;
        const lastMessage = m.conversation.messages[0]
          ? serializeMessage(m.conversation.messages[0])
          : null;

        const unreadCount = await prisma.message.count({
          where: {
            conversationId: m.conversationId,
            senderId: { not: req.userId! },
            deletedAt: null,
            createdAt: m.lastReadAt ? { gt: m.lastReadAt } : undefined,
          },
        });

        return {
          id: m.conversation.id,
          updatedAt: m.conversation.updatedAt.toISOString(),
          otherUser,
          lastMessage,
          unreadCount,
        };
      })
    );

    res.json({ conversations: conversations.filter((c) => c.otherUser !== null) });
  } catch (err) {
    next(err);
  }
}

export async function getOrCreateConversation(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const { targetUserId } = z.object({ targetUserId: z.string().uuid() }).parse(req.body);
    if (targetUserId === req.userId) {
      throw new AppError('Cannot start a conversation with yourself.', 400);
    }

    const targetUser = await prisma.user.findUnique({ where: { id: targetUserId } });
    if (!targetUser) throw new AppError('User not found', 404);

    // Check existing 1-to-1 conversation
    const existing = await prisma.conversation.findFirst({
      where: {
        AND: [
          { members: { some: { userId: req.userId! } } },
          { members: { some: { userId: targetUserId } } },
        ],
      },
    });

    if (existing) {
      res.json({ conversationId: existing.id });
      return;
    }

    const created = await prisma.conversation.create({
      data: {
        members: {
          create: [{ userId: req.userId! }, { userId: targetUserId }],
        },
      },
    });

    res.status(201).json({ conversationId: created.id });
  } catch (err) {
    next(err);
  }
}

export async function listMessages(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const conversationId = String(req.params.id);
    const member = await prisma.conversationMember.findUnique({
      where: { conversationId_userId: { conversationId, userId: req.userId! } },
    });
    if (!member) throw new AppError('Access denied to this conversation', 403);

    const q = String(req.query.q || '').trim();
    const messages = await prisma.message.findMany({
      where: {
        conversationId,
        ...(q ? { content: { contains: q, mode: 'insensitive' }, deletedAt: null } : {}),
      },
      include: { sender: true, attachments: true },
      orderBy: { createdAt: 'asc' },
      take: 100,
    });

    // Update read status
    await prisma.conversationMember.update({
      where: { id: member.id },
      data: { lastReadAt: new Date() },
    });

    res.json({ messages: messages.map(serializeMessage) });
  } catch (err) {
    next(err);
  }
}

export async function sendMessage(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const conversationId = String(req.params.id);
    const member = await prisma.conversationMember.findUnique({
      where: { conversationId_userId: { conversationId, userId: req.userId! } },
    });
    if (!member) throw new AppError('Access denied to this conversation', 403);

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
            url: z.string().optional().nullable(),
          })
        )
        .optional(),
    });
    const data = schema.parse(req.body);

    const message = await prisma.message.create({
      data: {
        conversationId,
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
                url: a.url || null,
              })),
            }
          : undefined,
      },
      include: { sender: true, attachments: true },
    });

    await prisma.conversation.update({
      where: { id: conversationId },
      data: { updatedAt: new Date() },
    });

    const serialized = serializeMessage(message);

    // Emit real-time to all members of this conversation
    const members = await prisma.conversationMember.findMany({
      where: { conversationId },
    });
    const io = getIO();
    if (io) {
      for (const m of members) {
        io.to(`user:${m.userId}`).emit('chat:message', serialized);
      }
    }

    res.status(201).json({ message: serialized });
  } catch (err) {
    next(err);
  }
}

export async function deleteMessage(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const messageId = String(req.params.messageId);
    const msg = await prisma.message.findUnique({ where: { id: messageId } });
    if (!msg || msg.senderId !== req.userId!) {
      throw new AppError('Message not found or unauthorized', 403);
    }

    const updated = await prisma.message.update({
      where: { id: messageId },
      data: { deletedAt: new Date(), content: '' },
      include: { sender: true, attachments: true },
    });

    const serialized = serializeMessage(updated);
    if (msg.conversationId) {
      const members = await prisma.conversationMember.findMany({
        where: { conversationId: msg.conversationId },
      });
      const io = getIO();
      if (io) {
        for (const m of members) {
          io.to(`user:${m.userId}`).emit('chat:message-deleted', serialized);
        }
      }
    }

    res.json({ message: serialized });
  } catch (err) {
    next(err);
  }
}
