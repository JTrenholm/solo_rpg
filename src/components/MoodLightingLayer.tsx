import React from 'react';
import type { ActiveMoodInfo } from '../engine/worldAtmosphere';

interface Props {
  mood: ActiveMoodInfo;
}

export const MoodLightingLayer: React.FC<Props> = ({ mood }) => {
  if (mood.key === 'off') return null;

  return (
    <div
      data-testid="mood-lighting-layer"
      data-mood={mood.key}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-10 overflow-hidden transition-opacity duration-700"
    >
      {mood.key === 'firelight' && (
        <>
          {/* Warm flickering campfire / hearth light rising from the bottom */}
          <div
            className="absolute inset-0 mood-animate-firelight"
            style={{
              background:
                'radial-gradient(ellipse 85% 48% at 50% 106%, rgba(245, 130, 32, 0.24) 0%, rgba(217, 119, 6, 0.10) 42%, transparent 74%)',
            }}
          />
          {/* Nighttime perimeter shadows when near a fire in the dark */}
          <div
            className="absolute inset-0"
            style={{
              background: mood.isNight
                ? 'radial-gradient(ellipse 75% 75% at 50% 52%, transparent 44%, rgba(2, 4, 10, 0.56) 100%)'
                : 'radial-gradient(ellipse 80% 80% at 50% 52%, transparent 56%, rgba(12, 7, 2, 0.26) 100%)',
            }}
          />
        </>
      )}

      {mood.key === 'neon' && (
        <>
          {/* Dual cyan + magenta neon city sign reflections */}
          <div
            className="absolute inset-0 mood-animate-neon"
            style={{
              background:
                'radial-gradient(circle 48% at 6% 12%, rgba(6, 182, 212, 0.22) 0%, transparent 66%), radial-gradient(circle 46% at 94% 88%, rgba(217, 70, 239, 0.22) 0%, transparent 68%)',
            }}
          />
          {/* Subtle top/bottom neon rim sheen */}
          <div
            className="absolute inset-0"
            style={{
              boxShadow:
                'inset 0 1px 24px rgba(6, 182, 212, 0.16), inset 0 -1px 28px rgba(217, 70, 239, 0.16)',
            }}
          />
        </>
      )}

      {mood.key === 'stealth' && (
        <>
          {/* Enveloping deep shadow vignette with faint moonlight rim */}
          <div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(ellipse 68% 68% at 50% 48%, transparent 32%, rgba(2, 5, 14, 0.68) 100%)',
            }}
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(ellipse 60% 24% at 50% -4%, rgba(148, 163, 184, 0.11) 0%, transparent 72%)',
            }}
          />
        </>
      )}

      {mood.key === 'tense' && (
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 76% 74% at 50% 50%, transparent 48%, rgba(180, 62, 16, 0.28) 100%)',
            boxShadow: 'inset 0 0 42px rgba(217, 119, 6, 0.14)',
          }}
        />
      )}

      {mood.key === 'combat' && (
        <div
          className="absolute inset-0 mood-animate-combat"
          style={{
            background:
              'radial-gradient(ellipse 76% 74% at 50% 50%, transparent 50%, rgba(220, 38, 38, 0.34) 100%)',
            boxShadow: 'inset 0 0 54px rgba(239, 68, 68, 0.22)',
          }}
        />
      )}

      {mood.key === 'starlight' && (
        <div
          className="absolute inset-0 mood-animate-neon"
          style={{
            background:
              'radial-gradient(circle 48% at 88% 10%, rgba(56, 189, 248, 0.18) 0%, transparent 65%), radial-gradient(circle 45% at 14% 90%, rgba(139, 92, 246, 0.18) 0%, transparent 68%)',
          }}
        />
      )}

      {mood.key === 'calm' && (
        <div
          className="absolute inset-0 transition-all duration-700"
          style={{
            background:
              mood.timeOfDay === 'night'
                ? 'radial-gradient(ellipse 74% 72% at 50% 48%, rgba(56, 189, 248, 0.04) 0%, transparent 52%, rgba(2, 6, 18, 0.52) 100%)'
                : mood.timeOfDay === 'dusk'
                  ? 'radial-gradient(ellipse 90% 48% at 50% -6%, rgba(245, 158, 11, 0.14) 0%, rgba(168, 85, 247, 0.06) 44%, transparent 78%)'
                  : mood.timeOfDay === 'dawn'
                    ? 'radial-gradient(ellipse 88% 45% at 50% -8%, rgba(251, 191, 36, 0.10) 0%, rgba(56, 189, 248, 0.05) 48%, transparent 76%)'
                    : 'radial-gradient(ellipse 85% 42% at 50% -8%, rgba(255, 248, 232, 0.07) 0%, transparent 70%)',
          }}
        />
      )}
    </div>
  );
};
