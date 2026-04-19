import React from 'react';

const PATHS = {
  sun:    <><circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M3 12h2M19 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4"/></>,
  moon:   <path d="M20 14.5A8 8 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5Z"/>,
  check:  <path d="M4 12l5 5L20 6"/>,
  arrow:  <><path d="M5 12h14"/><path d="M13 6l6 6-6 6"/></>,
  back:   <><path d="M19 12H5"/><path d="M11 6l-6 6 6 6"/></>,
  trophy: <><path d="M8 4h8v4a4 4 0 0 1-8 0V4Z"/><path d="M5 6H3v2a3 3 0 0 0 3 3"/><path d="M19 6h2v2a3 3 0 0 1-3 3"/><path d="M10 14h4v4h-4z"/><path d="M8 20h8"/></>,
  eye:    <><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></>,
  grid:   <><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/></>,
  close:  <path d="M6 6l12 12M18 6L6 18"/>,
  zoom:   <><path d="M11 5a6 6 0 1 0 0 12A6 6 0 0 0 11 5z"/><path d="M20 20l-4-4"/></>,
  single: <><circle cx="12" cy="12" r="9"/><path d="M12 8v4l3 3"/></>,
};

export type IconName = keyof typeof PATHS;

interface IconProps {
  name: IconName;
  size?: number;
}

export default function Icon({ name, size = 16 }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      stroke="currentColor"
      fill="none"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {PATHS[name]}
    </svg>
  );
}
