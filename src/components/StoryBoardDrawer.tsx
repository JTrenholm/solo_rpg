import React, { useEffect } from 'react';
import { Check, ClipboardList, Flame, MapPin, RefreshCw, Users, X } from 'lucide-react';
import {
  clampNpcAttitude,
  getNpcAttitudeLabel,
  getNpcMonogram,
  isNpcAlive,
} from '../engine/rpgEngine';
import type { Campaign, LooseEndEntry, NpcRecord } from '../engine/types';

interface Props {
  open: boolean;
  campaign: Campaign;
  isBusy?: boolean;
  onClose: () => void;
  onDismissLooseEnd?: (id: string) => void;
  onOpenMap?: () => void;
  onCanonSync?: () => void;
}

const ATTITUDE_LEVELS = [-2, -1, 0, 1, 2] as const;

function getAttitudeTone(att: number): {
  pipActive: string;
  badgeText: string;
  monogramBorder: string;
} {
  if (att <= -2) {
    return {
      pipActive: 'bg-[#ef4444]',
      badgeText: 'text-[#f87171]',
      monogramBorder: 'border-[#ef4444] text-[#fca5a5]',
    };
  }
  if (att === -1) {
    return {
      pipActive: 'bg-[#f87171]',
      badgeText: 'text-[#fca5a5]',
      monogramBorder: 'border-[#f87171]/80 text-[#fecaca]',
    };
  }
  if (att === 1) {
    return {
      pipActive: 'bg-[#22c55e]',
      badgeText: 'text-[#86efac]',
      monogramBorder: 'border-[#22c55e]/85 text-[#bbf7d0]',
    };
  }
  if (att >= 2) {
    return {
      pipActive: 'bg-[#eab308]',
      badgeText: 'text-[#fde047]',
      monogramBorder: 'border-[#eab308] text-[#fef08a]',
    };
  }
  return {
    pipActive: 'bg-[#94a3b8]',
    badgeText: 'text-[var(--muted)]',
    monogramBorder: 'border-[#94a3b8]/70 text-[var(--text)]',
  };
}

function isPipFilled(att: number, level: number): boolean {
  if (att < 0) return level < 0 && level >= att;
  if (att > 0) return level > 0 && level <= att;
  return level === 0;
}

