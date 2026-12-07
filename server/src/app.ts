import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import { env } from './config/env';
import { apiRateLimiter } from './middleware/rateLimit';
import { errorHandler } from './middleware/error';
import authRoutes from './routes/auth.routes';
import usersRoutes from './routes/users.routes';
import chatsRoutes from './routes/chats.routes';
import roomsRoutes from './routes/rooms.routes';
import qrRoutes from './routes/qr.routes';
import transfersRoutes from './routes/transfers.routes';
import notificationsRoutes from './routes/notifications.routes';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(
    cors({
      origin: env.corsOrigins,
      credentials: true,
    })
  );
  app.use(compression());
  app.use(express.json({ limit: '2mb' }));
  app.use(cookieParser());
  app.use('/api', apiRateLimiter);

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'UNLIMITED',
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/users', usersRoutes);
  app.use('/api/chats', chatsRoutes);
  app.use('/api/rooms', roomsRoutes);
  app.use('/api/qr', qrRoutes);
  app.use('/api/transfers', transfersRoutes);
  app.use('/api/notifications', notificationsRoutes);

  app.use(errorHandler);

  return app;
}
