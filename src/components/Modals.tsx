import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookmarkPlus,
  CheckCircle2,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Lock,
  RefreshCw,
  Skull,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  CAMPAIGN_SCOPES,
  CAMPAIGN_SCOPE_ORDER,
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
import {
  adjustCustomSkill,
  allocateSkillsFromArchetype,
  buildInitialCustomSkills,
  clamp,
  detectActiveWorldTitle,
  detectDefaultScopeFromWorldMd,
  formatClock,
  getCustomSkillsRemaining,
  resetCustomSkills,
  WORLD_FORGE_TONES,
  type CreatorCustomSkillsState,
} from '../engine/rpgEngine';
import { clearApiKey, loadApiKey, MAX_SLOTS, saveApiKey } from '../engine/storage';
import type {
  AppSettings,
  Campaign,
  CampaignScope,
  GeminiModelId,
  GmStyleKey,
  MoodLightingKey,
  SkillEntry,
  ThinkingDepth,
} from '../engine/types';
import { adaptRulesIfAutoManaged, parseWorldGuideLocations } from '../engine/worldAtmosphere';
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
  onSaveCheckpoint?: () => void;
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
  onSaveCheckpoint,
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
                    <>
                      <button
                        type="button"
                        onClick={onClose}
                        className="min-h-[38px] px-3.5 rounded-xl bg-[var(--surface-alt)] border border-[var(--border)] text-xs font-semibold text-[var(--text)] cursor-pointer"
                      >
                        Resume
                      </button>
                      {onSaveCheckpoint && (
                        <button
                          type="button"
                          data-testid="roster-save-checkpoint"
                          onClick={onSaveCheckpoint}
                          className="min-h-[38px] px-3 rounded-xl bg-[var(--accent)]/14 border border-[var(--accent)]/55 text-xs font-semibold text-[var(--accent)] hover:bg-[var(--accent)]/22 inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <BookmarkPlus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>+ Save Checkpoint</span>
                        </button>
                      )}
                    </>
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
  rulesMd: string;
  selectedModel?: GeminiModelId;
  isBusy: boolean;
  errorMessage?: string | null;
  onDismissError?: () => void;
  onClose: () => void;
  onOpenWorldForge?: () => void;
  onLaunch: (payload: {
    mode: 'fresh' | 'import';
    name: string;
    vibeId: string;
    scope: CampaignScope;
    concept: string;
    hook: string;
    importNotes: string;
    customSkills?: SkillEntry[] | null;
  }) => void;
}

