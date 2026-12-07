import React, { useEffect, useState } from 'react';
import { Laptop, Smartphone, Tablet, Monitor, Trash2, ShieldAlert } from 'lucide-react';
import { apiFetch } from '../services/api';
import { formatRelativeTime } from '../utils/format';
import type { DeviceInfo } from '@unlimited/shared';
import { EmptyState } from '../components/EmptyState';

export const DevicesPage: React.FC = () => {
  const [devices, setDevices] = useState<DeviceInfo[]>([]);
  const [loading, setLoading] = useState(true);

  const loadDevices = async () => {
    try {
      const res = await apiFetch<{ devices: DeviceInfo[] }>('/users/devices');
      setDevices(res.devices);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDevices();
  }, []);

  const handleRemove = async (id: string) => {
    await apiFetch(`/users/devices/${id}`, { method: 'DELETE' });
    loadDevices();
  };

  const handleLogoutOthers = async () => {
    await apiFetch('/auth/logout-all', { method: 'POST' });
    loadDevices();
  };

  const renderIcon = (type: string) => {
    if (type === 'mobile') return <Smartphone size={20} />;
    if (type === 'tablet') return <Tablet size={20} />;
    if (type === 'laptop') return <Laptop size={20} />;
    return <Monitor size={20} />;
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ margin: '0 0 6px', fontSize: 24, fontWeight: 700 }}>Connected Devices</h1>
          <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 14 }}>
            Manage sessions and devices linked to your UNLIMITED account.
          </p>
        </div>
        <button className="btn btn-secondary" onClick={handleLogoutOthers}>
          <ShieldAlert size={16} /> Log Out Other Devices
        </button>
      </div>

      {!loading && devices.length === 0 ? (
        <EmptyState
          title="No connected devices"
          description="Sign in from any browser or device to link it to your account."
        />
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: 14 }}>
          {devices.map((d) => (
            <div key={d.id} className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <div
                    style={{
                      width: 40,
                      height: 40,
                      borderRadius: 'var(--radius-md)',
                      background: 'var(--bg-elevated)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    {renderIcon(d.deviceType)}
                  </div>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 15 }}>
                      {d.deviceName}
                      {d.isCurrent && (
                        <span className="status-pill active" style={{ marginLeft: 8 }}>
                          This Device
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                      {d.os} {d.browser ? `• ${d.browser}` : ''}
                    </div>
                  </div>
                </div>
                <span className={`status-pill ${d.isOnline ? 'online' : ''}`}>
                  {d.isOnline ? 'Online' : 'Offline'}
                </span>
              </div>

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  fontSize: 12,
                  color: 'var(--text-secondary)',
                  borderTop: '1px solid var(--border-subtle)',
                  paddingTop: 10,
                }}
              >
                <span>Last active {formatRelativeTime(d.lastActiveAt)}</span>
                {!d.isCurrent && (
                  <button
                    className="btn btn-danger"
                    style={{ padding: '5px 10px', fontSize: 12 }}
                    onClick={() => handleRemove(d.id)}
                  >
                    <Trash2 size={13} /> Revoke
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
