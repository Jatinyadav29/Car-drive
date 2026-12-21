import { describe, expect, it } from 'vitest';
import { decodeInputBytes, encodeInputBytes } from './ghost';

describe('ghost input storage', () => {
  it('round trips a compact input stream through local storage encoding', () => {
    const original = Uint8Array.from({ length: 10_000 }, (_, i) => i % 32);
    const decoded = decodeInputBytes(encodeInputBytes(original));
    expect(decoded).not.toBeNull();
    expect(decoded).toEqual(original);
  });

  it('rejects malformed encoded input safely', () => {
    expect(decodeInputBytes('not valid base64 %')).toBeNull();
  });
});
