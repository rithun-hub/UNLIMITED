import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import nodemailer from 'nodemailer';
import { authenticator } from 'otplib';
import { prisma } from '../config/prisma';
import { env } from '../config/env';
import {
  generateOpaqueToken,
  hashPassword,
  hashToken,
  parseUserAgent,
  signAccessToken,
  verifyPassword,
} from '../utils/crypto';
import { serializeUser } from '../utils/serialize';
import { AuthenticatedRequest } from '../middleware/auth';
import { AppError } from '../middleware/error';

const registerSchema = z.object({
  email: z.string().email('Enter a valid email address').toLowerCase().trim(),
  username: z
    .string()
    .min(3, 'Username must be at least 3 characters')
    .max(24, 'Username must be at most 24 characters')
    .regex(/^[a-zA-Z0-9_]+$/, 'Username can only contain letters, numbers, and underscores')
    .toLowerCase()
    .trim(),
  displayName: z.string().min(1, 'Display name is required').max(50).trim(),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
  deviceName: z.string().max(64).optional(),
});

const loginSchema = z.object({
  identifier: z.string().min(1, 'Email or username is required').trim(),
  password: z.string().min(1, 'Password is required'),
  totpCode: z.string().optional(),
  deviceName: z.string().max(64).optional(),
});

const forgotSchema = z.object({
  email: z.string().email('Enter a valid email address').toLowerCase().trim(),
});

const resetSchema = z.object({
  token: z.string().min(10, 'Invalid reset token'),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
});

function setAuthCookies(res: Response, refreshToken: string) {
  res.cookie('unlimited_refresh', refreshToken, {
    httpOnly: true,
    secure: env.cookieSecure,
    sameSite: env.cookieSameSite,
    maxAge: 30 * 24 * 60 * 60 * 1000,
    path: '/api/auth',
  });
}

async function createSessionAndDevice(
  req: Request,
  userId: string,
  customDeviceName?: string
) {
  const ua = req.headers['user-agent'];
  const parsed = parseUserAgent(ua);
  const deviceName = customDeviceName || `${parsed.os} ${parsed.browser}`;

  const device = await prisma.device.create({
    data: {
      userId,
      deviceName,
      deviceType: parsed.deviceType,
      os: parsed.os,
      browser: parsed.browser,
      isOnline: true,
      lastActiveAt: new Date(),
    },
  });

  const refreshToken = generateOpaqueToken(48);
  const session = await prisma.session.create({
    data: {
      userId,
      deviceId: device.id,
      refreshTokenHash: hashToken(refreshToken),
      userAgent: ua?.slice(0, 255) || null,
      ipAddress: req.ip || null,
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    },
  });

  const accessToken = signAccessToken({
    sub: userId,
    sessionId: session.id,
    deviceId: device.id,
  });

  return { accessToken, refreshToken, deviceId: device.id, sessionId: session.id };
}

export async function register(req: Request, res: Response, next: NextFunction) {
  try {
    const data = registerSchema.parse(req.body);

    const existing = await prisma.user.findFirst({
      where: { OR: [{ email: data.email }, { username: data.username }] },
      select: { email: true, username: true },
    });

    if (existing) {
      throw new AppError(
        existing.email === data.email
          ? 'An account with this email already exists.'
          : 'This username is already taken.',
        409
      );
    }

    const passwordHash = await hashPassword(data.password);

    const user = await prisma.user.create({
      data: {
        email: data.email,
        username: data.username,
        displayName: data.displayName,
        passwordHash,
        isOnline: true,
        twoFactorEnabled: false,
        preferences: { create: {} },
      },
      include: { preferences: true },
    });

    const { accessToken, refreshToken, deviceId } = await createSessionAndDevice(
      req,
      user.id,
      data.deviceName
    );
    setAuthCookies(res, refreshToken);

    res.status(201).json({
      accessToken,
      deviceId,
      user: serializeUser(user),
      preferences: user.preferences,
    });
  } catch (err) {
    next(err);
  }
}

export async function login(req: Request, res: Response, next: NextFunction) {
  try {
    const data = loginSchema.parse(req.body);
    const identifier = data.identifier.toLowerCase();

    const user = await prisma.user.findFirst({
      where: { OR: [{ email: identifier }, { username: identifier }] },
      include: { preferences: true },
    });

    if (!user || !(await verifyPassword(data.password, user.passwordHash))) {
      throw new AppError('Invalid email/username or password.', 401);
    }

    // Two-step verification is strictly optional and only checked when the user enabled it
    if (user.twoFactorEnabled && user.twoFactorSecret) {
      if (!data.totpCode) {
        res.status(200).json({ requiresTwoFactor: true });
        return;
      }
      const validTotp = authenticator.check(data.totpCode.trim(), user.twoFactorSecret);
      if (!validTotp) {
        throw new AppError('Invalid two-step verification code.', 401);
      }
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { isOnline: true, lastSeenAt: new Date() },
    });

    const { accessToken, refreshToken, deviceId } = await createSessionAndDevice(
      req,
      user.id,
      data.deviceName
    );
    setAuthCookies(res, refreshToken);

    res.json({
      accessToken,
      deviceId,
      user: serializeUser(user),
      preferences: user.preferences,
    });
  } catch (err) {
    next(err);
  }
}

