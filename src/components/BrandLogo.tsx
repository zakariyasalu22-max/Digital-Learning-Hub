import React from 'react';
import { getT } from '../data/translations';

interface BrandLogoProps {
  compact?: boolean;
  onClick?: () => void;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ compact = false, onClick }) => {
  const t = getT('en');

  return (
    <button
      type="button"
      onClick={onClick}
      className="flex items-center gap-2 sm:gap-2.5 text-left min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded-lg cursor-pointer"
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 64 64"
        className="w-8 h-8 sm:w-9 sm:h-9 shrink-0"
        fill="none"
        aria-hidden="true"
      >
        <rect width="64" height="64" rx="14" fill="#1E3A8A" />
        <path
          d="M14 22C14 20.343 15.343 19 17 19H29C30.657 19 32 20.343 32 22V45C32 43.895 30.657 43 29 43H17C15.343 43 14 41.657 14 40V22Z"
          fill="#FFFFFF"
        />
        <path
          d="M50 22C50 20.343 48.657 19 47 19H35C33.343 19 32 20.343 32 22V45C32 43.895 33.343 43 35 43H47C48.657 43 50 41.657 50 40V22Z"
          fill="#E0F2FE"
        />
        <path
          d="M13 42.5C13 42.5 23 47 32 47C41 47 51 42.5 51 42.5"
          stroke="#0D9488"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <path
          d="M44.5 9.5L46.5 14.5L51.5 16.5L46.5 18.5L44.5 23.5L42.5 18.5L37.5 16.5L42.5 14.5L44.5 9.5Z"
          fill="#EA580C"
        />
        <circle cx="36.5" cy="12" r="1.5" fill="#2DD4BF" />
      </svg>
      {!compact && (
        <span className="font-display font-bold text-sm sm:text-lg tracking-tight text-slate-900 dark:text-slate-100 truncate">
          {t.appName}
        </span>
      )}
    </button>
  );
};
