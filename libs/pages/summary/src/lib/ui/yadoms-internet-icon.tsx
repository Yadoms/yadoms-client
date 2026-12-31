import React from 'react';

export interface YadomsInternetIconProps {
  size?: number;
}

export function YadomsInternetIcon({ size = 18 }: YadomsInternetIconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      {/* Yadoms house silhouette */}
      <path
        d="M3 10.5L10.5 3.5L18 10.5V18.5C18 19.05 17.55 19.5 17 19.5H12.5V14.5H8.5V19.5H4C3.45 19.5 3 19.05 3 18.5V10.5Z"
        fill="#428bca"
      />
      <path d="M14.5 5.5V3.5H16.5V7.3Z" fill="#428bca" />
      {/* Internet globe badge */}
      <circle
        cx="17.5"
        cy="17.5"
        r="4.5"
        fill="var(--mantine-color-body, #ffffff)"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <line
        x1="13"
        y1="17.5"
        x2="22"
        y2="17.5"
        stroke="currentColor"
        strokeWidth="1.2"
      />
      <ellipse
        cx="17.5"
        cy="17.5"
        rx="2"
        ry="4.5"
        stroke="currentColor"
        strokeWidth="1.2"
      />
    </svg>
  );
}
