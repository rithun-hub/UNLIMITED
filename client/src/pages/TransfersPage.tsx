import React, { useEffect, useState } from 'react';
import { Pause, Play, X, Trash2 } from 'lucide-react';
import { useSocket } from '../context/SocketContext';
import { apiFetch } from '../services/api';
import { transferEngine } from '../services/transferEngine';
import { formatBytes, formatEta, formatSpeed } from '../utils/format';
import type { TransferRecord } from '@unlimited/shared';
import { EmptyState } from '../components/EmptyState';

type FilterTab = 'all' | 'active' | 'paused' | 'completed' | 'failed';

export const TransfersPage: React.FC = () => {
  const { activeTransfers } = useSocket();
  const [history, setHistory] = useState<TransferRecord[]>([]);
  const [filter, setFilter] = useState<FilterTab>('all');

  const loadHistory = async () => {
    try {
      const res = await apiFetch<{ transfers: TransferRecord[] }>('/transfers');
      setHistory(res.transfers);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadHistory();
  }, [activeTransfers.length]);

  const handleRemove = async (id: string) => {
    await apiFetch(`/transfers/${id}`, { method: 'DELETE' });
    loadHistory();
  };

  const filteredHistory = history.filter((t) => {
    if (filter === 'all') return true;
    if (filter === 'active')
      return ['pending', 'connecting', 'waiting_approval', 'transferring', 'reconnecting'].includes(
        t.status
      );
    if (filter === 'paused') return t.status === 'paused';
    if (filter === 'completed') return t.status === 'completed';
    return t.status === 'failed' || t.status === 'cancelled';
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div>
        <h1 style={{ margin: '0 0 6px', fontSize: 24, fontWeight: 700 }}>Transfer Manager</h1>
        <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 14 }}>
          Monitor real-time P2P and relay transfers, pause/resume active streams, and review
          history.
        </p>
      </div>

      {/* Live Active Sessions */}
      {activeTransfers.length > 0 && (
        <section className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h2 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>Live Transfer Streams</h2>
          {activeTransfers.map((s) => {
            const pct =
              s.totalBytes > 0 ? Math.min(100, Math.round((s.transferredBytes / s.totalBytes) * 100)) : 0;
            return (
              <div
                key={s.transferId}
                style={{
                  padding: 14,
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--bg-elevated)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <div>
                    <strong>{s.files.map((f) => f.name).join(', ')}</strong>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                      {s.direction.toUpperCase()} • {s.connectionMode} • {formatBytes(s.transferredBytes)} /{' '}
                      {formatBytes(s.totalBytes)} ({pct}%)
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                      {formatSpeed(s.speedBytesPerSec)} • ETA {formatEta(s.etaSeconds)}
                    </span>
                    {s.status === 'transferring' && (
                      <button
                        className="btn btn-secondary"
                        style={{ padding: '5px 10px' }}
                        onClick={() => transferEngine.pauseTransfer(s.transferId)}
                        aria-label="Pause transfer"
                      >
                        <Pause size={14} />
                      </button>
                    )}
                    {s.status === 'paused' && (
                      <button
                        className="btn btn-primary"
                        style={{ padding: '5px 10px' }}
                        onClick={() => transferEngine.resumeTransfer(s.transferId)}
                        aria-label="Resume transfer"
                      >
                        <Play size={14} />
                      </button>
                    )}
                    {s.status !== 'completed' && s.status !== 'cancelled' && (
                      <button
                        className="btn btn-danger"
                        style={{ padding: '5px 10px' }}
                        onClick={() => transferEngine.cancelTransfer(s.transferId)}
                        aria-label="Cancel transfer"
                      >
                        <X size={14} />
                      </button>
                    )}
                  </div>
                </div>
                <div className="progress-track">
                  <div className="progress-fill" style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </section>
      )}

      {/* Filter Tabs */}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {(['all', 'active', 'paused', 'completed', 'failed'] as FilterTab[]).map((tab) => (
          <button
            key={tab}
            className={`btn ${filter === tab ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setFilter(tab)}
            style={{ textTransform: 'capitalize', padding: '7px 14px', fontSize: 13 }}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* History List */}
      {filteredHistory.length === 0 ? (
        <EmptyState
          title="No transfers in this view"
          description="Start a Nearby Share or Global P2P transfer to see real-time progress and history here."
        />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {filteredHistory.map((t) => (
            <div
              key={t.id}
              className="panel"
              style={{
                padding: 16,
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 12,
                flexWrap: 'wrap',
              }}
            >
              <div>
                <div style={{ fontWeight: 600, fontSize: 15 }}>
                  {t.files.map((f) => f.originalName).join(', ')}
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 3 }}>
                  {formatBytes(t.totalSizeBytes)} • {t.scope.toUpperCase()} • {t.connectionMode} •{' '}
                  {new Date(t.createdAt).toLocaleString()}
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span
                  className={`status-pill ${
                    t.status === 'completed'
                      ? 'online'
                      : t.status === 'failed' || t.status === 'cancelled'
                      ? 'danger'
                      : 'active'
                  }`}
                >
                  {t.status}
                </span>
                <button
                  className="btn btn-ghost"
                  style={{ padding: 6 }}
                  onClick={() => handleRemove(t.id)}
                  aria-label="Remove from history"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
