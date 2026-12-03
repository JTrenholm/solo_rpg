import React, { useState } from 'react';
import { Download, Globe, RefreshCw, Skull, Sparkles, Upload, X } from 'lucide-react';
import {
  DEFAULT_RULES_MD,
  DEFAULT_WORLD_MD,
  GM_STYLES,
  QUICK_NAMES,
  THEME_PRESETS,
  VIBE_CHIPS,
  WORLD_TEMPLATES,
} from '../engine/defaults';
import { clamp, detectActiveWorldTitle, formatClock } from '../engine/rpgEngine';
import { MAX_SLOTS } from '../engine/storage';
import type {
  AppSettings,
  Campaign,
  GmStyleKey,
  MoodLightingKey,
  ThinkingDepth,
} from '../engine/types';
import { PWAInstallButton } from './PWAInstallButton';

/* --------------------------------------------------------------------------
   ROSTER MODAL (3 PERSISTENT SLOTS)
   -------------------------------------------------------------------------- */
interface RosterModalProps {
  open: boolean;
  slots: Record<number, Campaign>;
  activeSlotId: number | null;
  worldTitle: string;
  onClose: () => void;
  onLoadSlot: (slotId: number) => void;
  onOpenCreator: (slotId: number, legacy?: Campaign) => void;
  onExportSlot: (slotId: number) => void;
  onWipeSlot: (slotId: number) => void;
  onImportBackup: (file: File) => void;
  onOpenWorldFiles: () => void;
}

