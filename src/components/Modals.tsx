import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  RefreshCw,
  Skull,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  DEFAULT_RULES_MD,
  DEFAULT_WORLD_MD,
  GM_STYLES,
  MODEL_OPTIONS,
  QUICK_NAMES,
  THEME_PRESETS,
  VIBE_CHIPS,
  WORLD_TEMPLATES,
} from '../engine/defaults';
import { testGeminiApiKey } from '../engine/gmClient';
import { clamp, detectActiveWorldTitle, formatClock } from '../engine/rpgEngine';
import { clearApiKey, loadApiKey, MAX_SLOTS, saveApiKey } from '../engine/storage';
import type {
  AppSettings,
  Campaign,
  GeminiModelId,
  GmStyleKey,
  MoodLightingKey,
  ThinkingDepth,
} from '../engine/types';
import { parseWorldGuideLocations } from '../engine/worldAtmosphere';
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
  selectedModel?: GeminiModelId;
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
  selectedModel = 'gemini-4-hydrogen',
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

  useEffect(() => {
    if (open) {
      setMode('fresh');
      setName(QUICK_NAMES[Math.floor(Math.random() * QUICK_NAMES.length)]);
      setVibeId('wildcard');
      setConcept('');
      setHook('');
      setImportNotes('');
    }
  }, [open, slotId, legacyWorld]);

  if (!open) return null;

  const worldTitle = legacyWorld ? legacyWorld.worldName : detectActiveWorldTitle(worldMd);
  const modelLabel =
    MODEL_OPTIONS.find((m) => m.id === selectedModel)?.label.split('—')[0].trim() || 'Gemini';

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
                World Guide: <strong className="text-[var(--accent)]">{worldTitle}</strong> — {modelLabel} will generate your skills, gear, currency, map nodes, theme palette, and opening scene.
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
  onRequestResetWorld?: () => void;
  onRequestResetRules?: () => void;
  onRequestResetAllSaves?: () => void;
  apiKeySaved?: boolean;
  onApiKeyChange?: (hasKey: boolean) => void;
  onToast: (msg: string) => void;
}

