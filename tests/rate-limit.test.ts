import { describe, expect, it } from 'vitest';
import { checkRateLimit, resetRateLimitStore } from '@/lib/security/rate-limit';
import { toPublicItem } from '@/lib/security/sanitize';
import { createSeedPayload } from '@/lib/services/seed-data';

describe('Rate Limiting & Public Response Sanitization', () => {
  it('enforces sliding-window rate limits per client and key prefix', () => {
    resetRateLimitStore();
    const cfg = { keyPrefix: 'test-route', limit: 3, windowMs: 60_000 };

    expect(checkRateLimit('127.0.0.1', cfg, 1000).allowed).toBe(true);
    expect(checkRateLimit('127.0.0.1', cfg, 2000).allowed).toBe(true);
    expect(checkRateLimit('127.0.0.1', cfg, 3000).allowed).toBe(true);

    const blocked = checkRateLimit('127.0.0.1', cfg, 4000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.remaining).toBe(0);

    // Different IP is unaffected
    expect(checkRateLimit('10.0.0.2', cfg, 4000).allowed).toBe(true);

    // Window expiry allows requests again
    expect(checkRateLimit('127.0.0.1', cfg, 65_000).allowed).toBe(true);
  });

  it('strips hiddenNotes and hiddenDetails from public item projections', () => {
    const seed = createSeedPayload();
    const foundItem = seed.items.find((i) => i.id === 'found-1');
    expect(foundItem).toBeDefined();
    expect(foundItem?.hiddenNotes).toBeTruthy();
    expect(foundItem?.extracted.hiddenDetails.length).toBeGreaterThan(0);

    const publicItem = toPublicItem(foundItem!);
    expect('hiddenNotes' in publicItem).toBe(false);
    expect('hiddenDetails' in publicItem.extracted).toBe(false);
    expect(publicItem.extracted.hiddenDetailsCount).toBe(
      foundItem!.extracted.hiddenDetails.length
    );
  });
});
