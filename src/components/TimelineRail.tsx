import React from 'react';
import { BookmarkPlus, History, RotateCcw } from 'lucide-react';
import { formatClockTimeOnly, MAX_BEAT_CHECKPOINTS } from '../engine/rpgEngine';
import type { Campaign } from '../engine/types';

interface Props {
  campaign: Campaign;
  isBusy?: boolean;
  onSaveCheckpoint?: (label?: string) => void;
  onRequestRewind?: (checkpointId: string) => void;
}

export const TimelineRail: React.FC<Props> = ({
  campaign,
  isBusy = false,
  onSaveCheckpoint,
  onRequestRewind,
}) => {
  const checkpoints = Array.isArray(campaign.checkpoints) ? campaign.checkpoints : [];
  const reversed = [...checkpoints].reverse();
  const curLoc = campaign.locations.find((l) => l.id === campaign.character.locationId);
  const curLocName = curLoc?.name || campaign.worldName || 'Unknown';
  const curDay = Math.max(1, Math.round(campaign.clock?.day || 1));
  const curTime = formatClockTimeOnly(campaign.clock?.minutes ?? 540);

  return (
    <section
      aria-label="Timeline and Checkpoints"
      data-testid="timeline-checkpoints-section"
      className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-4 space-y-3.5"
    >
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 min-w-0">
          <History className="w-4 h-4 text-[var(--accent)] shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-[var(--text)] m-0 leading-snug">
              Timeline &amp; Checkpoints
            </h3>
            <div className="font-mono-tab text-[11px] text-[var(--muted)]">
              {checkpoints.length}/{MAX_BEAT_CHECKPOINTS} saved beats · 1-tap rewind
            </div>
          </div>
        </div>
        {onSaveCheckpoint && (
          <button
            type="button"
            id="btn-save-checkpoint"
            data-testid="btn-save-checkpoint"
            disabled={isBusy}
            onClick={() => onSaveCheckpoint()}
            className="min-h-[34px] px-3 rounded-xl bg-[var(--accent)]/14 border border-[var(--accent)]/55 text-xs font-semibold text-[var(--accent)] hover:bg-[var(--accent)]/22 disabled:opacity-40 inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
          >
            <BookmarkPlus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>+ Save Checkpoint</span>
          </button>
        )}
      </div>

      {/* Vertical Storyline Rail */}
      <div className="relative pl-6 space-y-2.5" data-testid="storyline-rail">
        {/* Continuous Vertical Connecting Line */}
        <div
          aria-hidden="true"
          className="absolute left-[8px] top-6 bottom-6 w-[2px] rounded-full bg-gradient-to-b from-[var(--accent)]/70 via-[var(--border)] to-[var(--border)]/40"
        />

        {/* Current State Glowing Ring Node */}
        <div
          data-testid="storyline-current-node"
          className="relative rounded-xl bg-[var(--surface-alt)]/85 border border-[var(--accent)]/45 px-3 py-2.5 flex items-center justify-between gap-2"
        >
          <span
            aria-hidden="true"
            className="absolute -left-[22px] top-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-[var(--accent)] ring-4 ring-[var(--accent)]/25 border-2 border-[var(--surface)]"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-xs font-semibold text-[var(--accent)]">(Current State)</span>
              <span className="font-mono-tab text-[10px] text-[var(--muted)]">
                · Turn {campaign.turnCount || 0}
              </span>
            </div>
            <div className="font-mono-tab text-[11px] text-[var(--text)]/90 truncate mt-0.5">
              D{curDay} {curTime} · {curLocName}
            </div>
          </div>
          <span className="font-mono-tab text-[10px] uppercase tracking-wider font-semibold text-[var(--accent)] shrink-0">
            LIVE
          </span>
        </div>

        {/* Saved Past Beats (Newest First) */}
        {reversed.length === 0 ? (
          <div className="relative rounded-xl bg-[var(--bg)]/60 border border-[var(--border)] px-3 py-2.5 text-xs text-[var(--muted)]">
            <span
              aria-hidden="true"
              className="absolute -left-[20px] top-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-[var(--border)] border-2 border-[var(--surface)]"
            />
            Beats auto-save at opening, stage advances, filled clocks, and safe-hub departures.
          </div>
        ) : (
          reversed.map((cp) => (
            <div
              key={cp.id}
              data-testid={`checkpoint-row-${cp.id}`}
              className="relative rounded-xl bg-[var(--bg)] border border-[var(--border)] px-3 py-2.5 flex items-center justify-between gap-2.5 hover:border-[var(--border)]/90 transition-colors"
            >
              {/* Solid Dot for Past Beat */}
              <span
                aria-hidden="true"
                className="absolute -left-[20px] top-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-[var(--accent-2)] border-2 border-[var(--surface)]"
              />
              <div className="min-w-0 flex-1">
                <div className="font-mono-tab text-[11px] text-[var(--muted)] truncate">
                  D{cp.day} {cp.timeStr} · {cp.locationName}
                  <span className="opacity-70"> · T{cp.turnCount}</span>
                </div>
                <div className="text-xs font-semibold text-[var(--text)] leading-snug truncate mt-0.5">
                  {cp.label}
                </div>
              </div>
              {onRequestRewind && (
                <button
                  type="button"
                  data-testid={`btn-rewind-${cp.id}`}
                  disabled={isBusy}
                  onClick={() => onRequestRewind(cp.id)}
                  aria-label={`Rewind to ${cp.label}`}
                  className="min-h-[32px] px-2.5 rounded-lg bg-[var(--surface-alt)] border border-[var(--border)] hover:border-[var(--accent)] text-[11px] font-semibold text-[var(--text)] hover:text-[var(--accent)] disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer shrink-0 transition-colors"
                >
                  <RotateCcw className="w-3 h-3 shrink-0" aria-hidden="true" />
                  <span>Rewind</span>
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </section>
  );
};
