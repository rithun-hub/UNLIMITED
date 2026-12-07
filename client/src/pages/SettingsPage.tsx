import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { LogOut, ShieldCheck, Save } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme, ThemeMode } from '../context/ThemeContext';
import { apiFetch } from '../services/api';

export const SettingsPage: React.FC = () => {
  const { user, preferences, refreshUser, logout } = useAuth();
  const { theme, setTheme } = useTheme();
  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [profileQr, setProfileQr] = useState<string | null>(null);
  const [twoFaQr, setTwoFaQr] = useState<string | null>(null);
  const [twoFaSecret, setTwoFaSecret] = useState<string | null>(null);
  const [twoFaCode, setTwoFaCode] = useState('');
  const [disablePassword, setDisablePassword] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      setDisplayName(user.displayName);
      setBio(user.bio || '');
      QRCode.toDataURL(`${window.location.origin}/chats?user=${user.username}`, {
        width: 180,
        margin: 2,
      }).then(setProfileQr);
    }
  }, [user?.id]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      await apiFetch('/users/profile', {
        method: 'PATCH',
        body: JSON.stringify({ displayName, bio }),
      });
      await refreshUser();
      setStatusMsg('Profile updated.');
    } catch (err: any) {
      setErrorMsg(err.message);
    }
  };

  const updatePref = async (patch: Record<string, unknown>) => {
    await apiFetch('/users/preferences', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    await refreshUser();
  };

  const handleStart2FA = async () => {
    setErrorMsg(null);
    const res = await apiFetch<{ secret: string; otpauthUrl: string }>('/auth/2fa/setup', {
      method: 'POST',
    });
    setTwoFaSecret(res.secret);
    const url = await QRCode.toDataURL(res.otpauthUrl, { width: 180, margin: 2 });
    setTwoFaQr(url);
  };

  const handleEnable2FA = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    try {
      await apiFetch('/auth/2fa/enable', {
        method: 'POST',
        body: JSON.stringify({ code: twoFaCode }),
      });
      setTwoFaQr(null);
      setTwoFaSecret(null);
      setTwoFaCode('');
      await refreshUser();
      setStatusMsg('Optional two-step verification enabled.');
    } catch (err: any) {
      setErrorMsg(err.message);
    }
  };

  const handleDisable2FA = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    try {
      await apiFetch('/auth/2fa/disable', {
        method: 'POST',
        body: JSON.stringify({ password: disablePassword }),
      });
      setDisablePassword('');
      await refreshUser();
      setStatusMsg('Two-step verification disabled.');
    } catch (err: any) {
      setErrorMsg(err.message);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20, maxWidth: 860 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ margin: '0 0 6px', fontSize: 24, fontWeight: 700 }}>Profile &amp; Settings</h1>
          <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 14 }}>
            Account identity, appearance, privacy controls, and optional security.
          </p>
        </div>
        <button className="btn btn-danger" onClick={logout}>
          <LogOut size={16} /> Sign Out
        </button>
      </div>

      {statusMsg && (
        <div className="panel" style={{ borderColor: 'var(--status-success)', padding: 12, fontSize: 14 }}>
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div className="panel" style={{ borderColor: 'var(--status-danger)', padding: 12, fontSize: 14 }}>
          {errorMsg}
        </div>
      )}

      {/* Profile & Personal QR */}
      <section className="panel" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 24 }}>
        <form onSubmit={handleSaveProfile} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h2 style={{ margin: 0, fontSize: 17, fontWeight: 600 }}>Account Profile</h2>
          <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
            Username: <strong>@{user?.username}</strong> • ID: <code>{user?.id.slice(0, 8)}</code>
          </div>
          <div>
            <label className="field-label" htmlFor="prof-name">Display Name</label>
            <input
              id="prof-name"
              className="input"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
            />
          </div>
          <div>
            <label className="field-label" htmlFor="prof-bio">Bio</label>
            <textarea
              id="prof-bio"
              className="textarea"
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Tell people how to reach you..."
            />
          </div>
          <button className="btn btn-primary" type="submit" style={{ alignSelf: 'flex-start' }}>
            <Save size={15} /> Save Profile
          </button>
        </form>

        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
          {profileQr && (
            <img
              src={profileQr}
              alt="Personal Profile QR"
              style={{ width: 168, height: 168, borderRadius: 10, background: '#fff' }}
            />
          )}
          <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
            Personal QR for @{user?.username}
          </span>
        </div>
      </section>

      {/* Theme & Privacy */}
      <section className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <h2 style={{ margin: 0, fontSize: 17, fontWeight: 600 }}>Appearance &amp; Privacy</h2>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {(['light', 'dark', 'system'] as ThemeMode[]).map((mode) => (
            <button
              key={mode}
              type="button"
              className={`btn ${theme === mode ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => {
                setTheme(mode);
                updatePref({ theme: mode });
              }}
              style={{ textTransform: 'capitalize' }}
            >
              {mode} Mode
            </button>
          ))}
        </div>

        <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', fontSize: 14 }}>
          <input
            type="checkbox"
            checked={preferences?.discoverableNearby ?? true}
            onChange={(e) => updatePref({ discoverableNearby: e.target.checked })}
          />
          Allow nearby devices on my network to discover me
        </label>

        <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', fontSize: 14 }}>
          <input
            type="checkbox"
            checked={preferences?.readReceiptsEnabled ?? true}
            onChange={(e) => updatePref({ readReceiptsEnabled: e.target.checked })}
          />
          Send read receipts in private conversations
        </label>
      </section>

      {/* Optional Two-Step Verification */}
      <section className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <ShieldCheck size={18} color="var(--brand-cyan)" />
          <h2 style={{ margin: 0, fontSize: 17, fontWeight: 600 }}>
            Optional Two-Step Verification
          </h2>
        </div>
        <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)' }}>
          Two-step verification is completely optional. Your normal email and password login remains
          simple unless you choose to turn this on.
        </p>

        {!user?.twoFactorEnabled ? (
          <>
            {!twoFaQr ? (
              <button
                className="btn btn-secondary"
                style={{ alignSelf: 'flex-start' }}
                onClick={handleStart2FA}
              >
                Enable Two-Step Verification
              </button>
            ) : (
              <form onSubmit={handleEnable2FA} style={{ display: 'flex', flexDirection: 'column', gap: 12, maxWidth: 340 }}>
                <img src={twoFaQr} alt="2FA Authenticator QR" style={{ width: 170, background: '#fff', borderRadius: 8 }} />
                <div style={{ fontSize: 12, fontFamily: 'var(--font-mono)', color: 'var(--text-secondary)' }}>
                  Secret: {twoFaSecret}
                </div>
                <input
                  className="input"
                  placeholder="Enter 6-digit code from authenticator"
                  value={twoFaCode}
                  onChange={(e) => setTwoFaCode(e.target.value)}
                  required
                />
                <button className="btn btn-primary" type="submit">
                  Confirm &amp; Enable
                </button>
              </form>
            )}
          </>
        ) : (
          <form onSubmit={handleDisable2FA} style={{ display: 'flex', gap: 10, flexWrap: 'wrap', maxWidth: 420 }}>
            <input
              className="input"
              type="password"
              placeholder="Confirm password to disable 2FA"
              value={disablePassword}
              onChange={(e) => setDisablePassword(e.target.value)}
              required
              style={{ flex: 1 }}
            />
            <button className="btn btn-danger" type="submit">
              Disable 2FA
            </button>
          </form>
        )}
      </section>
    </div>
  );
};
