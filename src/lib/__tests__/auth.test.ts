import { describe, it, expect } from 'vitest';
import { hashPassword, verifyPassword, signJwt, verifyJwt } from '../auth';

describe('Auth Utilities', () => {
  it('should hash a password and verify it correctly', async () => {
    const rawPassword = 'SecureGuardPassword123!';
    const hashed = await hashPassword(rawPassword);

    expect(hashed).not.toBe(rawPassword);
    expect(await verifyPassword(rawPassword, hashed)).toBe(true);
    expect(await verifyPassword('WrongPassword', hashed)).toBe(false);
  });

  it('should sign and verify JWT tokens accurately', () => {
    const payload = { id: 'usr-123', role: 'GUARD', email: 'guard1@sec.com' };
    const token = signJwt(payload);

    expect(typeof token).toBe('string');

    const decoded = verifyJwt(token);
    expect(decoded).not.toBeNull();
    expect(decoded?.id).toBe('usr-123');
    expect(decoded?.role).toBe('GUARD');
    expect(decoded?.email).toBe('guard1@sec.com');
  });

  it('should return null when verifying an invalid JWT token', () => {
    const decoded = verifyJwt('invalid.token.structure');
    expect(decoded).toBeNull();
  });
});
