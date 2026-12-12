import React, { useEffect, useState } from 'react';
import { ChevronDown, Compass, Lock, Plus, Save, ShieldAlert, Trash2, Unlock } from 'lucide-react';
import { normalizeLocationSlug, placeNewLocationCoords } from '../engine/mapGraph';
import {
  clamp,
  CLOCK_KIND_COLORS,
  ensureCampaignFields,
  formatClock,
  formatMoney,
  getDaylightBand,
  normalizeDirectorBoard,
  normalizeProgressClock,
  uid,
} from '../engine/rpgEngine';
import type { Campaign, ProgressClockKind } from '../engine/types';
import { ClockPieSvg } from './ClockPieSvg';
import { TimelineRail } from './TimelineRail';

type EditSubtab = 'character' | 'timeline' | 'scene' | 'world' | 'npcs' | 'json';

interface BoundedNumberInputProps {
  value: number;
  min: number;
  max: number;
  fallback: number;
  onCommit: (next: number) => void;
  className?: string;
  'aria-label'?: string;
}

const BoundedNumberInput: React.FC<BoundedNumberInputProps> = ({
  value,
  min,
  max,
  fallback,
  onCommit,
  className,
  'aria-label': ariaLabel,
}) => {
  const [draft, setDraft] = useState(String(value));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setDraft(String(value));
    }
  }, [value, focused]);

  const commitDraft = () => {
    const trimmed = draft.trim();
    const parsed = parseInt(trimmed, 10);
    const next = Number.isFinite(parsed) ? clamp(parsed, min, max) : clamp(fallback, min, max);
    setDraft(String(next));
    if (next !== value) onCommit(next);
  };

  return (
    <input
      type="text"
      inputMode="numeric"
      aria-label={ariaLabel}
      className={className}
      value={draft}
      onFocus={() => setFocused(true)}
      onChange={(e) => {
        const raw = e.target.value;
        // Allow clearing and typing digits (or leading minus if min < 0) without snapping mid-edit
        if (!/^-?\d*$/.test(raw)) return;
        setDraft(raw);
        if (raw !== '' && raw !== '-') {
          const parsed = parseInt(raw, 10);
          if (Number.isFinite(parsed) && parsed >= min && parsed <= max) {
            onCommit(parsed);
          }
        }
      }}
      onBlur={() => {
        setFocused(false);
        commitDraft();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          commitDraft();
          e.currentTarget.blur();
        }
      }}
    />
  );
};

interface Props {
  campaign: Campaign | null;
  godMode: boolean;
  isBusy?: boolean;
  onToggleGodMode: (next: boolean) => void;
  onUpdateCampaign: (updater: (camp: Campaign) => void) => void;
  onReplaceCampaign: (next: Campaign) => void;
  onSaveCheckpoint?: (label?: string) => void;
  onRequestRewind?: (checkpointId: string) => void;
  onToast: (msg: string) => void;
}

