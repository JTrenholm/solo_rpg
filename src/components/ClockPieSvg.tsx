import React from 'react';
import { buildClockWedgePaths, clamp, normalizeClockSegments } from '../engine/rpgEngine';

interface ClockPieSvgProps {
  filled: number;
  segments: 4 | 6 | 8 | number;
  color: string;
  size?: number;
  className?: string;
}

export const ClockPieSvg: React.FC<ClockPieSvgProps> = ({
  filled,
  segments,
  color,
  size = 18,
  className,
}) => {
  const count = normalizeClockSegments(segments, 6);
  const clampedFilled = clamp(Math.round(Number(filled) || 0), 0, count);
  const wedges = buildClockWedgePaths(count, 8, 9, 9);

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 18 18"
      aria-hidden="true"
      className={className ? `shrink-0 ${className}` : 'shrink-0'}
    >
      {wedges.map((d, idx) => (
        <path
          key={idx}
          d={d}
          fill={idx < clampedFilled ? color : '#1b212e'}
          stroke="#0c0e13"
          strokeWidth={1}
          strokeLinejoin="round"
        />
      ))}
      <circle
        cx={9}
        cy={9}
        r={8}
        fill="none"
        stroke="rgba(255,255,255,0.22)"
        strokeWidth={1}
      />
    </svg>
  );
};
