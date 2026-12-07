import React, { useState } from 'react';
import { NavLink, Outlet, Link, useNavigate } from 'react-router-dom';
import {
  Home,
  Radio,
  Globe,
  QrCode,
  MessageSquare,
  Users,
  ArrowLeftRight,
  FolderOpen,
  Laptop,
  Settings,
  Bell,
  Menu,
  X,
  Sun,
  Moon,
  Monitor,
  Check,
  XCircle,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useSocket } from '../context/SocketContext';
import { apiFetch } from '../services/api';
import { formatBytes } from '../utils/format';

const NAV_ITEMS = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/nearby', label: 'Nearby Share', icon: Radio },
  { to: '/global', label: 'Global Share', icon: Globe },
  { to: '/qr', label: 'QR Sharing', icon: QrCode },
  { to: '/chats', label: 'Chats', icon: MessageSquare },
  { to: '/rooms', label: 'Private Rooms', icon: Users },
  { to: '/transfers', label: 'Transfers', icon: ArrowLeftRight },
  { to: '/files', label: 'My Files', icon: FolderOpen },
  { to: '/devices', label: 'Connected Devices', icon: Laptop },
  { to: '/settings', label: 'Profile & Settings', icon: Settings },
];

export const AppLayout: React.FC = () => {
  const { user } = useAuth();
  const { theme, setTheme } = useTheme();
  const {
    connected,
    activeTransfers,
    incomingRequests,
    notifications,
    dismissIncomingRequest,
    refreshNotifications,
    socket,
  } = useSocket();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const navigate = useNavigate();

  const unreadCount = notifications.filter((n) => !n.isRead).length;
  const activeCount = activeTransfers.filter(
    (t) => t.status === 'transferring' || t.status === 'connecting'
  ).length;

  const handleAcceptIncoming = async (transferId: string, senderId: string) => {
    try {
      await apiFetch(`/transfers/${transferId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'connecting' }),
      });
      socket?.emit('transfer:control', {
        targetUserId: senderId,
        transferId,
        action: 'accept',
      });
      dismissIncomingRequest(transferId);
      navigate('/transfers');
    } catch {
      // handled gracefully
    }
  };

  const handleDeclineIncoming = async (transferId: string, senderId: string) => {
    try {
      await apiFetch(`/transfers/${transferId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'cancelled' }),
      });
      socket?.emit('transfer:control', {
        targetUserId: senderId,
        transferId,
        action: 'cancel',
      });
      dismissIncomingRequest(transferId);
    } catch {
      // ignore
    }
  };

  const cycleTheme = () => {
    const next = theme === 'dark' ? 'light' : theme === 'light' ? 'system' : 'dark';
    setTheme(next);
    apiFetch('/users/preferences', {
      method: 'PATCH',
      body: JSON.stringify({ theme: next }),
    }).catch(() => {});
  };

  return (
    <div className="app-shell">
      {/* Desktop & Mobile Drawer Sidebar */}
      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
        <div className="sidebar-brand" style={{ justifyContent: 'space-between' }}>
          <Link to="/" onClick={() => setSidebarOpen(false)} aria-label="UNLIMITED Home">
            <BrandLogo variant="full" height={34} />
          </Link>
          <button
            className="btn btn-ghost mobile-menu-btn"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close navigation"
            style={{ padding: 6 }}
          >
            <X size={18} />
          </button>
        </div>

        <nav className="sidebar-nav" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
              >
                <Icon size={17} />
                <span>{item.label}</span>
                {item.to === '/transfers' && activeCount > 0 && (
                  <span className="nav-badge">{activeCount}</span>
                )}
              </NavLink>
            );
          })}
        </nav>

        <div
          style={{
            padding: '12px 16px',
            borderTop: '1px solid var(--border-subtle)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontSize: 12,
            color: 'var(--text-secondary)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span
              style={{
                width: 8,
                height: 8,
                borderRadius: '50%',
                background: connected ? 'var(--status-success)' : 'var(--text-muted)',
              }}
            />
            <span>{connected ? 'Realtime Connected' : 'Connecting...'}</span>
          </div>
          <BrandLogo variant="icon" height={14} />
        </div>
      </aside>

      <div className="main-column">
        {/* Top Bar */}
        <header className="top-bar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <button
              className="btn btn-ghost mobile-menu-btn"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation"
              style={{ padding: 6 }}
            >
              <Menu size={20} />
            </button>
            <Link to="/" className="mobile-menu-btn" aria-label="UNLIMITED">
              <BrandLogo variant="icon" height={22} />
            </Link>
            <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
              Signed in as <strong style={{ color: 'var(--text-primary)' }}>@{user?.username}</strong>
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, position: 'relative' }}>
            <button
              className="btn btn-ghost"
              onClick={cycleTheme}
              title={`Theme: ${theme}`}
              aria-label="Switch theme"
              style={{ padding: '7px 10px' }}
            >
              {theme === 'dark' ? (
                <Moon size={16} />
              ) : theme === 'light' ? (
                <Sun size={16} />
              ) : (
                <Monitor size={16} />
              )}
              <span style={{ fontSize: 12, textTransform: 'capitalize' }}>{theme}</span>
            </button>

            <button
              className="btn btn-ghost"
              onClick={() => setNotifOpen((o) => !o)}
              aria-label="Notifications"
              style={{ padding: 8, position: 'relative' }}
            >
              <Bell size={17} />
              {unreadCount > 0 && (
                <span
                  style={{
                    position: 'absolute',
                    top: 4,
                    right: 4,
                    width: 8,
                    height: 8,
                    borderRadius: '50%',
                    background: 'var(--brand-cyan)',
                  }}
                />
              )}
            </button>

            {notifOpen && (
              <div
                className="panel"
                style={{
                  position: 'absolute',
                  top: 46,
                  right: 0,
                  width: 320,
                  maxHeight: 380,
                  overflowY: 'auto',
                  zIndex: 50,
                  boxShadow: 'var(--shadow-md)',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: 12,
                  }}
                >
                  <strong style={{ fontSize: 14 }}>Notifications</strong>
                  <button
                    className="btn btn-ghost"
                    style={{ fontSize: 12, padding: '4px 8px' }}
                    onClick={async () => {
                      await apiFetch('/notifications/read-all', { method: 'POST' });
                      refreshNotifications();
                    }}
                  >
                    Mark all read
                  </button>
                </div>
                {notifications.length === 0 ? (
                  <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: 0 }}>
                    No notifications yet.
                  </p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {notifications.map((n) => (
                      <div
                        key={n.id}
                        style={{
                          padding: 10,
                          borderRadius: 'var(--radius-md)',
                          background: n.isRead ? 'transparent' : 'var(--bg-elevated)',
                          border: '1px solid var(--border-subtle)',
                        }}
                      >
                        <div style={{ fontSize: 13, fontWeight: 600 }}>{n.title}</div>
                        <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{n.body}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </header>

        {/* Global Incoming Transfer Request Banner (Background Receiving) */}
        {incomingRequests.length > 0 && (
          <div style={{ padding: '12px 24px 0', maxWidth: 1280, width: '100%', margin: '0 auto' }}>
            {incomingRequests.map((req) => (
              <div
                key={req.id}
                className="panel"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 16,
                  flexWrap: 'wrap',
                  borderColor: 'var(--brand-blue)',
                  marginBottom: 8,
                }}
              >
                <div>
                  <div style={{ fontWeight: 600, fontSize: 14 }}>
                    Incoming Transfer from {req.sender?.displayName || 'Peer'}
                  </div>
                  <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                    {req.files.length} file(s) • {formatBytes(req.totalSizeBytes)} •{' '}
                    {req.scope.toUpperCase()}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    className="btn btn-primary"
                    onClick={() => handleAcceptIncoming(req.id, req.senderId)}
                  >
                    <Check size={15} /> Accept
                  </button>
                  <button
                    className="btn btn-secondary"
                    onClick={() => handleDeclineIncoming(req.id, req.senderId)}
                  >
                    <XCircle size={15} /> Decline
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <main className="page-content">
          <Outlet />
        </main>

        {/* Consistent Branded Footer */}
        <footer
          style={{
            borderTop: '1px solid var(--border-subtle)',
            padding: '18px 24px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 12,
            fontSize: 13,
            color: 'var(--text-secondary)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <BrandLogo variant="icon" height={18} />
            <span style={{ fontWeight: 600, letterSpacing: '0.16em', color: 'var(--text-primary)' }}>
              UNLIMITED
            </span>
            <span>— Share Without Limits.</span>
          </div>
          <span>Original-byte P2P &amp; encrypted communication platform</span>
        </footer>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="mobile-nav-bar" aria-label="Quick mobile navigation">
        <NavLink to="/" end className={({ isActive }) => `mobile-tab ${isActive ? 'active' : ''}`}>
          <Home size={18} />
          <span>Home</span>
        </NavLink>
        <NavLink to="/nearby" className={({ isActive }) => `mobile-tab ${isActive ? 'active' : ''}`}>
          <Radio size={18} />
          <span>Nearby</span>
        </NavLink>
        <NavLink to="/qr" className={({ isActive }) => `mobile-tab ${isActive ? 'active' : ''}`}>
          <QrCode size={18} />
          <span>QR</span>
        </NavLink>
        <NavLink to="/chats" className={({ isActive }) => `mobile-tab ${isActive ? 'active' : ''}`}>
          <MessageSquare size={18} />
          <span>Chats</span>
        </NavLink>
        <NavLink
          to="/transfers"
          className={({ isActive }) => `mobile-tab ${isActive ? 'active' : ''}`}
        >
          <ArrowLeftRight size={18} />
          <span>Transfers</span>
        </NavLink>
      </nav>
    </div>
  );
};
