import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import type { PublicUser } from '@unlimited/shared';
import { apiFetch, setAccessToken, getAccessToken } from '../services/api';

export interface UserPreferences {
  theme: 'light' | 'dark' | 'system';
  readReceiptsEnabled: boolean;
  showOnlineStatus: boolean;
  discoverableNearby: boolean;
  notifyTransfers: boolean;
  notifyMessages: boolean;
  notifyRooms: boolean;
}

interface AuthContextValue {
  user: PublicUser | null;
  preferences: UserPreferences | null;
  deviceId: string | null;
  loading: boolean;
  refreshUser: () => Promise<void>;
  setSession: (data: {
    accessToken: string;
    user: PublicUser;
    preferences?: UserPreferences | null;
    deviceId?: string | null;
  }) => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  preferences: null,
  deviceId: null,
  loading: true,
  refreshUser: async () => {},
  setSession: () => {},
  logout: async () => {},
});

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [preferences, setPreferences] = useState<UserPreferences | null>(null);
  const [deviceId, setDeviceId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    try {
      const token = getAccessToken();
      if (!token) {
        // Attempt silent refresh via HttpOnly cookie
        const refreshed = await apiFetch<{
          accessToken: string;
          user: PublicUser;
          preferences: UserPreferences | null;
          deviceId: string | null;
        }>('/auth/refresh', { method: 'POST' }, false);
        setAccessToken(refreshed.accessToken);
        setUser(refreshed.user);
        setPreferences(refreshed.preferences);
        setDeviceId(refreshed.deviceId);
        return;
      }
      const data = await apiFetch<{
        user: PublicUser;
        preferences: UserPreferences | null;
        deviceId: string | null;
      }>('/auth/me');
      setUser(data.user);
      setPreferences(data.preferences);
      setDeviceId(data.deviceId);
    } catch {
      setAccessToken(null);
      setUser(null);
      setPreferences(null);
      setDeviceId(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const setSession = useCallback(
    (data: {
      accessToken: string;
      user: PublicUser;
      preferences?: UserPreferences | null;
      deviceId?: string | null;
    }) => {
      setAccessToken(data.accessToken);
      setUser(data.user);
      if (data.preferences !== undefined) setPreferences(data.preferences);
      if (data.deviceId !== undefined) setDeviceId(data.deviceId);
    },
    []
  );

  const logout = useCallback(async () => {
    try {
      await apiFetch('/auth/logout', { method: 'POST' });
    } catch {
      // Ignore network errors on logout
    } finally {
      setAccessToken(null);
      setUser(null);
      setPreferences(null);
      setDeviceId(null);
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{ user, preferences, deviceId, loading, refreshUser, setSession, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  return useContext(AuthContext);
}
