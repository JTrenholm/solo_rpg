import React, { useEffect, useRef } from 'react';

export interface VirtualDiceSpec {
  sides: number;
  finalValue: string;
  sublabel?: string;
  accentTone?: 'primary' | 'secondary' | 'success' | 'danger' | 'warn';
}

export interface VirtualDiceRollRequest {
  id: number;
  dice: VirtualDiceSpec[];
  durationMs?: number;
}

interface Props {
  rollRequest: VirtualDiceRollRequest | null;
  height?: number;
  idleLabel?: string;
  onSettled?: (requestId: number) => void;
  onBounce?: () => void;
  testId?: string;
}

interface SimDie {
  spec: VirtualDiceSpec;
  x: number;
  y: number;
  vx: number;
  vy: number;
  z: number;
  vz: number;
  angle: number;
  omega: number;
  radius: number;
  displayValue: string;
  lastFlipMs: number;
  targetX: number;
  targetY: number;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
}

function readCssVar(name: string, fallback: string): string {
  if (typeof window === 'undefined') return fallback;
  const val = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return val || fallback;
}

function randomFaceLabel(spec: VirtualDiceSpec): string {
  if (spec.sublabel === 'tens') {
    return String(Math.floor(Math.random() * 10) * 10).padStart(2, '0');
  }
  if (spec.sublabel === 'ones') {
    return String(Math.floor(Math.random() * 10));
  }
  return String(Math.floor(Math.random() * Math.max(2, spec.sides)) + 1);
}

