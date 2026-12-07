import React from 'react';
import {
  unlimitedIconSvg,
  unlimitedLogoWhiteSvg,
  unlimitedLogoDarkSvg,
} from '../assets/branding';
import { useTheme } from '../context/ThemeContext';

interface BrandLogoProps {
  variant?: 'full' | 'icon';
  height?: number;
  className?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  variant = 'full',
  height = 36,
  className = '',
}) => {
  const { resolvedTheme } = useTheme();

  if (variant === 'icon') {
    return (
      <img
        src={unlimitedIconSvg}
        alt="UNLIMITED"
        height={height}
        style={{ height, width: 'auto', display: 'block' }}
        className={className}
      />
    );
  }

  const src = resolvedTheme === 'dark' ? unlimitedLogoWhiteSvg : unlimitedLogoDarkSvg;
  return (
    <img
      src={src}
      alt="UNLIMITED"
      height={height}
      style={{ height, width: 'auto', display: 'block' }}
      className={className}
    />
  );
};