export async function refresh(req: Request, res: Response, next: NextFunction) {
  try {
    const token = req.cookies?.unlimited_refresh as string | undefined;
    if (!token) {
      throw new AppError('Refresh token missing', 401);
    }

    const tokenHash = hashToken(token);
    const session = await prisma.session.findUnique({
      where: { refreshTokenHash: tokenHash },
      include: { user: { include: { preferences: true } } },
    });

    if (!session || session.revokedAt || session.expiresAt < new Date()) {
      throw new AppError('Session expired or revoked', 401);
    }

    const newRefreshToken = generateOpaqueToken(48);
    await prisma.session.update({
      where: { id: session.id },
      data: {
        refreshTokenHash: hashToken(newRefreshToken),
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      },
    });

    if (session.deviceId) {
      await prisma.device.update({
        where: { id: session.deviceId },
        data: { isOnline: true, lastActiveAt: new Date() },
      });
    }

    const accessToken = signAccessToken({
      sub: session.userId,
      sessionId: session.id,
      deviceId: session.deviceId || undefined,
    });

    setAuthCookies(res, newRefreshToken);

    res.json({
      accessToken,
      deviceId: session.deviceId,
      user: serializeUser(session.user),
      preferences: session.user.preferences,
    });
  } catch (err) {
    next(err);
  }
}

export async function logout(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    if (req.sessionId) {
      await prisma.session.update({
        where: { id: req.sessionId },
        data: { revokedAt: new Date() },
      });
    }
    if (req.deviceId) {
      await prisma.device.update({
        where: { id: req.deviceId },
        data: { isOnline: false, lastActiveAt: new Date() },
      });
    }
    res.clearCookie('unlimited_refresh', { path: '/api/auth' });
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
}

export async function logoutOtherDevices(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    await prisma.session.updateMany({
      where: {
        userId: req.userId!,
        id: { not: req.sessionId },
        revokedAt: null,
      },
      data: { revokedAt: new Date() },
    });
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
}

export async function me(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.userId! },
      include: { preferences: true },
    });
    if (!user) throw new AppError('User not found', 404);
    res.json({
      user: serializeUser(user),
      preferences: user.preferences,
      deviceId: req.deviceId || null,
    });
  } catch (err) {
    next(err);
  }
}

export async function forgotPassword(req: Request, res: Response, next: NextFunction) {
  try {
    const { email } = forgotSchema.parse(req.body);
    const user = await prisma.user.findUnique({ where: { email } });

    if (user) {
      const rawToken = generateOpaqueToken(32);
      await prisma.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash: hashToken(rawToken),
          expiresAt: new Date(Date.now() + 60 * 60 * 1000),
        },
      });

      const resetUrl = `${env.clientUrl}/reset-password?token=${rawToken}`;

      if (env.smtpHost && env.smtpUser && env.smtpPass) {
        const transporter = nodemailer.createTransport({
          host: env.smtpHost,
          port: env.smtpPort,
          secure: env.smtpPort === 465,
          auth: { user: env.smtpUser, pass: env.smtpPass },
        });

        await transporter.sendMail({
          from: env.smtpFrom,
          to: user.email,
          subject: 'Reset your UNLIMITED password',
          text: `Reset your UNLIMITED password using this link (valid for 1 hour): ${resetUrl}`,
          html: `<p>Reset your <strong>UNLIMITED</strong> password using the link below (valid for 1 hour):</p><p><a href="${resetUrl}">${resetUrl}</a></p>`,
        });
      } else if (!env.isProduction) {
        console.info(`[UNLIMITED Dev Password Reset] ${user.email}: ${resetUrl}`);
      }
    }

    res.json({
      message:
        'If an account with that email exists, password reset instructions have been sent.',
    });
  } catch (err) {
    next(err);
  }
}

export async function resetPassword(req: Request, res: Response, next: NextFunction) {
  try {
    const { token, password } = resetSchema.parse(req.body);
    const tokenHash = hashToken(token);

    const record = await prisma.passwordResetToken.findUnique({
      where: { tokenHash },
    });

    if (!record || record.usedAt || record.expiresAt < new Date()) {
      throw new AppError('Reset link is invalid or has expired.', 400);
    }

    const passwordHash = await hashPassword(password);

    await prisma.$transaction([
      prisma.user.update({
        where: { id: record.userId },
        data: { passwordHash },
      }),
      prisma.passwordResetToken.update({
        where: { id: record.id },
        data: { usedAt: new Date() },
      }),
      prisma.session.updateMany({
        where: { userId: record.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);

    res.json({ message: 'Password updated successfully. You can now log in.' });
  } catch (err) {
    next(err);
  }
}

export async function setupTwoFactor(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.userId! } });
    if (!user) throw new AppError('User not found', 404);

    const secret = authenticator.generateSecret();
    const otpauthUrl = authenticator.keyuri(user.email, 'UNLIMITED', secret);

    await prisma.user.update({
      where: { id: user.id },
      data: { twoFactorSecret: secret },
    });

    res.json({ secret, otpauthUrl });
  } catch (err) {
    next(err);
  }
}

export async function enableTwoFactor(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const { code } = z.object({ code: z.string().min(6) }).parse(req.body);
    const user = await prisma.user.findUnique({ where: { id: req.userId! } });
    if (!user || !user.twoFactorSecret) {
      throw new AppError('Two-step setup has not been initiated.', 400);
    }

    if (!authenticator.check(code.trim(), user.twoFactorSecret)) {
      throw new AppError('Invalid verification code.', 400);
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { twoFactorEnabled: true },
    });

    res.json({ twoFactorEnabled: true });
  } catch (err) {
    next(err);
  }
}

export async function disableTwoFactor(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const { password } = z.object({ password: z.string().min(1) }).parse(req.body);
    const user = await prisma.user.findUnique({ where: { id: req.userId! } });
    if (!user || !(await verifyPassword(password, user.passwordHash))) {
      throw new AppError('Incorrect password.', 401);
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { twoFactorEnabled: false, twoFactorSecret: null },
    });

    res.json({ twoFactorEnabled: false });
  } catch (err) {
    next(err);
  }
}
