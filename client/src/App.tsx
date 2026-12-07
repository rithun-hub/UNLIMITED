import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { SocketProvider } from './context/SocketContext';
import { AppLayout } from './layouts/AppLayout';
import { InfinityLoader } from './components/InfinityLoader';
import {
  ForgotPasswordPage,
  LoginPage,
  RegisterPage,
  ResetPasswordPage,
} from './pages/AuthPages';
import { HomePage } from './pages/HomePage';
import { NearbySharePage } from './pages/NearbySharePage';
import { GlobalSharePage } from './pages/GlobalSharePage';
import { QrSharingPage } from './pages/QrSharingPage';
import { ChatsPage } from './pages/ChatsPage';
import { RoomsPage } from './pages/RoomsPage';
import { TransfersPage } from './pages/TransfersPage';
import { MyFilesPage } from './pages/MyFilesPage';
import { DevicesPage } from './pages/DevicesPage';
import { SettingsPage } from './pages/SettingsPage';

const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <InfinityLoader label="Restoring your UNLIMITED session..." />
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
};

export const App: React.FC = () => {
  return (
    <ThemeProvider>
      <AuthProvider>
        <SocketProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />

              <Route
                element={
                  <ProtectedRoute>
                    <AppLayout />
                  </ProtectedRoute>
                }
              >
                <Route path="/" element={<HomePage />} />
                <Route path="/nearby" element={<NearbySharePage />} />
                <Route path="/global" element={<GlobalSharePage />} />
                <Route path="/qr" element={<QrSharingPage />} />
                <Route path="/chats" element={<ChatsPage />} />
                <Route path="/rooms" element={<RoomsPage />} />
                <Route path="/transfers" element={<TransfersPage />} />
                <Route path="/files" element={<MyFilesPage />} />
                <Route path="/devices" element={<DevicesPage />} />
                <Route path="/settings" element={<SettingsPage />} />
              </Route>

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </SocketProvider>
      </AuthProvider>
    </ThemeProvider>
  );
};

export default App;
