import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Radio, Globe, QrCode, MessageSquare, Users, ArrowRight, Upload } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { apiFetch } from '../services/api';
import { formatBytes, formatSpeed } from '../utils/format';
import type { TransferRecord } from '@unlimited/shared';

export const HomePage: React.FC = () => {
  const { user } = useAuth();
  const { activeTransfers, nearbyPeers } = useSocket();
  const [recentTransfers, setRecentTransfers] = useState<TransferRecord[]>([]);

  useEffect(() => {
    apiFetch<{ transfers: TransferRecord[] }>('/transfers')
      .then((res) => setRecentTransfers(res.transfers.slice(0, 5)))
      .catch(() => {});
  }, []);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      {/* Hero / Direct Launchpad */}
      <section className="panel" style={{ padding: 28 }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            flexWrap: 'wrap',
            gap: 20,
          }}
        >
          <div style={{ maxWidth: 640 }}>
            <span className="status-pill active" style={{ marginBottom: 12 }}>
              Share Without Limits
            </span>
            <h1 style={{ margin: '0 0 8px', fontSize: 28, fontWeight: 700, letterSpacing: '-0.02em' }}>
              Welcome back, {user?.displayName}
            </h1>
            <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 15 }}>
              Transfer original-quality files directly between nearby devices, across the globe via
              WebRTC P2P, or with instant QR invitations.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <Link to="/global" className="btn btn-primary">
              <Upload size={16} /> Send Files
            </Link>
            <Link to="/qr" className="btn btn-secondary">
              <QrCode size={16} /> Scan or Create QR
            </Link>
          </div>
        </div>
      </section>

      {/* Primary Action Modes */}
      <section
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))',
          gap: 14,
        }}
      >
        <Link to="/nearby" className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <Radio size={20} color="#25C8F5" />
            <span className="status-pill">{nearbyPeers.length} nearby</span>
          </div>
          <strong style={{ fontSize: 16 }}>Nearby Share</strong>
          <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
            Discover devices on your network and pair via QR for direct local transfers.
          </span>
        </Link>

        <Link to="/global" className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <Globe size={20} color="#315BFF" />
            <ArrowRight size={16} color="var(--text-muted)" />
          </div>
          <strong style={{ fontSize: 16 }}>Global P2P Share</strong>
          <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
            Stream large files anywhere in the world over WebRTC DataChannels with relay fallback.
          </span>
        </Link>

        <Link to="/chats" className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <MessageSquare size={20} color="#873BFF" />
            <ArrowRight size={16} color="var(--text-muted)" />
          </div>
          <strong style={{ fontSize: 16 }}>Private Chats</strong>
          <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
            Real-time one-to-one messaging with original file attachments and read controls.
          </span>
        </Link>

        <Link to="/rooms" className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <Users size={20} color="#25C8F5" />
            <ArrowRight size={16} color="var(--text-muted)" />
          </div>
          <strong style={{ fontSize: 16 }}>Private Rooms</strong>
          <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
            Invite-only spaces for team communication, role-based access, and shared file history.
          </span>
        </Link>
      </section>

      {/* Active & Recent Transfers */}
      <section className="panel">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 14,
          }}
        >
          <h2 style={{ margin: 0, fontSize: 17, fontWeight: 600 }}>Live &amp; Recent Transfers</h2>
          <Link to="/transfers" style={{ fontSize: 13, color: 'var(--brand-cyan)' }}>
            Open Transfer Manager
          </Link>
        </div>

        {activeTransfers.length === 0 && recentTransfers.length === 0 ? (
          <p style={{ margin: 0, fontSize: 14, color: 'var(--text-secondary)' }}>
            No transfers recorded yet. Start by sending a file via Nearby Share or Global P2P.
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {activeTransfers.map((t) => {
              const pct = t.totalBytes > 0 ? Math.min(100, Math.round((t.transferredBytes / t.totalBytes) * 100)) : 0;
              return (
                <div
                  key={t.transferId}
                  style={{
                    padding: 12,
                    borderRadius: 'var(--radius-md)',
                    background: 'var(--bg-elevated)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14 }}>
                    <strong>{t.files.map((f) => f.name).join(', ')}</strong>
                    <span style={{ color: 'var(--text-secondary)' }}>
                      {pct}% • {formatSpeed(t.speedBytesPerSec)}
                    </span>
                  </div>
                  <div className="progress-track">
                    <div className="progress-fill" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}

            {recentTransfers.map((t) => (
              <div
                key={t.id}
                style={{
                  padding: '10px 12px',
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid var(--border-subtle)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 12,
                  flexWrap: 'wrap',
                  fontSize: 14,
                }}
              >
                <div>
                  <div style={{ fontWeight: 500 }}>
                    {t.files.map((f) => f.originalName).join(', ')}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    {formatBytes(t.totalSizeBytes)} • {t.scope.toUpperCase()} • {t.connectionMode}
                  </div>
                </div>
                <span className={`status-pill ${t.status === 'completed' ? 'online' : ''}`}>
                  {t.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
