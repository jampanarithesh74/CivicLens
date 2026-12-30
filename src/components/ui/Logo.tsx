import React from 'react';

interface LogoProps {
  variant?: 'dark' | 'light';
  showWordmark?: boolean;
  size?: 'sm' | 'md';
}

export const Logo: React.FC<LogoProps> = ({
  variant = 'dark',
  showWordmark = true,
  size = 'md',
}) => {
  const iconSize = size === 'sm' ? 28 : 32;
  const wordmarkColor = variant === 'light' ? 'text-white' : 'text-[#0B1B3B]';
  const pinFill = variant === 'light' ? '#FFFFFF' : '#0B1B3B';
  const eyeFill = variant === 'light' ? '#0B1B3B' : '#FFFFFF';

  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
      <svg
        width={iconSize}
        height={iconSize}
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        {/* Outer civic location pin */}
        <path
          d="M18 3C11.3726 3 6 8.37258 6 15C6 23.25 18 33 18 33C18 33 30 23.25 30 15C30 8.37258 24.6274 3 18 3Z"
          fill={pinFill}
        />
        {/* Inner eye aperture */}
        <path
          d="M10.5 15C12.3 11.7 15 10 18 10C21 10 23.7 11.7 25.5 15C23.7 18.3 21 20 18 20C15 20 12.3 18.3 10.5 15Z"
          fill={eyeFill}
        />
        {/* Electric blue iris */}
        <circle cx="18" cy="15" r="3.4" fill="#2563EB" />
        {/* Cyan focal glint */}
        <circle cx="19.1" cy="13.9" r="1.1" fill="#06B6D4" />
      </svg>
      {showWordmark && (
        <span
          className={`font-display text-lg font-bold tracking-tight ${wordmarkColor} whitespace-nowrap shrink-0`}
        >
          CivicLens
        </span>
      )}
    </span>
  );
};