export const StoryBoardDrawer: React.FC<Props> = ({
  open,
  campaign,
  isBusy = false,
  onClose,
  onDismissLooseEnd,
  onOpenMap,
  onCanonSync,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const locById = new Map(campaign.locations.map((l) => [l.id, l]));
  const npcs: NpcRecord[] = campaign.npcs || [];
  const looseEnds: LooseEndEntry[] = campaign.looseEnds || [];
  const activeLooseCount = looseEnds.filter((le) => le.status !== 'PAID_OFF').length;
  const hotLooseCount = looseEnds.filter((le) => le.status === 'HOT').length;

  const sortedNpcs = [...npcs].sort((a, b) => {
    const aAlive = isNpcAlive(a) ? 1 : 0;
    const bAlive = isNpcAlive(b) ? 1 : 0;
    if (aAlive !== bAlive) return bAlive - aAlive;
    const aShifted = a.lastShiftedTurn === campaign.turnCount && campaign.turnCount > 0 ? 1 : 0;
    const bShifted = b.lastShiftedTurn === campaign.turnCount && campaign.turnCount > 0 ? 1 : 0;
    if (aShifted !== bShifted) return bShifted - aShifted;
    const aHere = a.locationId === campaign.character.locationId ? 1 : 0;
    const bHere = b.locationId === campaign.character.locationId ? 1 : 0;
    return bHere - aHere;
  });

  const sortedLooseEnds = [...looseEnds].sort((a, b) => {
    const rank = { HOT: 0, NEW: 1, PAID_OFF: 2 } as const;
    return rank[a.status] - rank[b.status];
  });

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-black/55 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Story Board"
    >
      <div
        id="board-drawer"
        data-testid="board-drawer"
        onClick={(e) => e.stopPropagation()}
        className="board-drawer-enter w-full max-w-3xl max-h-[70vh] flex flex-col rounded-t-2xl bg-[var(--surface)]/98 border-t border-x border-[var(--border)] shadow-2xl overflow-hidden safe-bottom"
      >
        {/* Drag Handle & Header */}
        <div className="shrink-0 px-4 pt-2.5 pb-2.5 border-b border-[var(--border)] bg-[var(--surface-alt)]/75">
          <div className="w-9 h-1 rounded-full bg-[var(--border)] mx-auto mb-2" aria-hidden="true" />
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <ClipboardList className="w-4 h-4 text-[var(--accent)] shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <h2 className="font-display text-sm font-semibold text-[var(--text)] m-0 leading-tight">
                  Story Board
                </h2>
                <p className="m-0 text-[11px] text-[var(--muted)] truncate">
                  {npcs.length} {npcs.length === 1 ? 'contact' : 'contacts'} · {activeLooseCount} active{' '}
                  {activeLooseCount === 1 ? 'loose end' : 'loose ends'}
                  {hotLooseCount > 0 ? ` (${hotLooseCount} hot)` : ''}
                </p>
              </div>
            </div>
            <button
              type="button"
              data-testid="close-board-drawer"
              onClick={onClose}
              aria-label="Close Story Board"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface-elev)] cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Drawer Body */}
        <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3.5 space-y-4">
          {/* Section 1: Cast & Motives (Horizontal Swipe Cards) */}
          <section aria-label="Cast and Motives" className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                <Users className="w-3.5 h-3.5 text-[var(--accent-2)]" aria-hidden="true" />
                <span>Cast &amp; Motives</span>
              </div>
              {sortedNpcs.length > 2 && (
                <span className="text-[10px] text-[var(--muted)]">Swipe horizontally</span>
              )}
            </div>

            {sortedNpcs.length === 0 ? (
              <div className="rounded-xl bg-[var(--bg)]/60 border border-[var(--border)] px-3 py-3 text-xs text-[var(--muted)]">
                No named NPCs logged yet. Contacts you meet will appear here with their motives and attitude.
              </div>
            ) : (
              <div
                data-testid="board-npc-strip"
                className="flex items-stretch gap-2.5 overflow-x-auto pb-1 no-scrollbar snap-x snap-mandatory"
              >
                {sortedNpcs.map((npc) => {
                  const alive = isNpcAlive(npc);
                  const att = clampNpcAttitude(npc.attitude, 0);
                  const attLabel = getNpcAttitudeLabel(att);
                  const tone = getAttitudeTone(att);
                  const locObj = npc.locationId ? locById.get(npc.locationId) : null;
                  const locLabel = locObj?.name || npc.location || 'Off-map';
                  const shiftedNow =
                    npc.lastShiftedTurn === campaign.turnCount && campaign.turnCount > 0;
                  const wantsText = npc.wants?.trim() || npc.notes?.trim() || 'Unknown agenda.';
                  const knowsText =
                    npc.knowsAboutPC?.trim() || (npc.debt?.trim() ? npc.debt.trim() : '');

                  return (
                    <article
                      key={npc.id}
                      data-testid={`board-npc-card-${npc.id}`}
                      className={`snap-start shrink-0 w-[258px] sm:w-[272px] rounded-xl bg-[var(--bg)] border px-3 py-2.5 flex flex-col gap-1.5 ${
                        shiftedNow
                          ? 'border-[var(--accent)]/80'
                          : alive
                            ? 'border-[var(--border)]'
                            : 'border-[var(--border)]/60 opacity-65'
                      }`}
                    >
                      {/* Top Row: Monogram + Name + Status */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`w-6 h-6 rounded-full bg-[var(--surface-elev)] border flex items-center justify-center font-mono-tab text-[10px] font-bold shrink-0 ${tone.monogramBorder}`}
                          >
                            {getNpcMonogram(npc.name)}
                          </span>
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-[var(--text)] truncate">
                              {npc.name}
                            </div>
                            <div className="text-[10px] text-[var(--muted)] truncate">
                              {npc.role}
                              {npc.faction ? ` · ${npc.faction}` : ''}
                            </div>
                          </div>
                        </div>
                        <span
                          className={`font-mono-tab text-[9px] font-bold uppercase px-1.5 py-0.5 rounded border shrink-0 ${
                            alive
                              ? 'bg-[var(--success)]/12 border-[var(--success)]/40 text-[#86efac]'
                              : 'bg-[var(--danger)]/12 border-[var(--danger)]/40 text-[#fca5a5]'
                          }`}
                        >
                          {alive ? 'ALIVE' : 'DEAD'}
                        </span>
                      </div>

                      {/* Attitude 5-Pip Meter + Location */}
                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        <div
                          className="flex items-center gap-1.5"
                          aria-label={`Attitude ${attLabel} (${att})`}
                          data-testid={`npc-attitude-meter-${npc.id}`}
                        >
                          <div className="flex items-center gap-0.5" aria-hidden="true">
                            {ATTITUDE_LEVELS.map((lvl) => {
                              const active = isPipFilled(att, lvl);
                              return (
                                <span
                                  key={lvl}
                                  className={`w-2.5 h-1.5 rounded-[2px] transition-colors ${
                                    active ? tone.pipActive : 'bg-[var(--surface-elev)]'
                                  }`}
                                />
                              );
                            })}
                          </div>
                          <span className={`text-[10px] font-semibold ${tone.badgeText}`}>
                            {attLabel}
                          </span>
                        </div>
                        {onOpenMap && locObj ? (
                          <button
                            type="button"
                            onClick={onOpenMap}
                            title={`View ${locObj.name} on Map`}
                            className="inline-flex items-center gap-0.5 text-[10px] text-[var(--accent-2)] hover:underline truncate max-w-[118px] cursor-pointer"
                          >
                            <MapPin className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
                            <span className="truncate">{locLabel}</span>
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-0.5 text-[10px] text-[var(--muted)] truncate max-w-[118px]">
                            <MapPin className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
                            <span className="truncate">{locLabel}</span>
                          </span>
                        )}
                      </div>

                      {/* Wants & Knows */}
                      <div className="text-[11px] leading-snug space-y-1 pt-1 border-t border-[var(--border)]/70">
                        <div className="text-[var(--text)]/90 line-clamp-2">
                          <span className="font-semibold text-[var(--muted)]">Wants: </span>
                          {wantsText}
                        </div>
                        {knowsText && (
                          <div className="text-[var(--muted)] line-clamp-2">
                            <span className="font-semibold text-[var(--text)]/75">Knows: </span>
                            {knowsText}
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* Section 2: Loose Ends Ledger (Evidence Strips) */}
          <section aria-label="Loose Ends Ledger" className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                <Flame className="w-3.5 h-3.5 text-[#f59e0b]" aria-hidden="true" />
                <span>Loose Ends Ledger</span>
              </div>
              <span className="font-mono-tab text-[10px] text-[var(--muted)]">
                {looseEnds.length}/6 tracked
              </span>
            </div>

            {sortedLooseEnds.length === 0 ? (
              <div
                data-testid="board-loose-ends-empty"
                className="rounded-xl bg-[var(--bg)]/60 border border-[var(--border)] px-3 py-3 text-xs text-[var(--muted)]"
              >
                No open loose ends. Unpaid debts, witnesses, left-behind clues, and shady bargains will accumulate here.
              </div>
            ) : (
              <div data-testid="board-loose-ends-list" className="space-y-2">
                {sortedLooseEnds.map((le) => {
                  const locObj = le.locationId ? locById.get(le.locationId) : null;
                  const isHot = le.status === 'HOT';
                  const isPaid = le.status === 'PAID_OFF';
                  const borderAccent = isHot
                    ? 'border-l-[#ef4444]'
                    : isPaid
                      ? 'border-l-[var(--muted)]/50'
                      : 'border-l-[#f59e0b]';
                  const statusTone = isHot
                    ? 'text-[#f87171]'
                    : isPaid
                      ? 'text-[var(--muted)]'
                      : 'text-[#fbbf24]';

                  return (
                    <div
                      key={le.id}
                      data-testid={`loose-end-strip-${le.id}`}
                      className={`rounded-r-xl rounded-l-sm bg-[var(--bg)] border border-[var(--border)] border-l-[3px] ${borderAccent} px-3 py-2 flex items-start justify-between gap-2.5 ${
                        isPaid ? 'opacity-65' : ''
                      }`}
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center flex-wrap gap-x-2 gap-y-0.5">
                          <span
                            className={`font-mono-tab text-[10px] font-bold uppercase tracking-wider inline-flex items-center gap-0.5 ${statusTone}`}
                          >
                            {isPaid && <Check className="w-3 h-3" aria-hidden="true" />}
                            {isPaid ? 'PAID OFF' : le.status}
                          </span>
                          <span
                            className={`text-xs font-semibold ${
                              isPaid ? 'line-through text-[var(--muted)]' : 'text-[var(--text)]'
                            }`}
                          >
                            {le.title}
                          </span>
                          {locObj && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] text-[var(--accent-2)]">
                              <MapPin className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
                              <span>{locObj.name}</span>
                            </span>
                          )}
                        </div>
                        {le.detail && (
                          <p
                            className={`m-0 text-[11px] leading-snug ${
                              isPaid ? 'line-through text-[var(--muted)]/80' : 'text-[var(--muted)]'
                            }`}
                          >
                            {le.detail}
                          </p>
                        )}
                      </div>
                      {onDismissLooseEnd && (
                        <button
                          type="button"
                          data-testid={`dismiss-loose-end-${le.id}`}
                          onClick={() => onDismissLooseEnd(le.id)}
                          aria-label={`Dismiss ${le.title}`}
                          title="Dismiss loose end"
                          className="w-6 h-6 rounded-md flex items-center justify-center text-[var(--muted)] hover:text-[var(--danger)] hover:bg-[var(--surface-elev)] cursor-pointer shrink-0"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Drawer Footer: One-Tap Canon Sync (/canon_check) */}
        {onCanonSync && (
          <div className="shrink-0 px-4 py-2.5 border-t border-[var(--border)] bg-[var(--surface-alt)]/80 flex items-center justify-between gap-2">
            <span className="text-[11px] text-[var(--muted)] truncate">
              Continuity or clock drifted? Audit &amp; realign with canon.
            </span>
            <button
              type="button"
              id="btn-canon-sync"
              data-testid="btn-canon-sync"
              disabled={isBusy || campaign.status === 'DEAD'}
              onClick={() => {
                onClose();
                onCanonSync();
              }}
              className="min-h-[34px] px-3 rounded-lg bg-[var(--surface)] border border-[var(--accent)]/55 text-xs font-semibold text-[var(--accent)] hover:bg-[var(--accent)]/14 disabled:opacity-40 inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Canon Sync</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
