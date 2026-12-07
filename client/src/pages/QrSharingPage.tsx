import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import QRCode from 'qrcode';
import { Html5Qrcode } from 'html5-qrcode';
import { QrCode, Camera, Ban, Lock, Upload, CheckCircle2 } from 'lucide-react';
import { apiFetch } from '../services/api';
import type { QrInvitationInfo, PrivateRoomSummary } from '@unlimited/shared';
import { EmptyState } from '../components/EmptyState';

export const QrSharingPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [invitations, setInvitations] = useState<QrInvitationInfo[]>([]);
  const [rooms, setRooms] = useState<PrivateRoomSummary[]>([]);
  const [qrType, setQrType] = useState<'user_profile' | 'nearby_pair' | 'room_invite'>('user_profile');
  const [selectedRoomId, setSelectedRoomId] = useState('');
  const [password, setPassword] = useState('');
  const [expiresInMinutes, setExpiresInMinutes] = useState(60);
  const [activeQrDataUrl, setActiveQrDataUrl] = useState<string | null>(null);
  const [activeTokenUrl, setActiveTokenUrl] = useState<string | null>(null);
  const [scanResult, setScanResult] = useState<any>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  const [needsPasswordToken, setNeedsPasswordToken] = useState<string | null>(null);
  const [resolvePassword, setResolvePassword] = useState('');
  const [scanning, setScanning] = useState(false);
  const scannerRef = useRef<Html5Qrcode | null>(null);

  const loadData = async () => {
    try {
      const [invRes, roomRes] = await Promise.all([
        apiFetch<{ invitations: QrInvitationInfo[] }>('/qr'),
        apiFetch<{ rooms: PrivateRoomSummary[] }>('/rooms'),
      ]);
      setInvitations(invRes.invitations);
      setRooms(roomRes.rooms);
      if (roomRes.rooms.length > 0 && !selectedRoomId) {
        setSelectedRoomId(roomRes.rooms[0].id);
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadData();
    const tokenParam = searchParams.get('token');
    if (tokenParam) {
      handleResolveToken(tokenParam);
    }
    return () => {
      scannerRef.current?.stop().catch(() => {});
    };
  }, []);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{ invitation: QrInvitationInfo }>('/qr', {
        method: 'POST',
        body: JSON.stringify({
          type: qrType,
          roomId: qrType === 'room_invite' ? selectedRoomId : undefined,
          password: password || undefined,
          expiresInMinutes,
        }),
      });
      const url = `${window.location.origin}/qr?token=${res.invitation.token}`;
      const dataUrl = await QRCode.toDataURL(url, {
        width: 260,
        margin: 2,
        color: { dark: '#08090D', light: '#FFFFFF' },
      });
      setActiveQrDataUrl(dataUrl);
      setActiveTokenUrl(url);
      setPassword('');
      loadData();
    } catch (err: any) {
      setScanError(err.message);
    }
  };

  const handleRevoke = async (id: string) => {
    await apiFetch(`/qr/${id}/revoke`, { method: 'POST' });
    loadData();
  };

  const extractToken = (raw: string): string => {
    try {
      const u = new URL(raw);
      return u.searchParams.get('token') || raw;
    } catch {
      return raw.trim();
    }
  };

  const handleResolveToken = async (rawText: string, pwd?: string) => {
    setScanError(null);
    const token = extractToken(rawText);
    try {
      const res = await apiFetch<any>(`/qr/resolve/${encodeURIComponent(token)}`, {
        method: 'POST',
        body: JSON.stringify(pwd ? { password: pwd } : {}),
      });
      if (res.requiresPassword) {
        setNeedsPasswordToken(token);
        return;
      }
      setNeedsPasswordToken(null);
      setScanResult(res.invitation);
      if (res.invitation.joinedRoomId) {
        navigate(`/rooms?room=${res.invitation.joinedRoomId}`);
      }
    } catch (err: any) {
      setScanError(err.message);
    }
  };

  const startCameraScan = async () => {
    setScanError(null);
    setScanning(true);
    try {
      const html5Qr = new Html5Qrcode('qr-reader-region');
      scannerRef.current = html5Qr;
      await html5Qr.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        (decodedText) => {
          html5Qr.stop().catch(() => {});
          setScanning(false);
          handleResolveToken(decodedText);
        },
        () => {}
      );
    } catch (err: any) {
      setScanning(false);
      setScanError(err?.message || 'Camera access unavailable. You can upload a QR image instead.');
    }
  };

  const handleFileScan = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setScanError(null);
    try {
      const html5Qr = new Html5Qrcode('qr-file-hidden');
      const decoded = await html5Qr.scanFile(file, false);
      handleResolveToken(decoded);
    } catch {
      setScanError('Could not detect a valid UNLIMITED QR code in this image.');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div>
        <h1 style={{ margin: '0 0 6px', fontSize: 24, fontWeight: 700 }}>QR Code Sharing</h1>
        <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 14 }}>
          Create expiring, password-optional QR invitations or scan one to pair, join a room, or
          receive files.
        </p>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
          gap: 20,
        }}
      >
        {/* Generator */}
        <section className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <h2 style={{ margin: 0, fontSize: 17, fontWeight: 600 }}>Generate QR Invitation</h2>
          <form onSubmit={handleGenerate} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div>
              <label className="field-label" htmlFor="qr-type">Invitation Type</label>
              <select
                id="qr-type"
                className="select"
                value={qrType}
                onChange={(e) => setQrType(e.target.value as any)}
              >
                <option value="user_profile">Personal Profile QR</option>
                <option value="nearby_pair">Nearby Device Pairing QR</option>
                <option value="room_invite">Private Room Invitation QR</option>
              </select>
            </div>

            {qrType === 'room_invite' && (
              <div>
                <label className="field-label" htmlFor="qr-room">Select Private Room</label>
                <select
                  id="qr-room"
                  className="select"
                  value={selectedRoomId}
                  onChange={(e) => setSelectedRoomId(e.target.value)}
                  required
                >
                  {rooms.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div>
                <label className="field-label" htmlFor="qr-exp">Expires (mins)</label>
                <input
                  id="qr-exp"
                  className="input"
                  type="number"
                  min={5}
                  max={43200}
                  value={expiresInMinutes}
                  onChange={(e) => setExpiresInMinutes(Number(e.target.value))}
                />
              </div>
              <div>
                <label className="field-label" htmlFor="qr-pwd">Optional Password</label>
                <input
                  id="qr-pwd"
                  className="input"
                  type="password"
                  placeholder="Leave blank for none"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
            </div>

            <button className="btn btn-primary" type="submit">
              <QrCode size={16} /> Generate QR Code
            </button>
          </form>

          {activeQrDataUrl && (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 10,
                padding: 16,
                background: 'var(--bg-elevated)',
                borderRadius: 'var(--radius-md)',
              }}
            >
              <img
                src={activeQrDataUrl}
                alt="UNLIMITED QR Code"
                style={{ width: 200, height: 200, borderRadius: 8, background: '#fff' }}
              />
              <code
                style={{
                  fontSize: 11,
                  fontFamily: 'var(--font-mono)',
                  wordBreak: 'break-all',
                  color: 'var(--text-secondary)',
                }}
              >
                {activeTokenUrl}
              </code>
            </div>
          )}
        </section>

        {/* Scanner */}
        <section className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <h2 style={{ margin: 0, fontSize: 17, fontWeight: 600 }}>Scan QR Code</h2>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button className="btn btn-primary" type="button" onClick={startCameraScan} disabled={scanning}>
              <Camera size={16} /> {scanning ? 'Scanning...' : 'Scan with Camera'}
            </button>
            <label className="btn btn-secondary" style={{ cursor: 'pointer' }}>
              <Upload size={16} /> Upload QR Image
              <input type="file" accept="image/*" hidden onChange={handleFileScan} />
            </label>
          </div>

          <div id="qr-reader-region" style={{ width: '100%' }} />
          <div id="qr-file-hidden" style={{ display: 'none' }} />

          {scanError && (
            <div style={{ color: 'var(--status-danger)', fontSize: 13 }}>{scanError}</div>
          )}

          {needsPasswordToken && (
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                className="input"
                type="password"
                placeholder="Enter invitation password"
                value={resolvePassword}
                onChange={(e) => setResolvePassword(e.target.value)}
              />
              <button
                className="btn btn-primary"
                onClick={() => handleResolveToken(needsPasswordToken, resolvePassword)}
              >
                Unlock
              </button>
            </div>
          )}

          {scanResult && (
            <div
              style={{
                padding: 14,
                borderRadius: 'var(--radius-md)',
                background: 'var(--bg-elevated)',
                border: '1px solid var(--status-success)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600 }}>
                <CheckCircle2 size={17} color="var(--status-success)" />
                Resolved {scanResult.type.replace('_', ' ')}
              </div>
              <p style={{ margin: '6px 0 0', fontSize: 13, color: 'var(--text-secondary)' }}>
                From @{scanResult.creator?.username} ({scanResult.creator?.displayName})
              </p>
            </div>
          )}
        </section>
      </div>

      {/* Active & Past Invitations */}
      <section className="panel">
        <h2 style={{ margin: '0 0 14px', fontSize: 17, fontWeight: 600 }}>Your QR Invitations</h2>
        {invitations.length === 0 ? (
          <EmptyState
            title="No QR invitations created"
            description="Generate a secure QR invitation above to pair devices or invite members."
          />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {invitations.map((inv) => {
              const isRevoked = Boolean(inv.revokedAt);
              const isExpired = inv.expiresAt && new Date(inv.expiresAt) < new Date();
              return (
                <div
                  key={inv.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: 12,
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--border-subtle)',
                    gap: 12,
                    flexWrap: 'wrap',
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600, fontSize: 14 }}>
                      <span style={{ textTransform: 'capitalize' }}>{inv.type.replace('_', ' ')}</span>
                      {inv.hasPassword && <Lock size={13} color="var(--brand-cyan)" />}
                      {isRevoked && <span className="status-pill danger">Revoked</span>}
                      {!isRevoked && isExpired && <span className="status-pill">Expired</span>}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                      Uses: {inv.useCount}
                      {inv.expiresAt ? ` • Expires ${new Date(inv.expiresAt).toLocaleString()}` : ''}
                    </div>
                  </div>
                  {!isRevoked && !isExpired && (
                    <button className="btn btn-danger" onClick={() => handleRevoke(inv.id)}>
                      <Ban size={14} /> Revoke
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
