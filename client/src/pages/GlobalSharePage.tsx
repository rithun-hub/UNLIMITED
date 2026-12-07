import React, { useState } from 'react';
import { Globe, Upload, Search, Send, QrCode } from 'lucide-react';
import QRCode from 'qrcode';
import { apiFetch } from '../services/api';
import { getOptimalChunkSize, transferEngine } from '../services/transferEngine';
import { formatBytes } from '../utils/format';
import type { PublicUser } from '@unlimited/shared';

export const GlobalSharePage: React.FC = () => {
  const [files, setFiles] = useState<File[]>([]);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<PublicUser[]>([]);
  const [selectedUser, setSelectedUser] = useState<PublicUser | null>(null);
  const [qrUrl, setQrUrl] = useState<string | null>(null);
  const [inviteLink, setInviteLink] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSearch = async (q: string) => {
    setQuery(q);
    if (q.trim().length < 2) {
      setResults([]);
      return;
    }
    const res = await apiFetch<{ users: PublicUser[] }>(`/users/search?q=${encodeURIComponent(q)}`);
    setResults(res.users);
  };

  const handleCreateTransfer = async (createQrInvite: boolean) => {
    if (files.length === 0) {
      setStatus('Please select one or more files first.');
      return;
    }
    if (!createQrInvite && !selectedUser) {
      setStatus('Select a recipient or create a QR invitation.');
      return;
    }

    setBusy(true);
    setStatus(null);
    try {
      const filesPayload = files.map((f) => {
        const chunkSize = getOptimalChunkSize(f.size);
        return {
          originalName: f.name,
          mimeType: f.type || 'application/octet-stream',
          sizeBytes: f.size,
          chunkSize,
          totalChunks: Math.max(1, Math.ceil(f.size / chunkSize)),
        };
      });

      const res = await apiFetch<{ transfer: { id: string } }>('/transfers', {
        method: 'POST',
        body: JSON.stringify({
          receiverId: createQrInvite ? null : selectedUser!.id,
          scope: 'global',
          connectionMode: 'p2p_webrtc',
          files: filesPayload,
        }),
      });

      if (createQrInvite) {
        const qrRes = await apiFetch<{ invitation: { token: string } }>('/qr', {
          method: 'POST',
          body: JSON.stringify({
            type: 'global_transfer',
            transferId: res.transfer.id,
            expiresInMinutes: 1440,
          }),
        });
        const link = `${window.location.origin}/qr?token=${qrRes.invitation.token}`;
        setInviteLink(link);
        setQrUrl(await QRCode.toDataURL(link, { width: 220, margin: 2 }));
        setStatus('Global transfer invitation created. Keep this tab open while the recipient connects.');
      } else {
        setStatus(`Connecting to @${selectedUser!.username} via WebRTC P2P...`);
        await transferEngine.sendFiles(res.transfer.id, selectedUser!.id, files);
        setStatus(`Transfer completed to @${selectedUser!.username}.`);
      }
    } catch (err: any) {
      setStatus(err.message || 'Could not start transfer');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div>
        <h1 style={{ margin: '0 0 6px', fontSize: 24, fontWeight: 700 }}>Global P2P Share</h1>
        <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 14 }}>
          Stream files of any practical size globally over WebRTC DataChannels with automatic
          relay fallback.
        </p>
      </div>

      {/* Step 1: Files */}
      <section className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>1. Choose Files</h2>
            <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
              Original bytes preserved • Chunked streaming (256 KB – 1 MB) • Backpressure-controlled
            </span>
          </div>
          <label className="btn btn-primary" style={{ cursor: 'pointer' }}>
            <Upload size={16} /> Select Files
            <input
              type="file"
              multiple
              hidden
              onChange={(e) => setFiles(e.target.files ? Array.from(e.target.files) : [])}
            />
          </label>
        </div>

        {files.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {files.map((f, i) => (
              <div
                key={`${f.name}-${i}`}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  padding: '8px 12px',
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--bg-elevated)',
                  fontSize: 13,
                }}
              >
                <span>{f.name}</span>
                <span style={{ color: 'var(--text-secondary)' }}>{formatBytes(f.size)}</span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Step 2: Recipient or QR */}
      <section className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <h2 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>2. Choose Recipient or Create Invitation</h2>
        <div style={{ position: 'relative', maxWidth: 420 }}>
          <Search
            size={16}
            style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }}
          />
          <input
            className="input"
            style={{ paddingLeft: 36 }}
            placeholder="Search user by username or name..."
            value={query}
            onChange={(e) => handleSearch(e.target.value)}
          />
        </div>

        {results.length > 0 && (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {results.map((u) => (
              <button
                key={u.id}
                type="button"
                className={`btn ${selectedUser?.id === u.id ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setSelectedUser(u)}
              >
                {u.displayName} (@{u.username})
              </button>
            ))}
          </div>
        )}

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 4 }}>
          <button
            className="btn btn-primary"
            disabled={busy || files.length === 0 || !selectedUser}
            onClick={() => handleCreateTransfer(false)}
          >
            <Send size={16} /> Send Directly via P2P
          </button>
          <button
            className="btn btn-secondary"
            disabled={busy || files.length === 0}
            onClick={() => handleCreateTransfer(true)}
          >
            <QrCode size={16} /> Create Global QR Invitation
          </button>
        </div>

        {status && (
          <div style={{ fontSize: 14, color: 'var(--brand-cyan)', display: 'flex', alignItems: 'center', gap: 8 }}>
            <Globe size={16} /> {status}
          </div>
        )}

        {qrUrl && (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 8, marginTop: 8 }}>
            <img src={qrUrl} alt="Global Transfer QR" style={{ width: 190, borderRadius: 8, background: '#fff' }} />
            <code style={{ fontSize: 12, fontFamily: 'var(--font-mono)', wordBreak: 'break-all' }}>
              {inviteLink}
            </code>
          </div>
        )}
      </section>
    </div>
  );
};
