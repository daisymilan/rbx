import React from 'react';

interface Props {
  style: 'dot' | 'cross' | 'circle' | 'none';
  color: string;
  size: number;
}

export default function Crosshair({ style, color, size }: Props) {
  if (style === 'none') return null;

  const half = size / 2;
  const gap = 4;

  return (
    <div
      className="fixed inset-0 flex items-center justify-center pointer-events-none z-20"
      aria-hidden
    >
      {style === 'dot' && (
        <div
          style={{
            width: 4,
            height: 4,
            borderRadius: '50%',
            background: color,
            boxShadow: `0 0 4px ${color}`,
          }}
        />
      )}

      {style === 'cross' && (
        <svg width={size * 2 + gap * 2 + 4} height={size * 2 + gap * 2 + 4} overflow="visible">
          {/* Top */}
          <line
            x1="50%" y1={`calc(50% - ${gap + 1}px)`}
            x2="50%" y2={`calc(50% - ${gap + half + 1}px)`}
            stroke={color} strokeWidth="1.5" strokeLinecap="round"
          />
          {/* Bottom */}
          <line
            x1="50%" y1={`calc(50% + ${gap + 1}px)`}
            x2="50%" y2={`calc(50% + ${gap + half + 1}px)`}
            stroke={color} strokeWidth="1.5" strokeLinecap="round"
          />
          {/* Left */}
          <line
            x1={`calc(50% - ${gap + 1}px)`} y1="50%"
            x2={`calc(50% - ${gap + half + 1}px)`} y2="50%"
            stroke={color} strokeWidth="1.5" strokeLinecap="round"
          />
          {/* Right */}
          <line
            x1={`calc(50% + ${gap + 1}px)`} y1="50%"
            x2={`calc(50% + ${gap + half + 1}px)`} y2="50%"
            stroke={color} strokeWidth="1.5" strokeLinecap="round"
          />
          {/* Center dot */}
          <circle cx="50%" cy="50%" r="1.5" fill={color} />
        </svg>
      )}

      {style === 'circle' && (
        <svg width={size + 8} height={size + 8}>
          <circle
            cx="50%" cy="50%" r={half}
            fill="none" stroke={color} strokeWidth="1.5"
            opacity="0.8"
          />
          <circle cx="50%" cy="50%" r="1.5" fill={color} />
        </svg>
      )}
    </div>
  );
}