const MOOD_OPTIONS: Array<{ id: MoodLightingKey; label: string; hint: string }> = [
  { id: 'auto', label: 'Auto (Reactive)', hint: 'Adapts dynamically to the current turn, time & world' },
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
  apiKeySaved = false,
  onClose,
  onUpdateSettings,
  onSelectPreset,
  onEnableAutoWorldTheme,
  onSyncWorldToActive,
  onExportFullBackup,
  onImportBackup,
  onRequestResetWorld,
  onRequestResetRules,
  onRequestResetAllSaves,
  onApiKeyChange,
  onToast,
}) => {
  const [tab, setTab] = useState<'ai' | 'files' | 'theme' | 'backup'>(initialTab);
  const [pingResult, setPingResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [testingKey, setTestingKey] = useState(false);
  const [apiKeyDraft, setApiKeyDraft] = useState('');
  const [showKey, setShowKey] = useState(false);

  const worldPreview = useMemo(
    () => parseWorldGuideLocations(settings.worldMd, settings.rulesMd),
    [settings.worldMd, settings.rulesMd]
  );

  React.useEffect(() => {
    if (open) {
      setTab(initialTab);
      setApiKeyDraft(loadApiKey());
      setShowKey(false);
      setPingResult(null);
    }
  }, [open, initialTab]);

  if (!open) return null;

  const handleSaveKey = () => {
    const trimmed = apiKeyDraft.trim();
    if (!trimmed) {
      onToast('Paste your Gemini API key before saving.');
      return;
    }
    saveApiKey(trimmed);
    setApiKeyDraft(trimmed);
    setPingResult({ ok: true, message: 'Saved locally in your browser.' });
    onApiKeyChange?.(true);
    onToast('Gemini API key saved locally.');
  };

  const handleClearKey = () => {
    clearApiKey();
    setApiKeyDraft('');
    setPingResult({ ok: false, message: 'API key cleared from this browser.' });
    onApiKeyChange?.(false);
    onToast('Gemini API key cleared.');
  };

  const checkHealth = async () => {
    const keyToTest = apiKeyDraft.trim() || loadApiKey();
    if (!keyToTest) {
      setPingResult({ ok: false, message: 'Enter or save a Gemini API key first.' });
      return;
    }
    setTestingKey(true);
    setPingResult({ ok: true, message: 'Testing Gemini API key...' });
    try {
      const result = await testGeminiApiKey(keyToTest, settings.selectedModel);
      setPingResult({ ok: result.ok, message: result.message });
    } finally {
      setTestingKey(false);
    }
  };

  const uploadMd = (file: File, key: 'rulesMd' | 'worldMd') => {
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result || '');
      onUpdateSettings({ [key]: content });
      if (key === 'worldMd' && hasActiveCampaign && onSyncWorldToActive) {
        onSyncWorldToActive(content);
      } else {
        onToast(`Loaded ${file.name}`);
      }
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
              <div className="rounded-xl bg-[var(--bg)] border border-[var(--border)] p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-sm font-semibold text-[var(--text)] flex items-center gap-1.5">
                      <KeyRound className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
                      <span>Gemini API Key (BYOK)</span>
                    </div>
                    <div className="text-xs text-[var(--muted)] mt-0.5">
                      Runs directly from your browser with no backend required. Stored only in localStorage.
                    </div>
                  </div>
                  <span
                    data-testid="settings-key-status"
                    className={`text-[11px] font-semibold px-2 py-0.5 rounded-md border shrink-0 ${
                      apiKeySaved
                        ? 'text-[var(--success)] border-[var(--success)]/40 bg-[var(--success)]/10'
                        : 'text-[var(--accent)] border-[var(--accent)]/40 bg-[var(--accent)]/10'
                    }`}
                  >
                    {apiKeySaved ? 'Key Saved' : 'Not Set'}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <input
                    type={showKey ? 'text' : 'password'}
                    value={apiKeyDraft}
                    onChange={(e) => setApiKeyDraft(e.target.value)}
                    placeholder="AIza..."
                    autoComplete="off"
                    spellCheck={false}
                    aria-label="Gemini API key"
                    data-testid="settings-api-key-input"
                    className="flex-1 min-w-0 min-h-[40px] px-3 rounded-xl bg-[var(--surface)] border border-[var(--border)] font-mono-tab text-xs text-[var(--text)] focus:outline-none focus:border-[var(--accent)]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowKey((prev) => !prev)}
                    aria-label={showKey ? 'Hide API key' : 'Show API key'}
                    data-testid="settings-toggle-key-vis"
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-[var(--surface-alt)] border border-[var(--border)] text-[var(--muted)] hover:text-[var(--text)] cursor-pointer shrink-0"
                  >
                    {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleSaveKey}
                    data-testid="settings-save-key-btn"
                    className="min-h-[36px] px-3.5 rounded-lg bg-[var(--accent)] text-[#0b0d11] text-xs font-semibold hover:opacity-90 cursor-pointer"
                  >
                    Save Key
                  </button>
                  <button
                    type="button"
                    onClick={handleClearKey}
                    disabled={!apiKeySaved && !apiKeyDraft.trim()}
                    data-testid="settings-clear-key-btn"
                    className="min-h-[36px] px-3 rounded-lg bg-[var(--surface-alt)] border border-[var(--border)] text-xs font-semibold text-[var(--text)] hover:border-[var(--danger)] disabled:opacity-40 cursor-pointer"
                  >
                    Clear
                  </button>
                  <button
                    type="button"
                    disabled={testingKey}
                    onClick={() => void checkHealth()}
                    data-testid="settings-test-key-btn"
                    className="min-h-[36px] px-3 rounded-lg bg-[var(--surface-alt)] border border-[var(--border)] text-xs font-semibold inline-flex items-center gap-1.5 hover:border-[var(--accent)] disabled:opacity-50 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${testingKey ? 'animate-spin' : ''}`} aria-hidden="true" />
                    <span>{testingKey ? 'Testing...' : 'Test API Key'}</span>
                  </button>
                </div>

                <div className="flex flex-col gap-1 pt-0.5 text-[11px] text-[var(--muted)]">
                  <a
                    href="https://aistudio.google.com/app/apikey"
                    target="_blank"
                    rel="noopener noreferrer"
                    data-testid="settings-get-key-link"
                    className="inline-flex items-center gap-1 text-[var(--accent-2)] hover:underline font-semibold w-fit"
                  >
                    <span>Get a free Gemini API key at Google AI Studio</span>
                    <ExternalLink className="w-3 h-3" aria-hidden="true" />
                  </a>
                  <span>
                    Keys are never exported in backups. Avoid saving personal API keys on shared or public computers.
                  </span>
                </div>

                {pingResult && (
                  <div
                    role="status"
                    data-testid="settings-ping-result"
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-mono-tab flex items-center gap-1.5 border ${
                      pingResult.ok
                        ? 'bg-[var(--success)]/10 border-[var(--success)]/40 text-[var(--success)]'
                        : 'bg-[var(--danger)]/10 border-[var(--danger)]/40 text-[#fca5a5]'
                    }`}
                  >
                    {pingResult.ok ? (
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    ) : (
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    )}
                    <span>{pingResult.message}</span>
                  </div>
                )}
              </div>

              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-[var(--muted)]">Gemini AI Model</span>
                <select
                  value={settings.selectedModel}
                  data-testid="settings-model-select"
                  onChange={(e) => onUpdateSettings({ selectedModel: e.target.value as GeminiModelId })}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-sm text-[var(--text)]"
                >
                  {MODEL_OPTIONS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </label>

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
                <div className="rounded-xl bg-[var(--bg)] border border-[var(--accent)]/50 p-3 space-y-2">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[var(--text)]">
                        Apply World Guide to Active Campaign
                      </div>
                      <div className="text-[11px] text-[var(--muted)] mt-0.5">
                        Syncs map regions, currency ({worldPreview.hudConfig.currency1Label}{' '}
                        {worldPreview.hudConfig.currency1Symbol || ''}), HUD labels, palette, and matching rules.
                      </div>
                    </div>
                    <button
                      type="button"
                      data-testid="sync-world-btn"
                      onClick={() => onSyncWorldToActive(settings.worldMd)}
                      className="min-h-[38px] px-3 rounded-xl bg-[var(--accent)] text-[#0b0d11] text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-90 shrink-0 cursor-pointer"
                    >
                      <Globe className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Sync World</span>
                    </button>
                  </div>
                  <div
                    data-testid="world-parse-preview"
                    className="text-[11px] font-mono-tab text-[var(--accent-2)] pt-1.5 border-t border-[var(--border)] flex flex-wrap gap-x-3 gap-y-0.5"
                  >
                    <span>World: {worldPreview.worldName}</span>
                    <span>Regions: {worldPreview.locations.length}</span>
                    <span>
                      Currency: {worldPreview.hudConfig.currency1Label}
                      {worldPreview.hudConfig.currency1Symbol ? ` (${worldPreview.hudConfig.currency1Symbol})` : ''}
                    </span>
                    <span>Threat: {worldPreview.hudConfig.localThreatLabel}</span>
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--muted)]">World Guide (Markdown or Plain Text)</span>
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
                      data-testid="reset-world-md-btn"
                      onClick={() => {
                        if (onRequestResetWorld) {
                          onRequestResetWorld();
                        } else {
                          onUpdateSettings({ worldMd: DEFAULT_WORLD_MD });
                          onToast('Restored default world guide.');
                        }
                      }}
                      className="min-h-[32px] px-2.5 rounded-lg bg-[var(--surface-alt)] border border-[var(--border)] text-xs font-semibold hover:border-[var(--danger)] cursor-pointer"
                    >
                      Reset
                    </button>
                  </div>
                </div>
                <textarea
                  aria-label="World Guide Markdown"
                  value={settings.worldMd}
                  onChange={(e) => onUpdateSettings({ worldMd: e.target.value })}
                  placeholder="# WORLD GUIDE: My World\nCurrency: Dollars ($)\n## Locations\n1. Hub City (Safe Hub, Threat 0/5): Market, Docks."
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
                      data-testid="reset-rules-md-btn"
                      onClick={() => {
                        if (onRequestResetRules) {
                          onRequestResetRules();
                        } else {
                          onUpdateSettings({ rulesMd: DEFAULT_RULES_MD });
                          onToast('Restored default rules.');
                        }
                      }}
                      className="min-h-[32px] px-2.5 rounded-lg bg-[var(--surface-alt)] border border-[var(--border)] text-xs font-semibold hover:border-[var(--danger)] cursor-pointer"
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
                <div className="text-xs font-semibold text-[var(--muted)]">Immersion &amp; Feedback</div>
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    data-testid="settings-action-tray-toggle"
                    checked={settings.showActionTray}
                    onChange={(e) => onUpdateSettings({ showActionTray: e.target.checked })}
                  />
                  <span>Show auto-suggested action tray above composer</span>
                </label>
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.godMode}
                    onChange={(e) => onUpdateSettings({ godMode: e.target.checked })}
                  />
                  <span>God Mode (allow direct stat, skill &amp; item edits)</span>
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
                <div className="text-sm font-semibold text-[var(--text)]">Export &amp; Import Save (.json)</div>
                <p className="m-0 text-xs text-[var(--muted)]">
                  Download all 3 persistent campaign slots plus your custom Rules &amp; World files as one portable JSON save, or restore a previous backup.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    data-testid="settings-export-json-btn"
                    onClick={onExportFullBackup}
                    className="min-h-[40px] px-4 rounded-xl bg-[var(--accent)] text-[#0b0d11] text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-90 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Export Save (.json)</span>
                  </button>
                  <label
                    data-testid="settings-import-json-btn"
                    className="min-h-[40px] px-4 rounded-xl bg-[var(--surface-alt)] border border-[var(--border)] text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Import Save (.json)</span>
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

              {onRequestResetAllSaves && (
                <div className="rounded-xl bg-[var(--bg)] border border-[var(--danger)]/40 p-4 space-y-2.5">
                  <div className="text-sm font-semibold text-[var(--text)]">Reset Local Saves</div>
                  <p className="m-0 text-xs text-[var(--muted)]">
                    Clear all campaign slots and restore the starter adventure. Your API key is preserved.
                  </p>
                  <button
                    type="button"
                    data-testid="settings-reset-all-btn"
                    onClick={onRequestResetAllSaves}
                    className="min-h-[38px] px-3.5 rounded-xl bg-[var(--danger)]/15 border border-[var(--danger)]/50 text-xs font-semibold text-[#fca5a5] hover:bg-[var(--danger)]/25 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Reset All Saves</span>
                  </button>
                </div>
              )}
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
    const max = field === 'localThreat' ? 5 : field === 'harmTier' ? 3 : 999999;
    setValStr(String(clamp(cur + delta, 0, max)));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseInt(valStr.trim(), 10);
    if (!Number.isFinite(parsed)) return;
    const max = field === 'localThreat' ? 5 : field === 'harmTier' ? 3 : 999999;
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

/* --------------------------------------------------------------------------
   FIRST-TIME BYOK GEMINI API KEY SETUP MODAL
   -------------------------------------------------------------------------- */
interface ApiKeySetupModalProps {
  open: boolean;
  hasExistingKey: boolean;
  onSaved: () => void;
  onCleared: () => void;
  onSkip: () => void;
}

export const ApiKeySetupModal: React.FC<ApiKeySetupModalProps> = ({
  open,
  hasExistingKey,
  onSaved,
  onCleared,
  onSkip,
}) => {
  const [draft, setDraft] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      setDraft(loadApiKey());
      setShowKey(false);
      setErrorMsg(null);
    }
  }, [open]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed) {
      setErrorMsg('Please paste your Gemini API key first, or choose Skip for now.');
      return;
    }
    saveApiKey(trimmed);
    onSaved();
  };

  return (
    <div
      data-testid="apikey-setup-modal"
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
    >
      <form
        onSubmit={handleSubmit}
        role="dialog"
        aria-modal="true"
        aria-label="Connect Gemini API Key"
        className="w-full max-w-md rounded-2xl bg-[var(--surface)] border border-[var(--accent)]/60 overflow-hidden shadow-2xl"
      >
        <div className="px-5 py-4 border-b border-[var(--border)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <KeyRound className="w-5 h-5 text-[var(--accent)] shrink-0" aria-hidden="true" />
            <h2 className="font-display text-lg font-semibold text-[var(--text)] m-0">
              Connect Your Gemini API Key
            </h2>
          </div>
          <button
            type="button"
            onClick={onSkip}
            aria-label="Dismiss API key setup"
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <p className="m-0 text-sm text-[var(--text)] leading-relaxed">
            Solo Engine talks directly to Google&apos;s Gemini API from your browser so it runs anywhere—including
            GitHub Pages—with no server needed.
          </p>

          <a
            href="https://aistudio.google.com/app/apikey"
            target="_blank"
            rel="noopener noreferrer"
            data-testid="setup-get-key-link"
            className="w-full min-h-[42px] px-3.5 rounded-xl bg-[var(--surface-alt)] border border-[var(--border)] hover:border-[var(--accent-2)] text-xs font-semibold text-[var(--accent-2)] inline-flex items-center justify-between gap-2 transition-colors"
          >
            <span>Get a free Gemini API key from Google AI Studio</span>
            <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
          </a>

          <div className="space-y-1.5">
            <label htmlFor="setup-gemini-key" className="block text-xs font-semibold text-[var(--muted)]">
              Paste your Gemini API Key
            </label>
            <div className="flex items-center gap-1.5">
              <input
                id="setup-gemini-key"
                type={showKey ? 'text' : 'password'}
                value={draft}
                onChange={(e) => {
                  setDraft(e.target.value);
                  setErrorMsg(null);
                }}
                placeholder="AIza..."
                autoComplete="off"
                spellCheck={false}
                data-testid="setup-api-key-input"
                className="flex-1 min-w-0 min-h-[44px] px-3 rounded-xl bg-[var(--bg)] border border-[var(--border)] font-mono-tab text-xs text-[var(--text)] focus:outline-none focus:border-[var(--accent)]"
              />
              <button
                type="button"
                onClick={() => setShowKey((prev) => !prev)}
                aria-label={showKey ? 'Hide API key' : 'Show API key'}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-[var(--surface-alt)] border border-[var(--border)] text-[var(--muted)] hover:text-[var(--text)] cursor-pointer shrink-0"
              >
                {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {errorMsg && <p className="m-0 text-xs text-[var(--danger)]">{errorMsg}</p>}
          </div>

          <p className="m-0 text-[11px] text-[var(--muted)] leading-relaxed">
            Your key is saved only in this browser&apos;s <span className="font-mono-tab">localStorage</span> and can
            be changed or cleared anytime in Settings. Only save personal keys on your own trusted device.
          </p>
        </div>

        <div className="px-5 py-3.5 border-t border-[var(--border)] bg-[var(--surface-alt)] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onSkip}
              data-testid="setup-skip-btn"
              className="min-h-[40px] px-3.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs font-semibold text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
            >
              Skip for now
            </button>
            {hasExistingKey && (
              <button
                type="button"
                onClick={() => {
                  clearApiKey();
                  setDraft('');
                  onCleared();
                }}
                data-testid="setup-clear-key-btn"
                className="min-h-[40px] px-3 rounded-xl bg-[var(--danger)]/15 border border-[var(--danger)]/50 text-xs font-semibold text-[#fca5a5] cursor-pointer"
              >
                Clear Key
              </button>
            )}
          </div>
          <button
            type="submit"
            data-testid="setup-save-key-btn"
            className="min-h-[40px] px-4 rounded-xl bg-[var(--accent)] text-[#0b0d11] text-xs font-semibold hover:opacity-90 cursor-pointer"
          >
            Save &amp; Play
          </button>
        </div>
      </form>
    </div>
  );
};

/* --------------------------------------------------------------------------
   CONFIRMATION MODAL (Undo, Reset World/Rules, Reset Saves, Destructive Actions)
   -------------------------------------------------------------------------- */
export interface ConfirmModalProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'accent';
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'danger',
  onConfirm,
  onCancel,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div
      data-testid="confirm-modal"
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`w-full max-w-sm rounded-2xl bg-[var(--surface)] border overflow-hidden shadow-2xl ${
          tone === 'danger' ? 'border-[var(--danger)]/60' : 'border-[var(--accent)]/60'
        }`}
      >
        <div className="px-5 py-3.5 border-b border-[var(--border)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle
              className={`w-4 h-4 shrink-0 ${
                tone === 'danger' ? 'text-[var(--danger)]' : 'text-[var(--accent)]'
              }`}
              aria-hidden="true"
            />
            <h2 className="font-display text-base font-semibold text-[var(--text)] m-0 truncate">
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close confirmation dialog"
            className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5">
          <p className="m-0 text-sm text-[var(--text)]/90 leading-relaxed">{message}</p>
        </div>

        <div className="px-5 py-3 border-t border-[var(--border)] bg-[var(--surface-alt)] flex items-center justify-end gap-2">
          <button
            type="button"
            data-testid="confirm-modal-cancel"
            onClick={onCancel}
            className="min-h-[38px] px-4 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)] cursor-pointer"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            data-testid="confirm-modal-confirm"
            onClick={onConfirm}
            className={`min-h-[38px] px-4 rounded-xl text-xs font-semibold cursor-pointer ${
              tone === 'danger'
                ? 'bg-[var(--danger)] text-white hover:opacity-90'
                : 'bg-[var(--accent)] text-[#0b0d11] hover:opacity-90'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};


