import { Socket } from 'socket.io-client';
import { TRANSFER_CONSTANTS, type ConnectionMode, type IceServerConfig, type TransferStatus } from '@unlimited/shared';
import { saveLocalFile, triggerBrowserDownload } from './localFileStore';

export interface ActiveTransferSession {
  transferId: string;
  peerUserId: string;
  direction: 'send' | 'receive';
  status: TransferStatus;
  connectionMode: ConnectionMode;
  totalBytes: number;
  transferredBytes: number;
  speedBytesPerSec: number;
  etaSeconds: number | null;
  files: { name: string; size: number; mimeType: string }[];
  paused: boolean;
  cancelled: boolean;
  error?: string;
}

export type TransferListener = (sessions: ActiveTransferSession[]) => void;

export function getOptimalChunkSize(fileSize: number): number {
  return fileSize > 100 * 1024 * 1024
    ? TRANSFER_CONSTANTS.LARGE_FILE_CHUNK_SIZE
    : TRANSFER_CONSTANTS.DEFAULT_CHUNK_SIZE;
}

export async function computeBlobSha256(blob: Blob): Promise<string | null> {
  if (blob.size > 256 * 1024 * 1024 || !crypto?.subtle) return null;
  const buffer = await blob.arrayBuffer();
  const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function computeSha256IfFeasible(file: File): Promise<string | null> {
  return computeBlobSha256(file);
}

export async function assembleAndVerifyFile(
  chunks: ArrayBuffer[],
  mimeType: string,
  expectedSha256: string | null
): Promise<{ blob: Blob; verified: boolean; actualSha256: string | null }> {
  const blob = new Blob(chunks, { type: mimeType });
  const actualSha256 = expectedSha256 ? await computeBlobSha256(blob) : null;
  const verified = !expectedSha256 || actualSha256 === expectedSha256;
  return { blob, verified, actualSha256 };
}

interface IncomingFileBuffer {
  fileName: string;
  mimeType: string;
  fileSize: number;
  sha256Hash: string | null;
  totalChunks: number;
  chunks: ArrayBuffer[];
  receivedChunks: number;
  receivedBytes: number;
}

export class TransferEngine {
  private socket: Socket | null = null;
  private iceServers: IceServerConfig[] = [{ urls: 'stun:stun.l.google.com:19302' }];
  private peers = new Map<string, RTCPeerConnection>();
  private channels = new Map<string, RTCDataChannel>();
  private sessions = new Map<string, ActiveTransferSession>();
  private incomingBuffers = new Map<string, Map<number, IncomingFileBuffer>>();
  private approvalWaiters = new Map<string, (accepted: boolean) => void>();
  private listeners = new Set<TransferListener>();
  private onApiSync?: (
    transferId: string,
    patch: {
      status?: TransferStatus;
      connectionMode?: ConnectionMode;
      transferredBytes?: number;
      speedBytesPerSec?: number;
      etaSeconds?: number | null;
    }
  ) => void;

  setIceServers(servers: IceServerConfig[]) {
    if (servers.length > 0) this.iceServers = servers;
  }

  setApiSyncCallback(cb: TransferEngine['onApiSync']) {
    this.onApiSync = cb;
  }

  subscribe(listener: TransferListener): () => void {
    this.listeners.add(listener);
    listener(this.getSessions());
    return () => this.listeners.delete(listener);
  }

  getSessions(): ActiveTransferSession[] {
    return Array.from(this.sessions.values());
  }

  private emitChange() {
    const list = this.getSessions();
    this.listeners.forEach((l) => l(list));
  }

  attachSocket(socket: Socket) {
    this.socket = socket;

    socket.on('webrtc:offer', async ({ fromUserId, transferId, sdp }) => {
      const pc = this.createPeerConnection(transferId, fromUserId);
      pc.ondatachannel = (event) => {
        this.setupReceiveChannel(transferId, fromUserId, event.channel);
      };
      await pc.setRemoteDescription(new RTCSessionDescription(sdp));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      socket.emit('webrtc:answer', { targetUserId: fromUserId, transferId, sdp: answer });
    });

    socket.on('webrtc:answer', async ({ transferId, sdp }) => {
      const pc = this.peers.get(transferId);
      if (pc) {
        await pc.setRemoteDescription(new RTCSessionDescription(sdp));
      }
    });

    socket.on('webrtc:ice-candidate', async ({ transferId, candidate }) => {
      const pc = this.peers.get(transferId);
      if (pc && candidate) {
        await pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {});
      }
    });

    socket.on('transfer:control', ({ transferId, action }) => {
      if (action === 'accept' || action === 'cancel') {
        const waiter = this.approvalWaiters.get(transferId);
        if (waiter) {
          this.approvalWaiters.delete(transferId);
          waiter(action === 'accept');
        }
      }

      const session = this.sessions.get(transferId);
      if (!session) return;
      if (action === 'pause') {
        session.paused = true;
        session.status = 'paused';
      } else if (action === 'resume') {
        session.paused = false;
        session.status = 'transferring';
      } else if (action === 'cancel') {
        session.cancelled = true;
        session.status = 'cancelled';
        this.cleanupPeer(transferId);
      }
      this.emitChange();
    });

    socket.on('relay:chunk', async (data) => {
      await this.handleIncomingChunk(data.transferId, data.fromUserId, data);
    });
  }

  private createPeerConnection(transferId: string, peerUserId: string): RTCPeerConnection {
    const existing = this.peers.get(transferId);
    if (existing) existing.close();

    const pc = new RTCPeerConnection({ iceServers: this.iceServers });
    this.peers.set(transferId, pc);

    pc.onicecandidate = (event) => {
      if (event.candidate && this.socket) {
        this.socket.emit('webrtc:ice-candidate', {
          targetUserId: peerUserId,
          transferId,
          candidate: event.candidate,
        });
      }
    };

    pc.onconnectionstatechange = () => {
      const session = this.sessions.get(transferId);
      if (!session) return;
      if (pc.connectionState === 'disconnected') {
        session.status = 'reconnecting';
        this.emitChange();
      } else if (pc.connectionState === 'failed') {
        session.connectionMode = 'relay_fallback';
        this.emitChange();
      }
    };

    return pc;
  }

  private waitForPeerApproval(transferId: string, timeoutMs = 120000): Promise<boolean> {
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.approvalWaiters.delete(transferId);
        resolve(false);
      }, timeoutMs);

      this.approvalWaiters.set(transferId, (accepted) => {
        clearTimeout(timer);
        resolve(accepted);
      });
    });
  }

  async sendFiles(
    transferId: string,
    peerUserId: string,
    files: File[],
    requireApproval = true
  ): Promise<void> {
    const totalBytes = files.reduce((acc, f) => acc + f.size, 0);
    const session: ActiveTransferSession = {
      transferId,
      peerUserId,
      direction: 'send',
      status: requireApproval ? 'waiting_approval' : 'connecting',
      connectionMode: 'p2p_webrtc',
      totalBytes,
      transferredBytes: 0,
      speedBytesPerSec: 0,
      etaSeconds: null,
      files: files.map((f) => ({ name: f.name, size: f.size, mimeType: f.type || 'application/octet-stream' })),
      paused: false,
      cancelled: false,
    };
    this.sessions.set(transferId, session);
    this.emitChange();

    if (requireApproval) {
      const accepted = await this.waitForPeerApproval(transferId);
      if (!accepted || session.cancelled) {
        session.status = 'cancelled';
        this.emitChange();
        this.onApiSync?.(transferId, { status: 'cancelled' });
        return;
      }
      session.status = 'connecting';
      this.emitChange();
    }

    const useWebRTC = await this.tryOpenDataChannel(transferId, peerUserId, 8000);
    if (!useWebRTC) {
      session.connectionMode = 'relay_fallback';
      this.onApiSync?.(transferId, { connectionMode: 'relay_fallback', status: 'transferring' });
    } else {
      session.connectionMode = 'p2p_webrtc';
      this.onApiSync?.(transferId, { connectionMode: 'p2p_webrtc', status: 'transferring' });
    }

    session.status = 'transferring';
    this.emitChange();

    const startTime = performance.now();
    let lastReportTime = startTime;

    for (let fileIndex = 0; fileIndex < files.length; fileIndex++) {
      const file = files[fileIndex];
      const chunkSize = getOptimalChunkSize(file.size);
      const totalChunks = Math.max(1, Math.ceil(file.size / chunkSize));
      const sha256Hash = await computeSha256IfFeasible(file);

      const metaPacket = JSON.stringify({
        kind: 'file-meta',
        transferId,
        fileIndex,
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        fileSize: file.size,
        sha256Hash,
        totalChunks,
      });

      const channel = this.channels.get(transferId);
      if (useWebRTC && channel && channel.readyState === 'open') {
        channel.send(metaPacket);
      }

      for (let chunkIndex = 0; chunkIndex < totalChunks; chunkIndex++) {
        while (session.paused && !session.cancelled) {
          await new Promise((r) => setTimeout(r, 200));
        }
        if (session.cancelled) {
          this.onApiSync?.(transferId, { status: 'cancelled' });
          return;
        }

        const start = chunkIndex * chunkSize;
        const end = Math.min(file.size, start + chunkSize);
        const sliceBuffer = await file.slice(start, end).arrayBuffer();

        if (useWebRTC && channel && channel.readyState === 'open') {
          if (channel.bufferedAmount > TRANSFER_CONSTANTS.MAX_BUFFERED_AMOUNT) {
            await new Promise<void>((resolve) => {
              channel.bufferedAmountLowThreshold = TRANSFER_CONSTANTS.LOW_WATER_MARK;
              const onLow = () => {
                channel.removeEventListener('bufferedamountlow', onLow);
                resolve();
              };
              channel.addEventListener('bufferedamountlow', onLow);
            });
          }
          // Prefix 8 bytes: fileIndex (uint32) + chunkIndex (uint32)
          const packet = new Uint8Array(8 + sliceBuffer.byteLength);
          const view = new DataView(packet.buffer);
          view.setUint32(0, fileIndex);
          view.setUint32(4, chunkIndex);
          packet.set(new Uint8Array(sliceBuffer), 8);
          channel.send(packet.buffer);
        } else if (this.socket) {
          this.socket.emit('relay:chunk', {
            targetUserId: peerUserId,
            transferId,
            fileIndex,
            chunkIndex,
            totalChunks,
            fileName: file.name,
            mimeType: file.type || 'application/octet-stream',
            fileSize: file.size,
            sha256Hash: chunkIndex === 0 ? sha256Hash : undefined,
            chunk: sliceBuffer,
          });
          // Gentle pacing for Socket.IO relay
          await new Promise((r) => setTimeout(r, 5));
        }

        session.transferredBytes += sliceBuffer.byteLength;
        const now = performance.now();
        if (now - lastReportTime >= TRANSFER_CONSTANTS.PROGRESS_EMIT_INTERVAL_MS) {
          const elapsedSec = Math.max(0.1, (now - startTime) / 1000);
          session.speedBytesPerSec = Math.round(session.transferredBytes / elapsedSec);
          const remaining = Math.max(0, session.totalBytes - session.transferredBytes);
          session.etaSeconds =
            session.speedBytesPerSec > 0
              ? Math.ceil(remaining / session.speedBytesPerSec)
              : null;
          lastReportTime = now;
          this.emitChange();
          this.onApiSync?.(transferId, {
            transferredBytes: session.transferredBytes,
            speedBytesPerSec: session.speedBytesPerSec,
            etaSeconds: session.etaSeconds,
          });
        }
      }

      // Record sent file metadata locally
      await saveLocalFile({
        id: `${transferId}-sent-${fileIndex}`,
        transferId,
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        sizeBytes: file.size,
        direction: 'sent',
        sha256Hash,
        createdAt: new Date().toISOString(),
      }).catch(() => {});
    }

    session.status = 'completed';
    session.etaSeconds = 0;
    this.emitChange();
    this.onApiSync?.(transferId, {
      status: 'completed',
      transferredBytes: session.totalBytes,
      etaSeconds: 0,
    });
    this.cleanupPeer(transferId);
  }

  private tryOpenDataChannel(
    transferId: string,
    peerUserId: string,
    timeoutMs: number
  ): Promise<boolean> {
    return new Promise((resolve) => {
      if (!this.socket || typeof RTCPeerConnection === 'undefined') {
        resolve(false);
        return;
      }

      const pc = this.createPeerConnection(transferId, peerUserId);
      const channel = pc.createDataChannel('unlimited-transfer', { ordered: true });
      channel.binaryType = 'arraybuffer';
      this.channels.set(transferId, channel);

      const timer = setTimeout(() => {
        resolve(false);
      }, timeoutMs);

      channel.onopen = () => {
        clearTimeout(timer);
        resolve(true);
      };

      channel.onerror = () => {
        clearTimeout(timer);
        resolve(false);
      };

      pc.createOffer()
        .then((offer) => pc.setLocalDescription(offer).then(() => offer))
        .then((offer) => {
          this.socket?.emit('webrtc:offer', {
            targetUserId: peerUserId,
            transferId,
            sdp: offer,
          });
        })
        .catch(() => {
          clearTimeout(timer);
          resolve(false);
        });
    });
  }

  private setupReceiveChannel(
    transferId: string,
    peerUserId: string,
    channel: RTCDataChannel
  ) {
    channel.binaryType = 'arraybuffer';
    this.channels.set(transferId, channel);

    channel.onmessage = async (event) => {
      if (typeof event.data === 'string') {
        const meta = JSON.parse(event.data);
        if (meta.kind === 'file-meta') {
          this.ensureIncomingSession(transferId, peerUserId, 'p2p_webrtc', meta);
        }
        return;
      }

      const buffer = event.data as ArrayBuffer;
      const view = new DataView(buffer);
      const fileIndex = view.getUint32(0);
      const chunkIndex = view.getUint32(4);
      const chunkData = buffer.slice(8);

      await this.handleIncomingChunk(transferId, peerUserId, {
        fileIndex,
        chunkIndex,
        chunk: chunkData,
      });
    };
  }

  private ensureIncomingSession(
    transferId: string,
    peerUserId: string,
    mode: ConnectionMode,
    meta: {
      fileIndex: number;
      fileName: string;
      mimeType: string;
      fileSize: number;
      sha256Hash?: string | null;
      totalChunks: number;
    }
  ) {
    let session = this.sessions.get(transferId);
    if (!session) {
      session = {
        transferId,
        peerUserId,
        direction: 'receive',
        status: 'transferring',
        connectionMode: mode,
        totalBytes: meta.fileSize,
        transferredBytes: 0,
        speedBytesPerSec: 0,
        etaSeconds: null,
        files: [{ name: meta.fileName, size: meta.fileSize, mimeType: meta.mimeType }],
        paused: false,
        cancelled: false,
      };
      this.sessions.set(transferId, session);
    }

    let fileMap = this.incomingBuffers.get(transferId);
    if (!fileMap) {
      fileMap = new Map();
      this.incomingBuffers.set(transferId, fileMap);
    }

    if (!fileMap.has(meta.fileIndex)) {
      fileMap.set(meta.fileIndex, {
        fileName: meta.fileName,
        mimeType: meta.mimeType,
        fileSize: meta.fileSize,
        sha256Hash: meta.sha256Hash || null,
        totalChunks: meta.totalChunks,
        chunks: new Array(meta.totalChunks),
        receivedChunks: 0,
        receivedBytes: 0,
      });
    }
  }

  private async handleIncomingChunk(
    transferId: string,
    peerUserId: string,
    data: {
      fileIndex: number;
      chunkIndex: number;
      chunk: ArrayBuffer;
      totalChunks?: number;
      fileName?: string;
      mimeType?: string;
      fileSize?: number;
      sha256Hash?: string | null;
    }
  ) {
    if (data.fileName && data.totalChunks !== undefined && data.fileSize !== undefined) {
      this.ensureIncomingSession(transferId, peerUserId, 'relay_fallback', {
        fileIndex: data.fileIndex,
        fileName: data.fileName,
        mimeType: data.mimeType || 'application/octet-stream',
        fileSize: data.fileSize,
        sha256Hash: data.sha256Hash,
        totalChunks: data.totalChunks,
      });
    }

    const fileMap = this.incomingBuffers.get(transferId);
    const fileBuf = fileMap?.get(data.fileIndex);
    const session = this.sessions.get(transferId);
    if (!fileBuf || !session) return;

    if (data.sha256Hash && !fileBuf.sha256Hash) {
      fileBuf.sha256Hash = data.sha256Hash;
    }

    if (!fileBuf.chunks[data.chunkIndex]) {
      fileBuf.chunks[data.chunkIndex] = data.chunk;
      fileBuf.receivedChunks += 1;
      fileBuf.receivedBytes += data.chunk.byteLength;
      session.transferredBytes += data.chunk.byteLength;
    }

    if (fileBuf.receivedChunks === fileBuf.totalChunks) {
      const { blob, verified, actualSha256 } = await assembleAndVerifyFile(
        fileBuf.chunks,
        fileBuf.mimeType,
        fileBuf.sha256Hash
      );

      if (!verified) {
        session.status = 'failed';
        session.error = 'SHA-256 integrity verification failed';
        this.onApiSync?.(transferId, { status: 'failed' });
        this.emitChange();
        return;
      }

      await saveLocalFile({
        id: `${transferId}-recv-${data.fileIndex}`,
        transferId,
        fileName: fileBuf.fileName,
        mimeType: fileBuf.mimeType,
        sizeBytes: fileBuf.fileSize,
        direction: 'received',
        sha256Hash: actualSha256,
        createdAt: new Date().toISOString(),
        blob,
      });

      triggerBrowserDownload(blob, fileBuf.fileName);

      session.status = 'completed';
      session.etaSeconds = 0;
      this.onApiSync?.(transferId, {
        status: 'completed',
        transferredBytes: session.transferredBytes,
        etaSeconds: 0,
      });

      if ('Notification' in window && Notification.permission === 'granted') {
        new Notification('UNLIMITED — File Received', {
          body: `${fileBuf.fileName} is ready.`,
          icon: '/unlimited-icon.svg',
        });
      }
    }

    this.emitChange();
  }

  pauseTransfer(transferId: string) {
    const s = this.sessions.get(transferId);
    if (!s) return;
    s.paused = true;
    s.status = 'paused';
    this.socket?.emit('transfer:control', {
      targetUserId: s.peerUserId,
      transferId,
      action: 'pause',
    });
    this.onApiSync?.(transferId, { status: 'paused' });
    this.emitChange();
  }

  resumeTransfer(transferId: string) {
    const s = this.sessions.get(transferId);
    if (!s) return;
    s.paused = false;
    s.status = 'transferring';
    this.socket?.emit('transfer:control', {
      targetUserId: s.peerUserId,
      transferId,
      action: 'resume',
    });
    this.onApiSync?.(transferId, { status: 'transferring' });
    this.emitChange();
  }

  cancelTransfer(transferId: string) {
    const s = this.sessions.get(transferId);
    if (!s) return;
    s.cancelled = true;
    s.status = 'cancelled';
    this.socket?.emit('transfer:control', {
      targetUserId: s.peerUserId,
      transferId,
      action: 'cancel',
    });
    this.onApiSync?.(transferId, { status: 'cancelled' });
    this.cleanupPeer(transferId);
    this.emitChange();
  }

  private cleanupPeer(transferId: string) {
    this.channels.get(transferId)?.close();
    this.channels.delete(transferId);
    this.peers.get(transferId)?.close();
    this.peers.delete(transferId);
  }
}

export const transferEngine = new TransferEngine();
