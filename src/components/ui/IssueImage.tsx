import React, { useState } from 'react';
import { ImageOff } from 'lucide-react';

interface IssueImageProps {
  src: string;
  alt: string;
  className?: string;
}

export const IssueImage: React.FC<IssueImageProps> = ({ src, alt, className = '' }) => {
  const [hasError, setHasError] = useState(false);

  if (hasError || !src) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-slate-100 text-slate-500 ${className}`}
        role="img"
        aria-label={alt}
      >
        <ImageOff className="w-6 h-6 mb-1.5 text-slate-400" strokeWidth={1.5} />
        <span className="text-xs font-medium px-3 text-center">Image unavailable</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setHasError(true)}
      className={`object-cover ${className}`}
    />
  );
};
