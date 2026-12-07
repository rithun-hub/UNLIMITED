import React from 'react';
import { unlimitedIconSvg } from '../assets/branding';

interface InfinityLoaderProps {
  label?: string;
  size?: number;
}

export const InfinityLoader: React.FC<InfinityLoaderProps> = ({
  label = 'Loading UNLIMITED...',
  size = 56,
}) => {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 14,
        padding: 32,
      }}
      role="status"
      aria-live="polite"
    >
      <img
        src={unlimitedIconSvg}
        alt=""
        className="infinity-loader-mark"
        style={{ width: size, height: 'auto' }}
      />
      {label && (
        <span style={{ fontSize: 13, color: 'var(--text-secondary)', fontWeight: 500 }}>
          {label}
        </span>
      )}
    </div>
  );
};
