// Small stroke icons (24px grid). Inline SVG so they inherit currentColor.
type P = { size?: number; className?: string };
const base = (size = 16) => ({
  width: size,
  height: size,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2.2,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
});

export const IconXp = ({ size, className }: P) => (
  <svg {...base(size)} className={className}>
    <path d="M5 13l7-7 7 7" />
    <path d="M5 19l7-7 7 7" />
  </svg>
);
export const IconRefresh = ({ size, className }: P) => (
  <svg {...base(size)} className={className}>
    <path d="M20 11a8 8 0 0 0-14.3-4.9L4 8" />
    <path d="M4 3v5h5" />
    <path d="M4 13a8 8 0 0 0 14.3 4.9L20 16" />
    <path d="M20 21v-5h-5" />
  </svg>
);
export const IconLock = ({ size, className, open }: P & { open?: boolean }) => (
  <svg {...base(size)} className={className}>
    <rect x="5" y="11" width="14" height="10" rx="1.5" />
    <path d={open ? "M8 11V7a4 4 0 0 1 7.5-2" : "M8 11V7a4 4 0 0 1 8 0v4"} />
  </svg>
);
export const IconPause = ({ size, className }: P) => (
  <svg {...base(size)} className={className}>
    <path d="M9 5v14M15 5v14" />
  </svg>
);
export const IconPlay = ({ size, className }: P) => (
  <svg {...base(size)} className={className}>
    <path d="M7 5l12 7-12 7z" />
  </svg>
);
export const IconList = ({ size, className }: P) => (
  <svg {...base(size)} className={className}>
    <path d="M4 6h16M4 12h16M4 18h10" />
  </svg>
);
export const IconFlag = ({ size, className }: P) => (
  <svg {...base(size)} className={className}>
    <path d="M5 21V4M5 4h11l-2 4 2 4H5" />
  </svg>
);
export const IconClose = ({ size, className }: P) => (
  <svg {...base(size)} className={className}>
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
);
export const IconBack = ({ size, className }: P) => (
  <svg {...base(size)} className={className}>
    <path d="M15 5l-7 7 7 7" />
  </svg>
);
export const IconVolume = ({ size, className, muted }: P & { muted?: boolean }) => (
  <svg {...base(size)} className={className}>
    <path d="M4 9v6h4l5 4V5L8 9H4z" />
    {muted ? <path d="M17 9l5 6M22 9l-5 6" /> : <path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" />}
  </svg>
);
export const IconFlame = ({ size, className }: P) => (
  <svg width={size ?? 16} height={size ?? 16} viewBox="0 0 24 24" className={className} aria-hidden>
    <path fill="currentColor" d="M12 2c.6 3.2-1 5-2.6 6.8C7.8 10.6 6 12.6 6 15.5A6 6 0 0 0 18 15.5c0-2.4-1.1-4.2-2.3-5.6-.2 1.4-.9 2.5-2 3 .4-3.6-.4-7.6-1.7-10.9zm0 18a3 3 0 0 1-3-3c0-1.6 1-2.6 2-3.6.3 1.2 1 2 2 2.4.8.4 2 1.2 2 2.2a3 3 0 0 1-3 3z" />
  </svg>
);
export const IconXpSolid = ({ size, className }: P) => (
  <svg width={size ?? 16} height={size ?? 16} viewBox="0 0 24 24" className={className} aria-hidden>
    <path fill="currentColor" d="M12 3l9 8h-5l-4-3.5L8 11H3z" />
    <path fill="currentColor" opacity=".8" d="M12 11l9 8h-5l-4-3.5L8 19H3z" />
  </svg>
);

// Feature icons (home "About" section).
export const IconOdds = ({ size, className }: P) => (
  <svg {...base(size)} className={className}>
    <path d="M4 20V14" />
    <path d="M10 20V9" />
    <path d="M16 20V4" />
    <path d="M22 20H2" />
  </svg>
);
export const IconPool = ({ size, className }: P) => (
  <svg {...base(size)} className={className}>
    <circle cx="9" cy="8" r="3.2" />
    <path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6" />
    <path d="M16 5.2a3.2 3.2 0 0 1 0 5.6" />
    <path d="M18 14.4c1.8.9 3 2.9 3 5.6" />
  </svg>
);
export const IconEye = ({ size, className }: P) => (
  <svg {...base(size)} className={className}>
    <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);
export const IconStars = ({ size, className }: P) => (
  <svg {...base(size)} className={className}>
    <path d="M12 3l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.4 6.8 19.1l1-5.8L3.5 9.2l5.9-.9z" />
  </svg>
);
export const IconReplay = ({ size, className }: P) => (
  <svg {...base(size)} className={className}>
    <path d="M3 12a9 9 0 1 0 3-6.7" />
    <path d="M3 4v5h5" />
    <path d="M10 9l5 3-5 3z" />
  </svg>
);
export const IconPhone = ({ size, className }: P) => (
  <svg {...base(size)} className={className}>
    <rect x="2" y="7" width="20" height="11" rx="2" />
    <path d="M18 12.5h.01" />
  </svg>
);
