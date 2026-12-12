import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Backpack,
  BookOpen,
  Compass,
  KeyRound,
  Play,
  Settings,
  SlidersHorizontal,
  User,
  Users,
} from 'lucide-react';
import { EditView } from './components/EditView';
import { GearView } from './components/GearView';
import { JournalView } from './components/JournalView';
import { MapView } from './components/MapView';
import {
  ApiKeySetupModal,
  ConfirmModal,
  CreatorModal,
  DeathModal,
  QuickStatModal,
  RosterModal,
  SettingsModal,
  type QuickStatField,
} from './components/Modals';
import { MoodLightingLayer } from './components/MoodLightingLayer';
import { PlayView } from './components/PlayView';
import { OfflineBanner, PWAInstallButton } from './components/PWAInstallButton';
import {
  CAMPAIGN_SCOPES,
  createStarterCampaign,
  DEFAULT_RULES_MD,
  DEFAULT_WORLD_MD,
  VIBE_CHIPS,
} from './engine/defaults';
import {
  classifyApiError,
  formatFallbackToast,
  MissingApiKeyError,
  requestCampaignBootstrap,
  requestChronicleCompress,
  requestGmTurn,
  requestWorldAndRulesForge,
  resolveLivePrimaryModel,
  type PlayErrorInfo,
} from './engine/gmClient';
import {
  applyCustomSkillsOverride,
  applyLegacyWorldToCampaign,
  applyStateDeltas,
  autoEngageCombat,
  BOOTSTRAP_JSON_CONTRACT,
  buildCanonCheckPrompt,
  buildChronicleCompressPrompt,
  buildCompactStateSnapshot,
  buildCustomSkillsBootstrapBlock,
  buildEmptyCampaign,
  buildLegacyBootstrapNote,
  buildRealityAnchorBlock,
  buildSlashCommandResponse,
  buildStaticSystemPrompt,
  buildTurnRollReminder,
  buildWorldForgePrompt,
  captureBeforeTurnCheckpointMeta,
  checkPreFlightRealityGate,
  CHRONICLE_COMPRESS_SYSTEM_PROMPT,
  clamp,
  clampNpcAttitude,
  createBeatCheckpoint,
  DESPERATE_ESCAPE_PROMPT,
  detectActiveWorldTitle,
  detectRiskyPlayerAction,
  ensureCampaignFields,
  extractExtraWorldSnippet,
  extractStreamingProse,
  FIND_SHELTER_PROMPT,
  formatClock,
  formatMoney,
  getDaylightMeta,
  isCombatSkillName,
  maybeCaptureAutoCheckpoints,
  normalizeAbilityEntry,
  normalizeDirectorBoard,
  normalizeLooseEnd,
  normalizeProgressClock,
  normalizeOpeningScene,
  normalizeStoryArc,
  packRollingHistory,
  parseGameplayOutput,
  parseWorldForgeOutput,
  purchaseShopItem,
  resetTransientCampaignState,
  resolvePendingRollFromSheet,
  restoreBeatCheckpoint,
  safeParseJson,
  sanitizeBootstrappedCharacter,
  selectRelevantLore,
  stripShopAutoBuyDeltas,
  trimClean,
  uid,
} from './engine/rpgEngine';
import {
  applyTheme,
  campaignDB,
  hasApiKey,
  loadSettings,
  MAX_SLOTS,
  playSound,
  saveSettings,
  validateBackupPayload,
  vibrate,
} from './engine/storage';
import {
  CURRENT_SCHEMA_VERSION,
  type AppSettings,
  type Campaign,
  type CampaignManifest,
  type CampaignScope,
  type DisplayRoll,
  type GeminiModelId,
  type MoodLightingKey,
  type RealityCheckBannerState,
  type SkillEntry,
  type ThemePalette,
} from './engine/types';
import {
  adaptRulesIfAutoManaged,
  buildManifestFromParsed,
  ensureWcagThemePalette,
  inferSceneMood,
  manifestToLocations,
  parseWorldGuideLocations,
} from './engine/worldAtmosphere';

type MainTab = 'play' | 'map' | 'gear' | 'phone' | 'edit';
type CompanionTab = 'map' | 'gear' | 'phone' | 'edit';

const HARM_LABELS = ['OK', 'Scuffed', 'Wounded', 'Critical', 'DOWN'];
const HARM_COLORS = [
  'var(--success)',
  'var(--accent)',
  'var(--accent)',
  'var(--danger)',
  'var(--danger)',
];

