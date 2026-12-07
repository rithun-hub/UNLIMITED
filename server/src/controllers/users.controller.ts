import { Response, NextFunction } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma';
import { AuthenticatedRequest } from '../middleware/auth';
import { AppError } from '../middleware/error';
import { serializeUser } from '../utils/serialize';

export async function updateProfile(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const schema = z.object({
      displayName: z.string().min(1).max(50).trim().optional(),
      bio: z.string().max(240).nullable().optional(),
      avatarUrl: z.string().max(500000).nullable().optional(),
    });
    const data = schema.parse(req.body);

    const user = await prisma.user.update({
      where: { id: req.userId! },
      data,
    });

    res.json({ user: serializeUser(user) });
  } catch (err) {
    next(err);
  }
}

export async function updatePreferences(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const schema = z.object({
      theme: z.enum(['light', 'dark', 'system']).optional(),
      readReceiptsEnabled: z.boolean().optional(),
      showOnlineStatus: z.boolean().optional(),
      discoverableNearby: z.boolean().optional(),
      notifyTransfers: z.boolean().optional(),
      notifyMessages: z.boolean().optional(),
      notifyRooms: z.boolean().optional(),
    });
    const data = schema.parse(req.body);

    const preferences = await prisma.userPreference.upsert({
      where: { userId: req.userId! },
      update: data,
      create: { userId: req.userId!, ...data },
    });

    res.json({ preferences });
  } catch (err) {
    next(err);
  }
}

export async function searchUsers(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const q = String(req.query.q || '').trim().toLowerCase();
    if (!q || q.length < 2) {
      res.json({ users: [] });
      return;
    }

    const users = await prisma.user.findMany({
      where: {
        id: { not: req.userId! },
        OR: [
          { username: { contains: q, mode: 'insensitive' } },
          { displayName: { contains: q, mode: 'insensitive' } },
        ],
      },
      take: 20,
    });

    res.json({ users: users.map(serializeUser) });
  } catch (err) {
    next(err);
  }
}

export async function getUserByUsername(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const username = String(req.params.username).toLowerCase();
    const user = await prisma.user.findUnique({ where: { username } });
    if (!user) throw new AppError('User not found', 404);
    res.json({ user: serializeUser(user) });
  } catch (err) {
    next(err);
  }
}

export async function listDevices(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const devices = await prisma.device.findMany({
      where: { userId: req.userId! },
      orderBy: { lastActiveAt: 'desc' },
    });

    res.json({
      devices: devices.map((d) => ({
        ...d,
        lastActiveAt: d.lastActiveAt.toISOString(),
        createdAt: d.createdAt.toISOString(),
        isCurrent: d.id === req.deviceId,
      })),
    });
  } catch (err) {
    next(err);
  }
}

export async function renameDevice(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const { deviceName } = z.object({ deviceName: z.string().min(1).max(64).trim() }).parse(req.body);
    const device = await prisma.device.findFirst({
      where: { id: String(req.params.id), userId: req.userId! },
    });
    if (!device) throw new AppError('Device not found', 404);

    const updated = await prisma.device.update({
      where: { id: device.id },
      data: { deviceName },
    });
    res.json({ device: updated });
  } catch (err) {
    next(err);
  }
}

export async function removeDevice(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const device = await prisma.device.findFirst({
      where: { id: String(req.params.id), userId: req.userId! },
    });
    if (!device) throw new AppError('Device not found', 404);

    await prisma.$transaction([
      prisma.session.updateMany({
        where: { deviceId: device.id, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
      prisma.device.delete({ where: { id: device.id } }),
    ]);

    res.json({ success: true });
  } catch (err) {
    next(err);
  }
}
