import React, { useEffect, useState } from 'react';
import { Radio, Upload, Laptop, Smartphone, Send, QrCode, Info } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useSocket, NearbyPeerInfo } from '../context/SocketContext';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../services/api';
import { getOptimalChunkSize, transferEngine } from '../services/transferEngine';
import { formatBytes } from '../utils/format';
import { EmptyState } from '../components/EmptyState';

export const NearbySharePage: React.FC = () => {
  const { user } = useAuth();
  const { socket, nearbyPeers } = useSocket();
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [discovering, setDiscovering] = useState(true);
  const [sendingTo, setSendingTo] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!socket) return;
    if (discovering) {
      socket.emit('nearby:announce');
    } else {
      socket.emit('nearby:leave');
    }
    return () => {
      socket.emit('nearby:leave');
    };
  }, [socket, discovering]);

  const otherPeers = nearbyPeers.filter((p) => p.socketId !== socket?.id);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      setSelectedFiles(Array.from(e.target.files));
    }
  };

  const handleSendToPeer = async (peer: NearbyPeerInfo) => {
    if (selectedFiles.length === 0) {
      setStatusMessage('Select one or more files first.');
      return;
    }
    setSendingTo(peer.socketId);
    setStatusMessage(null);
    try {
      const filesPayload = selectedFiles.map((f) => {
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
          receiverId: peer.userId,
          scope: 'nearby',
          connectionMode: 'p2p_webrtc',
          files: filesPayload,
        }),
      });

      setStatusMessage(`Transferring to ${peer.displayName}...`);
      await transferEngine.sendFiles(res.transfer.id, peer.userId, selectedFiles);
      setStatusMessage(`Completed transfer to ${peer.displayName}.`);
    } catch (err: any) {
      setStatusMessage(err.message || 'Transfer failed');
    } finally {
      setSendingTo(null);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ margin: '0 0 6px', fontSize: 24, fontWeight: 700 }}>Nearby Share</h1>
          <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 14 }}>
            Discover active UNLIMITED devices on your network or pair instantly via QR.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            className={`btn ${discovering ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setDiscovering((d) => !d)}
          >
            <Radio size={16} /> {discovering ? 'Discoverable: On' : 'Discoverable: Off'}
          </button>
          <Link to="/qr" className="btn btn-secondary">
            <QrCode size={16} /> Pair via QR
          </Link>
        </div>
      </div>

      {/* Honest Web vs Native Capability Note */}
      <div
        className="panel"
        style={{
          padding: '12px 16px',
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          fontSize: 13,
          color: 'var(--text-secondary)',
        }}
      >
        <Info size={18} color="var(--brand-cyan)" style={{ flexShrink: 0 }} />
        <span>
          <strong>Web Browser Mode:</strong> Uses local-network WebRTC DataChannels &amp; QR pairing
          coordinated by UNLIMITED signaling. Hardware Bluetooth / Wi-Fi Direct radio activation
          requires the future native Android (Nearby Connections), iOS (Multipeer Connectivity), or
          Desktop client.
        </span>
      </div>

      {/* File Selection */}
      <section className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>1. Select Files (Original Quality)</h2>
            <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
              Zero compression — original bytes, filenames, and formats are preserved.
            </span>
          </div>
          <label className="btn btn-primary" style={{ cursor: 'pointer' }}>
            <Upload size={16} /> Choose Files
            <input type="file" multiple hidden onChange={handleFileChange} />
          </label>
        </div>

        {selectedFiles.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 4 }}>
            {selectedFiles.map((f, idx) => (
              <div
                key={`${f.name}-${idx}`}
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

      {statusMessage && (
        <div className="panel" style={{ padding: 12, borderColor: 'var(--brand-cyan)', fontSize: 14 }}>
          {statusMessage}
        </div>
      )}

      {/* Discovered Peers */}
      <section className="panel">
        <h2 style={{ margin: '0 0 14px', fontSize: 16, fontWeight: 600 }}>
          2. Nearby Devices ({otherPeers.length})
        </h2>

        {otherPeers.length === 0 ? (
          <EmptyState
            title="No nearby devices discovered yet"
            description={`Open UNLIMITED on another device signed into an account (or your own account as @${user?.username} in another tab/device) with Nearby Share open.`}
          />
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 12 }}>
            {otherPeers.map((peer) => (
              <div
                key={peer.socketId}
                style={{
                  padding: 14,
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid var(--border-subtle)',
                  background: 'var(--bg-elevated)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 12,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  {peer.deviceType === 'mobile' ? <Smartphone size={20} /> : <Laptop size={20} />}
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 14 }}>{peer.displayName}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                      {peer.deviceName} • @{peer.username}
                    </div>
                  </div>
                </div>
                <button
                  className="btn btn-primary"
                  style={{ padding: '7px 12px', fontSize: 13 }}
                  disabled={sendingTo === peer.socketId || selectedFiles.length === 0}
                  onClick={() => handleSendToPeer(peer)}
                >
                  <Send size={14} /> {sendingTo === peer.socketId ? 'Sending...' : 'Send'}
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
