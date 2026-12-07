import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Eye, EyeOff, ArrowRight, ShieldCheck } from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { apiFetch } from '../services/api';
import { useAuth } from '../context/AuthContext';

const AuthShell: React.FC<{
  title: string;
  subtitle: string;
  children: React.ReactNode;
}> = ({ title, subtitle, children }) => (
  <div
    style={{
      minHeight: '100vh',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      padding: 24,
      background: 'var(--bg-app)',
    }}
  >
    <div style={{ width: '100%', maxWidth: 420 }}>
      <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 28 }}>
        <Link to="/login" aria-label="UNLIMITED">
          <BrandLogo variant="full" height={64} />
        </Link>
      </div>
      <div className="panel" style={{ padding: 28 }}>
        <h1 style={{ margin: '0 0 6px', fontSize: 22, fontWeight: 700 }}>{title}</h1>
        <p style={{ margin: '0 0 22px', fontSize: 14, color: 'var(--text-secondary)' }}>
          {subtitle}
        </p>
        {children}
      </div>
      <p
        style={{
          textAlign: 'center',
          fontSize: 12,
          color: 'var(--text-muted)',
          marginTop: 20,
        }}
      >
        UNLIMITED — Share Without Limits.
      </p>
    </div>
  </div>
);

export const LoginPage: React.FC = () => {
  const { setSession } = useAuth();
  const navigate = useNavigate();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [requiresTwoFactor, setRequiresTwoFactor] = useState(false);
  const [totpCode, setTotpCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiFetch<any>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          identifier,
          password,
          totpCode: requiresTwoFactor ? totpCode : undefined,
        }),
      });
      if (res.requiresTwoFactor) {
        setRequiresTwoFactor(true);
        setSubmitting(false);
        return;
      }
      setSession(res);
      navigate('/');
    } catch (err: any) {
      setError(err.message || 'Sign in failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      title="Sign in to UNLIMITED"
      subtitle="Access your devices, transfers, and private rooms."
    >
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {error && (
          <div
            role="alert"
            style={{
              padding: '10px 12px',
              borderRadius: 'var(--radius-md)',
              background: 'rgba(239, 68, 68, 0.12)',
              color: 'var(--status-danger)',
              fontSize: 13,
            }}
          >
            {error}
          </div>
        )}

        <div>
          <label className="field-label" htmlFor="login-identifier">
            Email or Username
          </label>
          <input
            id="login-identifier"
            className="input"
            type="text"
            autoComplete="username"
            required
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            placeholder="you@example.com"
          />
        </div>

        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <label className="field-label" htmlFor="login-password">
              Password
            </label>
            <Link
              to="/forgot-password"
              style={{ fontSize: 12, color: 'var(--brand-cyan)', marginBottom: 6 }}
            >
              Forgot password?
            </Link>
          </div>
          <div style={{ position: 'relative' }}>
            <input
              id="login-password"
              className="input"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              style={{ paddingRight: 40 }}
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              style={{
                position: 'absolute',
                right: 10,
                top: '50%',
                transform: 'translateY(-50%)',
                background: 'none',
                border: 'none',
                cursor: 'pointer',
                color: 'var(--text-secondary)',
              }}
            >
              {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          </div>
        </div>

        {requiresTwoFactor && (
          <div>
            <label className="field-label" htmlFor="login-totp">
              <ShieldCheck size={14} style={{ verticalAlign: 'middle', marginRight: 5 }} />
              Two-Step Verification Code
            </label>
            <input
              id="login-totp"
              className="input"
              type="text"
              inputMode="numeric"
              required
              value={totpCode}
              onChange={(e) => setTotpCode(e.target.value)}
              placeholder="6-digit authenticator code"
            />
          </div>
        )}

        <button className="btn btn-primary" type="submit" disabled={submitting} style={{ marginTop: 4 }}>
          {submitting ? 'Signing in...' : 'Sign In'}
          <ArrowRight size={16} />
        </button>

        <p style={{ margin: '6px 0 0', fontSize: 13, color: 'var(--text-secondary)', textAlign: 'center' }}>
          New to UNLIMITED?{' '}
          <Link to="/register" style={{ color: 'var(--brand-cyan)', fontWeight: 600 }}>
            Create account
          </Link>
        </p>
      </form>
    </AuthShell>
  );
};

export const RegisterPage: React.FC = () => {
  const { setSession } = useAuth();
  const navigate = useNavigate();
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiFetch<any>('/auth/register', {
        method: 'POST',
        body: JSON.stringify({ displayName, username, email, password }),
      });
      setSession(res);
      navigate('/');
    } catch (err: any) {
      setError(err.message || 'Registration failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      title="Create your UNLIMITED account"
      subtitle="Start sharing files across devices without compression."
    >
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {error && (
          <div
            role="alert"
            style={{
              padding: '10px 12px',
              borderRadius: 'var(--radius-md)',
              background: 'rgba(239, 68, 68, 0.12)',
              color: 'var(--status-danger)',
              fontSize: 13,
            }}
          >
            {error}
          </div>
        )}

        <div>
          <label className="field-label" htmlFor="reg-name">Display Name</label>
          <input
            id="reg-name"
            className="input"
            required
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="Alex Rivera"
          />
        </div>

        <div>
          <label className="field-label" htmlFor="reg-username">Username</label>
          <input
            id="reg-username"
            className="input"
            required
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="alex_rivera"
          />
        </div>

        <div>
          <label className="field-label" htmlFor="reg-email">Email</label>
          <input
            id="reg-email"
            className="input"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
          />
        </div>

        <div>
          <label className="field-label" htmlFor="reg-password">Password (8+ characters)</label>
          <div style={{ position: 'relative' }}>
            <input
              id="reg-password"
              className="input"
              type={showPassword ? 'text' : 'password'}
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              style={{ paddingRight: 40 }}
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              style={{
                position: 'absolute',
                right: 10,
                top: '50%',
                transform: 'translateY(-50%)',
                background: 'none',
                border: 'none',
                cursor: 'pointer',
                color: 'var(--text-secondary)',
              }}
            >
              {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          </div>
        </div>

        <button className="btn btn-primary" type="submit" disabled={submitting} style={{ marginTop: 4 }}>
          {submitting ? 'Creating account...' : 'Create Account'}
          <ArrowRight size={16} />
        </button>

        <p style={{ margin: '6px 0 0', fontSize: 13, color: 'var(--text-secondary)', textAlign: 'center' }}>
          Already have an account?{' '}
          <Link to="/login" style={{ color: 'var(--brand-cyan)', fontWeight: 600 }}>
            Sign in
          </Link>
        </p>
      </form>
    </AuthShell>
  );
};

export const ForgotPasswordPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiFetch<{ message: string }>('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      setMessage(res.message);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      title="Reset your password"
      subtitle="Enter your email address to receive a password recovery link."
    >
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {error && <div style={{ color: 'var(--status-danger)', fontSize: 13 }}>{error}</div>}
        {message && (
          <div
            style={{
              padding: 12,
              borderRadius: 'var(--radius-md)',
              background: 'rgba(34, 197, 94, 0.12)',
              color: 'var(--status-success)',
              fontSize: 13,
            }}
          >
            {message}
          </div>
        )}
        <div>
          <label className="field-label" htmlFor="forgot-email">Email</label>
          <input
            id="forgot-email"
            className="input"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
          />
        </div>
        <button className="btn btn-primary" type="submit" disabled={submitting}>
          {submitting ? 'Sending...' : 'Send Recovery Link'}
        </button>
        <Link to="/login" style={{ fontSize: 13, textAlign: 'center', color: 'var(--text-secondary)' }}>
          Back to Sign In
        </Link>
      </form>
    </AuthShell>
  );
};

export const ResetPasswordPage: React.FC = () => {
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await apiFetch<{ message: string }>('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token, password }),
      });
      setMessage(res.message);
    } catch (err: any) {
      setError(err.message);
    }
  };

  return (
    <AuthShell title="Choose a new password" subtitle="Set a strong password for your account.">
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {error && <div style={{ color: 'var(--status-danger)', fontSize: 13 }}>{error}</div>}
        {message && (
          <div style={{ color: 'var(--status-success)', fontSize: 13 }}>
            {message}{' '}
            <Link to="/login" style={{ textDecoration: 'underline' }}>
              Sign in
            </Link>
          </div>
        )}
        <div>
          <label className="field-label" htmlFor="reset-pass">New Password</label>
          <input
            id="reset-pass"
            className="input"
            type="password"
            minLength={8}
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        <button className="btn btn-primary" type="submit">
          Update Password
        </button>
      </form>
    </AuthShell>
  );
};
