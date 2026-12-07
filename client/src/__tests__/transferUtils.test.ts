import { describe, it, expect } from 'vitest';
import { formatBytes, formatSpeed, formatEta } from '../utils/format';

describe('UNLIMITED Formatting Utilities', () => {
  it('formats byte sizes accurately', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(1024)).toBe('1.00 KB');
    expect(formatBytes(1024 * 1024 * 1024)).toBe('1.00 GB');
    expect(formatBytes('5368709120')).toBe('5.00 GB');
  });

  it('formats transfer speed and ETA', () => {
    expect(formatSpeed(1048576)).toBe('1.00 MB/s');
    expect(formatEta(0)).toBe('Done');
    expect(formatEta(90)).toBe('1m 30s');
    expect(formatEta(null)).toBe('Calculating...');
  });
});
