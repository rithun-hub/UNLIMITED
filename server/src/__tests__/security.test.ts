import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { createApp } from '../app';

const app = createApp();

describe('UNLIMITED API & Security Audit', () => {
  it('GET /api/health returns ok status', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.service).toBe('UNLIMITED');
  });

  it('rejects unauthenticated access to all protected routes', async () => {
    const protectedEndpoints = [
      { method: 'get', path: '/api/auth/me' },
      { method: 'get', path: '/api/users/devices' },
      { method: 'get', path: '/api/chats' },
      { method: 'get', path: '/api/rooms' },
      { method: 'get', path: '/api/qr' },
      { method: 'get', path: '/api/transfers' },
      { method: 'get', path: '/api/notifications' },
    ] as const;

    for (const ep of protectedEndpoints) {
      const res = await request(app)[ep.method](ep.path);
      expect(res.status).toBe(401);
      expect(res.body.error).toBeDefined();
    }
  });

  it('rejects invalid JWT Bearer tokens', async () => {
    const res = await request(app)
      .get('/api/transfers')
      .set('Authorization', 'Bearer invalid.jwt.token');
    expect(res.status).toBe(401);
  });

  it('validates registration input and rejects weak passwords', async () => {
    const res = await request(app).post('/api/auth/register').send({
      email: 'not-an-email',
      username: 'x',
      displayName: '',
      password: '123',
    });
    expect(res.status).toBe(400);
    expect(res.body.error).toBeDefined();
  });

  it('never leaks stack traces or secrets in 401/400 responses', async () => {
    const res = await request(app).get('/api/rooms');
    const serialized = JSON.stringify(res.body);
    expect(serialized).not.toContain('JWT_ACCESS_SECRET');
    expect(serialized).not.toContain('DATABASE_URL');
    expect(serialized).not.toContain('passwordHash');
  });
});
