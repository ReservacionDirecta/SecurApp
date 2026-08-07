import { describe, it, expect } from 'vitest';
import { getCache, setCache, delCachePattern, publishEvent } from '../redis';

describe('Redis Cache & Resilient Fallback System', () => {
  it('should handle getCache smoothly when Redis is not available or empty key', async () => {
    const data = await getCache<any>('non_existent_key_12345');
    expect(data).toBeNull();
  });

  it('should handle setCache gracefully without throwing unhandled exceptions', async () => {
    await expect(setCache('test_key', { foo: 'bar' }, 10)).resolves.not.toThrow();
  });

  it('should handle delCachePattern gracefully', async () => {
    await expect(delCachePattern('test:*')).resolves.not.toThrow();
  });

  it('should publish events via local fallback event emitter without error', async () => {
    await expect(publishEvent('TEST_CHANNEL', { message: 'hello' })).resolves.not.toThrow();
  });
});
