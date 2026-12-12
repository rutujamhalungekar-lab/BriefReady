import React from 'react';

interface LogoProps {
  size?: number;
  className?: string;
}

export const BriefReadyLogo: React.FC<LogoProps> = ({ size = 28, className = '' }) => {
  const gradId = React.useId();
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="32" x2="32" y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0640E8" />
          <stop offset="52%" stopColor="#7C2AE8" />
          <stop offset="82%" stopColor="#E11D74" />
          <stop offset="100%" stopColor="#F97316" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="8" fill={`url(#${gradId})`} />
      <path
        d="M9 10.5C9 9.67157 9.67157 9 10.5 9H17.5L23 14.5V21.5C23 22.3284 22.3284 23 21.5 23H10.5C9.67157 23 9 22.3284 9 21.5V10.5Z"
        stroke="#FFFFFF"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
      <path d="M17 9V15H23" stroke="#FFFFFF" strokeWidth="1.75" strokeLinejoin="round" />
      <path
        d="M12.5 18.2L14.7 20.2L19.5 15.8"
        stroke="#FDE047"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};
