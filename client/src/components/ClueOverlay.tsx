import React from 'react';
import type { Clue } from '@shared/types';

// Marker-style loop around a clue: slightly wobbly, overshooting where the pen started, like a
// person circling something on a printout. Deterministic per clue so it doesn't jitter on re-render.
function loopPath(c: Clue, seed: number): string {
  const cx = c.x * 100;
  const cy = c.y * 100;
  const rx = c.r * 100 * 1.08;
  const ry = c.r * 100 * 0.92;
  const tilt = ((seed * 37) % 30) - 15;
  const start = (seed * 1.7) % (Math.PI * 2);
  const steps = 48;
  const sweep = Math.PI * 2 + 0.55;
  const pts: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = start + (sweep * i) / steps;
    const wobble = 1 + 0.045 * Math.sin(t * 3 + seed) + (0.06 * i) / steps;
    const x = Math.cos(t) * rx * wobble;
    const y = Math.sin(t) * ry * wobble;
    const a = (tilt * Math.PI) / 180;
    pts.push(
      `${(cx + x * Math.cos(a) - y * Math.sin(a)).toFixed(2)},${(cy + x * Math.sin(a) + y * Math.cos(a)).toFixed(2)}`,
    );
  }
  return `M${pts[0]} L${pts.slice(1).join(' ')}`;
}

export default function ClueOverlay({ clues }: { clues: Clue[] }) {
  if (!clues.length) return null;
  return (
    <svg
      className="clue-overlay"
      viewBox="0 0 100 100"
      preserveAspectRatio="xMidYMid meet"
      aria-hidden="true"
    >
      {clues.map((c, i) => (
        <g key={i}>
          <path
            d={loopPath(c, i + 1)}
            pathLength={1}
            className="clue-loop"
            style={{ animationDelay: `${0.25 + i * 0.35}s`, opacity: 0.55 + 0.45 * c.strength }}
          />
          {c.label && <ClueLabel clue={c} delay={0.7 + i * 0.35} />}
        </g>
      ))}
    </svg>
  );
}

const FONT = 3.6; // viewBox units — about 11px on a 300px card

// Label pill under the circle (or above it near the bottom edge), kept inside the image.
function ClueLabel({ clue, delay }: { clue: Clue; delay: number }) {
  const text = clue.label!;
  const w = Math.min(96, text.length * FONT * 0.56 + 4);
  const h = FONT + 2.6;
  const below = (clue.y + clue.r) * 100 + 2;
  const y = below + h <= 99 ? below : Math.max(1, (clue.y - clue.r) * 100 - 2 - h);
  const x = Math.min(99 - w, Math.max(1, clue.x * 100 - w / 2));
  return (
    <g className="clue-label" style={{ animationDelay: `${delay}s` }}>
      <rect x={x} y={y} width={w} height={h} rx={h / 2} />
      <text x={x + w / 2} y={y + h / 2} fontSize={FONT} textAnchor="middle" dominantBaseline="central">
        {text}
      </text>
    </g>
  );
}
