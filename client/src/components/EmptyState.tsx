import React from 'react';
import { unlimitedIconSvg } from '../assets/branding';

interface EmptyStateProps {
  title: string;
  description: string;
  action?: React.ReactNode;
}

export const EmptyState: React.FC<EmptyStateProps> = ({ title, description, action }) => {
  return (
    <div
      className="panel"
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        textAlign: 'center',
        padding: '48px 24px',
        gap: 12,
      }}
    >
      <img
        src={unlimitedIconSvg}
        alt=""
        style={{ width: 52, height: 'auto', opacity: 0.85, marginBottom: 4 }}
      />
      <h3 style={{ margin: 0, fontSize: 17, fontWeight: 600 }}>{title}</h3>
      <p
        style={{
          margin: 0,
          maxWidth: 420,
          fontSize: 14,
          color: 'var(--text-secondary)',
        }}
      >
        {description}
      </p>
      {action && <div style={{ marginTop: 8 }}>{action}</div>}
    </div>
  );
};