export const EditView: React.FC<Props> = ({
  campaign,
  godMode,
  isBusy = false,
  onToggleGodMode,
  onUpdateCampaign,
  onReplaceCampaign,
  onSaveCheckpoint,
  onRequestRewind,
  onToast,
}) => {
  const [subtab, setSubtab] = useState<EditSubtab>('character');
  const [rawJson, setRawJson] = useState('');

  // Inline creation forms (zero window.prompt calls!)
  const [newLocName, setNewLocName] = useState('');
  const [newQuestTitle, setNewQuestTitle] = useState('');
  const [newQuestPay, setNewQuestPay] = useState('');
  const [newNpcName, setNewNpcName] = useState('');
  const [newNpcRole, setNewNpcRole] = useState('Contact');
  const [newCanonLock, setNewCanonLock] = useState('');
  const [newOffscreenThread, setNewOffscreenThread] = useState('');
  const [newClockName, setNewClockName] = useState('');
  const [newClockSegments, setNewClockSegments] = useState<4 | 6 | 8>(4);
  const [newClockKind, setNewClockKind] = useState<ProgressClockKind>('danger');
  const [newClockTrigger, setNewClockTrigger] = useState('');

  useEffect(() => {
    if (campaign && subtab === 'json') {
      setRawJson(JSON.stringify({ ...campaign, undoStack: [] }, null, 2));
    }
  }, [campaign, subtab]);

  if (!campaign) {
    return <div className="p-4 text-sm text-[var(--muted)]">No active campaign loaded.</div>;
  }

  const c = campaign.character;
  const h = campaign.hudConfig;
  const director = normalizeDirectorBoard(campaign.director);
  const daylightBand = getDaylightBand(campaign.clock?.minutes ?? 480);

  const tabs: Array<{ id: EditSubtab; label: string }> = [
    { id: 'character', label: 'Character & Skills' },
    { id: 'timeline', label: 'Timeline' },
    { id: 'scene', label: 'Scene & Ledger' },
    { id: 'world', label: 'Locations & HUD' },
    { id: 'npcs', label: 'Quests & NPCs' },
    { id: 'json', label: 'Raw JSON' },
  ];

  const handleApplyRawJson = () => {
    try {
      const parsed = JSON.parse(rawJson) as Campaign;
      parsed.slotId = campaign.slotId;
      parsed.undoStack = campaign.undoStack || [];
      onReplaceCampaign(ensureCampaignFields(parsed));
      onToast('Applied raw campaign JSON.');
    } catch (e) {
      onToast(`Invalid JSON: ${e instanceof Error ? e.message : 'parse error'}`);
    }
  };

  const HARM_NAMES = ['OK', 'Scuffed', 'Wounded', 'Critical', 'DOWN'];
  const curLoc = campaign.locations.find((l) => l.id === c.locationId);

  if (!godMode) {
    return (
      <div className="flex flex-col flex-1 min-h-0" data-testid="sheet-readonly-view">
        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4">
          {/* Character Identity & Core Stats (Read-Only) */}
          <div className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-display text-lg font-semibold text-[var(--text)] m-0">
                  {c.name}
                  {c.alias && (
                    <span className="text-sm font-normal text-[var(--muted)] ml-1.5">
                      "{c.alias}"
                    </span>
                  )}
                </h3>
                <div className="text-xs text-[var(--muted)] mt-0.5">
                  {c.tier} · {campaign.worldName}
                </div>
              </div>
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--muted)]">
                <Lock className="w-3 h-3" aria-hidden="true" />
                Locked
              </span>
            </div>

            {c.background && (
              <p className="m-0 text-xs text-[var(--text)]/90 leading-relaxed">{c.background}</p>
            )}
            {c.complication && (
              <div className="text-xs text-[var(--muted)]">
                <span className="font-semibold text-[var(--accent)]">Hook:</span> {c.complication}
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-[var(--border)]">
              <div className="rounded-xl bg-[var(--bg)] border border-[var(--border)] px-3 py-2">
                <div className="text-[10px] text-[var(--muted)]">{h.currency1Label}</div>
                <div className="font-mono-tab text-sm font-bold text-[var(--accent)]">
                  {formatMoney(c.currency1, h.currency1Symbol)}
                </div>
              </div>
              <div className="rounded-xl bg-[var(--bg)] border border-[var(--border)] px-3 py-2">
                <div className="text-[10px] text-[var(--muted)]">{h.currency2Label}</div>
                <div className="font-mono-tab text-sm font-bold text-[var(--success)]">
                  {formatMoney(c.currency2, h.currency2Symbol)}
                </div>
              </div>
              <div className="rounded-xl bg-[var(--bg)] border border-[var(--border)] px-3 py-2">
                <div className="text-[10px] text-[var(--muted)]">
                  {h.localThreatLabel} / {h.majorThreatLabel}
                </div>
                <div className="font-mono-tab text-sm font-bold text-[var(--danger)]">
                  {c.localThreat}/5 · {c.majorThreat}/5
                </div>
              </div>
              <div className="rounded-xl bg-[var(--bg)] border border-[var(--border)] px-3 py-2">
                <div className="text-[10px] text-[var(--muted)]">Condition</div>
                <div className="font-mono-tab text-sm font-bold text-[var(--text)]">
                  {HARM_NAMES[clamp(c.harmTier || 0, 0, 4)]}
                </div>
              </div>
            </div>
          </div>

          {/* Skills Read-Only Bars */}
          <div className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-4 space-y-2.5">
            <h3 className="text-sm font-semibold text-[var(--text)] m-0">Skills</h3>
            <div className="space-y-2">
              {c.skills.map((sk) => (
                <div key={sk.name} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[var(--text)]">{sk.name}</span>
                    <span className="font-mono-tab font-bold text-[var(--accent)]">{sk.value}%</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-[var(--bg)] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[var(--accent)]/85"
                      style={{ width: `${clamp(sk.value, 5, 95)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Active Injuries */}
          {c.injuries.length > 0 && (
            <div className="rounded-2xl bg-[var(--surface)] border border-[var(--danger)]/40 p-4 space-y-2">
              <h3 className="text-sm font-semibold text-[var(--danger)] m-0">Active Injuries</h3>
              {c.injuries.map((inj) => (
                <div key={inj.id} className="text-xs flex items-center justify-between">
                  <span className="text-[var(--text)]">{inj.name}</span>
                  <span className="font-mono-tab font-semibold text-[var(--danger)]">
                    {inj.penaltyPct}%
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* Scene & Ledger Summary */}
          <div className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-4 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[var(--text)] m-0">Campaign Snapshot</h3>
              <span className="font-mono-tab text-[var(--muted)]">{formatClock(campaign.clock)}</span>
            </div>
            <div className="text-[var(--muted)]">
              Daylight: <span className="text-[var(--text)] font-medium">{daylightBand}</span>
            </div>
            <div className="text-[var(--muted)]">
              Location: <span className="text-[var(--text)] font-medium">{curLoc?.name || c.locationId}</span>
            </div>
            {campaign.sceneState?.objective && (
              <div className="text-[var(--muted)]">
                Objective: <span className="text-[var(--text)]">{campaign.sceneState.objective}</span>
              </div>
            )}
            {campaign.recentTransactions.length > 0 && (
              <div className="pt-2 border-t border-[var(--border)] space-y-1 font-mono-tab text-[11px] text-[var(--muted)]">
                <div className="font-sans text-[11px] font-semibold text-[var(--text)]">Recent Ledger</div>
                {[...campaign.recentTransactions].slice(-4).reverse().map((tx, idx) => (
                  <div key={idx}>
                    T{tx.turn} · {tx.kind === 'c1' ? h.currency1Label : h.currency2Label}{' '}
                    {tx.amount > 0 ? `+${tx.amount}` : tx.amount} ({tx.before}→{tx.after}) — {tx.reason}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Active Progress Clocks (Read-Only) */}
          {(campaign.clocks || []).length > 0 && (
            <div
              data-testid="sheet-clocks-readonly"
              className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-4 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-[var(--text)] m-0">Progress Clocks</h3>
                <span className="font-mono-tab text-[11px] text-[var(--muted)]">
                  {(campaign.clocks || []).filter((clk) => !clk.completed).length} active
                </span>
              </div>
              <div className="space-y-2">
                {(campaign.clocks || []).map((clk) => (
                  <div
                    key={clk.id}
                    className={`rounded-xl bg-[var(--bg)] border border-[var(--border)] px-3 py-2 flex items-start gap-2.5 ${
                      clk.completed ? 'opacity-60' : ''
                    }`}
                  >
                    <ClockPieSvg
                      filled={clk.filled}
                      segments={clk.segments}
                      color={CLOCK_KIND_COLORS[clk.kind] || '#ef4444'}
                      size={18}
                      className="mt-0.5"
                    />
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-[var(--text)] truncate">{clk.name}</span>
                        <span className="font-mono-tab font-bold text-[var(--muted)] shrink-0">
                          {clk.filled}/{clk.segments}
                          {clk.completed ? ' · FULL' : ''}
                        </span>
                      </div>
                      {clk.trigger && (
                        <div className="text-[11px] text-[var(--muted)] leading-snug">
                          {clk.trigger}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Visual Beat Timeline Rail (1-Tap Rewind) */}
          <TimelineRail
            campaign={campaign}
            isBusy={isBusy}
            onSaveCheckpoint={onSaveCheckpoint}
            onRequestRewind={onRequestRewind}
          />

          {/* Collapsible Story Director & Canon Locks (Read-Only) */}
          <details
            data-testid="director-board-readonly"
            className="group rounded-2xl bg-[var(--surface)] border border-[var(--border)] overflow-hidden"
          >
            <summary className="list-none px-4 py-3 flex items-center justify-between gap-2 cursor-pointer select-none hover:bg-[var(--surface-alt)]/60 transition-colors">
              <div className="flex items-start gap-2 min-w-0">
                <Compass className="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" aria-hidden="true" />
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[var(--text)] leading-snug">
                    Story Director &amp; Canon Locks
                  </div>
                  <div className="font-mono-tab text-[11px] text-[var(--muted)]">
                    GM Memory · {director.canonLocks.length} locks · {director.offscreenThreads.length} threads
                  </div>
                </div>
              </div>
              <ChevronDown
                className="w-4 h-4 text-[var(--muted)] shrink-0 transition-transform group-open:rotate-180"
                aria-hidden="true"
              />
            </summary>
            <div className="px-4 pb-4 pt-2 border-t border-[var(--border)] space-y-3 text-xs">
              <div className="space-y-1">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--accent)]">
                  Canon Locks (Unbreakable)
                </div>
                {director.canonLocks.length === 0 ? (
                  <p className="m-0 text-[var(--muted)]">No canon locks pinned yet.</p>
                ) : (
                  <ul className="m-0 pl-4 space-y-1 text-[var(--text)]/90 list-disc">
                    {director.canonLocks.map((lock, idx) => (
                      <li key={idx}>{lock}</li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="space-y-1">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--muted)]">
                  Stage Truth
                </div>
                <p className="m-0 text-[var(--text)]/90 leading-relaxed">
                  {director.stageTruth || 'No stage truth recorded yet.'}
                </p>
              </div>
              <div className="space-y-1">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--muted)]">
                  Offscreen Threads ({director.offscreenThreads.length}/4)
                </div>
                {director.offscreenThreads.length === 0 ? (
                  <p className="m-0 text-[var(--muted)]">No active offscreen threads.</p>
                ) : (
                  <ul className="m-0 pl-4 space-y-1 text-[var(--text)]/90 list-disc">
                    {director.offscreenThreads.map((thread, idx) => (
                      <li key={idx}>{thread}</li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="text-[11px] text-[var(--muted)] pt-1 border-t border-[var(--border)] flex items-center gap-1.5">
                <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>Pinned anti-drift memory sent to the GM every turn. Unlock God Mode below to edit.</span>
              </div>
            </div>
          </details>

          {/* Deliberate Opt-In God Mode Unlock */}
          <div className="rounded-2xl bg-[var(--surface-alt)] border border-[var(--border)] p-4 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[var(--text)]">God Mode (GM Override)</div>
              <p className="m-0 text-[11px] text-[var(--muted)] mt-0.5 leading-relaxed">
                Stats and gear are locked to preserve immersion. Unlock only to fix a GM bookkeeping mistake.
              </p>
            </div>
            <button
              type="button"
              data-testid="unlock-god-mode-btn"
              onClick={() => onToggleGodMode(true)}
              className="min-h-[38px] px-3.5 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)] inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <Unlock className="w-3.5 h-3.5 text-[var(--accent)]" aria-hidden="true" />
              <span>Unlock</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col flex-1 min-h-0" data-testid="sheet-godmode-view">
      {/* God Mode Active Banner */}
      <div className="px-4 py-2 bg-[var(--accent)]/12 border-b border-[var(--accent)]/40 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--accent)]">
          <ShieldAlert className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>God Mode Active — Direct Edits Unlocked</span>
        </div>
        <button
          type="button"
          data-testid="lock-god-mode-btn"
          onClick={() => onToggleGodMode(false)}
          className="min-h-[30px] px-2.5 rounded-lg bg-[var(--surface)] border border-[var(--accent)]/60 text-[11px] font-semibold text-[var(--text)] inline-flex items-center gap-1 cursor-pointer"
        >
          <Lock className="w-3 h-3" aria-hidden="true" />
          <span>Lock Sheet</span>
        </button>
      </div>

      <div className="px-4 py-2.5 bg-[var(--surface)] border-b border-[var(--border)] shrink-0 overflow-x-auto">
        <div className="flex items-center gap-1.5 min-w-max">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubtab(t.id)}
              className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                subtab === t.id
                  ? 'bg-[var(--accent)] text-[#0b0d11]'
                  : 'bg-[var(--bg)] border border-[var(--border)] text-[var(--muted)] hover:text-[var(--text)]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4">
        {/* Collapsible Story Director & Canon Locks (GM Memory) — Editable in God Mode */}
        <details
          data-testid="director-board-details"
          className="group rounded-2xl bg-[var(--surface)] border border-[var(--border)] overflow-hidden"
        >
          <summary className="list-none px-4 py-3 flex items-center justify-between gap-2 cursor-pointer select-none hover:bg-[var(--surface-alt)]/60 transition-colors">
            <div className="flex items-start gap-2 min-w-0">
              <Compass className="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" aria-hidden="true" />
              <div className="min-w-0">
                <div className="text-sm font-semibold text-[var(--text)] leading-snug">
                  Story Director &amp; Canon Locks
                </div>
                <div className="font-mono-tab text-[11px] text-[var(--muted)]">
                  GM Memory · {director.canonLocks.length} locks · {director.offscreenThreads.length}/4 threads
                </div>
              </div>
            </div>
            <ChevronDown
              className="w-4 h-4 text-[var(--muted)] shrink-0 transition-transform group-open:rotate-180"
              aria-hidden="true"
            />
          </summary>

          <div className="px-4 pb-4 pt-3 border-t border-[var(--border)] space-y-4">
            {/* Canon Locks */}
            <div className="space-y-2">
              <div className="text-xs font-semibold text-[var(--accent)]">
                Canon Locks (Unbreakable World/Tone Boundaries)
              </div>
              <div className="space-y-2">
                {director.canonLocks.map((lock, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      data-testid={`director-canon-input-${idx}`}
                      aria-label={`Canon lock ${idx + 1}`}
                      className="flex-1 min-h-[38px] px-3 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-xs text-[var(--text)]"
                      value={lock}
                      onChange={(e) => {
                        const val = e.target.value;
                        onUpdateCampaign((d) => {
                          d.director = normalizeDirectorBoard(d.director);
                          d.director.canonLocks[idx] = val;
                        });
                      }}
                    />
                    <button
                      type="button"
                      data-testid={`director-canon-del-${idx}`}
                      aria-label={`Delete canon lock ${idx + 1}`}
                      onClick={() =>
                        onUpdateCampaign((d) => {
                          d.director = normalizeDirectorBoard(d.director);
                          d.director.canonLocks.splice(idx, 1);
                        })
                      }
                      className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-[var(--muted)] hover:text-[var(--danger)] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  data-testid="director-canon-add-input"
                  aria-label="New canon lock"
                  value={newCanonLock}
                  onChange={(e) => setNewCanonLock(e.target.value)}
                  placeholder="Add an unbreakable world or tone rule..."
                  className="flex-1 min-h-[38px] px-3 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-xs text-[var(--text)]"
                />
                <button
                  type="button"
                  data-testid="director-canon-add-btn"
                  onClick={() => {
                    const next = newCanonLock.trim();
                    if (!next) return;
                    onUpdateCampaign((d) => {
                      d.director = normalizeDirectorBoard(d.director);
                      d.director.canonLocks.push(next);
                    });
                    setNewCanonLock('');
                    onToast('Canon lock pinned.');
                  }}
                  className="min-h-[38px] px-3 rounded-xl bg-[var(--accent)] text-[#0b0d11] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add
                </button>
              </div>
            </div>

            {/* Stage Truth */}
            <label className="block space-y-1 text-xs text-[var(--muted)]">
              <span className="font-semibold text-[var(--text)]">Stage Truth (Current Situation Anchor)</span>
              <textarea
                data-testid="director-stage-truth"
                aria-label="Stage truth"
                rows={2}
                className="w-full px-3 py-2 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-xs text-[var(--text)] leading-relaxed resize-y"
                value={director.stageTruth}
                placeholder="1-2 factual sentences of who is where, what just happened, and the immediate stake..."
                onChange={(e) => {
                  const val = e.target.value;
                  onUpdateCampaign((d) => {
                    d.director = normalizeDirectorBoard(d.director);
                    d.director.stageTruth = val;
                  });
                }}
              />
            </label>

            {/* Offscreen Threads */}
            <div className="space-y-2">
              <div className="text-xs font-semibold text-[var(--text)]">
                Offscreen Threads ({director.offscreenThreads.length}/4 Max)
              </div>
              <div className="space-y-2">
                {director.offscreenThreads.map((thread, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      data-testid={`director-thread-input-${idx}`}
                      aria-label={`Offscreen thread ${idx + 1}`}
                      className="flex-1 min-h-[38px] px-3 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-xs text-[var(--text)]"
                      value={thread}
                      onChange={(e) => {
                        const val = e.target.value;
                        onUpdateCampaign((d) => {
                          d.director = normalizeDirectorBoard(d.director);
                          d.director.offscreenThreads[idx] = val;
                        });
                      }}
                    />
                    <button
                      type="button"
                      data-testid={`director-thread-del-${idx}`}
                      aria-label={`Delete offscreen thread ${idx + 1}`}
                      onClick={() =>
                        onUpdateCampaign((d) => {
                          d.director = normalizeDirectorBoard(d.director);
                          d.director.offscreenThreads.splice(idx, 1);
                        })
                      }
                      className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-[var(--muted)] hover:text-[var(--danger)] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  data-testid="director-thread-add-input"
                  aria-label="New offscreen thread"
                  value={newOffscreenThread}
                  disabled={director.offscreenThreads.length >= 4}
                  onChange={(e) => setNewOffscreenThread(e.target.value)}
                  placeholder={
                    director.offscreenThreads.length >= 4
                      ? 'Max 4 offscreen threads reached'
                      : 'Add an offscreen rival, faction, or deadline...'
                  }
                  className="flex-1 min-h-[38px] px-3 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-xs text-[var(--text)] disabled:opacity-50"
                />
                <button
                  type="button"
                  data-testid="director-thread-add-btn"
                  disabled={director.offscreenThreads.length >= 4}
                  onClick={() => {
                    const next = newOffscreenThread.trim();
                    if (!next) return;
                    onUpdateCampaign((d) => {
                      d.director = normalizeDirectorBoard(d.director);
                      if (d.director.offscreenThreads.length < 4) {
                        d.director.offscreenThreads.push(next);
                      }
                    });
                    setNewOffscreenThread('');
                    onToast('Offscreen thread added.');
                  }}
                  className="min-h-[38px] px-3 rounded-xl bg-[var(--surface-alt)] border border-[var(--border)] text-xs font-semibold hover:border-[var(--accent)] disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add
                </button>
              </div>
            </div>
          </div>
        </details>

        {subtab === 'timeline' && (
          <TimelineRail
            campaign={campaign}
            isBusy={isBusy}
            onSaveCheckpoint={onSaveCheckpoint}
            onRequestRewind={onRequestRewind}
          />
        )}

        {subtab === 'character' && (
          <>
            <div className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-4 space-y-3">
              <h3 className="text-sm font-semibold text-[var(--text)] m-0">Character Sheet</h3>
              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1 text-xs text-[var(--muted)]">
                  <span>Name</span>
                  <input
                    className="w-full min-h-[40px] px-3 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-sm text-[var(--text)]"
                    value={c.name}
                    onChange={(e) =>
                      onUpdateCampaign((d) => {
                        d.character.name = e.target.value;
                      })
                    }
                  />
                </label>
                <label className="space-y-1 text-xs text-[var(--muted)]">
                  <span>Alias / Class</span>
                  <input
                    className="w-full min-h-[40px] px-3 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-sm text-[var(--text)]"
                    value={c.alias}
                    onChange={(e) =>
                      onUpdateCampaign((d) => {
                        d.character.alias = e.target.value;
                      })
                    }
                  />
                </label>
                <label className="space-y-1 text-xs text-[var(--muted)]">
                  <span>Rank / Level</span>
                  <input
                    className="w-full min-h-[40px] px-3 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-sm text-[var(--text)]"
                    value={c.tier}
                    onChange={(e) =>
                      onUpdateCampaign((d) => {
                        d.character.tier = e.target.value;
                      })
                    }
                  />
                </label>
                <label className="space-y-1 text-xs text-[var(--muted)]">
                  <span>Harm Tier (0–3)</span>
                  <BoundedNumberInput
                    min={0}
                    max={3}
                    fallback={0}
                    aria-label="Harm Tier"
                    className="w-full min-h-[40px] px-3 rounded-xl bg-[var(--bg)] border border-[var(--border)] font-mono-tab text-sm text-[var(--text)]"
                    value={clamp(c.harmTier || 0, 0, 3)}
                    onCommit={(next) =>
                      onUpdateCampaign((d) => {
                        d.character.harmTier = next;
                      })
                    }
                  />
                </label>
                <label className="space-y-1 text-xs text-[var(--muted)]">
                  <span>{h.currency1Label}</span>
                  <BoundedNumberInput
                    min={0}
                    max={999999}
                    fallback={0}
                    aria-label={h.currency1Label}
                    className="w-full min-h-[40px] px-3 rounded-xl bg-[var(--bg)] border border-[var(--border)] font-mono-tab text-sm text-[var(--text)]"
                    value={c.currency1}
                    onCommit={(next) =>
                      onUpdateCampaign((d) => {
                        d.character.currency1 = next;
                      })
                    }
                  />
                </label>
                <label className="space-y-1 text-xs text-[var(--muted)]">
                  <span>{h.currency2Label}</span>
                  <BoundedNumberInput
                    min={0}
                    max={999999}
                    fallback={0}
                    aria-label={h.currency2Label}
                    className="w-full min-h-[40px] px-3 rounded-xl bg-[var(--bg)] border border-[var(--border)] font-mono-tab text-sm text-[var(--text)]"
                    value={c.currency2}
                    onCommit={(next) =>
                      onUpdateCampaign((d) => {
                        d.character.currency2 = next;
                      })
                    }
                  />
                </label>
                <label className="space-y-1 text-xs text-[var(--muted)]">
                  <span>{h.localThreatLabel} (0–5)</span>
                  <BoundedNumberInput
                    min={0}
                    max={5}
                    fallback={0}
                    aria-label={h.localThreatLabel}
                    className="w-full min-h-[40px] px-3 rounded-xl bg-[var(--bg)] border border-[var(--border)] font-mono-tab text-sm text-[var(--text)]"
                    value={c.localThreat}
                    onCommit={(next) =>
                      onUpdateCampaign((d) => {
                        d.character.localThreat = next;
                      })
                    }
                  />
                </label>
                <label className="space-y-1 text-xs text-[var(--muted)]">
                  <span>{h.majorThreatLabel} (0–5)</span>
                  <BoundedNumberInput
                    min={0}
                    max={5}
                    fallback={0}
                    aria-label={h.majorThreatLabel}
                    className="w-full min-h-[40px] px-3 rounded-xl bg-[var(--bg)] border border-[var(--border)] font-mono-tab text-sm text-[var(--text)]"
                    value={c.majorThreat}
                    onCommit={(next) =>
                      onUpdateCampaign((d) => {
                        d.character.majorThreat = next;
                      })
                    }
                  />
                </label>
              </div>

              <label className="block space-y-1 text-xs text-[var(--muted)]">
                <span>Background</span>
                <input
                  className="w-full min-h-[40px] px-3 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-sm text-[var(--text)]"
                  value={c.background}
                  onChange={(e) =>
                    onUpdateCampaign((d) => {
                      d.character.background = e.target.value;
                    })
                  }
                />
              </label>

              <label className="block space-y-1 text-xs text-[var(--muted)]">
                <span>Complication / Hook</span>
                <input
                  className="w-full min-h-[40px] px-3 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-sm text-[var(--text)]"
                  value={c.complication}
                  onChange={(e) =>
                    onUpdateCampaign((d) => {
                      d.character.complication = e.target.value;
                    })
                  }
                />
              </label>
            </div>

            <div className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[var(--text)] m-0">Skills (%)</h3>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateCampaign((d) => {
                      d.character.skills.push({ name: 'New Skill', value: 30 });
                    })
                  }
                  className="min-h-[34px] px-3 rounded-lg bg-[var(--surface-alt)] border border-[var(--border)] text-xs font-semibold inline-flex items-center gap-1 hover:border-[var(--accent)] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Skill
                </button>
              </div>
              <div className="space-y-2">
                {c.skills.map((sk, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      aria-label={`Skill name ${idx + 1}`}
                      className="flex-1 min-h-[40px] px-3 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-sm text-[var(--text)]"
                      value={sk.name}
                      onChange={(e) =>
                        onUpdateCampaign((d) => {
                          d.character.skills[idx].name = e.target.value;
                        })
                      }
                    />
                    <BoundedNumberInput
                      min={5}
                      max={95}
                      fallback={25}
                      aria-label={`${sk.name} percentage`}
                      className="w-20 min-h-[40px] px-2.5 rounded-xl bg-[var(--bg)] border border-[var(--border)] font-mono-tab text-sm text-[var(--text)]"
                      value={sk.value}
                      onCommit={(next) =>
                        onUpdateCampaign((d) => {
                          if (d.character.skills[idx]) {
                            d.character.skills[idx].value = next;
                          }
                        })
                      }
                    />
                    <button
                      type="button"
                      aria-label={`Remove skill ${sk.name}`}
                      onClick={() =>
                        onUpdateCampaign((d) => {
                          d.character.skills.splice(idx, 1);
                        })
                      }
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[var(--muted)] hover:text-[var(--danger)] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {c.injuries.length > 0 && (
              <div className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-4 space-y-2">
                <h3 className="text-sm font-semibold text-[var(--text)] m-0">Active Injuries</h3>
                {c.injuries.map((inj, idx) => (
                  <div
                    key={inj.id}
                    className="flex items-center justify-between gap-2 py-2 border-b last:border-b-0 border-[var(--border)]"
                  >
                    <span className="text-sm text-[var(--text)]">
                      {inj.name}{' '}
                      <span className="font-mono-tab text-xs text-[var(--danger)]">
                        ({inj.penaltyPct}%)
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateCampaign((d) => {
                          d.character.injuries.splice(idx, 1);
                          if (!d.character.injuries.length && d.character.harmTier < 4) {
                            d.character.harmTier = 0;
                          }
                        })
                      }
                      className="min-h-[34px] px-3 rounded-lg bg-[var(--surface-alt)] border border-[var(--border)] text-xs font-semibold hover:border-[var(--success)] cursor-pointer"
                    >
                      Heal
                    </button>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {subtab === 'scene' && (
          <>
            <div className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-4 space-y-3">
              <h3 className="text-sm font-semibold text-[var(--text)] m-0">Live Scene & Clock</h3>
              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1 text-xs text-[var(--muted)]">
                  <span>Day</span>
                  <BoundedNumberInput
                    min={1}
                    max={9999}
                    fallback={1}
                    aria-label="Campaign day"
                    className="w-full min-h-[40px] px-3 rounded-xl bg-[var(--bg)] border border-[var(--border)] font-mono-tab text-sm text-[var(--text)]"
                    value={campaign.clock.day}
                    onCommit={(next) =>
                      onUpdateCampaign((d) => {
                        d.clock.day = next;
                      })
                    }
                  />
                </label>
                <label className="space-y-1 text-xs text-[var(--muted)]">
                  <span>Minutes (0–1439)</span>
                  <BoundedNumberInput
                    min={0}
                    max={1439}
                    fallback={480}
                    aria-label="Minutes of day"
                    className="w-full min-h-[40px] px-3 rounded-xl bg-[var(--bg)] border border-[var(--border)] font-mono-tab text-sm text-[var(--text)]"
                    value={campaign.clock.minutes}
                    onCommit={(next) =>
                      onUpdateCampaign((d) => {
                        d.clock.minutes = next;
                      })
                    }
                  />
                </label>
              </div>
              <div
                data-testid="clock-daylight-band"
                className="rounded-xl bg-[var(--bg)] border border-[var(--border)] px-3 py-2 flex items-center justify-between gap-2 text-xs"
              >
                <span className="font-mono-tab font-semibold text-[var(--accent)]">
                  {formatClock(campaign.clock)}
                </span>
                <span className="text-[var(--text)] font-medium truncate">{daylightBand}</span>
              </div>
              <label className="block space-y-1 text-xs text-[var(--muted)]">
                <span>Current Location</span>
                <select
                  className="w-full min-h-[40px] px-3 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-sm text-[var(--text)]"
                  value={c.locationId}
                  onChange={(e) =>
                    onUpdateCampaign((d) => {
                      d.character.locationId = e.target.value;
                    })
                  }
                >
                  {campaign.locations.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1 text-xs text-[var(--muted)]">
                <span>Active Objective</span>
                <input
                  className="w-full min-h-[40px] px-3 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-sm text-[var(--text)]"
                  value={campaign.sceneState.objective}
                  onChange={(e) =>
                    onUpdateCampaign((d) => {
                      d.sceneState.objective = e.target.value;
                    })
                  }
                />
              </label>
              <label className="flex items-center gap-2 text-sm text-[var(--text)] pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={campaign.combat.active}
                  onChange={(e) =>
                    onUpdateCampaign((d) => {
                      d.combat.active = e.target.checked;
                    })
                  }
                />
                <span>Combat Active</span>
              </label>
            </div>

            {/* Progress Clocks Editor */}
            <div
              data-testid="edit-clocks-section"
              className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-4 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-[var(--text)] m-0">Progress Clocks</h3>
                <span className="font-mono-tab text-[11px] text-[var(--muted)]">
                  {(campaign.clocks || []).filter((clk) => !clk.completed).length}/4 active
                </span>
              </div>

              {(campaign.clocks || []).length === 0 ? (
                <p className="m-0 text-xs text-[var(--muted)]">
                  No progress clocks yet. Add one below to track looming threats, rivals, or windows.
                </p>
              ) : (
                <div className="space-y-2">
                  {(campaign.clocks || []).map((clk, idx) => (
                    <div
                      key={clk.id}
                      data-testid={`edit-clock-row-${clk.id}`}
                      className="rounded-xl bg-[var(--bg)] border border-[var(--border)] px-3 py-2.5 flex items-start justify-between gap-2.5"
                    >
                      <div className="flex items-start gap-2.5 min-w-0 flex-1">
                        <ClockPieSvg
                          filled={clk.filled}
                          segments={clk.segments}
                          color={CLOCK_KIND_COLORS[clk.kind] || '#ef4444'}
                          size={20}
                          className="mt-0.5"
                        />
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-semibold text-[var(--text)]">
                              {clk.name}
                            </span>
                            <span
                              data-testid={`edit-clock-count-${clk.id}`}
                              className="font-mono-tab text-xs font-bold text-[var(--accent)]"
                            >
                              {clk.filled}/{clk.segments}
                            </span>
                            <span className="font-mono-tab text-[10px] uppercase text-[var(--muted)]">
                              {clk.kind}
                              {clk.completed ? ' · triggered' : ''}
                            </span>
                          </div>
                          {clk.trigger && (
                            <div className="text-[11px] text-[var(--muted)] leading-snug">
                              {clk.trigger}
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          data-testid={`edit-clock-dec-${clk.id}`}
                          aria-label={`Decrement ${clk.name}`}
                          disabled={clk.filled <= 0}
                          onClick={() =>
                            onUpdateCampaign((d) => {
                              const target = d.clocks[idx];
                              if (!target) return;
                              target.filled = clamp(target.filled - 1, 0, target.segments);
                              target.completed = target.filled >= target.segments;
                            })
                          }
                          className="min-h-[32px] min-w-[32px] px-2 rounded-lg bg-[var(--surface-alt)] border border-[var(--border)] font-mono-tab text-xs font-bold text-[var(--text)] hover:border-[var(--accent)] disabled:opacity-40 cursor-pointer"
                        >
                          -1
                        </button>
                        <button
                          type="button"
                          data-testid={`edit-clock-inc-${clk.id}`}
                          aria-label={`Increment ${clk.name}`}
                          disabled={clk.filled >= clk.segments}
                          onClick={() =>
                            onUpdateCampaign((d) => {
                              const target = d.clocks[idx];
                              if (!target) return;
                              target.filled = clamp(target.filled + 1, 0, target.segments);
                              target.completed = target.filled >= target.segments;
                              target.lastTickedTurn = d.turnCount;
                            })
                          }
                          className="min-h-[32px] min-w-[32px] px-2 rounded-lg bg-[var(--surface-alt)] border border-[var(--border)] font-mono-tab text-xs font-bold text-[var(--text)] hover:border-[var(--accent)] disabled:opacity-40 cursor-pointer"
                        >
                          +1
                        </button>
                        <button
                          type="button"
                          data-testid={`edit-clock-del-${clk.id}`}
                          aria-label={`Delete ${clk.name}`}
                          onClick={() => {
                            onUpdateCampaign((d) => {
                              d.clocks.splice(idx, 1);
                            });
                            onToast(`Deleted clock: ${clk.name}`);
                          }}
                          className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg text-[var(--muted)] hover:text-[var(--danger)] cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Inline Add Clock Form */}
              <div className="pt-2 border-t border-[var(--border)] space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    data-testid="edit-clock-add-name"
                    aria-label="New clock name"
                    value={newClockName}
                    onChange={(e) => setNewClockName(e.target.value)}
                    placeholder="Clock name (e.g. Harbor Watch Patrol)"
                    className="sm:col-span-2 min-h-[38px] px-3 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-xs text-[var(--text)]"
                  />
                  <div className="grid grid-cols-2 gap-1.5">
                    <select
                      data-testid="edit-clock-add-segments"
                      aria-label="Clock segments"
                      value={newClockSegments}
                      onChange={(e) => setNewClockSegments(Number(e.target.value) as 4 | 6 | 8)}
                      className="min-h-[38px] px-2 rounded-xl bg-[var(--bg)] border border-[var(--border)] font-mono-tab text-xs text-[var(--text)]"
                    >
                      <option value={4}>4 seg</option>
                      <option value={6}>6 seg</option>
                      <option value={8}>8 seg</option>
                    </select>
                    <select
                      data-testid="edit-clock-add-kind"
                      aria-label="Clock kind"
                      value={newClockKind}
                      onChange={(e) => setNewClockKind(e.target.value as ProgressClockKind)}
                      className="min-h-[38px] px-2 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-xs text-[var(--text)]"
                    >
                      <option value="danger">Danger</option>
                      <option value="rival">Rival</option>
                      <option value="opportunity">Opportunity</option>
                    </select>
                  </div>
                </div>
                <div className="flex gap-2">
                  <input
                    data-testid="edit-clock-add-trigger"
                    aria-label="Clock trigger consequence"
                    value={newClockTrigger}
                    onChange={(e) => setNewClockTrigger(e.target.value)}
                    placeholder="1-line fallout when clock fills..."
                    className="flex-1 min-h-[38px] px-3 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-xs text-[var(--text)]"
                  />
                  <button
                    type="button"
                    data-testid="edit-clock-add-btn"
                    onClick={() => {
                      const trimmed = newClockName.trim();
                      if (!trimmed) {
                        onToast('Enter a clock name first.');
                        return;
                      }
                      const created = normalizeProgressClock({
                        name: trimmed,
                        segments: newClockSegments,
                        filled: 0,
                        kind: newClockKind,
                        trigger: newClockTrigger.trim(),
                        completed: false,
                      });
                      if (!created) return;
                      onUpdateCampaign((d) => {
                        if (!Array.isArray(d.clocks)) d.clocks = [];
                        d.clocks.push(created);
                      });
                      setNewClockName('');
                      setNewClockTrigger('');
                      onToast(`Added clock: ${created.name}`);
                    }}
                    className="min-h-[38px] px-3 rounded-xl bg-[var(--accent)] text-[#0b0d11] text-xs font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Clock
                  </button>
                </div>
              </div>
            </div>

            <div className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-4 space-y-2">
              <h3 className="text-sm font-semibold text-[var(--text)] m-0">
                Transaction Ledger (Anti-Double-Pay)
              </h3>
              {campaign.recentTransactions.length === 0 ? (
                <p className="m-0 text-xs text-[var(--muted)]">No currency changes logged yet.</p>
              ) : (
                <div className="space-y-1 font-mono-tab text-xs text-[var(--muted)]">
                  {[...campaign.recentTransactions].reverse().map((tx, idx) => (
                    <div key={idx}>
                      T{tx.turn} · {tx.kind === 'c1' ? h.currency1Label : h.currency2Label}{' '}
                      {tx.amount > 0 ? `+${tx.amount}` : tx.amount} ({tx.before}→{tx.after}) — {tx.reason}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}

        {subtab === 'world' && (
          <>
            <div className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-4 space-y-3">
              <h3 className="text-sm font-semibold text-[var(--text)] m-0">World & HUD Labels</h3>
              <label className="block space-y-1 text-xs text-[var(--muted)]">
                <span>World Name</span>
                <input
                  className="w-full min-h-[40px] px-3 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-sm text-[var(--text)]"
                  value={campaign.worldName}
                  onChange={(e) =>
                    onUpdateCampaign((d) => {
                      d.worldName = e.target.value;
                    })
                  }
                />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1 text-xs text-[var(--muted)]">
                  <span>Currency 1 Label</span>
                  <input
                    className="w-full min-h-[40px] px-3 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-sm text-[var(--text)]"
                    value={h.currency1Label}
                    onChange={(e) =>
                      onUpdateCampaign((d) => {
                        d.hudConfig.currency1Label = e.target.value;
                      })
                    }
                  />
                </label>
                <label className="space-y-1 text-xs text-[var(--muted)]">
                  <span>Currency 1 Symbol</span>
                  <input
                    className="w-full min-h-[40px] px-3 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-sm text-[var(--text)]"
                    value={h.currency1Symbol}
                    onChange={(e) =>
                      onUpdateCampaign((d) => {
                        d.hudConfig.currency1Symbol = e.target.value;
                      })
                    }
                  />
                </label>
                <label className="space-y-1 text-xs text-[var(--muted)]">
                  <span>Currency 2 Label</span>
                  <input
                    className="w-full min-h-[40px] px-3 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-sm text-[var(--text)]"
                    value={h.currency2Label}
                    onChange={(e) =>
                      onUpdateCampaign((d) => {
                        d.hudConfig.currency2Label = e.target.value;
                      })
                    }
                  />
                </label>
                <label className="space-y-1 text-xs text-[var(--muted)]">
                  <span>Threat Label</span>
                  <input
                    className="w-full min-h-[40px] px-3 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-sm text-[var(--text)]"
                    value={h.localThreatLabel}
                    onChange={(e) =>
                      onUpdateCampaign((d) => {
                        d.hudConfig.localThreatLabel = e.target.value;
                      })
                    }
                  />
                </label>
              </div>
            </div>

            <div className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-4 space-y-3">
              <h3 className="text-sm font-semibold text-[var(--text)] m-0">
                Mapped Locations ({campaign.locations.length})
              </h3>
              <div className="flex gap-2">
                <input
                  value={newLocName}
                  onChange={(e) => setNewLocName(e.target.value)}
                  placeholder="New region name"
                  aria-label="New region name"
                  className="flex-1 min-h-[40px] px-3 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-sm text-[var(--text)]"
                />
                <button
                  type="button"
                  onClick={() => {
                    const name = newLocName.trim();
                    if (!name) return;
                    onUpdateCampaign((d) => {
                      let baseId = normalizeLocationSlug(name, d.locations.length);
                      let id = baseId;
                      let suffix = 2;
                      while (d.locations.some((l) => l.id === id)) {
                        id = `${baseId}_${suffix++}`;
                      }
                      const anchorId = d.character.locationId || d.locations[0]?.id;
                      const parentIds = anchorId ? [anchorId] : [];
                      const coords = placeNewLocationCoords(d.locations, parentIds, anchorId, id);
                      d.locations.push({
                        id,
                        name,
                        subtitle: '',
                        x: coords.x,
                        y: coords.y,
                        faction: 'Neutral',
                        threat: 1,
                        surveillance: 'Low',
                        connections: parentIds,
                        pois: [],
                      });
                    });
                    setNewLocName('');
                    onToast(`Added location ${name}.`);
                  }}
                  className="min-h-[40px] px-3.5 rounded-xl bg-[var(--accent)] text-[#0b0d11] text-xs font-semibold cursor-pointer"
                >
                  Add
                </button>
              </div>

              <div className="divide-y divide-[var(--border)]">
                {campaign.locations.map((loc, idx) => (
                  <div key={loc.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[var(--text)] truncate">
                        {loc.name}
                      </div>
                      <div className="text-xs text-[var(--muted)]">
                        {loc.faction} · {h.localThreatLabel} {loc.threat}/5
                      </div>
                    </div>
                    <button
                      type="button"
                      aria-label={`Delete location ${loc.name}`}
                      disabled={campaign.locations.length <= 1}
                      onClick={() => {
                        if (campaign.locations.length <= 1) {
                          onToast('Keep at least one location on the map.');
                          return;
                        }
                        const removedId = loc.id;
                        onUpdateCampaign((d) => {
                          if (d.locations.length <= 1) return;
                          d.locations = d.locations
                            .filter((l) => l.id !== removedId)
                            .map((l) => ({
                              ...l,
                              connections: (l.connections || []).filter((cid) => cid !== removedId),
                            }));
                          const fallbackId = d.locations[0].id;
                          if (d.character.locationId === removedId) {
                            d.character.locationId = fallbackId;
                          }
                          if (d.character.transportLocationId === removedId) {
                            d.character.transportLocationId = fallbackId;
                          }
                          d.jobs = d.jobs.map((j) =>
                            j.locationId === removedId ? { ...j, locationId: '' } : j
                          );
                        });
                        onToast(`Removed location ${loc.name}.`);
                      }}
                      className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[var(--muted)] hover:text-[var(--danger)] disabled:opacity-35 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

        {subtab === 'npcs' && (
          <>
            <div className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-4 space-y-3">
              <h3 className="text-sm font-semibold text-[var(--text)] m-0">
                Quests &amp; Jobs ({campaign.jobs.length})
              </h3>
              <div className="grid grid-cols-3 gap-2">
                <input
                  value={newQuestTitle}
                  onChange={(e) => setNewQuestTitle(e.target.value)}
                  placeholder="Quest title"
                  aria-label="New quest title"
                  className="col-span-2 min-h-[40px] px-3 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-sm text-[var(--text)]"
                />
                <input
                  value={newQuestPay}
                  onChange={(e) => setNewQuestPay(e.target.value)}
                  placeholder="Reward"
                  aria-label="New quest reward"
                  className="min-h-[40px] px-3 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-sm text-[var(--text)]"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  const title = newQuestTitle.trim();
                  if (!title) return;
                  onUpdateCampaign((d) => {
                    d.jobs.unshift({
                      id: uid('job'),
                      title,
                      client: '',
                      locationId: d.character.locationId,
                      pay: newQuestPay.trim(),
                      status: 'ACTIVE',
                      notes: '',
                    });
                  });
                  setNewQuestTitle('');
                  setNewQuestPay('');
                  onToast(`Added quest: ${title}`);
                }}
                className="min-h-[40px] px-4 rounded-xl bg-[var(--accent)] text-[#0b0d11] text-xs font-semibold cursor-pointer"
              >
                Add Quest
              </button>

              <div className="divide-y divide-[var(--border)]">
                {campaign.jobs.map((j, idx) => (
                  <div key={j.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[var(--text)] truncate">
                        {j.title}
                      </div>
                      <div className="text-xs text-[var(--muted)]">
                        <span
                          className={
                            j.status === 'COMPLETED'
                              ? 'text-[var(--success)] font-semibold'
                              : 'text-[var(--accent)] font-semibold'
                          }
                        >
                          {j.status}
                        </span>
                        {j.pay ? ` · ${j.pay}` : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateCampaign((d) => {
                            d.jobs[idx].status =
                              d.jobs[idx].status === 'ACTIVE' ? 'COMPLETED' : 'ACTIVE';
                          })
                        }
                        className="min-h-[34px] px-2.5 rounded-lg bg-[var(--surface-alt)] border border-[var(--border)] text-xs font-semibold cursor-pointer"
                      >
                        Toggle
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete quest ${j.title}`}
                        onClick={() =>
                          onUpdateCampaign((d) => {
                            d.jobs.splice(idx, 1);
                          })
                        }
                        className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-[var(--muted)] hover:text-[var(--danger)] cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-4 space-y-3">
              <h3 className="text-sm font-semibold text-[var(--text)] m-0">
                NPCs ({campaign.npcs.length})
              </h3>
              <div className="grid grid-cols-3 gap-2">
                <input
                  value={newNpcName}
                  onChange={(e) => setNewNpcName(e.target.value)}
                  placeholder="NPC name"
                  aria-label="New NPC name"
                  className="col-span-2 min-h-[40px] px-3 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-sm text-[var(--text)]"
                />
                <input
                  value={newNpcRole}
                  onChange={(e) => setNewNpcRole(e.target.value)}
                  placeholder="Role"
                  aria-label="New NPC role"
                  className="min-h-[40px] px-3 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-sm text-[var(--text)]"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  const name = newNpcName.trim();
                  if (!name) return;
                  onUpdateCampaign((d) => {
                    d.npcs.push({
                      id: uid('npc'),
                      name,
                      role: newNpcRole.trim() || 'Contact',
                      faction: 'Independent',
                      trust: 0,
                      status: 'ALIVE',
                      location: '',
                      debt: '',
                      notes: '',
                    });
                  });
                  setNewNpcName('');
                  onToast(`Added NPC ${name}.`);
                }}
                className="min-h-[40px] px-4 rounded-xl bg-[var(--surface-alt)] border border-[var(--border)] text-xs font-semibold hover:border-[var(--accent)] cursor-pointer"
              >
                Add NPC
              </button>

              <div className="divide-y divide-[var(--border)]">
                {campaign.npcs.map((n, idx) => (
                  <div key={n.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div className="text-sm text-[var(--text)]">
                      <strong>{n.name}</strong>{' '}
                      <span className="text-xs text-[var(--muted)]">
                        · {n.role} · Trust {n.trust}
                      </span>
                    </div>
                    <button
                      type="button"
                      aria-label={`Delete NPC ${n.name}`}
                      onClick={() =>
                        onUpdateCampaign((d) => {
                          d.npcs.splice(idx, 1);
                        })
                      }
                      className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-[var(--muted)] hover:text-[var(--danger)] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

        {subtab === 'json' && (
          <div className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[var(--text)] m-0">Raw Campaign State JSON</h3>
              <button
                type="button"
                onClick={handleApplyRawJson}
                className="min-h-[36px] px-3.5 rounded-xl bg-[var(--accent)] text-[#0b0d11] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Apply JSON</span>
              </button>
            </div>
            <textarea
              aria-label="Raw campaign JSON editor"
              value={rawJson}
              onChange={(e) => setRawJson(e.target.value)}
              className="w-full min-h-[340px] p-3 rounded-xl bg-[var(--bg)] border border-[var(--border)] font-mono-tab text-xs text-[var(--text)] focus:outline-none focus:border-[var(--accent)]"
            />
          </div>
        )}
      </div>
    </div>
  );
};
