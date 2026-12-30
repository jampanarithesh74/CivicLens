import React from 'react';

interface CardProps {
  children: React.ReactNode;
  className?: string;
  padding?: 'none' | 'sm' | 'md' | 'lg';
}

const paddingMap = {
  none: '',
  sm: 'p-4',
  md: 'p-6',
  lg: 'p-8',
};

export const Card: React.FC<CardProps> = ({
  children,
  className = '',
  padding = 'md',
}) => (
  <div
    className={`bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(11,27,59,0.04)] ${paddingMap[padding]} ${className}`}
  >
    {children}
  </div>
);