function downloadJson(filename: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export default function App() {
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [slots, setSlots] = useState<Record<number, Campaign>>({});
  const [activeSlotId, setActiveSlotId] = useState<number | null>(null);
  const [hydrated, setHydrated] = useState(false);

  const [mobileTab, setMobileTab] = useState<MainTab>('play');
  const [companionTab, setCompanionTab] = useState<CompanionTab>('map');
  const [gearSubtab, setGearSubtab] = useState<number>(0);
  const [prefillInput, setPrefillInput] = useState<{ text: string; seq: number } | null>(null);

  const [isBusy, setIsBusy] = useState(false);
  const [isForgingWorld, setIsForgingWorld] = useState(false);
  const [streamingText, setStreamingText] = useState('');
  const [streamingStatus, setStreamingStatus] = useState('');
  const [errorBanner, setErrorBanner] = useState<PlayErrorInfo | null>(null);
  const [realityCheck, setRealityCheck] = useState<RealityCheckBannerState | null>(null);
  const [creatorError, setCreatorError] = useState<string | null>(null);
  const lastFailedRef = useRef<{
    text: string;
    opts?: { isRoll?: boolean; displayRoll?: DisplayRoll; clearPendingRoll?: boolean };
  } | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const [rosterOpen, setRosterOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<'ai' | 'files' | 'theme' | 'backup'>('ai');
  const [apiKeySaved, setApiKeySaved] = useState<boolean>(() => hasApiKey());
  const [apiKeyPromptOpen, setApiKeyPromptOpen] = useState<boolean>(() => !hasApiKey());
  const [creatorState, setCreatorState] = useState<{
    open: boolean;
    slotId: number;
    legacy: Campaign | null;
  }>({ open: false, slotId: 1, legacy: null });
  const [quickStatField, setQuickStatField] = useState<QuickStatField | null>(null);
  const [deathOpen, setDeathOpen] = useState(false);
  const [confirmState, setConfirmState] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    tone: 'danger' | 'accent';
    onConfirm: () => void;
  } | null>(null);

  const [toastState, setToastState] = useState<{
    msg: string;
    tone: 'default' | 'warn' | 'error';
  } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback(
    (msg: string, tone: 'default' | 'warn' | 'error' = 'default') => {
      setToastState({ msg, tone });
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      const durationMs = tone === 'error' ? 7200 : tone === 'warn' ? 5200 : 3600;
      toastTimerRef.current = window.setTimeout(() => setToastState(null), durationMs);
    },
    []
  );

  const campaign = activeSlotId ? slots[activeSlotId] || null : null;

  // Hydrate slots from IndexedDB (auto-seed starter campaign on first visit)
  useEffect(() => {
    let mounted = true;
    (async () => {
      const saved = await campaignDB.getAll();
      if (!mounted) return;
      if (saved.length === 0) {
        const starter = createStarterCampaign(1);
        await campaignDB.put(starter);
        if (!mounted) return;
        setSlots({ 1: starter });
        setActiveSlotId(1);
      } else {
        const initialSettings = loadSettings();
        const map: Record<number, Campaign> = {};
        saved.forEach((s) => {
          if (s && s.slotId) {
            map[s.slotId] = ensureCampaignFields(s, {
              rulesMd: initialSettings.rulesMd,
              worldMd: initialSettings.worldMd,
            });
          }
        });
        const sorted = Object.values(map).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
        setSlots(map);
        setActiveSlotId(sorted[0]?.slotId ?? null);
      }
      setHydrated(true);
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const activeWorldMd = campaign?.worldMd || settings.worldMd;

  // Apply dynamic world-reactive, manifest-driven, or preset theme with WCAG enforcement
  useEffect(() => {
    const manifestPalette: ThemePalette | null = campaign?.manifest?.theme
      ? ensureWcagThemePalette({
          name: campaign.manifest.worldName || campaign.worldName,
          bg: campaign.manifest.theme.bg,
          surface: campaign.manifest.theme.surface,
          text: campaign.manifest.theme.text,
          accent: campaign.manifest.theme.accent,
          danger: campaign.manifest.theme.danger,
          fontStyle: campaign.manifest.theme.fontStyle,
        })
      : null;
    const sessionPalette = campaign?.sessionTheme
      ? ensureWcagThemePalette(campaign.sessionTheme)
      : manifestPalette;

    applyTheme(
      sessionPalette,
      settings,
      activeWorldMd,
      campaign?.worldName || detectActiveWorldTitle(activeWorldMd)
    );
  }, [campaign?.sessionTheme, campaign?.manifest, campaign?.worldName, activeWorldMd, settings]);

  const moodInfo = useMemo(
    () => inferSceneMood(campaign, activeWorldMd, settings.moodLighting),
    [campaign, activeWorldMd, settings.moodLighting]
  );

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      saveSettings(next);
      return next;
    });
  }, []);

  const handleCycleMood = useCallback(() => {
    const order: MoodLightingKey[] = [
      'auto',
      'firelight',
      'neon',
      'stealth',
      'tense',
      'combat',
      'starlight',
      'off',
    ];
    const labels: Record<MoodLightingKey, string> = {
      auto: 'Auto (Reactive)',
      firelight: 'Firelight',
      neon: 'Neon Glow',
      stealth: 'Stealth',
      tense: 'Tense',
      combat: 'Combat',
      starlight: 'Starlight',
      calm: 'Calm',
      off: 'Off',
    };
    const idx = order.indexOf(settings.moodLighting);
    const next = order[(idx + 1) % order.length];
    updateSettings({ moodLighting: next });
    showToast(`Mood lighting: ${labels[next]}`);
  }, [settings.moodLighting, showToast, updateSettings]);

  const persistCampaign = useCallback(
    async (next: Campaign) => {
      const clean = ensureCampaignFields(next, {
        rulesMd: settings.rulesMd,
        worldMd: settings.worldMd,
      });
      setSlots((prev) => ({ ...prev, [clean.slotId]: clean }));
      try {
        await campaignDB.put(clean);
      } catch {
        // ignore IndexedDB transient write failure
      }
    },
    [settings.rulesMd, settings.worldMd]
  );

  const updateActiveCampaign = useCallback(
    (updater: (draft: Campaign) => void) => {
      if (!activeSlotId) return;
      setSlots((prev) => {
        const cur = prev[activeSlotId];
        if (!cur) return prev;
        const fallbackFiles = { rulesMd: settings.rulesMd, worldMd: settings.worldMd };
        const draft = ensureCampaignFields(
          JSON.parse(JSON.stringify(cur)) as Campaign,
          fallbackFiles
        );
        updater(draft);
        ensureCampaignFields(draft, fallbackFiles);
        draft.updatedAt = Date.now();
        void campaignDB.put(draft);
        return { ...prev, [activeSlotId]: draft };
      });
    },
    [activeSlotId, settings.rulesMd, settings.worldMd]
  );

  const maybeCompressMemory = useCallback(
    async (campSnapshot: Campaign, force = false) => {
      const interval = settings.compactMode ? 4 : 8;
      const minTurns = settings.compactMode ? 6 : 10;
      const playableTurns = campSnapshot.chat.filter(
        (m) => m.role === 'gm' || m.role === 'player' || m.role === 'roll'
      );
      if (
        !force &&
        (campSnapshot.turnCount - (campSnapshot.lastCompressedTurn || 0) < interval ||
          playableTurns.length < minTurns)
      ) {
        return;
      }
      const keepRecent = settings.compactMode ? 6 : 12;
      const sliceEnd = Math.max(0, playableTurns.length - keepRecent);
      const olderChunk = force
        ? playableTurns.slice(0, Math.max(2, playableTurns.length - 2))
        : playableTurns.slice(Math.max(0, sliceEnd - 12), sliceEnd);
      if (olderChunk.length < 2) {
        if (force) showToast('Play a couple turns first before compressing.');
        return;
      }

      const startTurn = (campSnapshot.lastCompressedTurn || 0) + 1;
      const endTurn = Math.max(startTurn, campSnapshot.turnCount || 1);
      const transcript = trimClean(
        olderChunk.map((m) => `${m.role.toUpperCase()}: ${m.text}`).join('\n\n'),
        6500
      );

      try {
        const { rawText } = await requestChronicleCompress(
          CHRONICLE_COMPRESS_SYSTEM_PROMPT,
          buildChronicleCompressPrompt(startTurn, endTurn, transcript)
        );
        const res = safeParseJson<{
          chronicle_entry?: string;
          lore_updates?: Array<{ title?: string; keywords?: string[]; summary?: string }>;
          npc_notes?: Array<{ name?: string; note?: string }>;
        }>(rawText);

        if (res?.chronicle_entry) {
          setSlots((prev) => {
            const cur = prev[campSnapshot.slotId];
            if (!cur) return prev;
            const draft = ensureCampaignFields(JSON.parse(JSON.stringify(cur)) as Campaign);
            draft.chronicle.push({
              turnRange: `T${startTurn}-T${endTurn}`,
              summary: res.chronicle_entry!,
            });
            draft.lastCompressedTurn = endTurn;

            if (Array.isArray(res.lore_updates)) {
              res.lore_updates.forEach((lu) => {
                if (!lu?.title) return;
                const idx = draft.lorebook.findIndex(
                  (x) => x.title.toLowerCase() === lu.title!.toLowerCase()
                );
                const item = {
                  id: uid('lore'),
                  title: lu.title,
                  keywords: lu.keywords || [lu.title],
                  summary: lu.summary || '',
                };
                if (idx >= 0) draft.lorebook[idx] = item;
                else draft.lorebook.push(item);
              });
            }

            if (Array.isArray(res.npc_notes)) {
              res.npc_notes.forEach((nn) => {
                const npc = draft.npcs.find(
                  (n) => n.name.toLowerCase() === (nn.name || '').toLowerCase()
                );
                if (npc && nn.note) npc.notes = nn.note;
              });
            }
            void campaignDB.put(draft);
            return { ...prev, [draft.slotId]: draft };
          });
          if (force) showToast('Chronicle updated.');
        }
      } catch (e) {
        if (force) showToast(e instanceof Error ? e.message : 'Compression failed.');
      }
    },
    [settings.compactMode, showToast]
  );

  const sendPlayerTurn = useCallback(
    async (
      userText: string,
      opts?: {
        isRoll?: boolean;
        displayRoll?: DisplayRoll;
        clearPendingRoll?: boolean;
        forceEscape?: boolean;
        modelOverride?: GeminiModelId;
        baseCampaignOverride?: Campaign;
      }
    ) => {
      const activeCamp = opts?.baseCampaignOverride ?? campaign;
      if (!activeCamp || isBusy) return;
      if (activeCamp.status === 'DEAD') {
        setDeathOpen(true);
        return;
      }
      const trimmed = userText.trim();
      if (!trimmed) return;

      const isRoll = Boolean(opts?.isRoll);
      const shouldClearPendingRoll = Boolean(opts?.clearPendingRoll ?? isRoll);
      setErrorBanner(null);
      setRealityCheck(null);
      lastFailedRef.current = null;

      // Instant local slash commands
      if (!isRoll && trimmed.startsWith('/')) {
        const slashOut = buildSlashCommandResponse(activeCamp, trimmed);
        if (slashOut) {
          updateActiveCampaign((draft) => {
            draft.chat.push({
              id: uid('sys'),
              role: 'system',
              time: formatClock(draft.clock),
              text: slashOut,
            });
          });
          return;
        }
      }

      // Layer 1: Instant Client-Side Pre-Flight Reality Gate (blocks impossible mid-combat actions before API call)
      const preFlightBlock = checkPreFlightRealityGate(activeCamp, trimmed, {
        isRoll,
        forceEscape: opts?.forceEscape,
      });
      if (preFlightBlock) {
        setRealityCheck(preFlightBlock);
        return;
      }

      if (!hasApiKey()) {
        setApiKeySaved(false);
        setApiKeyPromptOpen(true);
        showToast('Add your Gemini API key to play a turn.');
        return;
      }

      // Snapshot for undo before mutating (preserves active pendingRoll for safe rollback on error/cancel)
      const preSnapshot = JSON.parse(JSON.stringify(activeCamp)) as Campaign;
      const undoEntry = { ...preSnapshot };
      delete (undoEntry as Partial<Campaign>).undoStack;

      const working = ensureCampaignFields(JSON.parse(JSON.stringify(activeCamp)) as Campaign, {
        rulesMd: settings.rulesMd,
        worldMd: settings.worldMd,
      });
      working.undoStack.push(undoEntry);
      if (working.undoStack.length > 10) working.undoStack.shift();

      const resolvedRollSkill = isRoll ? opts?.displayRoll?.skill : undefined;
      if (isRoll && opts?.displayRoll) {
        // Deterministic Auto-Engage Combat when a combat Roll Lock resolves
        if (isCombatSkillName(opts.displayRoll.skill)) {
          autoEngageCombat(working);
        }
        // Do NOT clear working.pendingRoll yet — clear only after requestGmTurn succeeds
        working.chat.push({
          id: uid('r'),
          role: 'roll',
          text: trimmed,
          displayRoll: opts.displayRoll,
          time: formatClock(working.clock),
        });
      } else {
        working.chat.push({
          id: uid('p'),
          role: 'player',
          text: trimmed,
          time: formatClock(working.clock),
        });
      }
      working.suggestedChoices = [];

      await persistCampaign(working);
      setIsBusy(true);
      setStreamingText('');
      setStreamingStatus('connecting...');

      const ctrl = new AbortController();
      abortRef.current = ctrl;
      const t0 = performance.now();

      try {
        const compact = settings.compactMode;
        const sysPrompt = buildStaticSystemPrompt(working, settings);
        const playablePrior = working.chat
          .filter((m) => m.role === 'gm' || m.role === 'player' || m.role === 'roll')
          .slice(0, -1);
        const history = packRollingHistory(playablePrior, compact ? 2600 : 5600);

        const chronicleSlice = working.chronicle.slice(compact ? -6 : -14);
        const chronTxt = chronicleSlice.length
          ? `\nCHRONICLE:\n${chronicleSlice.map((c) => `[${c.turnRange}] ${c.summary}`).join('\n')}`
          : '';
        const relLore = selectRelevantLore(working, trimmed);
        const loreTxt = relLore.length
          ? `\nLORE:\n${relLore.map((l) => `• ${l.title}: ${l.summary}`).join('\n')}`
          : '';
        const extraWorld = compact
          ? extractExtraWorldSnippet(working.worldMd || settings.worldMd, 4200, working, trimmed)
          : '';
        const extraTxt = extraWorld ? `\nSCENE_WORLD_REF:\n${extraWorld}` : '';
        const liveJson = JSON.stringify(buildCompactStateSnapshot(working, compact));

        const isFixState = !isRoll && trimmed.toLowerCase().startsWith('/fix_state');
        const isCanonCheck = !isRoll && /^\/canon_check(?:\s|$)/i.test(trimmed);
        const looksRisky = isCanonCheck ? false : detectRiskyPlayerAction(trimmed, isRoll);
        const rollReminder = buildTurnRollReminder({
          isRoll,
          isFixState,
          isCanonCheck,
          combatActive: Boolean(working.combat?.active),
          looksRisky,
          narrationPov: settings.narrationPov,
        });

        const canonNote = isCanonCheck ? trimmed.replace(/^\/canon_check\s*/i, '').trim() : '';
        const realityAnchor = buildRealityAnchorBlock(working);
        const finalUserMsg = isCanonCheck
          ? `LIVE_STATE:${liveJson}\n\n${buildCanonCheckPrompt(
              working,
              canonNote,
              working.worldMd || settings.worldMd
            )}\n\n${rollReminder}`
          : `LIVE_STATE:${liveJson}${chronTxt}${loreTxt}${extraTxt}\n\n${realityAnchor}\n\nPLAYER_INPUT:\n${trimmed}\n\n${rollReminder}`;
        const messages = isCanonCheck
          ? [{ role: 'user' as const, text: finalUserMsg }]
          : [...history, { role: 'user' as const, text: finalUserMsg }];

        const depth =
          settings.autoHighCombat && working.combat?.active ? 'MEDIUM' : settings.thinkingDepth;
        const primaryModelToUse = opts?.modelOverride || resolveLivePrimaryModel(settings.selectedModel);

        const { rawText, usedModel, primaryModel, usedFallback, fallbackReason, truncated } =
          await requestGmTurn({
            systemInstruction: sysPrompt,
            messages,
            thinkingDepth: depth,
            model: primaryModelToUse,
            stream: settings.streamEnabled,
            signal: ctrl.signal,
            onStreamText: (buf) => {
              const { prose, inStateBlock, isThinking, isCheckingRoll } = extractStreamingProse(buf);
              if (isThinking && !prose) {
                setStreamingStatus('GM is thinking...');
                return;
              }
              if (isCheckingRoll && !prose) {
                setStreamingStatus('calculating odds...');
                return;
              }
              if (prose) {
                setStreamingText(prose);
                setStreamingStatus(inStateBlock ? 'updating state...' : 'streaming...');
              }
            },
          });
        if (usedFallback) {
          showToast(
            formatFallbackToast(fallbackReason, usedModel, primaryModel || primaryModelToUse),
            'error'
          );
        }

        const elapsedSec = ((performance.now() - t0) / 1000).toFixed(1);
        const parsed = parseGameplayOutput(rawText);

        // Layer 2: GM Feasibility Gate (<<<BLOCK>>>) — remove blocked user turn so chat/memory stays clean
        if (parsed.block) {
          await persistCampaign(preSnapshot);
          setRealityCheck({
            kind: 'block',
            message: parsed.block.reason,
            originalInput: trimmed,
            suggestedAction: parsed.block.suggested_action,
          });
          return;
        }

        if (shouldClearPendingRoll) {
          working.pendingRoll = null;
        }
        // Hard anti-auto-buy guardrail + Layer 3 combat shop lock
        let deltasToApply = parsed.state_deltas;
        const explicitCombatEnd = deltasToApply?.combat?.active === false;
        const stillInCombat = explicitCombatEnd
          ? false
          : Boolean(deltasToApply?.combat?.active ?? working.combat?.active) ||
            Boolean(resolvedRollSkill && isCombatSkillName(resolvedRollSkill));
        if (
          !stillInCombat &&
          parsed.shop_offer &&
          Array.isArray(parsed.shop_offer.items) &&
          parsed.shop_offer.items.length > 0
        ) {
          working.activeShop = parsed.shop_offer;
          deltasToApply = stripShopAutoBuyDeltas(deltasToApply, parsed.shop_offer);
        } else if (stillInCombat) {
          working.activeShop = null;
        }
        const beforeCheckpointMeta = captureBeforeTurnCheckpointMeta(working);
        const { pills, beats, gotMessage, diedCause } = applyStateDeltas(working, deltasToApply, {
          prose: parsed.narrative,
          resolvedRollSkill,
        });

        if (gotMessage) {
          playSound('ping', settings.soundEnabled);
          vibrate([30, 40, 30], settings.hapticsEnabled);
        }

        if (!isCanonCheck && parsed.pending_roll && parsed.pending_roll.skill && working.status === 'ALIVE') {
          working.pendingRoll = resolvePendingRollFromSheet(parsed.pending_roll, working.character);
          working.suggestedChoices = [];
        } else {
          working.pendingRoll = null;
          working.suggestedChoices = Array.isArray(parsed.choices) ? parsed.choices.slice(0, 3) : [];
        }

        working.turnCount = (working.turnCount || 0) + 1;
        working.chat.push({
          id: uid('gm'),
          role: 'gm',
          text: parsed.narrative,
          time: formatClock(working.clock),
          model: usedModel,
          elapsed: elapsedSec,
          deltas: pills,
          ...(beats.length > 0 ? { beats } : {}),
          truncated,
        });

        maybeCaptureAutoCheckpoints(working, beforeCheckpointMeta);

        await persistCampaign(working);
        if (diedCause) setDeathOpen(true);
        void maybeCompressMemory(working, false);
      } catch (err) {
        // Revert unfulfilled turn so chat never gets polluted and any active pendingRoll is restored cleanly
        await persistCampaign(preSnapshot);
        const msg = err instanceof Error ? err.message : 'Request failed.';
        if (err instanceof MissingApiKeyError) {
          setApiKeySaved(false);
          setApiKeyPromptOpen(true);
          showToast('Add your Gemini API key to continue.');
        } else if (msg === 'CANCELLED' || (err instanceof DOMException && err.name === 'AbortError')) {
          showToast('Generation stopped.');
        } else {
          lastFailedRef.current = {
            text: trimmed,
            opts: {
              isRoll: opts?.isRoll,
              displayRoll: opts?.displayRoll,
              clearPendingRoll: shouldClearPendingRoll,
            },
          };
          setErrorBanner(classifyApiError(err));
        }
      } finally {
        setIsBusy(false);
        setStreamingText('');
        setStreamingStatus('');
        abortRef.current = null;
      }
    },
    [campaign, isBusy, maybeCompressMemory, persistCampaign, settings, showToast, updateActiveCampaign]
  );

  const handleUndo = useCallback(async () => {
    if (!campaign || isBusy || campaign.status === 'DEAD' || campaign.undoStack.length === 0) return;
    const copy = JSON.parse(JSON.stringify(campaign)) as Campaign;
    const prev = copy.undoStack.pop()!;
    const restored: Campaign = ensureCampaignFields({
      ...prev,
      undoStack: copy.undoStack,
    });
    await persistCampaign(restored);
    setErrorBanner(null);
    showToast('Reverted last turn.');
  }, [campaign, isBusy, persistCampaign, showToast]);

  const handleReroll = useCallback(async () => {
    if (!campaign || isBusy || campaign.status === 'DEAD' || campaign.undoStack.length === 0) return;
    const lastInput = [...campaign.chat].reverse().find((m) => m.role === 'player' || m.role === 'roll');
    if (!lastInput) {
      showToast('No previous action to reroll.');
      return;
    }
    const copy = JSON.parse(JSON.stringify(campaign)) as Campaign;
    const prev = copy.undoStack.pop()!;
    const restored: Campaign = ensureCampaignFields({
      ...prev,
      undoStack: copy.undoStack,
    });
    await persistCampaign(restored);

    // Resend immediately against the restored campaign snapshot (avoids stale React closure)
    void sendPlayerTurn(lastInput.text, {
      isRoll: lastInput.role === 'roll',
      displayRoll: lastInput.displayRoll,
      baseCampaignOverride: restored,
    });
  }, [campaign, isBusy, persistCampaign, sendPlayerTurn, showToast]);

  const handleSaveCheckpoint = useCallback(
    async (customLabel?: string) => {
      if (!campaign || isBusy) return;
      const copy = ensureCampaignFields(JSON.parse(JSON.stringify(campaign)) as Campaign);
      const curLoc = copy.locations.find((l) => l.id === copy.character.locationId);
      const fallbackLabel = curLoc
        ? `Manual Save · ${curLoc.name}`
        : `Manual Save · Turn ${copy.turnCount || 0}`;
      const label = customLabel && customLabel.trim() ? customLabel.trim() : fallbackLabel;
      const cp = createBeatCheckpoint(copy, label);
      await persistCampaign(copy);
      showToast(`Checkpoint saved: ${cp.label}`);
    },
    [campaign, isBusy, persistCampaign, showToast]
  );

  const handleRequestRewind = useCallback(
    (checkpointId: string) => {
      if (!campaign || isBusy) return;
      const target = (campaign.checkpoints || []).find((cp) => cp.id === checkpointId);
      if (!target) return;
      setConfirmState({
        title: 'Rewind Storyline?',
        message: `Rewind to "${target.label}" (D${target.day} ${target.timeStr} · ${target.locationName}, Turn ${target.turnCount})? Turns and checkpoints after this beat will be discarded.`,
        confirmLabel: '↺ Rewind Beat',
        tone: 'danger',
        onConfirm: () => {
          setConfirmState(null);
          const restored = restoreBeatCheckpoint(campaign, checkpointId);
          if (!restored) {
            showToast('Could not restore checkpoint snapshot.');
            return;
          }
          setErrorBanner(null);
          if (restored.status === 'ALIVE') setDeathOpen(false);
          void persistCampaign(restored);
          showToast(`Rewound to: ${target.label}`);
        },
      });
    },
    [campaign, isBusy, persistCampaign, showToast]
  );

  const handleBuyShopItem = useCallback(
    async (itemIdx: number, zoneIdx: number) => {
      if (!campaign || isBusy || campaign.status !== 'ALIVE') return;
      const copy = JSON.parse(JSON.stringify(campaign)) as Campaign;
      const res = purchaseShopItem(copy, itemIdx, zoneIdx);
      if (!res.ok) {
        showToast(res.error || 'Purchase could not be completed.');
        return;
      }
      await persistCampaign(copy);
      playSound('ping', settings.soundEnabled);
      vibrate(25, settings.hapticsEnabled);
      if (res.receiptText) showToast(res.receiptText);
    },
    [campaign, isBusy, persistCampaign, settings.hapticsEnabled, settings.soundEnabled, showToast]
  );

  const handleCloseShop = useCallback(() => {
    updateActiveCampaign((draft) => {
      draft.activeShop = null;
    });
  }, [updateActiveCampaign]);

  const handleAskVendor = useCallback(
    (requestText: string) => {
      if (!campaign || isBusy) return;
      const vendor = campaign.activeShop?.vendor || 'the vendor';
      void sendPlayerTurn(
        `I ask ${vendor} if they have: ${requestText.trim()}. (Respond in character and quote/update shop_offer with prices WITHOUT deducting currency or adding items.)`
      );
    },
    [campaign, isBusy, sendPlayerTurn]
  );

  const handleLaunchCampaign = useCallback(
    async (payload: {
      mode: 'fresh' | 'import';
      name: string;
      vibeId: string;
      scope: CampaignScope;
      concept: string;
      hook: string;
      importNotes: string;
      customSkills?: SkillEntry[] | null;
    }) => {
      if (isBusy) return;
      setCreatorError(null);
      if (!hasApiKey()) {
        setApiKeySaved(false);
        setApiKeyPromptOpen(true);
        setCreatorError('Add your Gemini API key in Settings first to generate a new campaign.');
        showToast('Add your Gemini API key to generate a campaign.');
        return;
      }
      const legacyWorld = creatorState.legacy;
      const chosenScope: CampaignScope = payload.scope || 'sandbox';
      const scopeDef = CAMPAIGN_SCOPES[chosenScope];
      const scopeBootstrapHint: Record<CampaignScope, string> = {
        oneshot:
          'CAMPAIGN SCOPE: QUICK SESSION (ONE-SHOT). Create exactly 3 tight, connected micro-zones inside one venue (distinct x 20-80, y 16-48), set storyArc.mode="oneshot" with totalChapters=3 and a sharp immediate crisis title/goal, and drop the protagonist straight into high-stakes action on Turn 1.',
        mission:
          'CAMPAIGN SCOPE: MEDIUM MISSION (3-STAGE OP). Create 4-5 connected locations (1 safe staging hub + 3-4 target venue zones with distinct x 15-85, y 12-50), set storyArc.mode="mission", currentChapter=1, totalChapters=3, chapterTitle="Stage 1: Brief Prep & Approach", and open at the staging hub with a clear contract and 3 distinct approaches.',
        linear:
          'CAMPAIGN SCOPE: LINEAR STORY (6-CHAPTER ARC). Create 6 sequential chapter locations (distinct x 15-85, y 12-50), set storyArc.mode="linear", currentChapter=1, totalChapters=6, plus a vivid Chapter 1 chapterTitle and chapterGoal leading toward a recurring rival/finale.',
        sandbox:
          'CAMPAIGN SCOPE: PERSISTENT OPEN WORLD (SANDBOX). Create 6 interconnected open districts (distinct x 15-85, y 12-50), set storyArc.mode="sandbox", and open in the safe hub with open-ended Day 1 hooks.',
      };
      const customSkillsOverride =
        payload.mode === 'fresh' && Array.isArray(payload.customSkills) && payload.customSkills.length > 0
          ? payload.customSkills
          : null;
      setIsBusy(true);
      try {
        let userPrompt = '';
        const povPhrase =
          settings.narrationPov === 'second'
            ? 'SECOND-PERSON ("you"/"your")'
            : `THIRD-PERSON (${payload.name}, he/she/they — never "you" outside NPC dialogue)`;
        if (payload.mode === 'fresh') {
          const vibe = VIBE_CHIPS.find((v) => v.id === payload.vibeId) || VIBE_CHIPS[4];
          const legacyNote = buildLegacyBootstrapNote(payload.name, legacyWorld);
          const customSkillsBlock = buildCustomSkillsBootstrapBlock(customSkillsOverride);
          userPrompt = `Bootstrap a brand-new Level 1 / starting-tier campaign strictly following the RULES and WORLD files.\nCharacter Name: ${payload.name}\nArchetype: ${vibe.label} (${vibe.desc})\nCampaign Scope: ${scopeDef.label} (${scopeDef.badge})\nConcept: ${payload.concept || 'Fit the world organically'}\nStarting Hook Preference: ${payload.hook || 'Pick the most exciting opening hook from the World Guide'}${legacyNote}${customSkillsBlock}\n${scopeBootstrapHint[chosenScope]}\nSeed 2-3 initial Progress Clocks in "clocks" matching the World Guide and Campaign Scope (e.g. countdown deadline, rival race, or local investigation; segments 4, 6, or 8; kind "danger", "rival", or "opportunity"; concise 1-line trigger consequence).\nGive each NPC a clear locationId matching a map node, attitude (-2..+2), wants, knowsAboutPC, and voiceNote, and seed 1-2 initial entries in "looseEnds" matching the character's complication or opening situation.\nEnsure 6 core skills following the rules, starting inventory, starting abilities/spells/perks from the rules, 3-5 NPCs, and a vivid ${povPhrase} opening scene.`;
        } else {
          userPrompt = `Convert these prior tabletop campaign notes into a clean active campaign JSON state matching the RULES and WORLD files. Preserve exact character stats, gear, abilities/spells, money, NPCs, active clocks (seed 2-3 Progress Clocks in "clocks" matching active threats/rivals/leads), and current situation, set storyArc.mode="${chosenScope}", and write a brief ${povPhrase} recap opening scene ready for the player's next move.\n\nPRIOR NOTES:\n${payload.importNotes}`;
        }

        const sourceRulesMd = legacyWorld?.rulesMd?.trim()
          ? legacyWorld.rulesMd
          : settings.rulesMd;
        const sourceWorldMd = legacyWorld?.worldMd?.trim()
          ? legacyWorld.worldMd
          : settings.worldMd;

        const parsedGuide = parseWorldGuideLocations(sourceWorldMd, sourceRulesMd);
        const adaptedRules = adaptRulesIfAutoManaged(
          sourceRulesMd,
          parsedGuide.worldName,
          parsedGuide.genre,
          parsedGuide.hudConfig
        ).rulesMd;

        const sysPrompt = `You are a tabletop RPG campaign initializer. ${BOOTSTRAP_JSON_CONTRACT}\n\nWORLD CURRENCY & HUD GUIDE: Primary currency is ${parsedGuide.hudConfig.currency1Label} (${parsedGuide.hudConfig.currency1Symbol}), Secondary currency is ${parsedGuide.hudConfig.currency2Label} (${parsedGuide.hudConfig.currency2Symbol}), Local threat is ${parsedGuide.hudConfig.localThreatLabel}, Comms tab is ${parsedGuide.hudConfig.commsLabel}, Abilities tab is ${parsedGuide.hudConfig.abilitiesLabel || 'Abilities & Spells'}.\n\n--- RULES ---\n${trimClean(adaptedRules, 6000)}\n\n--- WORLD ---\n${trimClean(sourceWorldMd, 7000)}`;
        const bootstrapPrimaryModel = resolveLivePrimaryModel(settings.selectedModel);
        const { rawText, usedModel, primaryModel, usedFallback, fallbackReason } =
          await requestCampaignBootstrap(sysPrompt, userPrompt, bootstrapPrimaryModel);
        if (usedFallback) {
          showToast(
            formatFallbackToast(fallbackReason, usedModel, primaryModel || bootstrapPrimaryModel),
            'error'
          );
        }
        const data = safeParseJson<Record<string, unknown>>(rawText);

        const camp = buildEmptyCampaign(creatorState.slotId, {
          rulesMd: adaptedRules,
          worldMd: sourceWorldMd,
        });
        camp.rulesMd = adaptedRules;
        camp.worldMd = sourceWorldMd;

        const rawManifest =
          data.manifest && typeof data.manifest === 'object'
            ? (data.manifest as Partial<CampaignManifest>)
            : null;

        camp.worldName = String(
          rawManifest?.worldName || data.worldName || legacyWorld?.worldName || parsedGuide.worldName
        ).trim();

        resetTransientCampaignState(camp);
        if (legacyWorld) {
          applyLegacyWorldToCampaign(camp, legacyWorld);
        }

        const rawThemeObj =
          rawManifest?.theme && typeof rawManifest.theme === 'object'
            ? rawManifest.theme
            : data.sessionTheme && typeof data.sessionTheme === 'object'
              ? (data.sessionTheme as Partial<ThemePalette>)
              : null;

        camp.sessionTheme = rawThemeObj
          ? ensureWcagThemePalette({
              ...parsedGuide.theme,
              ...(rawThemeObj as Partial<ThemePalette>),
              name: camp.worldName,
            })
          : parsedGuide.theme;

        const rawHud =
          rawManifest?.hudConfig && typeof rawManifest.hudConfig === 'object'
            ? rawManifest.hudConfig
            : data.hudConfig && typeof data.hudConfig === 'object'
              ? (data.hudConfig as Partial<Campaign['hudConfig']>)
              : null;

        camp.hudConfig = {
          ...parsedGuide.hudConfig,
          ...(rawHud || {}),
        };
        // Guard against AI accidentally defaulting non-fantasy worlds back to fantasy gold
        if (
          parsedGuide.hudConfig.currency1Symbol !== 'gp' &&
          (camp.hudConfig.currency1Symbol === 'gp' ||
            camp.hudConfig.currency1Label.toLowerCase() === 'gold')
        ) {
          camp.hudConfig.currency1Label = parsedGuide.hudConfig.currency1Label;
          camp.hudConfig.currency1Symbol = parsedGuide.hudConfig.currency1Symbol;
          camp.hudConfig.currency2Label = parsedGuide.hudConfig.currency2Label;
          camp.hudConfig.currency2Symbol = parsedGuide.hudConfig.currency2Symbol;
        }

        if (data.character && typeof data.character === 'object') {
          camp.character = sanitizeBootstrappedCharacter(
            data.character as Partial<Campaign['character']>,
            camp.character,
            { isImport: payload.mode === 'import' }
          );
        }
        if (customSkillsOverride) {
          camp.character = applyCustomSkillsOverride(camp.character, customSkillsOverride);
        }
        if (Array.isArray(data.inventory)) {
          camp.inventory = data.inventory.map((it: Record<string, unknown>) => ({
            id: uid('it'),
            name: String(it.name || 'Item'),
            zoneIdx: clamp(Number(it.zoneIdx) || 0, 0, 2),
            concealed: Boolean(it.concealed),
            qty: Math.max(1, Number(it.qty) || 1),
            ammo: Number.isFinite(it.ammo) ? Number(it.ammo) : null,
            maxAmmo: Number.isFinite(it.maxAmmo) ? Number(it.maxAmmo) : null,
            condition: String(it.condition || 'Good'),
            hot: Boolean(it.hot),
            notes: String(it.notes || ''),
          }));
        }
        if (Array.isArray(data.abilities)) {
          camp.abilities = data.abilities
            .map((ab: unknown) => normalizeAbilityEntry(ab))
            .filter((ab): ab is NonNullable<typeof ab> => Boolean(ab));
        }
        const rawArc = data.storyArc && typeof data.storyArc === 'object'
          ? (data.storyArc as Record<string, unknown>)
          : {};
        camp.storyArc = normalizeStoryArc({
          ...rawArc,
          mode: chosenScope,
          totalChapters:
            typeof rawArc.totalChapters === 'number' && rawArc.totalChapters > 0
              ? rawArc.totalChapters
              : scopeDef.stages || 6,
          completed: false,
        });

        if (Array.isArray(rawManifest?.map) && rawManifest.map.length > 0) {
          camp.locations = manifestToLocations(rawManifest.map, parsedGuide.genre);
        } else if (Array.isArray(data.locations) && data.locations.length > 0) {
          camp.locations = data.locations.map((l: Record<string, unknown>, i: number) => ({
            id: String(l.id || `loc_${i + 1}`),
            name: String(l.name || `Zone ${i + 1}`),
            subtitle: String(l.subtitle || l.description || ''),
            description: String(l.description || l.subtitle || ''),
            status: String(l.status || 'Explorable'),
            x: clamp(Number(l.x) || 20 + (i % 3) * 30, 12, 88),
            y: clamp(Number(l.y) || 20 + Math.floor(i / 3) * 24, 10, 52),
            faction: String(l.faction || 'Neutral'),
            threat: clamp(Number(l.threat) || 0, 0, 5),
            surveillance: String(l.surveillance || 'Low'),
            connections: Array.isArray(l.connections) ? (l.connections as string[]) : [],
            pois: Array.isArray(l.pois) ? (l.pois as string[]) : [],
          }));
        } else if (parsedGuide.locations.length > 0) {
          camp.locations = parsedGuide.locations;
        }

        if (camp.locations.length && !camp.locations.some((l) => l.id === camp.character.locationId)) {
          camp.character.locationId = camp.locations[0].id;
        }
        if (camp.locations.length && !camp.locations.some((l) => l.id === camp.character.transportLocationId)) {
          camp.character.transportLocationId = camp.character.locationId || camp.locations[0].id;
        }

        camp.manifest = buildManifestFromParsed(
          camp.worldName,
          camp.sessionTheme || parsedGuide.theme,
          camp.hudConfig,
          camp.locations
        );
        if (Array.isArray(data.npcs)) {
          camp.npcs = data.npcs.map((n: Record<string, unknown>) => ({
            id: uid('npc'),
            name: String(n.name || 'NPC'),
            role: String(n.role || 'Local'),
            faction: String(n.faction || 'Independent'),
            trust: clamp(Number(n.trust) || 0, -100, 100),
            attitude: n.attitude !== undefined ? clampNpcAttitude(n.attitude, 0) : undefined,
            status: String(n.status || 'ALIVE'),
            location: String(n.location || ''),
            locationId:
              n.locationId === null
                ? null
                : typeof n.locationId === 'string' && n.locationId.trim()
                  ? n.locationId.trim()
                  : undefined,
            wants: String(n.wants || '').trim(),
            knowsAboutPC: String(n.knowsAboutPC || '').trim(),
            voiceNote: String(n.voiceNote || '').trim(),
            debt: String(n.debt || ''),
            notes: String(n.notes || ''),
          }));
        }
        if (Array.isArray(data.looseEnds)) {
          camp.looseEnds = data.looseEnds
            .map((le: unknown) => normalizeLooseEnd(le, camp.locations))
            .filter((le): le is NonNullable<typeof le> => Boolean(le))
            .slice(0, 6);
        }
        if (Array.isArray(data.messages)) {
          camp.messages = data.messages.map((m: Record<string, unknown>) => ({
            id: uid('m'),
            sender: String(m.sender || 'Notice'),
            time: formatClock(camp.clock),
            text: String(m.text || ''),
            unread: true,
          }));
        }
        if (Array.isArray(data.scanner)) {
          camp.scanner = data.scanner.map((s: Record<string, unknown>) => ({
            id: uid('sc'),
            time: formatClock(camp.clock),
            headline: String(s.headline || 'Rumor'),
            detail: String(s.detail || ''),
          }));
        }
        if (Array.isArray(data.jobs)) {
          camp.jobs = data.jobs.map((j: Record<string, unknown>) => ({
            id: uid('job'),
            title: String(j.title || 'Quest'),
            client: String(j.client || ''),
            locationId: String(j.locationId || ''),
            pay: String(j.pay || ''),
            status: String(j.status || 'ACTIVE'),
            notes: String(j.notes || ''),
          }));
        }
        camp.sceneState = normalizeOpeningScene(data.openingScene, camp);
        camp.director = normalizeDirectorBoard(
          data.director,
          legacyWorld?.director
            ? { canonLocks: legacyWorld.director.canonLocks, stageTruth: '', offscreenThreads: [] }
            : null
        );
        if (Array.isArray(data.clocks)) {
          camp.clocks = data.clocks
            .map((clk: unknown) => normalizeProgressClock(clk))
            .filter((clk): clk is NonNullable<typeof clk> => Boolean(clk))
            .slice(0, 4);
        }
        camp.suggestedChoices = Array.isArray(data.openingChoices)
          ? (data.openingChoices as string[]).slice(0, 3)
          : [];
        camp.chat.push({
          id: uid('gm'),
          role: 'gm',
          text: String(data.openingNarrative || 'Your adventure begins. What do you do?'),
          time: formatClock(camp.clock),
          model: usedModel,
          deltas: [],
        });

        resetTransientCampaignState(camp);
        if (legacyWorld) {
          // Re-verify predecessor lore & graveyard after hydration while keeping chronicle/combat/pendingRoll/tx clean
          camp.chronicle = [];
          camp.lastCompressedTurn = 0;
        }
        createBeatCheckpoint(camp, 'Opening Scene');
        await persistCampaign(camp);
        setActiveSlotId(camp.slotId);
        setCreatorError(null);
        setCreatorState({ open: false, slotId: camp.slotId, legacy: null });
        setMobileTab('play');
        showToast(`Campaign launched: ${camp.character.name}`);
      } catch (e) {
        const errMsg = e instanceof Error ? e.message : 'Failed to generate campaign.';
        setCreatorError(errMsg);
        showToast(errMsg);
      } finally {
        setCreatorState((prev) => ({ ...prev, legacy: null }));
        setIsBusy(false);
      }
    },
    [
      creatorState,
      isBusy,
      persistCampaign,
      settings.narrationPov,
      settings.rulesMd,
      settings.selectedModel,
      settings.worldMd,
      showToast,
    ]
  );

  const handleWipeSlot = useCallback(
    async (slotId: number) => {
      await campaignDB.remove(slotId);
      setSlots((prev) => {
        const next = { ...prev };
        delete next[slotId];
        if (activeSlotId === slotId) {
          const remaining = Object.keys(next).map(Number);
          setActiveSlotId(remaining.length ? remaining[0] : null);
        }
        return next;
      });
      setDeathOpen(false);
      showToast(`Slot ${slotId} wiped.`);
    },
    [activeSlotId, showToast]
  );

  const handleImportBackup = useCallback(
    async (file: File) => {
      try {
        const parsed = JSON.parse(await file.text()) as unknown;
        const validated = validateBackupPayload(parsed);
        if (!validated.ok) {
          throw new Error(validated.error || 'Unrecognized backup format.');
        }

        if (validated.kind === 'full' && validated.slots) {
          if (validated.settings) {
            updateSettings({
              rulesMd: validated.settings.rulesMd || settings.rulesMd,
              worldMd: validated.settings.worldMd || settings.worldMd,
            });
          }
          const nextMap: Record<number, Campaign> = { ...slots };
          for (const clean of validated.slots) {
            nextMap[clean.slotId] = clean;
            await campaignDB.put(clean);
          }
          setSlots(nextMap);
          setActiveSlotId(Number(Object.keys(nextMap)[0]) || null);
          showToast('Full backup restored.');
        } else if (validated.kind === 'single' && validated.singleCampaign) {
          let targetSlot = activeSlotId || 1;
          for (let i = 1; i <= MAX_SLOTS; i++) {
            if (!slots[i]) {
              targetSlot = i;
              break;
            }
          }
          const imported = ensureCampaignFields({ ...validated.singleCampaign, slotId: targetSlot });
          await persistCampaign(imported);
          setActiveSlotId(targetSlot);
          setRosterOpen(false);
          showToast(`Imported save into Slot ${targetSlot}.`);
        }
      } catch (e) {
        showToast(`Import error: ${e instanceof Error ? e.message : 'invalid JSON'}`);
      }
    },
    [activeSlotId, persistCampaign, settings.rulesMd, settings.worldMd, showToast, slots, updateSettings]
  );

  const handleSwitchMobileTab = (tab: MainTab) => {
    setMobileTab(tab);
    if (tab !== 'play') setCompanionTab(tab);
    if (tab === 'phone' && campaign?.messages.some((m) => m.unread)) {
      updateActiveCampaign((draft) => {
        draft.messages.forEach((m) => {
          m.unread = false;
        });
      });
    }
  };

  const handleSwitchCompanionTab = (tab: CompanionTab) => {
    setCompanionTab(tab);
    if (tab === 'phone' && campaign?.messages.some((m) => m.unread)) {
      updateActiveCampaign((draft) => {
        draft.messages.forEach((m) => {
          m.unread = false;
        });
      });
    }
  };

  const unreadCount = campaign ? campaign.messages.filter((m) => m.unread).length : 0;
  const harmIdx = clamp(campaign?.character.harmTier || 0, 0, 4);

  const handleUpdateActiveCampaignFiles = useCallback(
    (patch: { rulesMd?: string; worldMd?: string }) => {
      if (!activeSlotId || !settings.godMode) return;
      updateActiveCampaign((draft) => {
        if (typeof patch.rulesMd === 'string') draft.rulesMd = patch.rulesMd;
        if (typeof patch.worldMd === 'string') draft.worldMd = patch.worldMd;
      });
    },
    [activeSlotId, settings.godMode, updateActiveCampaign]
  );

  const handleGenerateWorldAndRules = useCallback(
    async (pitch: string, tone: string, scope: CampaignScope = 'sandbox') => {
      if (!hasApiKey()) {
        setApiKeySaved(false);
        setApiKeyPromptOpen(true);
        throw new Error('Add your Gemini API key in Settings first to use the AI World Forge.');
      }
      setIsForgingWorld(true);
      try {
        const { systemInstruction, userPrompt } = buildWorldForgePrompt(pitch, tone, scope);
        const { rawText } = await requestWorldAndRulesForge(
          systemInstruction,
          userPrompt,
          settings.selectedModel
        );
        const { rulesMd, worldMd, worldTitle } = parseWorldForgeOutput(rawText);
        updateSettings({ rulesMd, worldMd, allowSessionTheme: true });
        showToast(`Forged "${worldTitle}" (${CAMPAIGN_SCOPES[scope].badge}) — ready to launch!`);
      } finally {
        setIsForgingWorld(false);
      }
    },
    [settings.selectedModel, showToast, updateSettings]
  );

  const handleSyncWorldToActive = useCallback(
    (worldMdOverride?: string, rulesMdOverride?: string) => {
      if (activeSlotId && !settings.godMode) {
        showToast('Unlock God Mode in Sheet or Settings to modify an active campaign world.');
        return;
      }
      const md = worldMdOverride ?? settings.worldMd;
      const baseRules = rulesMdOverride ?? settings.rulesMd;
      const parsed = parseWorldGuideLocations(md, baseRules);
      const { rulesMd: adaptedRules } = adaptRulesIfAutoManaged(
        baseRules,
        parsed.worldName,
        parsed.genre,
        parsed.hudConfig
      );

      updateSettings({ allowSessionTheme: true });

      if (!activeSlotId) {
        showToast(`World ready: ${parsed.worldName} (${parsed.hudConfig.currency1Symbol})`);
        return;
      }
      updateActiveCampaign((draft) => {
        const prevWorldName = draft.worldName;
        draft.worldName = parsed.worldName;
        draft.worldMd = md;
        draft.rulesMd = adaptedRules;
        draft.sessionTheme = parsed.theme;
        draft.hudConfig = parsed.hudConfig;
        draft.manifest = parsed.manifest;
        draft.pendingRoll = null;
        draft.combat = {
          active: false,
          range: '',
          cover: '',
          environment: '',
          enemies: [],
        };

        if (parsed.locations.length > 0) {
          draft.locations = parsed.locations;
          const validIds = new Set(parsed.locations.map((l) => l.id));
          draft.character.locationId = parsed.locations[0].id;
          draft.character.transportLocationId = parsed.locations[0].id;

          if (draft.turnCount === 0) {
            const firstLoc = parsed.locations[0];
            const secondLoc = parsed.locations[1];
            const worldChanged = prevWorldName.toLowerCase() !== parsed.worldName.toLowerCase();
            draft.sceneState.objective = `Explore ${firstLoc.name} and pick your opening lead`;
            if (worldChanged) {
              draft.sceneState.presentNpcs = [];
              draft.sceneState.facts = [
                `You are currently in ${firstLoc.name} (${parsed.worldName}).`,
                firstLoc.pois?.length
                  ? `Notable landmarks nearby: ${firstLoc.pois.slice(0, 3).join(', ')}.`
                  : firstLoc.subtitle || `Local faction presence: ${firstLoc.faction}.`,
              ];
              // Strip Brindleford starter-only fixtures so Turn 1 never bleeds fantasy tavern canon into sci-fi/cyberpunk/custom worlds
              const starterNpcIds = new Set(['npc_marta', 'npc_garrik', 'npc_elara', 'npc_fenwick']);
              const starterMsgIds = new Set(['msg_1', 'msg_2']);
              const starterScIds = new Set(['sc_1', 'sc_2']);
              draft.npcs = draft.npcs.filter((n) => !starterNpcIds.has(n.id));
              draft.messages = draft.messages.filter((m) => !starterMsgIds.has(m.id));
              draft.scanner = draft.scanner.filter((s) => !starterScIds.has(s.id));
              if (draft.character.complication.includes('Marta Greaves')) {
                draft.character.complication = `Looking for your first real break in ${parsed.worldName}.`;
              }
              if (draft.chat.length === 1 && draft.chat[0].id === 'gm_opening') {
                const poiList = firstLoc.pois?.length
                  ? ` Nearby stand **${firstLoc.pois.slice(0, 3).join('**, **')}**.`
                  : '';
                const exitHint = secondLoc
                  ? ` Routes branch outward toward **${secondLoc.name}** and the wider sector.`
                  : '';
                draft.chat[0] = {
                  ...draft.chat[0],
                  text: `You stand at the threshold of **${firstLoc.name}** in **${parsed.worldName}**. ${firstLoc.subtitle || 'The area hums with quiet tension and opportunity.'}${poiList}\n\nYour pouch holds **${formatMoney(draft.character.currency1, parsed.hudConfig.currency1Symbol)}**, and the local ${parsed.hudConfig.localThreatLabel.toLowerCase()} sits at **${firstLoc.threat}/5**.${exitHint} What is your first move?`,
                };
              }
            }
            draft.suggestedChoices = [
              `Survey ${firstLoc.name} and talk to the locals for leads`,
              secondLoc
                ? `Scout the route toward ${secondLoc.name}`
                : `Check your gear and look for immediate work`,
              `Lay low and gather rumors before making your first move`,
            ];
            draft.jobs = draft.jobs.filter((j) => !j.locationId || validIds.has(j.locationId));
            if (draft.character.transportName === 'Pack Mule (Bramble)') {
              const transportByGenre: Record<string, string> = {
                cyberpunk: 'Street Coupe',
                scifi: 'Shuttle Pod',
                noir: 'Trenchcoat Sedan',
                maritime: 'Harbor Skiff',
                wasteland: 'Dust Rig',
                fantasy: 'Pack Mule (Bramble)',
              };
              draft.character.transportName = transportByGenre[parsed.genre] || 'Transport';
            }
          } else {
            draft.jobs = draft.jobs.map((j) =>
              j.locationId && !validIds.has(j.locationId) ? { ...j, locationId: '' } : j
            );
          }
        }
      });
      showToast(
        `Synced ${parsed.worldName}: ${parsed.locations.length || 'existing'} regions · ${parsed.hudConfig.currency1Label} (${parsed.hudConfig.currency1Symbol})`
      );
    },
    [activeSlotId, settings.godMode, settings.rulesMd, settings.worldMd, showToast, updateActiveCampaign, updateSettings]
  );

  const handleResetAllSaves = useCallback(async () => {
    for (let i = 1; i <= MAX_SLOTS; i++) {
      await campaignDB.remove(i);
    }
    const starter = createStarterCampaign(1);
    await campaignDB.put(starter);
    setSlots({ 1: starter });
    setActiveSlotId(1);
    setErrorBanner(null);
    setSettingsOpen(false);
    setRosterOpen(false);
    showToast('All local saves reset. Fresh starter campaign loaded in Slot 1.');
  }, [showToast]);

  const renderCompanionContent = (tab: CompanionTab) => {
    if (tab === 'map') {
      return (
        <MapView
          campaign={campaign}
          worldMd={activeWorldMd}
          onReturnPlay={() => setMobileTab('play')}
          onTravel={(locId) => {
            if (campaign?.combat?.active) return;
            const target = campaign?.locations.find((l) => l.id === locId);
            if (!target) return;
            setMobileTab('play');
            void sendPlayerTurn(`I travel to ${target.name}.`);
          }}
        />
      );
    }
    if (tab === 'gear') {
      return (
        <GearView
          campaign={campaign}
          godMode={settings.godMode}
          activeSubtab={gearSubtab}
          onSubtabChange={setGearSubtab}
          onTriggerAbility={(abilityName) => {
            setMobileTab('play');
            setPrefillInput({ text: `I use ${abilityName} — `, seq: Date.now() });
          }}
          onUpdateCampaign={updateActiveCampaign}
          onToast={showToast}
        />
      );
    }
    if (tab === 'phone') {
      return (
        <JournalView
          campaign={campaign}
          isBusy={isBusy}
          onForceCompress={() => {
            if (campaign) void maybeCompressMemory(campaign, true);
          }}
          onReplySender={(sender) => {
            setMobileTab('play');
            void sendPlayerTurn(`I follow up with ${sender} about their message.`);
          }}
        />
      );
    }
    return (
      <EditView
        campaign={campaign}
        godMode={settings.godMode}
        isBusy={isBusy}
        onToggleGodMode={(next) => {
          updateSettings({ godMode: next });
          showToast(next ? 'God Mode unlocked — manual edits enabled.' : 'Character Sheet locked.');
        }}
        onUpdateCampaign={updateActiveCampaign}
        onReplaceCampaign={(next) => void persistCampaign(next)}
        onSaveCheckpoint={(label) => void handleSaveCheckpoint(label)}
        onRequestRewind={handleRequestRewind}
        onToast={showToast}
      />
    );
  };

  return (
    <div className="relative h-[100dvh] w-full flex flex-col bg-[var(--bg)] text-[var(--text)] overflow-hidden">
      <MoodLightingLayer mood={moodInfo} />

      {/* Top Bar — Clean single-row header */}
      <header className="safe-top shrink-0 bg-[var(--surface)]/95 border-b border-[var(--border)] z-20">
        <div className="max-w-7xl mx-auto h-12 px-2.5 sm:px-5 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-display text-[15px] sm:text-lg font-bold tracking-tight text-[var(--text)] whitespace-nowrap shrink-0">
              Solo Engine
            </span>
            {campaign && (
              <span className="hidden sm:inline text-xs text-[var(--muted)] truncate">
                · {campaign.character.name} · {campaign.worldName}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <PWAInstallButton compact />
            {!apiKeySaved && (
              <button
                type="button"
                onClick={() => setApiKeyPromptOpen(true)}
                data-testid="header-api-key-btn"
                className="min-h-[34px] sm:min-h-[36px] px-2 sm:px-3 rounded-lg bg-[var(--accent)]/15 border border-[var(--accent)] text-[11px] sm:text-xs font-semibold text-[var(--accent)] hover:bg-[var(--accent)]/25 inline-flex items-center gap-1 sm:gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <KeyRound className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>API Key</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setRosterOpen(true)}
              className="min-h-[34px] sm:min-h-[36px] px-2 sm:px-3 rounded-lg bg-[var(--surface-alt)] border border-[var(--border)] text-[11px] sm:text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)] inline-flex items-center gap-1 sm:gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Users className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" aria-hidden="true" />
              <span>Roster</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSettingsTab('ai');
                setSettingsOpen(true);
              }}
              className="min-h-[34px] sm:min-h-[36px] px-2 sm:px-3 rounded-lg bg-[var(--surface-alt)] border border-[var(--border)] text-[11px] sm:text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)] inline-flex items-center gap-1 sm:gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5 text-[var(--muted)] shrink-0" aria-hidden="true" />
              <span>Settings</span>
            </button>
          </div>
        </div>
      </header>

      <OfflineBanner />

      {/* HUD Stats Strip (read-only by default; clickable only when God Mode is ON) */}
      {campaign && (
        <div className="shrink-0 bg-[var(--surface)]/85 border-b border-[var(--border)] relative z-20">
          <div className="max-w-7xl mx-auto px-2 sm:px-5 py-1.5 grid grid-cols-5 gap-1 sm:gap-2.5">
            {(
              [
                {
                  field: 'currency1' as QuickStatField,
                  label: campaign.hudConfig.currency1Label,
                  value: formatMoney(campaign.character.currency1, campaign.hudConfig.currency1Symbol),
                  colorClass: 'text-[var(--accent)]',
                },
                {
                  field: 'currency2' as QuickStatField,
                  label: campaign.hudConfig.currency2Label,
                  value: formatMoney(campaign.character.currency2, campaign.hudConfig.currency2Symbol),
                  colorClass: 'text-[var(--success)]',
                },
                {
                  field: 'localThreat' as QuickStatField,
                  label: campaign.hudConfig.localThreatLabel,
                  value: `${campaign.character.localThreat}/5`,
                  colorClass: 'text-[var(--danger)]',
                },
                {
                  field: 'harmTier' as QuickStatField,
                  label: 'Harm',
                  value: HARM_LABELS[harmIdx],
                  colorClass: '',
                  customColor: HARM_COLORS[harmIdx],
                },
              ]
            ).map((stat) =>
              settings.godMode ? (
                <button
                  key={stat.field}
                  type="button"
                  data-testid={`hud-stat-${stat.field}`}
                  onClick={() => campaign.status === 'ALIVE' && setQuickStatField(stat.field)}
                  title="God Mode: tap to adjust"
                  className="px-1.5 sm:px-2.5 py-1 rounded-lg bg-[var(--bg)] border border-[var(--accent)]/60 hover:border-[var(--accent)] text-left transition-colors min-w-0 cursor-pointer"
                >
                  <div className="text-[10px] text-[var(--muted)] truncate">{stat.label}</div>
                  <div
                    className={`font-mono-tab text-[11px] sm:text-xs font-bold truncate ${stat.colorClass}`}
                    style={stat.customColor ? { color: stat.customColor } : undefined}
                  >
                    {stat.value}
                  </div>
                </button>
              ) : (
                <div
                  key={stat.field}
                  data-testid={`hud-stat-${stat.field}`}
                  className="px-1.5 sm:px-2.5 py-1 rounded-lg bg-[var(--bg)] border border-[var(--border)] text-left min-w-0"
                >
                  <div className="text-[10px] text-[var(--muted)] truncate">{stat.label}</div>
                  <div
                    className={`font-mono-tab text-[11px] sm:text-xs font-bold truncate ${stat.colorClass}`}
                    style={stat.customColor ? { color: stat.customColor } : undefined}
                  >
                    {stat.value}
                  </div>
                </div>
              )
            )}

            <div
              data-testid="hud-stat-clock"
              className="px-1.5 sm:px-2.5 py-1 rounded-lg bg-[var(--bg)] border border-[var(--border)] text-left min-w-0"
              title={getDaylightMeta(campaign.clock.minutes).band}
            >
              <div className="text-[10px] text-[var(--muted)] truncate">Clock</div>
              <div className="font-mono-tab text-[11px] sm:text-xs font-bold text-[var(--text)] tracking-tight truncate">
                {formatClock(campaign.clock)} · {getDaylightMeta(campaign.clock.minutes).label}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Main Responsive Workspace (2-Column on Desktop >= 1024px, Single-Tab on Mobile) */}
      <main className="flex-1 min-h-0 max-w-7xl w-full mx-auto flex overflow-hidden lg:border-x lg:border-[var(--border)]">
        {!hydrated ? (
          <div className="flex-1 flex items-center justify-center text-sm text-[var(--muted)]">
            Loading campaigns...
          </div>
        ) : (
          <>
            {/* Primary Play Column (Always visible on desktop, active on mobile when mobileTab==='play') */}
            <section
              aria-label="Story and Action Stream"
              className={`${
                mobileTab === 'play' ? 'flex' : 'hidden'
              } lg:flex flex-col flex-1 min-h-0 min-w-0 w-full lg:w-[58%] lg:border-r lg:border-[var(--border)]`}
            >
              <PlayView
                campaign={campaign}
                isBusy={isBusy}
                streamingText={streamingText}
                streamingStatus={streamingStatus}
                errorBanner={errorBanner}
                realityCheck={realityCheck}
                onDismissRealityCheck={() => setRealityCheck(null)}
                onRealityEscape={() => {
                  setRealityCheck(null);
                  void sendPlayerTurn(DESPERATE_ESCAPE_PROMPT, { forceEscape: true });
                }}
                onRealityFindShelter={() => {
                  setRealityCheck(null);
                  void sendPlayerTurn(
                    campaign?.combat?.active ? DESPERATE_ESCAPE_PROMPT : FIND_SHELTER_PROMPT,
                    { forceEscape: true }
                  );
                }}
                onRealityTravel={(_locId, locName) => {
                  if (campaign?.combat?.active) return;
                  setRealityCheck(null);
                  void sendPlayerTurn(`I travel to ${locName}.`);
                }}
                onRealityDoSuggested={(suggestedAction) => {
                  setRealityCheck(null);
                  void sendPlayerTurn(suggestedAction);
                }}
                onRealityEditAction={(originalText) => {
                  setRealityCheck(null);
                  setPrefillInput({ text: originalText, seq: Date.now() });
                }}
                moodInfo={moodInfo}
                showActionTray={settings.showActionTray}
                onToggleActionTray={() => {
                  const next = !settings.showActionTray;
                  updateSettings({ showActionTray: next });
                  showToast(next ? 'Recommended actions shown.' : 'Recommended actions hidden.');
                }}
                onCycleMood={handleCycleMood}
                onRetryFailed={() => {
                  const retry = lastFailedRef.current;
                  if (!retry) return;
                  setErrorBanner(null);
                  void sendPlayerTurn(retry.text, retry.opts);
                }}
                onOpenApiKeySettings={() => {
                  setSettingsTab('ai');
                  setSettingsOpen(true);
                }}
                onSwitchModelAndRetry={() => {
                  updateSettings({ selectedModel: 'gemini-3.1-flash-lite' });
                  showToast('Switched AI Director to Gemini 3.1 Flash-Lite.');
                  const retry = lastFailedRef.current;
                  setErrorBanner(null);
                  if (retry) {
                    void sendPlayerTurn(retry.text, {
                      ...retry.opts,
                      modelOverride: 'gemini-3.1-flash-lite',
                    });
                  }
                }}
                onDismissError={() => {
                  setErrorBanner(null);
                  lastFailedRef.current = null;
                }}
                onSendTurn={(txt, opts) => void sendPlayerTurn(txt, opts)}
                onBuyShopItem={(idx, zoneIdx) => void handleBuyShopItem(idx, zoneIdx)}
                onCloseShop={handleCloseShop}
                onAskVendor={handleAskVendor}
                onCancelGen={() => abortRef.current?.abort()}
                onUndo={() => {
                  setConfirmState({
                    title: 'Undo Last Turn?',
                    message:
                      'This reverts the latest story beat and restores your previous character stats, gear, clock, and scene state.',
                    confirmLabel: 'Undo Turn',
                    tone: 'accent',
                    onConfirm: () => {
                      setConfirmState(null);
                      void handleUndo();
                    },
                  });
                }}
                onReroll={() => void handleReroll()}
                onCancelLockedRoll={() => {
                  updateActiveCampaign((d) => {
                    d.pendingRoll = null;
                  });
                  showToast('Roll cancelled — pick a different approach.');
                }}
                onOpenMap={() => {
                  setMobileTab('map');
                  setCompanionTab('map');
                }}
                onOpenCodex={() => {
                  setGearSubtab(3);
                  setCompanionTab('gear');
                  setMobileTab('gear');
                }}
                onDismissLooseEnd={(looseEndId) => {
                  updateActiveCampaign((draft) => {
                    draft.looseEnds = (draft.looseEnds || []).filter((le) => le.id !== looseEndId);
                  });
                  showToast('Loose end dismissed.');
                }}
                onContinueSandbox={() => {
                  updateActiveCampaign((draft) => {
                    draft.storyArc.mode = 'sandbox';
                    draft.storyArc.completed = false;
                  });
                  showToast('Continuing in Persistent Open World — roam freely!');
                }}
                onOpenRoster={() => setRosterOpen(true)}
                prefillInput={prefillInput}
                onOpenCreator={() => setCreatorState({ open: true, slotId: 1, legacy: null })}
                onPlaySound={(type) => playSound(type, settings.soundEnabled)}
                onVibrate={(p) => vibrate(p, settings.hapticsEnabled)}
              />
            </section>

            {/* Companion Column (Always visible on desktop right column; on mobile shows selected non-Play tab) */}
            <aside
              aria-label="Campaign Companion Tools"
              className={`${
                mobileTab !== 'play' ? 'flex' : 'hidden'
              } lg:flex flex-col flex-1 lg:flex-none min-w-0 w-full lg:w-[42%] min-h-0 bg-[var(--bg)]`}
            >
              {/* Desktop Companion Tab Switcher */}
              <div className="hidden lg:grid grid-cols-4 gap-1 p-2 bg-[var(--surface)] border-b border-[var(--border)] shrink-0">
                {(
                  [
                    ['map', 'Map', <Compass key="m" className="w-3.5 h-3.5" />],
                    ['gear', 'Gear', <Backpack key="g" className="w-3.5 h-3.5" />],
                    [
                      'phone',
                      campaign?.hudConfig.commsLabel || 'Journal',
                      <BookOpen key="j" className="w-3.5 h-3.5" />,
                    ],
                    [
                      'edit',
                      settings.godMode ? 'Edit' : 'Sheet',
                      settings.godMode ? (
                        <SlidersHorizontal key="e" className="w-3.5 h-3.5" />
                      ) : (
                        <User key="u" className="w-3.5 h-3.5" />
                      ),
                    ],
                  ] as const
                ).map(([id, label, icon]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleSwitchCompanionTab(id)}
                    className={`min-h-[38px] px-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                      companionTab === id
                        ? 'bg-[var(--accent)] text-[#0b0d11]'
                        : 'text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface-alt)]'
                    }`}
                  >
                    {icon}
                    <span>{label}</span>
                    {id === 'phone' && unreadCount > 0 && (
                      <span className="font-mono-tab text-[10px]">({unreadCount})</span>
                    )}
                  </button>
                ))}
              </div>

              {renderCompanionContent(mobileTab === 'play' ? companionTab : mobileTab)}
            </aside>
          </>
        )}
      </main>

      {/* Mobile Bottom Thumb-Zone Navigation (hidden on desktop >= 1024px) */}
      <nav
        aria-label="Primary mobile navigation"
        className="lg:hidden safe-bottom shrink-0 grid grid-cols-5 bg-[var(--surface)] border-t border-[var(--border)] px-1 py-1 z-20"
      >
        {(
          [
            ['play', 'Play', <Play key="p" className="w-5 h-5" />],
            ['map', 'Map', <Compass key="m" className="w-5 h-5" />],
            ['gear', 'Gear', <Backpack key="g" className="w-5 h-5" />],
            [
              'phone',
              campaign?.hudConfig.commsLabel || 'Journal',
              <BookOpen key="j" className="w-5 h-5" />,
            ],
            [
              'edit',
              settings.godMode ? 'Edit' : 'Sheet',
              settings.godMode ? (
                <SlidersHorizontal key="e" className="w-5 h-5" />
              ) : (
                <User key="u" className="w-5 h-5" />
              ),
            ],
          ] as const
        ).map(([id, label, icon]) => {
          const active = mobileTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => handleSwitchMobileTab(id)}
              aria-current={active ? 'page' : undefined}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-semibold transition-colors cursor-pointer ${
                active
                  ? 'text-[var(--accent)] bg-[var(--surface-alt)]'
                  : 'text-[var(--muted)] hover:text-[var(--text)]'
              }`}
            >
              {icon}
              <span className="truncate max-w-full px-1">
                {label}
                {id === 'phone' && unreadCount > 0 ? ` (${unreadCount})` : ''}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Modals */}
      <RosterModal
        open={rosterOpen}
        slots={slots}
        activeSlotId={activeSlotId}
        worldTitle={detectActiveWorldTitle(settings.worldMd)}
        onClose={() => setRosterOpen(false)}
        onLoadSlot={(slotId) => {
          setActiveSlotId(slotId);
          setRosterOpen(false);
          showToast(`Loaded ${slots[slotId]?.character.name || `Slot ${slotId}`}`);
        }}
        onOpenCreator={(slotId, legacy) => {
          setRosterOpen(false);
          setCreatorError(null);
          setCreatorState({ open: true, slotId, legacy: legacy || null });
        }}
        onExportSlot={(slotId) => {
          const s = slots[slotId];
          if (!s) return;
          const safe = (s.character.name || 'slot').toLowerCase().replace(/[^a-z0-9]+/g, '_');
          downloadJson(`solo_rpg_slot${slotId}_${safe}.json`, s);
          showToast(`Exported Slot ${slotId}.`);
        }}
        onWipeSlot={(slotId) => void handleWipeSlot(slotId)}
        onImportBackup={(f) => void handleImportBackup(f)}
        onSaveCheckpoint={() => void handleSaveCheckpoint()}
        onOpenWorldFiles={() => {
          setRosterOpen(false);
          setSettingsTab('files');
          setSettingsOpen(true);
        }}
      />

      <CreatorModal
        open={creatorState.open}
        slotId={creatorState.slotId}
        legacyWorld={creatorState.legacy}
        worldMd={creatorState.legacy?.worldMd || settings.worldMd}
        rulesMd={creatorState.legacy?.rulesMd || settings.rulesMd}
        selectedModel={settings.selectedModel}
        isBusy={isBusy}
        errorMessage={creatorError}
        onDismissError={() => setCreatorError(null)}
        onClose={() => {
          setCreatorError(null);
          setCreatorState((prev) => ({ ...prev, open: false, legacy: null }));
        }}
        onOpenWorldForge={() => {
          setCreatorError(null);
          setCreatorState((prev) => ({ ...prev, open: false, legacy: null }));
          setSettingsTab('files');
          setSettingsOpen(true);
        }}
        onLaunch={(payload) => void handleLaunchCampaign(payload)}
      />

      <SettingsModal
        open={settingsOpen}
        initialTab={settingsTab}
        settings={settings}
        activeCampaign={campaign}
        hasActiveCampaign={Boolean(campaign)}
        isForgingWorld={isForgingWorld}
        apiKeySaved={apiKeySaved}
        onClose={() => setSettingsOpen(false)}
        onUpdateSettings={updateSettings}
        onUpdateActiveCampaignFiles={handleUpdateActiveCampaignFiles}
        onGenerateWorldAndRules={handleGenerateWorldAndRules}
        onSelectPreset={(presetKey) => {
          updateSettings({ fallbackTheme: presetKey, allowSessionTheme: false });
          if (activeSlotId) {
            updateActiveCampaign((draft) => {
              draft.sessionTheme = null;
            });
          }
        }}
        onEnableAutoWorldTheme={(enabled) => {
          updateSettings({ allowSessionTheme: enabled });
          if (enabled && activeSlotId) {
            updateActiveCampaign((draft) => {
              draft.sessionTheme = null;
            });
          }
        }}
        onSyncWorldToActive={handleSyncWorldToActive}
        onExportFullBackup={() => {
          downloadJson(`solo_rpg_full_backup_${new Date().toISOString().slice(0, 10)}.json`, {
            schemaVersion: CURRENT_SCHEMA_VERSION,
            type: 'solo_rpg_full_backup',
            exportedAt: new Date().toISOString(),
            settings,
            slots: Object.values(slots),
          });
          showToast('Exported full backup.');
        }}
        onImportBackup={(f) => void handleImportBackup(f)}
        onRequestResetWorld={() => {
          setConfirmState({
            title: 'Reset World Guide?',
            message:
              'Restore the default Brindleford & The Sunken Keep world guide? Any unsaved custom edits in the World Guide editor will be replaced.',
            confirmLabel: 'Reset World Guide',
            tone: 'danger',
            onConfirm: () => {
              setConfirmState(null);
              const parsedDefault = parseWorldGuideLocations(DEFAULT_WORLD_MD, DEFAULT_RULES_MD);
              const { rulesMd: adaptedRules } = adaptRulesIfAutoManaged(
                settings.rulesMd,
                parsedDefault.worldName,
                parsedDefault.genre,
                parsedDefault.hudConfig
              );
              updateSettings({ worldMd: DEFAULT_WORLD_MD, rulesMd: adaptedRules });
              showToast('Restored default World Guide.');
            },
          });
        }}
        onRequestResetRules={() => {
          setConfirmState({
            title: 'Reset Rules File?',
            message:
              'Restore the default rules markdown? Any custom edits in the Rules File editor will be replaced.',
            confirmLabel: 'Reset Rules',
            tone: 'danger',
            onConfirm: () => {
              setConfirmState(null);
              updateSettings({ rulesMd: DEFAULT_RULES_MD });
              showToast('Restored default Rules file.');
            },
          });
        }}
        onRequestResetAllSaves={() => {
          setConfirmState({
            title: 'Reset All Local Saves?',
            message:
              'This permanently wipes all campaign slots stored in this browser and restores a fresh starter campaign in Slot 1. Export a backup first if you want to keep your progress.',
            confirmLabel: 'Reset All Saves',
            tone: 'danger',
            onConfirm: () => {
              setConfirmState(null);
              void handleResetAllSaves();
            },
          });
        }}
        onApiKeyChange={(hasKey) => setApiKeySaved(hasKey)}
        onToast={showToast}
      />

      <ApiKeySetupModal
        open={apiKeyPromptOpen}
        hasExistingKey={apiKeySaved}
        onSaved={() => {
          setApiKeySaved(true);
          setApiKeyPromptOpen(false);
          showToast('Gemini API key saved locally. Ready to play!');
        }}
        onCleared={() => {
          setApiKeySaved(false);
          showToast('Gemini API key cleared.');
        }}
        onSkip={() => setApiKeyPromptOpen(false)}
      />

      <QuickStatModal
        field={settings.godMode ? quickStatField : null}
        campaign={campaign}
        onClose={() => setQuickStatField(null)}
        onSave={(field, val) => {
          if (!settings.godMode) return;
          updateActiveCampaign((draft) => {
            draft.character[field] = val;
          });
          showToast('Updated character stat.');
        }}
      />

      <DeathModal
        open={deathOpen}
        campaign={campaign}
        onClose={() => setDeathOpen(false)}
        onWipe={() => {
          if (activeSlotId) void handleWipeSlot(activeSlotId);
        }}
        onLegacy={() => {
          if (!campaign) return;
          setDeathOpen(false);
          setCreatorState({ open: true, slotId: campaign.slotId, legacy: campaign });
        }}
      />

      <ConfirmModal
        open={Boolean(confirmState)}
        title={confirmState?.title || ''}
        message={confirmState?.message || ''}
        confirmLabel={confirmState?.confirmLabel}
        tone={confirmState?.tone}
        onConfirm={() => confirmState?.onConfirm()}
        onCancel={() => setConfirmState(null)}
      />

      {/* Toast Notification */}
      {toastState && (
        <div
          role={toastState.tone === 'error' ? 'alert' : 'status'}
          data-testid="toast-banner"
          data-tone={toastState.tone}
          className={`fixed bottom-16 lg:bottom-5 left-1/2 -translate-x-1/2 z-[100] max-w-[90vw] px-4 py-2 rounded-xl text-xs font-semibold shadow-xl text-center pointer-events-none border ${
            toastState.tone === 'error'
              ? 'bg-red-950/95 border-red-500 text-red-100'
              : toastState.tone === 'warn'
                ? 'bg-amber-950/95 border-amber-400 text-amber-100'
                : 'bg-[var(--surface-elev)] border-[var(--accent)] text-[var(--text)]'
          }`}
        >
          {toastState.msg}
        </div>
      )}
    </div>
  );
}
