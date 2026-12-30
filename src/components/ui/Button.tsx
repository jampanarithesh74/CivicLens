import React from 'react';
import { Link, LinkProps } from 'react-router-dom';

type ButtonVariant = 'primary' | 'navy' | 'secondary' | 'outline' | 'ghost';
type ButtonSize = 'sm' | 'md' | 'lg';

const variantStyles: Record<ButtonVariant, string> = {
  primary:
    'bg-[#2563EB] text-white hover:bg-[#1D4ED8] focus-visible:ring-[#2563EB] border border-transparent',
  navy:
    'bg-[#0B1B3B] text-white hover:bg-[#132852] focus-visible:ring-[#0B1B3B] border border-transparent',
  secondary:
    'bg-white text-[#0B1B3B] hover:bg-slate-50 border border-slate-200 focus-visible:ring-[#2563EB]',
  outline:
    'bg-transparent text-[#0B1B3B] hover:bg-slate-100 border border-slate-300 focus-visible:ring-[#2563EB]',
  ghost:
    'bg-transparent text-slate-600 hover:text-[#0B1B3B] hover:bg-slate-100 border border-transparent focus-visible:ring-[#2563EB]',
};

const sizeStyles: Record<ButtonSize, string> = {
  sm: 'h-9 px-3.5 text-xs font-medium rounded-lg gap-1.5',
  md: 'h-10 px-4.5 text-sm font-medium rounded-lg gap-2',
  lg: 'h-11 px-6 text-sm font-semibold rounded-lg gap-2',
};

const baseClasses =
  'inline-flex items-center justify-center whitespace-nowrap shrink-0 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
}

export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  className = '',
  children,
  ...rest
}) => (
  <button
    className={`${baseClasses} ${variantStyles[variant]} ${sizeStyles[size]} ${
      fullWidth ? 'w-full' : ''
    } ${className}`}
    {...rest}
  >
    {children}
  </button>
);

export interface ButtonLinkProps extends LinkProps {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
}

export const ButtonLink: React.FC<ButtonLinkProps> = ({
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  className = '',
  children,
  ...rest
}) => (
  <Link
    className={`${baseClasses} ${variantStyles[variant]} ${sizeStyles[size]} ${
      fullWidth ? 'w-full' : ''
    } ${className}`}
    {...rest}
  >
    {children}
  </Link>
);