export const CreatorModal: React.FC<CreatorModalProps> = ({
  open,
  slotId,
  legacyWorld,
  worldMd,
  rulesMd,
  selectedModel = 'gemini-4-hydrogen',
  isBusy,
  errorMessage = null,
  onDismissError,
  onClose,
  onOpenWorldForge,
  onLaunch,
}) => {
  const effectiveRulesMd = useMemo(() => {
    const parsedGuide = parseWorldGuideLocations(worldMd, rulesMd);
    return adaptRulesIfAutoManaged(
      rulesMd,
      parsedGuide.worldName,
      parsedGuide.genre,
      parsedGuide.hudConfig
    ).rulesMd;
  }, [worldMd, rulesMd]);

  const [mode, setMode] = useState<'fresh' | 'import'>('fresh');
  const [name, setName] = useState(() => QUICK_NAMES[Math.floor(Math.random() * QUICK_NAMES.length)]);
  const [vibeId, setVibeId] = useState('wildcard');
  const [selectedScope, setSelectedScope] = useState<CampaignScope>(() =>
    detectDefaultScopeFromWorldMd(worldMd)
  );
  const [customSkills, setCustomSkills] = useState<CreatorCustomSkillsState>(() =>
    buildInitialCustomSkills(effectiveRulesMd)
  );
  const [concept, setConcept] = useState('');
  const [hook, setHook] = useState('');
  const [importNotes, setImportNotes] = useState('');

  useEffect(() => {
    if (open) {
      setMode('fresh');
      setName(QUICK_NAMES[Math.floor(Math.random() * QUICK_NAMES.length)]);
      setVibeId('wildcard');
      setSelectedScope(
        legacyWorld ? 'sandbox' : detectDefaultScopeFromWorldMd(worldMd)
      );
      setCustomSkills(buildInitialCustomSkills(effectiveRulesMd));
      setConcept('');
      setHook('');
      setImportNotes('');
    }
  }, [open, slotId, legacyWorld, worldMd, effectiveRulesMd]);

  if (!open) return null;

  const remainingPoints = getCustomSkillsRemaining(customSkills);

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
              <div className="rounded-xl bg-[var(--bg)] border border-[var(--border)] p-3 space-y-2">
                <p className="m-0 text-xs text-[var(--muted)]">
                  World Guide: <strong className="text-[var(--accent)]">{worldTitle}</strong> — {modelLabel} will generate your skills, gear, currency, map nodes, theme palette, and opening scene.
                </p>
                {!legacyWorld && onOpenWorldForge && (
                  <button
                    type="button"
                    data-testid="creator-open-world-forge-btn"
                    onClick={onOpenWorldForge}
                    className="min-h-[34px] px-3 rounded-lg bg-[var(--surface-alt)] border border-[var(--border)] hover:border-[var(--accent)] text-xs font-semibold text-[var(--text)] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[var(--accent)]" aria-hidden="true" />
                    <span>Generate New World First</span>
                  </button>
                )}
              </div>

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

              <div className="space-y-1.5" data-testid="creator-scope-picker">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--muted)]">Campaign Scope</span>
                  <span className="font-mono-tab text-[10px] font-bold text-[var(--accent)]">
                    {CAMPAIGN_SCOPES[selectedScope].badge}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {CAMPAIGN_SCOPE_ORDER.map((scopeKey) => {
                    const def = CAMPAIGN_SCOPES[scopeKey];
                    const active = selectedScope === scopeKey;
                    return (
                      <button
                        key={scopeKey}
                        type="button"
                        data-testid={`creator-scope-${scopeKey}`}
                        aria-pressed={active}
                        onClick={() => setSelectedScope(scopeKey)}
                        className={`min-h-[42px] px-3 py-2 rounded-xl text-left transition-colors cursor-pointer border ${
                          active
                            ? 'bg-[var(--accent)] text-[#0b0d11] border-[var(--accent)]'
                            : 'bg-[var(--bg)] border-[var(--border)] text-[var(--text)] hover:border-[var(--accent)]'
                        }`}
                      >
                        <div className="text-xs font-semibold leading-tight">{def.label}</div>
                        <div
                          className={`font-mono-tab text-[10px] font-bold mt-0.5 ${
                            active ? 'text-[#0b0d11]/80' : 'text-[var(--muted)]'
                          }`}
                        >
                          {def.badge}
                        </div>
                      </button>
                    );
                  })}
                </div>
                <p
                  data-testid="creator-scope-desc"
                  className="m-0 text-[11px] text-[var(--muted)] leading-snug"
                >
                  {CAMPAIGN_SCOPES[selectedScope].desc}
                </p>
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

              <details
                className="adv-box group rounded-xl bg-[var(--bg)] border border-[var(--border)] overflow-hidden"
                data-testid="creator-custom-skills-details"
              >
                <summary className="px-3.5 py-2.5 flex items-center justify-between gap-2 cursor-pointer select-none text-xs font-semibold text-[var(--text)] hover:bg-[var(--surface-alt)]/60 transition-colors list-none [&::-webkit-details-marker]:hidden">
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <span className="text-[var(--muted)] transition-transform duration-150 group-open:rotate-90 inline-block">
                      ▸
                    </span>
                    <span className="truncate">Custom Character Sheet &amp; Skills (Optional)</span>
                  </span>
                  <span
                    data-testid="creator-custom-skills-badge"
                    className={`font-mono-tab text-[10px] font-bold px-2 py-0.5 rounded-md border shrink-0 ${
                      customSkills.enabled
                        ? 'bg-[var(--accent)]/15 border-[var(--accent)]/50 text-[var(--accent)]'
                        : 'bg-[var(--surface-alt)] border-[var(--border)] text-[var(--muted)]'
                    }`}
                  >
                    {customSkills.enabled ? 'CUSTOM ON' : 'AUTO'}
                  </span>
                </summary>

                <div className="px-3.5 pb-3.5 pt-2.5 border-t border-[var(--border)] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div
                      data-testid="creator-points-remaining"
                      className={`font-mono-tab text-xs font-bold ${
                        remainingPoints === 0 ? 'text-[var(--success)]' : 'text-[var(--accent)]'
                      }`}
                    >
                      Points Remaining: {remainingPoints} / {customSkills.budget}
                    </div>
                    <div className="font-mono-tab text-[10px] text-[var(--muted)]">
                      Base {customSkills.base}% · Max {customSkills.max}%
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      data-testid="creator-skills-preset-btn"
                      onClick={() =>
                        setCustomSkills((prev) => allocateSkillsFromArchetype(prev, vibeId))
                      }
                      className="min-h-[34px] px-3 rounded-lg bg-[var(--surface-alt)] border border-[var(--border)] hover:border-[var(--accent)] text-xs font-semibold text-[var(--text)] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-[var(--accent)]" aria-hidden="true" />
                      <span>Preset from Archetype</span>
                    </button>
                    <button
                      type="button"
                      data-testid="creator-skills-reset-btn"
                      onClick={() => setCustomSkills((prev) => resetCustomSkills(prev))}
                      className="min-h-[34px] px-3 rounded-lg bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--accent)] text-xs font-semibold text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
                    >
                      Reset
                    </button>
                  </div>

                  <div className="space-y-1.5" data-testid="creator-skills-list">
                    {customSkills.skills.map((sk, idx) => {
                      const canDec = sk.value > customSkills.base;
                      const canInc = sk.value < customSkills.max && remainingPoints > 0;
                      return (
                        <div
                          key={`${sk.name}-${idx}`}
                          className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[var(--surface)] border border-[var(--border)]"
                        >
                          <span className="text-xs font-medium text-[var(--text)] truncate min-w-0 flex-1">
                            {sk.name}
                          </span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              data-testid={`creator-skill-dec-${idx}`}
                              aria-label={`Decrease ${sk.name} by 5%`}
                              disabled={!canDec}
                              onClick={() =>
                                setCustomSkills((prev) => adjustCustomSkill(prev, idx, -5))
                              }
                              className="min-h-[30px] min-w-[34px] px-2 rounded-md bg-[var(--surface-alt)] border border-[var(--border)] hover:border-[var(--accent)] disabled:opacity-35 disabled:cursor-not-allowed font-mono-tab text-[11px] font-bold text-[var(--text)] cursor-pointer"
                            >
                              -5
                            </button>
                            <span
                              data-testid={`creator-skill-val-${idx}`}
                              className="font-mono-tab text-xs font-bold text-[var(--text)] w-[40px] text-center"
                            >
                              {sk.value}%
                            </span>
                            <button
                              type="button"
                              data-testid={`creator-skill-inc-${idx}`}
                              aria-label={`Increase ${sk.name} by 5%`}
                              disabled={!canInc}
                              onClick={() =>
                                setCustomSkills((prev) => adjustCustomSkill(prev, idx, 5))
                              }
                              className="min-h-[30px] min-w-[34px] px-2 rounded-md bg-[var(--surface-alt)] border border-[var(--border)] hover:border-[var(--accent)] disabled:opacity-35 disabled:cursor-not-allowed font-mono-tab text-[11px] font-bold text-[var(--text)] cursor-pointer"
                            >
                              +5
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <label className="flex items-center gap-2 pt-1 text-[11px] text-[var(--muted)] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      data-testid="creator-skills-enabled-checkbox"
                      checked={customSkills.enabled}
                      onChange={(e) =>
                        setCustomSkills((prev) => ({ ...prev, enabled: e.target.checked }))
                      }
                      className="rounded border-[var(--border)] accent-[var(--accent)] cursor-pointer"
                    />
                    <span>
                      Lock these exact starting skills on campaign launch (auto-enabled on edit)
                    </span>
                  </label>
                </div>
              </details>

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

        <div
          id="creator-error"
          data-testid="creator-error"
          role="alert"
          className={
            errorMessage
              ? 'mx-5 mb-3 rounded-xl bg-[var(--danger)]/15 border border-[var(--danger)]/60 px-3.5 py-2.5 flex items-start justify-between gap-2.5 text-xs text-[#fca5a5]'
              : 'hidden'
          }
        >
          <div className="flex items-start gap-2 min-w-0">
            <AlertTriangle className="w-4 h-4 text-[var(--danger)] shrink-0 mt-0.5" aria-hidden="true" />
            <span className="break-words">{errorMessage || ''}</span>
          </div>
          {onDismissError && (
            <button
              type="button"
              onClick={onDismissError}
              aria-label="Dismiss creator error"
              data-testid="creator-error-dismiss"
              className="shrink-0 p-1 rounded-lg text-[#fca5a5] hover:bg-[var(--danger)]/20 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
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
            onClick={() =>
              onLaunch({
                mode,
                name: name.trim() || 'Rowan Vale',
                vibeId,
                scope: selectedScope,
                concept,
                hook,
                importNotes,
                customSkills: customSkills.enabled ? customSkills.skills : null,
              })
            }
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
  activeCampaign?: Campaign | null;
  hasActiveCampaign?: boolean;
  isForgingWorld?: boolean;
  onClose: () => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onUpdateActiveCampaignFiles?: (patch: { rulesMd?: string; worldMd?: string }) => void;
  onGenerateWorldAndRules?: (pitch: string, tone: string, scope: CampaignScope) => Promise<void>;
  onSelectPreset?: (presetKey: string) => void;
  onEnableAutoWorldTheme?: (enabled: boolean) => void;
  onSyncWorldToActive?: (worldMdOverride?: string, rulesMdOverride?: string) => void;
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
  activeCampaign = null,
  hasActiveCampaign = false,
  isForgingWorld = false,
  apiKeySaved = false,
  onClose,
  onUpdateSettings,
  onUpdateActiveCampaignFiles,
  onGenerateWorldAndRules,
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
  const [fileScope, setFileScope] = useState<'template' | 'active'>('template');
  const [forgePitch, setForgePitch] = useState('');
  const [forgeTone, setForgeTone] = useState<string>(WORLD_FORGE_TONES[0]);
  const [forgeScope, setForgeScope] = useState<CampaignScope>('sandbox');
  const [forgeError, setForgeError] = useState<string | null>(null);
  const [pingResult, setPingResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [testingKey, setTestingKey] = useState(false);
  const [apiKeyDraft, setApiKeyDraft] = useState('');
  const [showKey, setShowKey] = useState(false);

  const effectiveScope: 'template' | 'active' =
    fileScope === 'active' && activeCampaign ? 'active' : 'template';
  const activeWorldLocked = effectiveScope === 'active' && !settings.godMode;

  const displayedWorldMd =
    effectiveScope === 'active' && activeCampaign
      ? activeCampaign.worldMd || settings.worldMd
      : settings.worldMd;
  const displayedRulesMd =
    effectiveScope === 'active' && activeCampaign
      ? activeCampaign.rulesMd || settings.rulesMd
      : settings.rulesMd;

  const worldPreview = useMemo(
    () => parseWorldGuideLocations(displayedWorldMd, displayedRulesMd),
    [displayedWorldMd, displayedRulesMd]
  );

  React.useEffect(() => {
    if (open) {
      setTab(initialTab);
      setApiKeyDraft(loadApiKey());
      setShowKey(false);
      setPingResult(null);
      setForgeError(null);
      if (!activeCampaign) setFileScope('template');
    }
  }, [open, initialTab, activeCampaign]);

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

  const updateScopedFile = (key: 'rulesMd' | 'worldMd', value: string) => {
    if (effectiveScope === 'active') {
      if (!settings.godMode || !activeCampaign || !onUpdateActiveCampaignFiles) return;
      onUpdateActiveCampaignFiles({ [key]: value });
    } else {
      onUpdateSettings({ [key]: value });
    }
  };

  const uploadMd = (file: File, key: 'rulesMd' | 'worldMd') => {
    if (effectiveScope === 'active' && !settings.godMode) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result || '');
      if (effectiveScope === 'active' && activeCampaign && onUpdateActiveCampaignFiles) {
        onUpdateActiveCampaignFiles({ [key]: content });
        if (key === 'worldMd' && onSyncWorldToActive) {
          onSyncWorldToActive(content, displayedRulesMd);
        } else {
          onToast(`Loaded ${file.name} into Slot ${activeCampaign.slotId}.`);
        }
      } else {
        onUpdateSettings({ [key]: content });
        onToast(`Loaded ${file.name} into Default Template.`);
      }
    };
    reader.readAsText(file);
  };

  const handleForgeSubmit = async () => {
    const pitch = forgePitch.trim();
    if (!pitch) {
      setForgeError('Describe a setting pitch first (genre, vibe, or currencies).');
      return;
    }
    if (!onGenerateWorldAndRules) return;
    setForgeError(null);
    try {
      await onGenerateWorldAndRules(pitch, forgeTone, forgeScope);
      setFileScope('template');
    } catch (err) {
      setForgeError(err instanceof Error ? err.message : 'World Forge failed. Try again.');
    }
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
              {/* AI World & Rules Forge */}
              <div
                data-testid="world-forge-card"
                className="rounded-xl bg-[var(--bg)] border border-[var(--accent)]/50 p-3.5 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-[var(--text)] flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-[var(--accent)]" aria-hidden="true" />
                      <span>AI World &amp; Rules Forge</span>
                    </div>
                    <div className="text-[11px] text-[var(--muted)] mt-0.5">
                      Auto-generates a matched Rules &amp; World Guide into your Default Template without overwriting existing slots.
                    </div>
                  </div>
                </div>

                <input
                  id="forge-pitch"
                  data-testid="forge-pitch-input"
                  type="text"
                  value={forgePitch}
                  onChange={(e) => {
                    setForgePitch(e.target.value);
                    if (forgeError) setForgeError(null);
                  }}
                  placeholder="e.g., Gritty 1920s gaslamp crime city with Crowns & Heat, or derelict sci-fi salvage station with Credits & Oxygen"
                  className="w-full min-h-[40px] px-3 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs text-[var(--text)] placeholder:text-[var(--muted)]/80 focus:outline-none focus:border-[var(--accent)]"
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <select
                    id="forge-tone"
                    data-testid="forge-tone-select"
                    aria-label="World Forge Tone"
                    value={forgeTone}
                    onChange={(e) => setForgeTone(e.target.value)}
                    className="w-full min-h-[38px] px-2.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs text-[var(--text)] focus:outline-none focus:border-[var(--accent)]"
                  >
                    {WORLD_FORGE_TONES.map((tone) => (
                      <option key={tone} value={tone}>
                        {tone}
                      </option>
                    ))}
                  </select>
                  <select
                    id="forge-scope"
                    data-testid="forge-scope"
                    aria-label="World Forge Campaign Scope"
                    value={forgeScope}
                    onChange={(e) => setForgeScope(e.target.value as CampaignScope)}
                    className="w-full min-h-[38px] px-2.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs text-[var(--text)] focus:outline-none focus:border-[var(--accent)]"
                  >
                    {CAMPAIGN_SCOPE_ORDER.map((scopeKey) => {
                      const shortTag: Record<CampaignScope, string> = {
                        oneshot: 'One-Shot',
                        mission: '3-Stage',
                        linear: '6 Ch.',
                        sandbox: 'Open',
                      };
                      return (
                        <option key={scopeKey} value={scopeKey}>
                          {CAMPAIGN_SCOPES[scopeKey].label} ({shortTag[scopeKey]})
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                  <span className="text-[11px] text-[var(--muted)] flex-1 leading-snug">
                    {CAMPAIGN_SCOPES[forgeScope].desc}
                  </span>
                  <button
                    type="button"
                    data-testid="forge-generate-btn"
                    disabled={isForgingWorld}
                    onClick={() => void handleForgeSubmit()}
                    className="min-h-[38px] px-4 rounded-xl bg-[var(--accent)] text-[#0b0d11] text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:opacity-90 disabled:opacity-50 cursor-pointer shrink-0"
                  >
                    <Sparkles className={`w-3.5 h-3.5 ${isForgingWorld ? 'animate-spin' : ''}`} aria-hidden="true" />
                    <span>{isForgingWorld ? 'Forging World & Rules...' : 'Auto-Generate World & Rules'}</span>
                  </button>
                </div>

                {forgeError && (
                  <div
                    role="alert"
                    data-testid="forge-error"
                    className="text-[11px] text-[#fca5a5] bg-[var(--danger)]/10 border border-[var(--danger)]/40 rounded-lg px-2.5 py-1.5"
                  >
                    {forgeError}
                  </div>
                )}
              </div>

              {/* Per-Slot vs Default Template Scope Switcher */}
              <div className="rounded-xl bg-[var(--surface-alt)] border border-[var(--border)] p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--muted)] whitespace-nowrap">
                    Editing Target
                  </span>
                  <span className="text-[11px] text-[var(--muted)]">
                    Each slot keeps its own world
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    data-testid="files-scope-template"
                    onClick={() => setFileScope('template')}
                    className={`min-h-[38px] px-3 py-1.5 rounded-lg text-left text-xs font-semibold transition-colors cursor-pointer border ${
                      effectiveScope === 'template'
                        ? 'bg-[var(--accent)] text-[#0b0d11] border-[var(--accent)]'
                        : 'bg-[var(--bg)] text-[var(--text)] border-[var(--border)] hover:border-[var(--accent)]'
                    }`}
                  >
                    <div>Default Template</div>
                    <div
                      className={`text-[10px] font-normal ${
                        effectiveScope === 'template' ? 'text-[#0b0d11]/80' : 'text-[var(--muted)]'
                      }`}
                    >
                      For New Characters
                    </div>
                  </button>
                  <button
                    type="button"
                    data-testid="files-scope-active"
                    disabled={!activeCampaign}
                    onClick={() => setFileScope('active')}
                    className={`min-h-[38px] px-3 py-1.5 rounded-lg text-left text-xs font-semibold transition-colors border ${
                      !activeCampaign
                        ? 'opacity-40 cursor-not-allowed bg-[var(--bg)] text-[var(--muted)] border-[var(--border)]'
                        : effectiveScope === 'active'
                          ? 'bg-[var(--accent)] text-[#0b0d11] border-[var(--accent)] cursor-pointer'
                          : 'bg-[var(--bg)] text-[var(--text)] border-[var(--border)] hover:border-[var(--accent)] cursor-pointer'
                    }`}
                  >
                    <div className="truncate">
                      {activeCampaign ? `Active Slot ${activeCampaign.slotId}` : 'No Active Campaign'}
                    </div>
                    <div
                      className={`text-[10px] font-normal truncate ${
                        effectiveScope === 'active' ? 'text-[#0b0d11]/80' : 'text-[var(--muted)]'
                      }`}
                    >
                      {activeCampaign ? activeCampaign.worldName : 'Load or create a slot'}
                    </div>
                  </button>
                </div>

                <div
                  data-testid="world-parse-preview"
                  className="text-[11px] font-mono-tab text-[var(--accent-2)] pt-2 border-t border-[var(--border)] flex flex-wrap gap-x-3 gap-y-0.5"
                >
                  <span>World: {worldPreview.worldName}</span>
                  <span>Regions: {worldPreview.locations.length}</span>
                  <span>
                    Currency: {worldPreview.hudConfig.currency1Label}
                    {worldPreview.hudConfig.currency1Symbol ? ` (${worldPreview.hudConfig.currency1Symbol})` : ''}
                  </span>
                  <span>Threat: {worldPreview.hudConfig.localThreatLabel}</span>
                </div>

                {hasActiveCampaign && activeCampaign && onSyncWorldToActive && (
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pt-2 border-t border-[var(--border)]">
                    {settings.godMode ? (
                      <>
                        <span className="text-[11px] text-[var(--muted)]">
                          {effectiveScope === 'template'
                            ? `Push template files into Slot ${activeCampaign.slotId} (${activeCampaign.character.name})?`
                            : `Refresh Slot ${activeCampaign.slotId}'s map, currency & palette from these edits:`}
                        </span>
                        <button
                          type="button"
                          data-testid="sync-world-btn"
                          onClick={() => onSyncWorldToActive(displayedWorldMd, displayedRulesMd)}
                          className="min-h-[34px] px-3 rounded-lg bg-[var(--surface)] border border-[var(--accent)]/60 text-[var(--accent)] hover:bg-[var(--accent)] hover:text-[#0b0d11] text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors cursor-pointer"
                        >
                          <Globe className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>
                            {effectiveScope === 'template' ? 'Push to Active Slot' : 'Sync Map & HUD'}
                          </span>
                        </button>
                      </>
                    ) : (
                      <div
                        data-testid="active-world-godmode-lock"
                        className="flex items-center gap-1.5 text-[11px] text-[var(--muted)]"
                      >
                        <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>
                          {effectiveScope === 'active'
                            ? `Slot ${activeCampaign.slotId}'s live World & Rules are read-only. Unlock God Mode in Theme & Feel or Sheet to edit or sync live.`
                            : `Editing Default Template for new characters. Unlock God Mode to push changes directly into Slot ${activeCampaign.slotId}.`}
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--muted)]">Quick World Presets</span>
                  <span className="text-[11px] text-[var(--muted)]">
                    {activeWorldLocked
                      ? 'Locked (God Mode off)'
                      : `Loads into ${effectiveScope === 'active' && activeCampaign ? `Slot ${activeCampaign.slotId}` : 'Default Template'}`}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {WORLD_TEMPLATES.map((tpl) => {
                    const isCurrent = detectActiveWorldTitle(displayedWorldMd)
                      .toLowerCase()
                      .includes(tpl.label.split('&')[0].trim().toLowerCase());
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        data-testid={`world-tpl-${tpl.id}`}
                        disabled={activeWorldLocked}
                        onClick={() => {
                          if (activeWorldLocked) return;
                          if (effectiveScope === 'active' && activeCampaign && onSyncWorldToActive) {
                            onSyncWorldToActive(tpl.worldMd, displayedRulesMd);
                          } else {
                            onUpdateSettings({ worldMd: tpl.worldMd, allowSessionTheme: true });
                            onToast(`Loaded ${tpl.label} into Default Template.`);
                          }
                        }}
                        className={`p-2.5 rounded-xl border text-left transition-colors ${
                          activeWorldLocked
                            ? 'opacity-45 cursor-not-allowed bg-[var(--bg)] border-[var(--border)]'
                            : isCurrent
                              ? 'bg-[var(--accent)]/12 border-[var(--accent)] cursor-pointer'
                              : 'bg-[var(--bg)] border-[var(--border)] hover:border-[var(--accent)] cursor-pointer'
                        }`}
                      >
                        <div className="text-xs font-semibold text-[var(--text)] truncate">{tpl.label}</div>
                        <div className="text-[11px] text-[var(--muted)] mt-0.5">{tpl.genreLabel}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--muted)]">
                    World Guide ({effectiveScope === 'active' && activeCampaign ? `Slot ${activeCampaign.slotId}` : 'Default Template'})
                  </span>
                  {!activeWorldLocked && (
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
                          if (effectiveScope === 'active' && activeCampaign && onUpdateActiveCampaignFiles) {
                            onUpdateActiveCampaignFiles({ worldMd: settings.worldMd });
                            onToast(`Copied Default Template world into Slot ${activeCampaign.slotId}.`);
                          } else if (onRequestResetWorld) {
                            onRequestResetWorld();
                          } else {
                            onUpdateSettings({ worldMd: DEFAULT_WORLD_MD });
                            onToast('Restored default world guide.');
                          }
                        }}
                        className="min-h-[32px] px-2.5 rounded-lg bg-[var(--surface-alt)] border border-[var(--border)] text-xs font-semibold hover:border-[var(--danger)] cursor-pointer"
                      >
                        {effectiveScope === 'active' ? 'Use Template' : 'Reset'}
                      </button>
                    </div>
                  )}
                </div>
                <textarea
                  aria-label="World Guide Markdown"
                  data-testid="world-md-textarea"
                  readOnly={activeWorldLocked}
                  value={displayedWorldMd}
                  onChange={(e) => updateScopedFile('worldMd', e.target.value)}
                  placeholder="# WORLD GUIDE: My World\nCurrency: Dollars ($)\n## Locations\n1. Hub City (Safe Hub, Threat 0/5): Market, Docks."
                  className={`w-full min-h-[150px] p-3 rounded-xl bg-[var(--bg)] border border-[var(--border)] font-mono-tab text-xs text-[var(--text)] ${
                    activeWorldLocked ? 'opacity-70 cursor-not-allowed' : ''
                  }`}
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--muted)]">
                    Rules File ({effectiveScope === 'active' && activeCampaign ? `Slot ${activeCampaign.slotId}` : 'Default Template'})
                  </span>
                  {!activeWorldLocked && (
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
                          if (effectiveScope === 'active' && activeCampaign && onUpdateActiveCampaignFiles) {
                            onUpdateActiveCampaignFiles({ rulesMd: settings.rulesMd });
                            onToast(`Copied Default Template rules into Slot ${activeCampaign.slotId}.`);
                          } else if (onRequestResetRules) {
                            onRequestResetRules();
                          } else {
                            onUpdateSettings({ rulesMd: DEFAULT_RULES_MD });
                            onToast('Restored default rules.');
                          }
                        }}
                        className="min-h-[32px] px-2.5 rounded-lg bg-[var(--surface-alt)] border border-[var(--border)] text-xs font-semibold hover:border-[var(--danger)] cursor-pointer"
                      >
                        {effectiveScope === 'active' ? 'Use Template' : 'Reset'}
                      </button>
                    </div>
                  )}
                </div>
                <textarea
                  aria-label="Rules Markdown"
                  data-testid="rules-md-textarea"
                  readOnly={activeWorldLocked}
                  value={displayedRulesMd}
                  onChange={(e) => updateScopedFile('rulesMd', e.target.value)}
                  className={`w-full min-h-[140px] p-3 rounded-xl bg-[var(--bg)] border border-[var(--border)] font-mono-tab text-xs text-[var(--text)] ${
                    activeWorldLocked ? 'opacity-70 cursor-not-allowed' : ''
                  }`}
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

              <div className="pt-3 border-t border-[var(--border)] space-y-2">
                <label
                  htmlFor="settings-pov-select"
                  className="block text-xs font-semibold text-[var(--muted)]"
                >
                  Narration Perspective
                </label>
                <select
                  id="settings-pov-select"
                  data-testid="settings-pov-select"
                  value={settings.narrationPov}
                  onChange={(e) => {
                    const nextPov = e.target.value === 'second' ? 'second' : 'third';
                    onUpdateSettings({ narrationPov: nextPov });
                    onToast(
                      nextPov === 'third'
                        ? 'Narration set to Strict 3rd Person.'
                        : 'Narration set to Strict 2nd Person ("you").'
                    );
                  }}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-sm text-[var(--text)] focus:outline-none focus:border-[var(--accent)] cursor-pointer"
                >
                  <option value="third">Strict 3rd Person (Character Name, he/she/they)</option>
                  <option value="second">Strict 2nd Person (&quot;you&quot; / &quot;your&quot;)</option>
                </select>
                <p className="m-0 text-[11px] text-[var(--muted)]">
                  Applies immediately on the next GM turn across all worlds and rulesets.
                </p>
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
                  <span>Show recommended actions tray above composer</span>
                </label>
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    data-testid="settings-godmode-toggle"
                    checked={settings.godMode}
                    onChange={(e) => onUpdateSettings({ godMode: e.target.checked })}
                  />
                  <span>God Mode (allow direct world, character, item &amp; ability edits)</span>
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


