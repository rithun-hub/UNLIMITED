import { describe, it, expect } from 'vitest';
import {
  getOptimalChunkSize,
  computeBlobSha256,
  assembleAndVerifyFile,
} from '../services/transferEngine';

describe('UNLIMITED Critical Transfer Engine Audit', () => {
  it('selects 256 KB chunks for standard files and 1 MB chunks for >100 MB files', () => {
    expect(getOptimalChunkSize(1024 * 1024)).toBe(256 * 1024);
    expect(getOptimalChunkSize(500 * 1024 * 1024)).toBe(1024 * 1024);
  });

  it('splits, reassembles, and verifies SHA-256 of a 1.5 MB binary file without compression', async () => {
    const totalSize = 1536 * 1024; // 1.5 MB
    const originalBytes = new Uint8Array(totalSize);
    for (let i = 0; i < totalSize; i++) {
      originalBytes[i] = (i * 31 + 7) & 0xff;
    }

    const originalBlob = new Blob([originalBytes], { type: 'application/octet-stream' });
    const expectedHash = await computeBlobSha256(originalBlob);
    expect(expectedHash).toHaveLength(64);

    const chunkSize = getOptimalChunkSize(totalSize);
    const totalChunks = Math.ceil(totalSize / chunkSize);
    const chunks: ArrayBuffer[] = [];
    for (let i = 0; i < totalChunks; i++) {
      const start = i * chunkSize;
      const end = Math.min(totalSize, start + chunkSize);
      chunks.push(originalBytes.slice(start, end).buffer);
    }

    const { blob, verified, actualSha256 } = await assembleAndVerifyFile(
      chunks,
      'application/octet-stream',
      expectedHash
    );

    expect(verified).toBe(true);
    expect(actualSha256).toBe(expectedHash);
    expect(blob.size).toBe(totalSize);

    const reassembled = new Uint8Array(await blob.arrayBuffer());
    expect(reassembled[0]).toBe(originalBytes[0]);
    expect(reassembled[totalSize - 1]).toBe(originalBytes[totalSize - 1]);
  });

  it('detects corrupted chunk bytes via SHA-256 verification', async () => {
    const bytes = new Uint8Array([10, 20, 30, 40, 50]);
    const expectedHash = await computeBlobSha256(new Blob([bytes]));

    const corrupted = new Uint8Array([10, 20, 99, 40, 50]);
    const result = await assembleAndVerifyFile(
      [corrupted.buffer],
      'application/octet-stream',
      expectedHash
    );

    expect(result.verified).toBe(false);
    expect(result.actualSha256).not.toBe(expectedHash);
  });
});