export const RosterModal: React.FC<RosterModalProps> = ({
  open,
  slots,
  activeSlotId,
  worldTitle,
  onClose,
  onLoadSlot,
  onOpenCreator,
  onExportSlot,
  onWipeSlot,
  onImportBackup,
  onOpenWorldFiles,
}) => {
  const [confirmWipeId, setConfirmWipeId] = useState<number | null>(null);
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Character Roster"
        className="w-full max-w-lg max-h-[90dvh] rounded-2xl bg-[var(--surface)] border border-[var(--border)] flex flex-col overflow-hidden shadow-2xl"
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--border)]">
          <h2 className="font-display text-lg font-semibold text-[var(--text)] m-0">
            Character Roster (3 Slots)
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Roster"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {Array.from({ length: MAX_SLOTS }, (_, idx) => idx + 1).map((slotId) => {
            const s = slots[slotId];
            if (!s) {
              return (
                <div
                  key={slotId}
                  className="rounded-xl bg-[var(--bg)] border border-[var(--border)] p-4 space-y-2.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-[var(--text)]">Slot {slotId} · Empty</span>
                    <span className="text-xs text-[var(--muted)]">Available</span>
                  </div>
                  <p className="m-0 text-xs text-[var(--muted)]">
                    Launch a new adventure in {worldTitle}.
                  </p>
                  <button
                    type="button"
                    onClick={() => onOpenCreator(slotId)}
                    className="min-h-[40px] px-4 rounded-xl bg-[var(--accent)] text-[#0b0d11] text-xs font-semibold hover:opacity-90 cursor-pointer"
                  >
                    Create Character
                  </button>
                </div>
              );
            }

            const isAct = slotId === activeSlotId;
            const dead = s.status === 'DEAD';
            return (
              <div
                key={slotId}
                className={`rounded-xl bg-[var(--bg)] border p-4 space-y-2.5 ${
                  dead
                    ? 'border-[var(--danger)]/60'
                    : isAct
                      ? 'border-[var(--accent)]'
                      : 'border-[var(--border)]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-sm font-semibold text-[var(--text)]">
                      Slot {slotId}: {s.character.name}
                      {s.character.alias ? ` "${s.character.alias}"` : ''}
                    </div>
                    <div className="text-xs text-[var(--muted)] mt-0.5 font-mono-tab">
                      {s.worldName} · {s.character.tier} · Turn {s.turnCount} · {formatClock(s.clock)}
                    </div>
                  </div>
                  <span
                    className={`text-xs font-semibold shrink-0 ${
                      dead
                        ? 'text-[var(--danger)]'
                        : isAct
                          ? 'text-[var(--accent)]'
                          : 'text-[var(--success)]'
                    }`}
                  >
                    {dead ? 'Fallen' : isAct ? 'Active' : 'Alive'}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {!isAct ? (
                    <button
                      type="button"
                      onClick={() => onLoadSlot(slotId)}
                      className="min-h-[38px] px-3.5 rounded-xl bg-[var(--accent)] text-[#0b0d11] text-xs font-semibold cursor-pointer"
                    >
                      Load Slot
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={onClose}
                      className="min-h-[38px] px-3.5 rounded-xl bg-[var(--surface-alt)] border border-[var(--border)] text-xs font-semibold text-[var(--text)] cursor-pointer"
                    >
                      Resume
                    </button>
                  )}
                  {dead && (
                    <button
                      type="button"
                      onClick={() => onOpenCreator(slotId, s)}
                      className="min-h-[38px] px-3.5 rounded-xl bg-[var(--accent)] text-[#0b0d11] text-xs font-semibold cursor-pointer"
                    >
                      New Hero in Same World
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onExportSlot(slotId)}
                    className="min-h-[38px] px-3 rounded-xl bg-[var(--surface-alt)] border border-[var(--border)] text-xs font-semibold text-[var(--text)] cursor-pointer"
                  >
                    Export JSON
                  </button>

                  {confirmWipeId === slotId ? (
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmWipeId(null);
                        onWipeSlot(slotId);
                      }}
                      className="min-h-[38px] px-3 rounded-xl bg-[var(--danger)] text-white text-xs font-semibold cursor-pointer"
                    >
                      Confirm Wipe
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmWipeId(slotId)}
                      className="min-h-[38px] px-3 rounded-xl bg-[var(--danger)]/15 border border-[var(--danger)]/50 text-xs font-semibold text-[#fca5a5] cursor-pointer"
                    >
                      Wipe
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="px-5 py-3 border-t border-[var(--border)] bg-[var(--surface-alt)] flex items-center justify-between gap-2 flex-wrap">
          <button
            type="button"
            onClick={onOpenWorldFiles}
            className="min-h-[38px] px-3.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)] cursor-pointer"
          >
            Rules & World Files
          </button>
          <label className="min-h-[38px] px-3.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)] inline-flex items-center gap-1.5 cursor-pointer">
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Import JSON</span>
            <input
              type="file"
              accept=".json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onImportBackup(file);
                e.target.value = '';
              }}
            />
          </label>
        </div>
      </div>
    </div>
  );
};

/* --------------------------------------------------------------------------
   CHARACTER CREATOR / IMPORT NOTES MODAL
   -------------------------------------------------------------------------- */
interface CreatorModalProps {
  open: boolean;
  slotId: number;
  legacyWorld: Campaign | null;
  worldMd: string;
  isBusy: boolean;
  onClose: () => void;
  onLaunch: (payload: {
    mode: 'fresh' | 'import';
    name: string;
    vibeId: string;
    concept: string;
    hook: string;
    importNotes: string;
  }) => void;
}

export const CreatorModal: React.FC<CreatorModalProps> = ({
  open,
  slotId,
  legacyWorld,
  worldMd,
  isBusy,
  onClose,
  onLaunch,
}) => {
  const [mode, setMode] = useState<'fresh' | 'import'>('fresh');
  const [name, setName] = useState(() => QUICK_NAMES[Math.floor(Math.random() * QUICK_NAMES.length)]);
  const [vibeId, setVibeId] = useState('wildcard');
  const [concept, setConcept] = useState('');
  const [hook, setHook] = useState('');
  const [importNotes, setImportNotes] = useState('');

  if (!open) return null;

  const worldTitle = legacyWorld ? legacyWorld.worldName : detectActiveWorldTitle(worldMd);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="New Character"
        className="w-full max-w-lg max-h-[90dvh] rounded-2xl bg-[var(--surface)] border border-[var(--border)] flex flex-col overflow-hidden shadow-2xl"
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--border)]">
          <h2 className="font-display text-lg font-semibold text-[var(--text)] m-0">
            {legacyWorld ? `New Hero in ${legacyWorld.worldName}` : `New Character · Slot ${slotId}`}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close creator"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-5 py-2.5 border-b border-[var(--border)] bg-[var(--surface-alt)] flex gap-2">
          <button
            type="button"
            onClick={() => setMode('fresh')}
            className={`min-h-[36px] px-3.5 rounded-lg text-xs font-semibold cursor-pointer ${
              mode === 'fresh'
                ? 'bg-[var(--accent)] text-[#0b0d11]'
                : 'bg-[var(--bg)] border border-[var(--border)] text-[var(--muted)]'
            }`}
          >
            Quick Create
          </button>
          <button
            type="button"
            onClick={() => setMode('import')}
            className={`min-h-[36px] px-3.5 rounded-lg text-xs font-semibold cursor-pointer ${
              mode === 'import'
                ? 'bg-[var(--accent)] text-[#0b0d11]'
                : 'bg-[var(--bg)] border border-[var(--border)] text-[var(--muted)]'
            }`}
          >
            Import Prior Notes
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {mode === 'fresh' ? (
            <>
              <p className="m-0 text-xs text-[var(--muted)]">
                World Guide: <strong className="text-[var(--accent)]">{worldTitle}</strong> — Gemini 4 will generate your skills, gear, map nodes, theme palette, and opening scene.
              </p>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[var(--muted)]" htmlFor="creator-name">
                  Character Name
                </label>
                <div className="flex gap-2">
                  <input
                    id="creator-name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="flex-1 min-h-[42px] px-3 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-sm text-[var(--text)] focus:outline-none focus:border-[var(--accent)]"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setName(QUICK_NAMES[Math.floor(Math.random() * QUICK_NAMES.length)])
                    }
                    className="min-h-[42px] px-3 rounded-xl bg-[var(--surface-alt)] border border-[var(--border)] text-xs font-semibold hover:border-[var(--accent)] cursor-pointer"
                  >
                    Random
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-[var(--muted)]">Archetype / Playstyle</div>
                <div className="flex flex-wrap gap-2">
                  {VIBE_CHIPS.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setVibeId(v.id)}
                      className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                        v.id === vibeId
                          ? 'bg-[var(--accent)] text-[#0b0d11]'
                          : 'bg-[var(--bg)] border border-[var(--border)] text-[var(--text)] hover:border-[var(--accent)]'
                      }`}
                    >
                      {v.label}
                    </button>
                  ))}
                </div>
              </div>

              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-[var(--muted)]">
                  Concept / Background (Optional)
                </span>
                <input
                  value={concept}
                  onChange={(e) => setConcept(e.target.value)}
                  placeholder="e.g., Disgraced tunnel-scout looking for one big score"
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-sm text-[var(--text)] focus:outline-none focus:border-[var(--accent)]"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-[var(--muted)]">
                  Starting Hook (Optional)
                </span>
                <input
                  value={hook}
                  onChange={(e) => setHook(e.target.value)}
                  placeholder="Leave blank to let the World Guide pick a Day 1 hook"
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-sm text-[var(--text)] focus:outline-none focus:border-[var(--accent)]"
                />
              </label>
            </>
          ) : (
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-[var(--muted)]">
                Paste Existing Character Sheet or Session Recap
              </span>
              <textarea
                value={importNotes}
                onChange={(e) => setImportNotes(e.target.value)}
                placeholder="Paste your character stats, gear, NPCs, location, and what happened last..."
                className="w-full min-h-[220px] p-3 rounded-xl bg-[var(--bg)] border border-[var(--border)] font-mono-tab text-xs text-[var(--text)] focus:outline-none focus:border-[var(--accent)]"
              />
            </label>
          )}
        </div>

        <div className="px-5 py-3 border-t border-[var(--border)] bg-[var(--surface-alt)] flex items-center justify-end gap-2">
          <button
            type="button"
            disabled={isBusy}
            onClick={onClose}
            className="min-h-[42px] px-4 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-sm font-semibold text-[var(--text)] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={isBusy || (mode === 'import' && !importNotes.trim())}
            onClick={() => onLaunch({ mode, name: name.trim() || 'Rowan Vale', vibeId, concept, hook, importNotes })}
            className="min-h-[42px] px-5 rounded-xl bg-[var(--accent)] text-[#0b0d11] text-sm font-semibold inline-flex items-center gap-2 hover:opacity-90 disabled:opacity-50 cursor-pointer"
          >
            <Sparkles className="w-4 h-4" aria-hidden="true" />
            <span>{isBusy ? 'Generating World...' : 'Launch Campaign'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

/* --------------------------------------------------------------------------
   SETTINGS MODAL (AI GM TUNING, RULES/WORLD FILES, THEME, BACKUP)
   -------------------------------------------------------------------------- */
interface SettingsModalProps {
  open: boolean;
  initialTab: 'ai' | 'files' | 'theme' | 'backup';
  settings: AppSettings;
  hasActiveCampaign?: boolean;
  onClose: () => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onSelectPreset?: (presetKey: string) => void;
  onEnableAutoWorldTheme?: (enabled: boolean) => void;
  onSyncWorldToActive?: (worldMdOverride?: string) => void;
  onExportFullBackup: () => void;
  onImportBackup: (file: File) => void;
  onToast: (msg: string) => void;
}

const MOOD_OPTIONS: Array<{ id: MoodLightingKey; label: string; hint: string }> = [
  { id: 'auto', label: 'Auto (Reactive)', hint: 'Adapts to scene, time & world' },
  { id: 'firelight', label: 'Firelight', hint: 'Warm hearth & night shadows' },
  { id: 'neon', label: 'Neon Glow', hint: 'Cyan & magenta city wash' },
  { id: 'stealth', label: 'Stealth', hint: 'Deep shadow vignette' },
  { id: 'tense', label: 'Tense', hint: 'Amber pressure rim' },
  { id: 'combat', label: 'Combat', hint: 'Crimson danger pulse' },
  { id: 'starlight', label: 'Starlight', hint: 'Cold orbital glow' },
  { id: 'calm', label: 'Calm', hint: 'Subtle ambient glow' },
  { id: 'off', label: 'Off', hint: 'No ambient lighting overlay' },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  initialTab,
  settings,
  hasActiveCampaign = false,
  onClose,
  onUpdateSettings,
  onSelectPreset,
  onEnableAutoWorldTheme,
  onSyncWorldToActive,
  onExportFullBackup,
  onImportBackup,
  onToast,
}) => {
  const [tab, setTab] = useState<'ai' | 'files' | 'theme' | 'backup'>(initialTab);
  const [pingResult, setPingResult] = useState<string | null>(null);

  React.useEffect(() => {
    if (open) setTab(initialTab);
  }, [open, initialTab]);

  if (!open) return null;

  const checkHealth = async () => {
    setPingResult('Checking AI connection...');
    try {
      const res = await fetch('/api/gm/health');
      const data = (await res.json()) as { ok?: boolean; configured?: boolean; playModel?: string };
      if (data.ok && data.configured) {
        setPingResult(`Connected · Ready (${data.playModel || 'Gemini 4 Flash'})`);
      } else {
        setPingResult('Server reachable, awaiting Gemini key in Settings > Secrets.');
      }
    } catch {
      setPingResult('Could not reach server route.');
    }
  };

  const uploadMd = (file: File, key: 'rulesMd' | 'worldMd') => {
    const reader = new FileReader();
    reader.onload = () => {
      onUpdateSettings({ [key]: String(reader.result || '') });
      onToast(`Loaded ${file.name}`);
    };
    reader.readAsText(file);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Settings and World Files"
        className="w-full max-w-lg max-h-[90dvh] rounded-2xl bg-[var(--surface)] border border-[var(--border)] flex flex-col overflow-hidden shadow-2xl"
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--border)]">
          <h2 className="font-display text-lg font-semibold text-[var(--text)] m-0">
            Settings & World Files
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-4 py-2.5 border-b border-[var(--border)] bg-[var(--surface-alt)] flex gap-1.5 overflow-x-auto">
          {(
            [
              ['ai', 'AI Director'],
              ['files', 'Rules & World'],
              ['theme', 'Theme & Feel'],
              ['backup', 'Backup & App'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${
                tab === id
                  ? 'bg-[var(--accent)] text-[#0b0d11]'
                  : 'bg-[var(--bg)] border border-[var(--border)] text-[var(--muted)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {tab === 'ai' && (
            <>
              <div className="rounded-xl bg-[var(--bg)] border border-[var(--border)] p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-semibold text-[var(--text)]">Built-in Gemini 4 Engine</div>
                    <div className="text-xs text-[var(--muted)]">
                      Server-managed streaming turns with automatic background memory compression.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void checkHealth()}
                    className="min-h-[36px] px-3 rounded-lg bg-[var(--surface-alt)] border border-[var(--border)] text-xs font-semibold inline-flex items-center gap-1.5 hover:border-[var(--accent)] cursor-pointer shrink-0"
                  >
                    <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Test</span>
                  </button>
                </div>
                {pingResult && <div className="text-xs font-mono-tab text-[var(--accent-2)]">{pingResult}</div>}
              </div>

              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-[var(--muted)]">GM Narration Style</span>
                <select
                  value={settings.gmStyle}
                  onChange={(e) => onUpdateSettings({ gmStyle: e.target.value as GmStyleKey })}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-sm text-[var(--text)]"
                >
                  {Object.entries(GM_STYLES).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-[var(--muted)]">GM Reasoning Depth</span>
                <select
                  value={settings.thinkingDepth}
                  onChange={(e) => onUpdateSettings({ thinkingDepth: e.target.value as ThinkingDepth })}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-sm text-[var(--text)]"
                >
                  <option value="LOW">Low — Fastest Turn Streaming (Recommended)</option>
                  <option value="MEDIUM">Medium — Deeper Tactical & Plot Continuity</option>
                  <option value="HIGH">High — Maximum Reasoning for Complex Mysteries</option>
                </select>
              </label>

              <div className="space-y-2.5 pt-1 text-sm text-[var(--text)]">
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.autoHighCombat}
                    onChange={(e) => onUpdateSettings({ autoHighCombat: e.target.checked })}
                  />
                  <span>Boost reasoning automatically during Tactical Combat</span>
                </label>
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.streamEnabled}
                    onChange={(e) => onUpdateSettings({ streamEnabled: e.target.checked })}
                  />
                  <span>Live token-by-token narrative streaming</span>
                </label>
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.compactMode}
                    onChange={(e) => onUpdateSettings({ compactMode: e.target.checked })}
                  />
                  <span>Compact state snapshot (faster turns & cleaner memory)</span>
                </label>
              </div>
            </>
          )}

          {tab === 'files' && (
            <>
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--muted)]">Quick World Presets</span>
                  <span className="text-[11px] text-[var(--muted)]">Adapts map, palette & mood</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {WORLD_TEMPLATES.map((tpl) => {
                    const isCurrent = detectActiveWorldTitle(settings.worldMd)
                      .toLowerCase()
                      .includes(tpl.label.split('&')[0].trim().toLowerCase());
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        data-testid={`world-tpl-${tpl.id}`}
                        onClick={() => {
                          onUpdateSettings({ worldMd: tpl.worldMd, allowSessionTheme: true });
                          if (hasActiveCampaign && onSyncWorldToActive) {
                            onSyncWorldToActive(tpl.worldMd);
                          } else {
                            onToast(`Loaded ${tpl.label} world guide.`);
                          }
                        }}
                        className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                          isCurrent
                            ? 'bg-[var(--accent)]/12 border-[var(--accent)]'
                            : 'bg-[var(--bg)] border-[var(--border)] hover:border-[var(--accent)]'
                        }`}
                      >
                        <div className="text-xs font-semibold text-[var(--text)] truncate">{tpl.label}</div>
                        <div className="text-[11px] text-[var(--muted)] mt-0.5">{tpl.genreLabel}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {hasActiveCampaign && onSyncWorldToActive && (
                <div className="rounded-xl bg-[var(--bg)] border border-[var(--accent)]/50 p-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[var(--text)]">
                      Apply World Guide to Active Campaign
                    </div>
                    <div className="text-[11px] text-[var(--muted)] mt-0.5">
                      Updates map regions, genre cartography, HUD labels, and reactive color palette immediately.
                    </div>
                  </div>
                  <button
                    type="button"
                    data-testid="sync-world-btn"
                    onClick={() => onSyncWorldToActive(settings.worldMd)}
                    className="min-h-[38px] px-3 rounded-xl bg-[var(--accent)] text-[#0b0d11] text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-90 shrink-0 cursor-pointer"
                  >
                    <Globe className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Sync Map</span>
                  </button>
                </div>
              )}

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--muted)]">World Guide (Markdown)</span>
                  <div className="flex gap-1.5">
                    <label className="min-h-[32px] px-2.5 rounded-lg bg-[var(--surface-alt)] border border-[var(--border)] text-xs font-semibold inline-flex items-center cursor-pointer">
                      Upload .md
                      <input
                        type="file"
                        accept=".md,.txt"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) uploadMd(f, 'worldMd');
                          e.target.value = '';
                        }}
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateSettings({ worldMd: DEFAULT_WORLD_MD });
                        onToast('Restored default world guide.');
                      }}
                      className="min-h-[32px] px-2.5 rounded-lg bg-[var(--surface-alt)] border border-[var(--border)] text-xs font-semibold cursor-pointer"
                    >
                      Reset
                    </button>
                  </div>
                </div>
                <textarea
                  aria-label="World Guide Markdown"
                  value={settings.worldMd}
                  onChange={(e) => onUpdateSettings({ worldMd: e.target.value })}
                  className="w-full min-h-[150px] p-3 rounded-xl bg-[var(--bg)] border border-[var(--border)] font-mono-tab text-xs text-[var(--text)]"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--muted)]">Rules File (Markdown)</span>
                  <div className="flex gap-1.5">
                    <label className="min-h-[32px] px-2.5 rounded-lg bg-[var(--surface-alt)] border border-[var(--border)] text-xs font-semibold inline-flex items-center cursor-pointer">
                      Upload .md
                      <input
                        type="file"
                        accept=".md,.txt"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) uploadMd(f, 'rulesMd');
                          e.target.value = '';
                        }}
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateSettings({ rulesMd: DEFAULT_RULES_MD });
                        onToast('Restored default rules.');
                      }}
                      className="min-h-[32px] px-2.5 rounded-lg bg-[var(--surface-alt)] border border-[var(--border)] text-xs font-semibold cursor-pointer"
                    >
                      Reset
                    </button>
                  </div>
                </div>
                <textarea
                  aria-label="Rules Markdown"
                  value={settings.rulesMd}
                  onChange={(e) => onUpdateSettings({ rulesMd: e.target.value })}
                  className="w-full min-h-[140px] p-3 rounded-xl bg-[var(--bg)] border border-[var(--border)] font-mono-tab text-xs text-[var(--text)]"
                />
              </div>
            </>
          )}

          {tab === 'theme' && (
            <>
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-[var(--muted)]">Palette Preset</div>
                  <span className="text-[11px] text-[var(--muted)]">
                    {settings.allowSessionTheme ? 'Auto-matched to world' : 'Manual preset active'}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {Object.entries(THEME_PRESETS).map(([k, t]) => {
                    const isSelected = !settings.allowSessionTheme && settings.fallbackTheme === k;
                    return (
                      <button
                        key={k}
                        type="button"
                        data-testid={`palette-preset-${k}`}
                        onClick={() => {
                          if (onSelectPreset) {
                            onSelectPreset(k);
                          } else {
                            onUpdateSettings({ fallbackTheme: k, allowSessionTheme: false });
                          }
                        }}
                        className={`min-h-[38px] px-3 rounded-xl bg-[var(--bg)] border text-xs font-semibold inline-flex items-center gap-2 cursor-pointer ${
                          isSelected
                            ? 'border-[var(--accent)] text-[var(--text)]'
                            : 'border-[var(--border)] text-[var(--muted)] hover:text-[var(--text)]'
                        }`}
                      >
                        <span
                          className="w-3 h-3 rounded-full shrink-0"
                          style={{ backgroundColor: t.accent }}
                          aria-hidden="true"
                        />
                        <span>{t.name}</span>
                      </button>
                    );
                  })}
                </div>
                <label className="flex items-center gap-2.5 text-sm text-[var(--text)] pt-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.allowSessionTheme}
                    onChange={(e) => {
                      if (onEnableAutoWorldTheme) {
                        onEnableAutoWorldTheme(e.target.checked);
                      } else {
                        onUpdateSettings({ allowSessionTheme: e.target.checked });
                      }
                    }}
                  />
                  <span>Auto-match color palette to active World Guide</span>
                </label>
              </div>

              <div className="pt-3 border-t border-[var(--border)] space-y-2.5">
                <div className="text-xs font-semibold text-[var(--muted)]">Mood Lighting</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {MOOD_OPTIONS.map((m) => {
                    const active = settings.moodLighting === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        data-testid={`mood-opt-${m.id}`}
                        onClick={() => onUpdateSettings({ moodLighting: m.id })}
                        title={m.hint}
                        className={`min-h-[38px] px-2.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                          active
                            ? 'bg-[var(--accent)] text-[#0b0d11] border-[var(--accent)]'
                            : 'bg-[var(--bg)] border-[var(--border)] text-[var(--muted)] hover:text-[var(--text)]'
                        }`}
                      >
                        {m.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-3 border-t border-[var(--border)] space-y-2.5 text-sm text-[var(--text)]">
                <div className="text-xs font-semibold text-[var(--muted)]">Immersion & Feedback</div>
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.godMode}
                    onChange={(e) => onUpdateSettings({ godMode: e.target.checked })}
                  />
                  <span>God Mode (allow direct stat, skill & item edits)</span>
                </label>
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.soundEnabled}
                    onChange={(e) => onUpdateSettings({ soundEnabled: e.target.checked })}
                  />
                  <span>Dice roll & notification audio cues</span>
                </label>
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.hapticsEnabled}
                    onChange={(e) => onUpdateSettings({ hapticsEnabled: e.target.checked })}
                  />
                  <span>Mobile haptic vibration on rolls</span>
                </label>
              </div>
            </>
          )}

          {tab === 'backup' && (
            <div className="space-y-4">
              <div className="rounded-xl bg-[var(--bg)] border border-[var(--border)] p-4 space-y-3">
                <div className="text-sm font-semibold text-[var(--text)]">Mobile App Install (PWA)</div>
                <p className="m-0 text-xs text-[var(--muted)] leading-relaxed">
                  Install Solo Engine onto your Android or iPhone home screen for full-screen standalone play with offline IndexedDB saves.
                </p>
                <PWAInstallButton />
              </div>

              <div className="rounded-xl bg-[var(--bg)] border border-[var(--border)] p-4 space-y-3">
                <div className="text-sm font-semibold text-[var(--text)]">Export & Restore Saves</div>
                <p className="m-0 text-xs text-[var(--muted)]">
                  Download all 3 persistent campaign slots plus your custom Rules & World markdown as one portable JSON file.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={onExportFullBackup}
                    className="min-h-[40px] px-4 rounded-xl bg-[var(--accent)] text-[#0b0d11] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Export Full Backup</span>
                  </button>
                  <label className="min-h-[40px] px-4 rounded-xl bg-[var(--surface-alt)] border border-[var(--border)] text-xs font-semibold text-[var(--text)] inline-flex items-center gap-1.5 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Import Backup</span>
                    <input
                      type="file"
                      accept=".json"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) onImportBackup(file);
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

/* --------------------------------------------------------------------------
   QUICK HUD STAT ADJUSTER MODAL (Replaces window.prompt)
   -------------------------------------------------------------------------- */
export type QuickStatField = 'currency1' | 'currency2' | 'localThreat' | 'harmTier';

interface QuickStatModalProps {
  field: QuickStatField | null;
  campaign: Campaign | null;
  onClose: () => void;
  onSave: (field: QuickStatField, nextValue: number) => void;
}

export const QuickStatModal: React.FC<QuickStatModalProps> = ({
  field,
  campaign,
  onClose,
  onSave,
}) => {
  const currentVal = field && campaign ? campaign.character[field] : 0;
  const [valStr, setValStr] = useState(String(currentVal));

  React.useEffect(() => {
    if (field && campaign) setValStr(String(campaign.character[field]));
  }, [field, campaign]);

  if (!field || !campaign) return null;

  const h = campaign.hudConfig;
  const titles: Record<QuickStatField, string> = {
    currency1: `Adjust ${h.currency1Label}`,
    currency2: `Adjust ${h.currency2Label}`,
    localThreat: `Adjust ${h.localThreatLabel} (0–5)`,
    harmTier: 'Adjust Harm Tier (0=OK, 1=Scuffed, 2=Wounded, 3=Critical)',
  };

  const applyDelta = (delta: number) => {
    const cur = parseInt(valStr || '0', 10) || 0;
    const max = field === 'localThreat' ? 5 : field === 'harmTier' ? 4 : 999999;
    setValStr(String(clamp(cur + delta, 0, max)));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseInt(valStr.trim(), 10);
    if (!Number.isFinite(parsed)) return;
    const max = field === 'localThreat' ? 5 : field === 'harmTier' ? 4 : 999999;
    onSave(field, clamp(parsed, 0, max));
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <form
        onSubmit={handleSubmit}
        role="dialog"
        aria-modal="true"
        aria-label={titles[field]}
        className="w-full max-w-sm rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-5 space-y-4 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <h3 className="font-display text-base font-semibold text-[var(--text)] m-0">
            {titles[field]}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close stat editor"
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[var(--muted)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <input
          type="number"
          value={valStr}
          onChange={(e) => setValStr(e.target.value)}
          aria-label="Stat value"
          className="w-full min-h-[46px] px-4 rounded-xl bg-[var(--bg)] border border-[var(--border)] font-mono-tab text-xl font-bold text-[var(--text)] focus:outline-none focus:border-[var(--accent)]"
        />

        <div className="grid grid-cols-4 gap-2">
          {(field === 'currency1' || field === 'currency2' ? [-10, -1, 1, 10] : [-1, 1]).map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => applyDelta(d)}
              className="min-h-[38px] rounded-lg bg-[var(--surface-alt)] border border-[var(--border)] font-mono-tab text-xs font-semibold hover:border-[var(--accent)] cursor-pointer"
            >
              {d > 0 ? `+${d}` : d}
            </button>
          ))}
        </div>

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 rounded-xl bg-[var(--surface-alt)] border border-[var(--border)] text-xs font-semibold cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="min-h-[40px] px-5 rounded-xl bg-[var(--accent)] text-[#0b0d11] text-xs font-semibold cursor-pointer"
          >
            Save
          </button>
        </div>
      </form>
    </div>
  );
};

/* --------------------------------------------------------------------------
   PERMADEATH MODAL
   -------------------------------------------------------------------------- */
interface DeathModalProps {
  open: boolean;
  campaign: Campaign | null;
  onWipe: () => void;
  onLegacy: () => void;
  onClose: () => void;
}

export const DeathModal: React.FC<DeathModalProps> = ({
  open,
  campaign,
  onWipe,
  onLegacy,
  onClose,
}) => {
  if (!open || !campaign) return null;
  const ob = campaign.obituary || {
    name: campaign.character.name,
    alias: campaign.character.alias,
    worldName: campaign.worldName,
    tier: campaign.character.tier,
    daysSurvived: campaign.clock.day,
    turnsPlayed: campaign.turnCount,
    finalCash: '',
    cause: 'Fell in battle.',
    highlights: [],
    diedAt: '',
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Character Fallen"
        className="w-full max-w-md rounded-2xl bg-[var(--surface)] border border-[var(--danger)]/60 overflow-hidden shadow-2xl"
      >
        <div className="px-5 py-3.5 border-b border-[var(--border)] flex items-center justify-between">
          <div className="flex items-center gap-2 text-[var(--danger)] font-display font-semibold text-lg">
            <Skull className="w-5 h-5" aria-hidden="true" />
            <span>Character Fallen</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close obituary"
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[var(--muted)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3 text-sm">
          <div className="font-display text-lg font-semibold text-[var(--text)]">
            {ob.name} {ob.alias ? `"${ob.alias}"` : ''}
          </div>
          <p className="m-0 text-[var(--text)]">
            <strong className="text-[var(--danger)]">Cause:</strong> {ob.cause}
          </p>
          <div className="text-xs text-[var(--muted)] font-mono-tab">
            {ob.worldName} · {ob.tier} · Survived {ob.daysSurvived}d / {ob.turnsPlayed} turns
          </div>
          {ob.highlights.length > 0 && (
            <ul className="list-disc pl-5 text-xs text-[var(--muted)] space-y-1">
              {ob.highlights.map((h, i) => (
                <li key={i}>{h}</li>
              ))}
            </ul>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-[var(--border)] bg-[var(--surface-alt)] flex flex-wrap justify-end gap-2">
          <button
            type="button"
            onClick={onWipe}
            className="min-h-[40px] px-4 rounded-xl bg-[var(--danger)]/15 border border-[var(--danger)]/50 text-xs font-semibold text-[#fca5a5] cursor-pointer"
          >
            Wipe World & Free Slot
          </button>
          <button
            type="button"
            onClick={onLegacy}
            className="min-h-[40px] px-4 rounded-xl bg-[var(--accent)] text-[#0b0d11] text-xs font-semibold cursor-pointer"
          >
            Roll New Hero in Same World
          </button>
        </div>
      </div>
    </div>
  );
};
