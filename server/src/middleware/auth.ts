import { Request, Response, NextFunction } from 'express';
import { verifyAccessToken } from '../utils/crypto';
import { prisma } from '../config/prisma';

export interface AuthenticatedRequest extends Request {
  userId?: string;
  sessionId?: string;
  deviceId?: string;
}

export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    const token = authHeader?.startsWith('Bearer ')
      ? authHeader.slice(7)
      : (req.cookies?.unlimited_access as string | undefined);

    if (!token) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }

    const payload = verifyAccessToken(token);
    const session = await prisma.session.findUnique({
      where: { id: payload.sessionId },
      select: { id: true, userId: true, deviceId: true, revokedAt: true, expiresAt: true },
    });

    if (!session || session.revokedAt || session.expiresAt < new Date()) {
      res.status(401).json({ error: 'Session expired or revoked' });
      return;
    }

    req.userId = payload.sub;
    req.sessionId = session.id;
    req.deviceId = session.deviceId || payload.deviceId;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired access token' });
  }
}