function drawPolygonPath(
  ctx: CanvasRenderingContext2D,
  sides: number,
  radius: number,
  offsetAngle = -Math.PI / 2
) {
  ctx.beginPath();
  for (let i = 0; i < sides; i++) {
    const a = offsetAngle + (i / sides) * Math.PI * 2;
    const px = Math.cos(a) * radius;
    const py = Math.sin(a) * radius;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function drawRoundedSquare(ctx: CanvasRenderingContext2D, r: number, corner: number) {
  const s = r * 1.56;
  const h = s / 2;
  const c = Math.min(corner, h * 0.45);
  ctx.beginPath();
  ctx.moveTo(-h + c, -h);
  ctx.lineTo(h - c, -h);
  ctx.quadraticCurveTo(h, -h, h, -h + c);
  ctx.lineTo(h, h - c);
  ctx.quadraticCurveTo(h, h, h - c, h);
  ctx.lineTo(-h + c, h);
  ctx.quadraticCurveTo(-h, h, -h, h - c);
  ctx.lineTo(-h, -h + c);
  ctx.quadraticCurveTo(-h, -h, -h + c, -h);
  ctx.closePath();
}

function drawDieShape(
  ctx: CanvasRenderingContext2D,
  die: SimDie,
  colors: {
    surface: string;
    surfaceElev: string;
    text: string;
    muted: string;
    accent: string;
    accent2: string;
    success: string;
    danger: string;
    border: string;
  },
  settled: boolean
) {
  const lift = 1 + die.z * 0.012;
  const r = die.radius * lift;

  const strokeColor =
    die.spec.accentTone === 'success'
      ? colors.success
      : die.spec.accentTone === 'danger'
        ? colors.danger
        : die.spec.accentTone === 'secondary'
          ? colors.accent2
          : colors.accent;

  // Dynamic drop shadow underneath die
  ctx.save();
  ctx.translate(die.x + 3 + die.z * 0.42, die.y + 5 + die.z * 0.52);
  ctx.rotate(die.angle);
  ctx.fillStyle = `rgba(0, 0, 0, ${Math.max(0.16, 0.44 - die.z * 0.01)})`;
  if (die.spec.sides === 6) {
    drawRoundedSquare(ctx, r * 0.96, 6);
  } else if (die.spec.sides === 4) {
    drawPolygonPath(ctx, 3, r * 1.08);
  } else if (die.spec.sides === 8) {
    drawPolygonPath(ctx, 4, r * 1.06, -Math.PI / 2);
  } else if (die.spec.sides === 10 || die.spec.sides === 100) {
    drawPolygonPath(ctx, 5, r * 1.02);
  } else if (die.spec.sides === 12) {
    drawPolygonPath(ctx, 5, r * 1.04);
  } else {
    drawPolygonPath(ctx, 6, r * 1.04);
  }
  ctx.fill();
  ctx.restore();

  // Main faceted body
  ctx.save();
  ctx.translate(die.x, die.y - die.z * 0.65);
  ctx.rotate(die.angle);

  const grad = ctx.createLinearGradient(-r, -r, r, r);
  grad.addColorStop(0, colors.surfaceElev);
  grad.addColorStop(1, colors.surface);

  const polySides =
    die.spec.sides === 4
      ? 3
      : die.spec.sides === 8
        ? 4
        : die.spec.sides === 10 || die.spec.sides === 12 || die.spec.sides === 100
          ? 5
          : 6;

  if (die.spec.sides === 6) {
    drawRoundedSquare(ctx, r, 6);
  } else {
    drawPolygonPath(ctx, polySides, r * 1.04);
  }

  ctx.fillStyle = grad;
  ctx.fill();
  ctx.lineWidth = settled ? 2.1 : 1.7;
  ctx.strokeStyle = strokeColor;
  ctx.stroke();

  // Inner polyhedral facet lines for 3D tabletop depth
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 1;
  if (die.spec.sides === 6) {
    drawRoundedSquare(ctx, r * 0.76, 4);
    ctx.stroke();
  } else {
    drawPolygonPath(ctx, polySides, r * 0.68, -Math.PI / 2 + Math.PI / polySides);
    ctx.stroke();
  }
  ctx.restore();

  // Settle glow halo
  if (settled) {
    ctx.save();
    ctx.globalAlpha = 0.22;
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 4;
    if (die.spec.sides === 6) {
      drawRoundedSquare(ctx, r * 1.05, 7);
    } else {
      drawPolygonPath(ctx, polySides, r * 1.1);
    }
    ctx.stroke();
    ctx.restore();
  }

  // Face value text (counter-rotated slightly as it settles so it's effortless to read)
  ctx.rotate(-die.angle * (settled ? 1 : 0.35));
  ctx.fillStyle = colors.text;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const fontSize = die.displayValue.length >= 3 ? Math.round(r * 0.62) : Math.round(r * 0.78);
  ctx.font = `700 ${fontSize}px "JetBrains Mono", ui-monospace, monospace`;
  ctx.fillText(die.displayValue, 0, die.spec.sublabel ? -2 : 1);

  if (die.spec.sublabel) {
    ctx.fillStyle = colors.muted;
    ctx.font = `600 ${Math.max(8, Math.round(r * 0.31))}px "Plus Jakarta Sans", system-ui, sans-serif`;
    ctx.fillText(die.spec.sublabel, 0, Math.round(r * 0.5));
  }

  ctx.restore();
}

export const VirtualDiceCanvas: React.FC<Props> = ({
  rollRequest,
  height = 104,
  idleLabel = 'Tap any die to roll',
  onSettled,
  onBounce,
  testId = 'virtual-dice-canvas',
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const onSettledRef = useRef(onSettled);
  const onBounceRef = useRef(onBounce);
  onSettledRef.current = onSettled;
  onBounceRef.current = onBounce;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let width = Math.max(220, canvas.clientWidth || 320);
    const syncCanvasSize = () => {
      const nextW = Math.max(220, canvas.clientWidth || 320);
      width = nextW;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    syncCanvasSize();

    const colors = {
      bg: readCssVar('--bg', '#0c0e13'),
      surface: readCssVar('--surface', '#141821'),
      surfaceElev: readCssVar('--surface-elev', '#222938'),
      text: readCssVar('--text', '#e8ecf2'),
      muted: readCssVar('--muted', '#8b95a7'),
      accent: readCssVar('--accent', '#d97706'),
      accent2: readCssVar('--accent-2', '#38bdf8'),
      success: readCssVar('--success', '#22c55e'),
      danger: readCssVar('--danger', '#ef4444'),
      border: readCssVar('--border', '#2a3242'),
    };

    const drawTrayBackdrop = () => {
      ctx.clearRect(0, 0, width, height);
      // Recessed felt gradient
      const bgGrad = ctx.createRadialGradient(
        width * 0.5,
        height * 0.45,
        12,
        width * 0.5,
        height * 0.5,
        width * 0.65
      );
      bgGrad.addColorStop(0, colors.surface);
      bgGrad.addColorStop(1, colors.bg);
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      // Subtle inner stitched tray rim
      ctx.strokeStyle = colors.border;
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.strokeRect(6, 6, width - 12, height - 12);
      ctx.setLineDash([]);
    };

    const drawIdle = () => {
      drawTrayBackdrop();
      ctx.fillStyle = colors.muted;
      ctx.font = '500 12px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(idleLabel, width * 0.5, height * 0.5);
    };

    if (!rollRequest || rollRequest.dice.length === 0) {
      drawIdle();
      const ro =
        typeof ResizeObserver !== 'undefined'
          ? new ResizeObserver(() => {
              syncCanvasSize();
              drawIdle();
            })
          : null;
      ro?.observe(canvas);
      return () => {
        ro?.disconnect();
      };
    }

    const visibleDice = rollRequest.dice.slice(0, 6);
    const count = visibleDice.length;
    const baseRadius = count <= 2 ? 24 : count <= 4 ? 20 : 17;
    const spacing = Math.min(baseRadius * 2.75, (width - 44) / Math.max(1, count));
    const startX = width * 0.5 - ((count - 1) * spacing) / 2;

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const dice: SimDie[] = visibleDice.map((spec, idx) => {
      const targetX = startX + idx * spacing;
      const targetY = height * 0.5 + (count > 3 ? (idx % 2 === 0 ? -4 : 4) : 0);
      return {
        spec,
        x: reducedMotion ? targetX : Math.max(baseRadius + 10, 24 + idx * 24),
        y: reducedMotion ? targetY : height * 0.5 + (Math.random() - 0.5) * (height * 0.36),
        vx: 310 + Math.random() * 190 + idx * 32,
        vy: (Math.random() - 0.5) * 260,
        z: reducedMotion ? 0 : 18 + Math.random() * 12,
        vz: 110 + Math.random() * 65,
        angle: reducedMotion ? 0 : Math.random() * Math.PI * 2,
        omega: (Math.random() > 0.5 ? 1 : -1) * (13 + Math.random() * 7),
        radius: baseRadius,
        displayValue: reducedMotion ? spec.finalValue : randomFaceLabel(spec),
        lastFlipMs: 0,
        targetX,
        targetY,
      };
    });

    if (reducedMotion) {
      drawTrayBackdrop();
      dice.forEach((d) => drawDieShape(ctx, d, colors, true));
      const tid = window.setTimeout(() => onSettledRef.current?.(rollRequest.id), 120);
      return () => window.clearTimeout(tid);
    }

    const durationMs = rollRequest.durationMs ?? 780;
    const sparks: Spark[] = [];
    let rafId = 0;
    let startTime = 0;
    let lastTime = 0;
    let finished = false;
    let bounceNotified = 0;

    const emitSparks = (sx: number, sy: number) => {
      for (let i = 0; i < 4; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = 30 + Math.random() * 70;
        sparks.push({
          x: sx,
          y: sy,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          life: 0,
          maxLife: 0.22 + Math.random() * 0.14,
          color: colors.accent,
        });
      }
    };

    const step = (now: number) => {
      if (!startTime) {
        startTime = now;
        lastTime = now;
      }
      const dt = Math.min(0.033, Math.max(0.004, (now - lastTime) / 1000));
      lastTime = now;
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / durationMs);
      const settlePhase = progress >= 0.72;

      const pad = 10;

      for (const d of dice) {
        if (!settlePhase) {
          // Physics integration with tray friction + gravity bounce
          d.x += d.vx * dt;
          d.y += d.vy * dt;
          const friction = Math.pow(0.18, dt);
          d.vx *= friction;
          d.vy *= friction;

          // Z-axis hop bounce
          d.vz -= 640 * dt;
          d.z += d.vz * dt;
          if (d.z < 0) {
            d.z = 0;
            if (Math.abs(d.vz) > 45) {
              d.vz = -d.vz * 0.52;
              emitSparks(d.x, d.y + d.radius * 0.6);
              if (bounceNotified < 2) {
                bounceNotified++;
                onBounceRef.current?.();
              }
            } else {
              d.vz = 0;
            }
          }

          // Wall collisions
          const minX = pad + d.radius;
          const maxX = width - pad - d.radius;
          const minY = pad + d.radius;
          const maxY = height - pad - d.radius;

          if (d.x < minX) {
            d.x = minX;
            d.vx = Math.abs(d.vx) * 0.76;
            d.omega += (Math.random() - 0.5) * 6;
            emitSparks(minX - d.radius * 0.6, d.y);
          } else if (d.x > maxX) {
            d.x = maxX;
            d.vx = -Math.abs(d.vx) * 0.76;
            d.omega += (Math.random() - 0.5) * 6;
            emitSparks(maxX + d.radius * 0.6, d.y);
          }

          if (d.y < minY) {
            d.y = minY;
            d.vy = Math.abs(d.vy) * 0.76;
            emitSparks(d.x, minY - d.radius * 0.6);
          } else if (d.y > maxY) {
            d.y = maxY;
            d.vy = -Math.abs(d.vy) * 0.76;
            emitSparks(d.x, maxY + d.radius * 0.6);
          }

          d.angle += d.omega * dt;
          d.omega *= Math.pow(0.25, dt);

          // Flip visible die face faster while moving fast
          const speed = Math.hypot(d.vx, d.vy);
          const flipInterval = speed > 180 ? 52 : speed > 80 ? 85 : 130;
          if (elapsed - d.lastFlipMs > flipInterval) {
            d.displayValue = randomFaceLabel(d.spec);
            d.lastFlipMs = elapsed;
          }
        } else {
          // Smooth magnetic settle to clean readable presentation layout
          const t = (progress - 0.72) / 0.28;
          const ease = 1 - Math.pow(1 - t, 3);
          d.x += (d.targetX - d.x) * Math.min(1, ease * 0.42 + 0.18);
          d.y += (d.targetY - d.y) * Math.min(1, ease * 0.42 + 0.18);
          d.z *= 0.72;
          d.angle *= 0.72;
          d.displayValue = d.spec.finalValue;
        }
      }

      // Die-to-die elastic separation during active tumble
      if (!settlePhase) {
        for (let i = 0; i < dice.length; i++) {
          for (let j = i + 1; j < dice.length; j++) {
            const a = dice[i];
            const b = dice[j];
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const dist = Math.hypot(dx, dy) || 0.01;
            const minDist = (a.radius + b.radius) * 1.05;
            if (dist < minDist) {
              const nx = dx / dist;
              const ny = dy / dist;
              const overlap = (minDist - dist) * 0.5;
              a.x -= nx * overlap;
              a.y -= ny * overlap;
              b.x += nx * overlap;
              b.y += ny * overlap;
              const dvx = b.vx - a.vx;
              const dvy = b.vy - a.vy;
              const impact = dvx * nx + dvy * ny;
              if (impact < 0) {
                const impulse = -impact * 0.85;
                a.vx -= impulse * nx;
                a.vy -= impulse * ny;
                b.vx += impulse * nx;
                b.vy += impulse * ny;
                emitSparks((a.x + b.x) * 0.5, (a.y + b.y) * 0.5);
              }
            }
          }
        }
      }

      // Draw frame
      drawTrayBackdrop();

      // Update & draw bounce sparks
      for (let i = sparks.length - 1; i >= 0; i--) {
        const sp = sparks[i];
        sp.life += dt;
        if (sp.life >= sp.maxLife) {
          sparks.splice(i, 1);
          continue;
        }
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        const alpha = 1 - sp.life / sp.maxLife;
        ctx.fillStyle = sp.color;
        ctx.globalAlpha = alpha * 0.75;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, 1.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }

      const isDone = progress >= 1;
      if (isDone) {
        for (const d of dice) {
          d.x = d.targetX;
          d.y = d.targetY;
          d.z = 0;
          d.angle = 0;
          d.displayValue = d.spec.finalValue;
        }
      }

      for (const d of dice) {
        drawDieShape(ctx, d, colors, isDone);
      }

      if (!isDone) {
        rafId = window.requestAnimationFrame(step);
      } else if (!finished) {
        finished = true;
        onSettledRef.current?.(rollRequest.id);
      }
    };

    const recalcTargetsAndRedrawIfDone = () => {
      syncCanvasSize();
      const nextSpacing = Math.min(baseRadius * 2.75, (width - 44) / Math.max(1, count));
      const nextStartX = width * 0.5 - ((count - 1) * nextSpacing) / 2;
      dice.forEach((d, idx) => {
        d.targetX = nextStartX + idx * nextSpacing;
        if (finished) {
          d.x = d.targetX;
          d.y = d.targetY;
        }
      });
      if (finished) {
        drawTrayBackdrop();
        for (const d of dice) {
          drawDieShape(ctx, d, colors, true);
        }
      }
    };

    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            recalcTargetsAndRedrawIfDone();
          })
        : null;
    ro?.observe(canvas);

    rafId = window.requestAnimationFrame(step);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      ro?.disconnect();
    };
  }, [rollRequest, height, idleLabel]);

  return (
    <canvas
      ref={canvasRef}
      data-testid={testId}
      style={{ height: `${height}px` }}
      className="w-full block rounded-xl border border-[var(--border)] bg-[var(--bg)]"
      aria-label="Virtual physics dice tray"
    />
  );
};
