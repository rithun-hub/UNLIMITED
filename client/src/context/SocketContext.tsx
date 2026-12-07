import React, { createContext, useContext, useEffect, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { getAccessToken, apiFetch } from '../services/api';
import { useAuth } from './AuthContext';
import { transferEngine, ActiveTransferSession } from '../services/transferEngine';
import type { IceServerConfig, NotificationItem, TransferRecord } from '@unlimited/shared';

export interface NearbyPeerInfo {
  userId: string;
  deviceId: string;
  username: string;
  displayName: string;
  deviceName: string;
  deviceType: string;
  os: string;
  socketId: string;
  ipHint: string;
}

interface SocketContextValue {
  socket: Socket | null;
  connected: boolean;
  nearbyPeers: NearbyPeerInfo[];
  activeTransfers: ActiveTransferSession[];
  incomingRequests: TransferRecord[];
  notifications: NotificationItem[];
  dismissIncomingRequest: (transferId: string) => void;
  refreshNotifications: () => Promise<void>;
}

const SocketContext = createContext<SocketContextValue>({
  socket: null,
  connected: false,
  nearbyPeers: [],
  activeTransfers: [],
  incomingRequests: [],
  notifications: [],
  dismissIncomingRequest: () => {},
  refreshNotifications: async () => {},
});

export const SocketProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const [socket, setSocket] = useState<Socket | null>(null);
  const [connected, setConnected] = useState(false);
  const [nearbyPeers, setNearbyPeers] = useState<NearbyPeerInfo[]>([]);
  const [activeTransfers, setActiveTransfers] = useState<ActiveTransferSession[]>([]);
  const [incomingRequests, setIncomingRequests] = useState<TransferRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  const refreshNotifications = async () => {
    if (!user) return;
    try {
      const res = await apiFetch<{ notifications: NotificationItem[] }>('/notifications');
      setNotifications(res.notifications);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    const unsub = transferEngine.subscribe(setActiveTransfers);
    transferEngine.setApiSyncCallback((transferId, patch) => {
      apiFetch(`/transfers/${transferId}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      }).catch(() => {});
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (!user) {
      socket?.disconnect();
      setSocket(null);
      setConnected(false);
      return;
    }

    const token = getAccessToken();
    const socketUrl = import.meta.env.VITE_SOCKET_URL || window.location.origin;
    const s = io(socketUrl, {
      auth: { token },
      withCredentials: true,
      transports: ['websocket', 'polling'],
    });

    s.on('connect', () => setConnected(true));
    s.on('disconnect', () => setConnected(false));

    s.on('nearby:peers', (peers: NearbyPeerInfo[]) => {
      setNearbyPeers(peers);
    });

    s.on('transfer:request', (transfer: TransferRecord) => {
      setIncomingRequests((prev) => [transfer, ...prev.filter((t) => t.id !== transfer.id)]);
      refreshNotifications();
      if ('Notification' in window && Notification.permission === 'granted') {
        new Notification('UNLIMITED — Incoming Transfer', {
          body: `${transfer.sender?.displayName || 'Someone'} wants to send ${transfer.files.length} file(s).`,
          icon: '/unlimited-icon.svg',
        });
      }
    });

    transferEngine.attachSocket(s);

    apiFetch<{ iceServers: IceServerConfig[] }>('/transfers/ice-config')
      .then((res) => transferEngine.setIceServers(res.iceServers))
      .catch(() => {});

    refreshNotifications();
    setSocket(s);

    return () => {
      s.disconnect();
    };
  }, [user?.id]);

  const dismissIncomingRequest = (transferId: string) => {
    setIncomingRequests((prev) => prev.filter((t) => t.id !== transferId));
  };

  return (
    <SocketContext.Provider
      value={{
        socket,
        connected,
        nearbyPeers,
        activeTransfers,
        incomingRequests,
        notifications,
        dismissIncomingRequest,
        refreshNotifications,
      }}
    >
      {children}
    </SocketContext.Provider>
  );
};

export function useSocket() {
  return useContext(SocketContext);
}
