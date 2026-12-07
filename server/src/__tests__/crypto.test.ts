import { describe, it, expect } from 'vitest';
import { hashPassword, verifyPassword, generateOpaqueToken, hashToken, signAccessToken, verifyAccessToken } from '../utils/crypto';

describe('UNLIMITED Security & Crypto', () => {
  it('hashes and verifies passwords with bcrypt', async () => {
    const hash = await hashPassword('Unlimited#2026');
    expect(hash).not.toBe('Unlimited#2026');
    expect(await verifyPassword('Unlimited#2026', hash)).toBe(true);
    expect(await verifyPassword('WrongPassword', hash)).toBe(false);
  });

  it('generates opaque tokens and deterministic SHA-256 hashes', () => {
    const t1 = generateOpaqueToken(32);
    const t2 = generateOpaqueToken(32);
    expect(t1).not.toBe(t2);
    expect(hashToken(t1)).toHaveLength(64);
    expect(hashToken(t1)).toBe(hashToken(t1));
  });

  it('signs and verifies JWT access tokens', () => {
    const jwtToken = signAccessToken({ sub: 'user-1', sessionId: 'sess-1', deviceId: 'dev-1' });
    const decoded = verifyAccessToken(jwtToken);
    expect(decoded.sub).toBe('user-1');
    expect(decoded.sessionId).toBe('sess-1');
    expect(decoded.deviceId).toBe('dev-1');
  });
});
