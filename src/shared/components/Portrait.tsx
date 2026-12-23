import { useState } from "react";

// Generated placeholder portrait. If a pack supplies portraitUrl (user-imported),
// that image is used instead, with this as fallback on load error.

function hash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function Portrait({ name, url, size = "100%" }: { name: string; url?: string; size?: string | number }) {
  const [broken, setBroken] = useState(false);
  if (url && !broken) {
    return (
      <img
        className="portrait-img"
        src={url}
        alt={name}
        draggable={false}
        onError={() => setBroken(true)}
        style={{ width: size, height: size }}
      />
    );
  }
  const h = hash(name);
  const hue = h % 360;
  const hue2 = (hue + 40 + (h >> 8) % 80) % 360;
  const shape = (h >> 4) % 3;
  const initials = name
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  const id = `g${h}`;
  return (
    <svg className="portrait-svg" viewBox="0 0 100 100" role="img" aria-label={name} style={{ width: size, height: size }}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={`hsl(${hue} 55% 42%)`} />
          <stop offset="100%" stopColor={`hsl(${hue2} 60% 18%)`} />
        </linearGradient>
      </defs>
      <rect width="100" height="100" fill={`url(#${id})`} />
      {shape === 0 && <circle cx="72" cy="30" r="26" fill={`hsl(${hue2} 70% 70% / .18)`} />}
      {shape === 1 && <polygon points="50,6 94,50 50,94 6,50" fill={`hsl(${hue2} 70% 70% / .14)`} />}
      {shape === 2 && <path d="M0 70 Q50 30 100 70 L100 100 L0 100Z" fill={`hsl(${hue2} 70% 70% / .16)`} />}
      <path d="M30 100 Q30 62 50 58 Q70 62 70 100Z" fill="rgba(0,0,0,.35)" />
      <circle cx="50" cy="42" r="15" fill="rgba(0,0,0,.35)" />
      <text x="50" y="56" textAnchor="middle" fontSize="30" fontWeight="800" fill="rgba(255,255,255,.88)" fontFamily="system-ui, sans-serif">
        {initials}
      </text>
    </svg>
  );
}
