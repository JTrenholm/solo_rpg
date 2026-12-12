import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Dices,
  Eye,
  EyeOff,
  Flame,
  KeyRound,
  MapPin,
  Moon,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldAlert,
  Sparkles,
  Square,
  Store,
  Sun,
  Swords,
  Trophy,
  Undo2,
  Users,
  X,
  Zap,
} from 'lucide-react';
import type { PlayErrorInfo } from '../engine/gmClient';
import {
  buildResolvedRollPrompt,
  CLOCK_KIND_COLORS,
  formatMoney,
  getDaylightMeta,
  hasBoardNotification,
  isCombatSkillName,
  isShopItemRepeatable,
  resolveD100Roll,
  rollDiceExpr,
} from '../engine/rpgEngine';
import type { Campaign, DisplayRoll, RealityCheckBannerState } from '../engine/types';
import type { ActiveMoodInfo } from '../engine/worldAtmosphere';
import { ClockPieSvg } from './ClockPieSvg';
import { MarkdownText } from './MarkdownText';
import { StoryBoardDrawer } from './StoryBoardDrawer';
import {
  VirtualDiceCanvas,
  type VirtualDiceRollRequest,
  type VirtualDiceSpec,
} from './VirtualDiceCanvas';

interface Props {
  campaign: Campaign | null;
  isBusy: boolean;
  streamingText: string;
  streamingStatus: string;
  errorBanner: PlayErrorInfo | null;
  realityCheck?: RealityCheckBannerState | null;
  onDismissRealityCheck?: () => void;
  onRealityEscape?: () => void;
  onRealityFindShelter?: () => void;
  onRealityTravel?: (locId: string, locName: string) => void;
  onRealityDoSuggested?: (suggestedAction: string) => void;
  onRealityEditAction?: (originalText: string) => void;
  moodInfo?: ActiveMoodInfo;
  showActionTray: boolean;
  onToggleActionTray: () => void;
  onCycleMood?: () => void;
  onRetryFailed: () => void;
  onOpenApiKeySettings: () => void;
  onSwitchModelAndRetry: () => void;
  onDismissError: () => void;
  onSendTurn: (
    text: string,
    opts?: { isRoll?: boolean; displayRoll?: DisplayRoll; clearPendingRoll?: boolean }
  ) => void;
  onBuyShopItem: (idx: number, zoneIdx: number) => void;
  onCloseShop: () => void;
  onAskVendor: (requestText: string) => void;
  onCancelGen: () => void;
  onUndo: () => void;
  onReroll: () => void;
  onCancelLockedRoll: () => void;
  onOpenMap: () => void;
  onOpenCodex?: () => void;
  onDismissLooseEnd?: (id: string) => void;
  onContinueSandbox?: () => void;
  onOpenRoster?: () => void;
  prefillInput?: { text: string; seq: number } | null;
  onOpenCreator: () => void;
  onPlaySound: (type: 'dice' | 'crit' | 'fail' | 'ping') => void;
  onVibrate: (pattern: number | number[]) => void;
}

const STANDARD_DICE = ['d100', 'd20', 'd12', 'd10', 'd6', 'd4'];

export const PlayView: React.FC<Props> = ({
  campaign,
  isBusy,
  streamingText,
  streamingStatus,
  errorBanner,
  realityCheck,
  onDismissRealityCheck,
  onRealityEscape,
  onRealityFindShelter,
  onRealityTravel,
  onRealityDoSuggested,
  onRealityEditAction,
  moodInfo,
  showActionTray,
  onToggleActionTray,
  onCycleMood,
  onRetryFailed,
  onOpenApiKeySettings,
  onSwitchModelAndRetry,
  onDismissError,
  onSendTurn,
  onBuyShopItem,
  onCloseShop,
  onAskVendor,
  onCancelGen,
  onUndo,
  onReroll,
  onCancelLockedRoll,
  onOpenMap,
  onOpenCodex,
  onDismissLooseEnd,
  onContinueSandbox,
  onOpenRoster,
  prefillInput,
  onOpenCreator,
  onPlaySound,
  onVibrate,
}) => {
  const [inputVal, setInputVal] = useState('');
  const [diceOpen, setDiceOpen] = useState(false);
  const [boardOpen, setBoardOpen] = useState(false);
  const [customExpr, setCustomExpr] = useState('2d6+3');
  const [trayRolling, setTrayRolling] = useState(false);
  const [trayRollReq, setTrayRollReq] = useState<VirtualDiceRollRequest | null>(null);
  const [trayPendingDetail, setTrayPendingDetail] = useState<string>('Ready');
  const [trayDetail, setTrayDetail] = useState<string>('Ready');
  const [lastTrayDetail, setLastTrayDetail] = useState<string | null>(null);

  const [combatExpanded, setCombatExpanded] = useState(true);
  const [shopExpanded, setShopExpanded] = useState(true);
  const [shopZones, setShopZones] = useState<Record<number, number>>({});
  const [vendorQuery, setVendorQuery] = useState('');
  const [openClockId, setOpenClockId] = useState<string | null>(null);
  const [lockRolling, setLockRolling] = useState(false);
  const [lockRollReq, setLockRollReq] = useState<VirtualDiceRollRequest | null>(null);
  const [lockPendingVerdict, setLockPendingVerdict] = useState<{
    verdict: DisplayRoll;
    stakes: string;
    combatActive: boolean;
  } | null>(null);
  const [lockSettledVerdict, setLockSettledVerdict] = useState<DisplayRoll | null>(null);

  const rollSeqRef = useRef(1);
  const lockRollTimerRef = useRef<number | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const chatScrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Reset per-item zone overrides and re-expand storefront when vendor offer changes
  const activeShopSig = campaign?.activeShop
    ? `${campaign.activeShop.vendor}:${campaign.activeShop.items.map((i) => i.name).join('|')}`
    : '';
  useEffect(() => {
    setShopZones({});
    if (activeShopSig) setShopExpanded(true);
  }, [activeShopSig]);

  // Fill and focus #player-input when Use / Cast is triggered from the Abilities tracker
  useEffect(() => {
    if (!prefillInput?.text) return;
    setInputVal(prefillInput.text);
    const id = window.setTimeout(() => {
      const ta = textareaRef.current;
      if (ta) {
        ta.focus();
        const end = prefillInput.text.length;
        ta.setSelectionRange(end, end);
        ta.style.height = 'auto';
        ta.style.height = `${Math.min(ta.scrollHeight, 120)}px`;
      }
    }, 30);
    return () => window.clearTimeout(id);
  }, [prefillInput]);

  // Clean up any pending roll timer on unmount or when switching campaign slots
  useEffect(() => {
    if (lockRollTimerRef.current) {
      window.clearTimeout(lockRollTimerRef.current);
      lockRollTimerRef.current = null;
    }
    setLockRolling(false);
    setLockRollReq(null);
    setLockPendingVerdict(null);
    setLockSettledVerdict(null);
    setTrayRolling(false);
    setTrayRollReq(null);
    setOpenClockId(null);
    setBoardOpen(false);
    return () => {
      if (lockRollTimerRef.current) {
        window.clearTimeout(lockRollTimerRef.current);
        lockRollTimerRef.current = null;
      }
    };
  }, [campaign?.slotId]);

  useEffect(() => {
    const el = chatScrollRef.current;
    if (!el) return;
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 220;
    if (nearBottom || !streamingText) {
      el.scrollTo({ top: el.scrollHeight, behavior: streamingText ? 'auto' : 'smooth' });
    }
  }, [campaign?.chat.length, streamingText, isBusy]);

  if (!campaign) {
    return (
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-6 text-center space-y-4">
          <h2 className="font-display text-2xl font-semibold text-[var(--text)]">
            No Active Campaign
          </h2>
          <p className="text-sm text-[var(--muted)] leading-relaxed">
            Create a character in any of your three persistent world slots, or load a saved adventure from the Roster.
          </p>
          <button
            type="button"
            onClick={onOpenCreator}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[var(--accent)] text-[#0b0d11] font-semibold text-sm hover:opacity-90 cursor-pointer"
          >
            Create Character
          </button>
        </div>
      </div>
    );
  }

  const curLoc = campaign.locations.find((l) => l.id === campaign.character.locationId);
  const lastGm = [...campaign.chat].reverse().find((m) => m.role === 'gm');
  const showContinue = Boolean(lastGm?.truncated && !isBusy && !campaign.pendingRoll && campaign.status === 'ALIVE');
  const choices =
    !isBusy && !campaign.pendingRoll && campaign.status === 'ALIVE'
      ? campaign.suggestedChoices || []
      : [];
  const inputLocked = isBusy || Boolean(campaign.pendingRoll) || campaign.status === 'DEAD';

  const handleSend = () => {
    const trimmed = inputVal.trim();
    if (!trimmed || inputLocked) return;
    setInputVal('');
    if (textareaRef.current) textareaRef.current.style.height = 'auto';
    onSendTurn(trimmed);
  };

  const handleRollTray = (expr: string) => {
    if (trayRolling) return;
    const result = rollDiceExpr(expr);
    if (!result) {
      setTrayDetail('Invalid dice (try 2d6+3 or d100)');
      return;
    }
    setTrayRolling(true);
    setTrayDetail('Rolling...');
    setTrayPendingDetail(result.detail);
    onPlaySound('dice');
    onVibrate(20);

    let diceSpecs: VirtualDiceSpec[];
    if (result.parsed.count === 1 && result.parsed.sides === 100) {
      const r = result.rolls[0];
      const tens = r === 100 ? '00' : String(Math.floor(r / 10) * 10).padStart(2, '0');
      const ones = r === 100 ? '0' : String(r % 10);
      diceSpecs = [
        { sides: 10, finalValue: tens, sublabel: 'tens', accentTone: 'primary' },
        { sides: 10, finalValue: ones, sublabel: 'ones', accentTone: 'secondary' },
      ];
    } else {
      diceSpecs = result.rolls.slice(0, 6).map((val, idx) => ({
        sides: result.parsed.sides,
        finalValue: String(val),
        sublabel: `d${result.parsed.sides}`,
        accentTone: idx % 2 === 0 ? 'primary' : 'secondary',
      }));
    }

    const reqId = ++rollSeqRef.current;
    setTrayRollReq({ id: reqId, dice: diceSpecs, durationMs: 760 });
  };

  const handleTraySettled = () => {
    setTrayRolling(false);
    setTrayDetail(trayPendingDetail);
    setLastTrayDetail(trayPendingDetail);
  };

  const handleExecuteLockedRoll = () => {
    if (!campaign.pendingRoll || lockRolling || isBusy) return;
    const pr = campaign.pendingRoll;
    setLockRolling(true);
    setLockSettledVerdict(null);
    onPlaySound('dice');
    onVibrate(25);

    const roll = Math.floor(Math.random() * 100) + 1;
    const tens = roll === 100 ? '00' : String(Math.floor(roll / 10) * 10).padStart(2, '0');
    const ones = roll === 100 ? '0' : String(roll % 10);
    const combatActive = Boolean(campaign.combat?.active) || isCombatSkillName(pr.skill);
    const verdict = resolveD100Roll(pr.skill, pr.target_pct, roll, { combatActive });
    const tone: VirtualDiceSpec['accentTone'] =
      verdict.tone === 'success' ? 'success' : verdict.tone === 'danger' ? 'danger' : 'primary';

    setLockPendingVerdict({ verdict, stakes: pr.stakes, combatActive });
    const reqId = ++rollSeqRef.current;
    setLockRollReq({
      id: reqId,
      dice: [
        { sides: 10, finalValue: tens, sublabel: 'tens', accentTone: tone },
        { sides: 10, finalValue: ones, sublabel: 'ones', accentTone: tone },
      ],
      durationMs: 820,
    });
  };

  const handleLockRollSettled = () => {
    if (!lockPendingVerdict) return;
    const { verdict, stakes, combatActive } = lockPendingVerdict;
    setLockSettledVerdict(verdict);
    if (verdict.tone === 'success') {
      onPlaySound('crit');
      onVibrate([35, 35, 65]);
    } else {
      onPlaySound('fail');
      onVibrate([60, 40, 60]);
    }

    if (lockRollTimerRef.current) window.clearTimeout(lockRollTimerRef.current);
    lockRollTimerRef.current = window.setTimeout(() => {
      lockRollTimerRef.current = null;
      setLockRolling(false);
      setLockRollReq(null);
      setLockPendingVerdict(null);
      setLockSettledVerdict(null);
      const prompt = buildResolvedRollPrompt(verdict, stakes, { combatActive });
      onSendTurn(prompt, { isRoll: true, displayRoll: verdict, clearPendingRoll: true });
    }, 620);
  };

  const renderMoodIcon = (key?: ActiveMoodInfo['key']) => {
    if (key === 'firelight') return <Flame className="w-3.5 h-3.5 text-[var(--accent)]" aria-hidden="true" />;
    if (key === 'neon') return <Zap className="w-3.5 h-3.5 text-[var(--accent-2)]" aria-hidden="true" />;
    if (key === 'stealth') return <Moon className="w-3.5 h-3.5 text-[var(--muted)]" aria-hidden="true" />;
    if (key === 'combat') return <ShieldAlert className="w-3.5 h-3.5 text-[var(--danger)]" aria-hidden="true" />;
    if (key === 'starlight') return <Sparkles className="w-3.5 h-3.5 text-[var(--accent-2)]" aria-hidden="true" />;
    return <Sun className="w-3.5 h-3.5 text-[var(--muted)]" aria-hidden="true" />;
  };

  const displayLoc = curLoc || campaign.locations[0] || null;
  const daylightMeta = getDaylightMeta(campaign.clock?.minutes ?? 480);
  const activeClocks = (campaign.clocks || []).filter((clk) => !clk.completed);
  const selectedClock = openClockId
    ? activeClocks.find((clk) => clk.id === openClockId) || null
    : null;
  const daylightBarClass: Record<string, string> = {
    'Deep Night': 'bg-[linear-gradient(90deg,#1e1b4b,#0f172a)]',
    Dawn: 'bg-[linear-gradient(90deg,#9a3412,#f59e0b)]',
    Morning: 'bg-[linear-gradient(90deg,#0284c7,#38bdf8)]',
    Afternoon: 'bg-[linear-gradient(90deg,#0369a1,#eab308)]',
    Dusk: 'bg-[linear-gradient(90deg,#c2410c,#581c87)]',
    Night: 'bg-[linear-gradient(90deg,#0f172a,#1d4ed8)]',
  };

  return (
    <div className="flex flex-col flex-1 min-h-0 min-w-0 w-full">
      {/* Live Scene Strip with 3px Full-Width Daylight Bar pinned to top edge */}
      <div
        id="scene-strip"
        data-testid="live-scene-strip"
        className="w-full min-w-0 flex flex-col bg-[var(--surface-alt)] border-b border-[var(--border)] shrink-0 overflow-hidden"
      >
        <div
          id="daylight-bar"
          data-testid="daylight-bar"
          data-daylight-band={daylightMeta.label}
          data-daylight-gradient={daylightMeta.gradient}
          title={daylightMeta.band}
          aria-label={`Daylight: ${daylightMeta.label}`}
          className={`h-[3px] w-full shrink-0 transition-all duration-700 ${
            daylightBarClass[daylightMeta.label] || 'bg-[linear-gradient(90deg,#0284c7,#38bdf8)]'
          }`}
        />
        <div className="w-full min-w-0 flex items-center justify-between gap-2 px-3 sm:px-4 py-1.5">
          <button
            type="button"
            onClick={onOpenMap}
            className="flex items-center gap-1.5 min-w-0 flex-1 text-xs text-left hover:text-[var(--accent)] transition-colors cursor-pointer overflow-hidden py-0.5"
          >
            {campaign.storyArc && campaign.storyArc.mode !== 'sandbox' && (
              <span
                data-testid="chapter-arc-badge"
                title={
                  campaign.storyArc.chapterTitle
                    ? `${campaign.storyArc.chapterTitle}${campaign.storyArc.chapterGoal ? ` — ${campaign.storyArc.chapterGoal}` : ''}`
                    : campaign.storyArc.mode === 'oneshot'
                      ? 'Quick Session (One-Shot)'
                      : campaign.storyArc.mode === 'mission'
                        ? `Medium Mission · Stage ${campaign.storyArc.currentChapter}/${campaign.storyArc.totalChapters || 3}`
                        : `Linear Story · Chapter ${campaign.storyArc.currentChapter}/${campaign.storyArc.totalChapters || 6}`
                }
                className="font-mono-tab text-[10px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded bg-[var(--accent)]/15 border border-[var(--accent)]/50 text-[var(--accent)] whitespace-nowrap shrink-0"
              >
                {campaign.storyArc.mode === 'oneshot'
                  ? 'ONE-SHOT'
                  : campaign.storyArc.mode === 'mission'
                    ? `STAGE ${campaign.storyArc.currentChapter}/${campaign.storyArc.totalChapters || 3}`
                    : `CH ${campaign.storyArc.currentChapter}/${campaign.storyArc.totalChapters || 6}`}
              </span>
            )}
            <MapPin className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" aria-hidden="true" />
            <span className="font-semibold text-[var(--text)] whitespace-nowrap shrink-0">
              {displayLoc?.name || campaign.worldName}
            </span>
            {(campaign.sceneState?.objective || displayLoc?.subtitle) && (
              <>
                <span className="text-[var(--muted)] shrink-0" aria-hidden="true">·</span>
                <span className="text-[var(--muted)] truncate min-w-0">
                  {campaign.sceneState?.objective || displayLoc?.subtitle}
                </span>
              </>
            )}
          </button>

          <div className="flex items-center gap-2 shrink-0">
            {moodInfo && onCycleMood && (
              <button
                type="button"
                data-testid="mood-lighting-btn"
                onClick={onCycleMood}
                title={`Mood lighting (${moodInfo.isAuto ? 'Auto' : 'Pinned'}): ${moodInfo.label} — ${moodInfo.sublabel}. Tap to cycle.`}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-[var(--border)] bg-[var(--surface)] text-[11px] font-medium text-[var(--text)] hover:border-[var(--accent)] transition-colors cursor-pointer"
              >
                {renderMoodIcon(moodInfo.key)}
                <span className="hidden sm:inline whitespace-nowrap">
                  {moodInfo.isAuto ? moodInfo.label : `${moodInfo.label} · Pin`}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={onOpenMap}
              className="inline-flex items-center gap-0.5 text-[11px] font-medium text-[var(--muted)] hover:text-[var(--text)] shrink-0 lg:hidden cursor-pointer"
            >
              Map
              <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {/* Slim SVG Pie-Slice Progress Clock Strip (#clock-strip) */}
      {activeClocks.length > 0 && (
        <div className="w-full min-w-0 shrink-0 bg-[var(--surface)]/95 border-b border-[var(--border)]">
          <div
            id="clock-strip"
            data-testid="clock-strip"
            role="region"
            aria-label="Active Progress Clocks"
            className="h-8 w-full flex items-center gap-1.5 overflow-x-auto no-scrollbar px-3 sm:px-4"
          >
            {activeClocks.map((clk) => {
              const color = CLOCK_KIND_COLORS[clk.kind] || '#ef4444';
              const isSelected = selectedClock?.id === clk.id;
              const justTicked =
                campaign.turnCount > 0 && clk.lastTickedTurn === campaign.turnCount;
              return (
                <button
                  key={clk.id}
                  type="button"
                  data-testid={`clock-pill-${clk.id}`}
                  aria-expanded={isSelected}
                  aria-label={`${clk.name} ${clk.filled}/${clk.segments}`}
                  onClick={() => setOpenClockId((prev) => (prev === clk.id ? null : clk.id))}
                  className={`h-6 px-2 rounded-full border text-[11px] inline-flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[var(--surface-elev)] border-[var(--accent)] text-[var(--text)]'
                      : 'bg-[var(--bg)]/80 border-[var(--border)] text-[var(--text)]/90 hover:border-[var(--accent)]/70'
                  } ${justTicked ? 'clock-tick-pulse' : ''}`}
                >
                  <ClockPieSvg filled={clk.filled} segments={clk.segments} color={color} size={18} />
                  <span className="font-medium max-w-[132px] truncate">{clk.name}</span>
                  <span className="font-mono-tab font-bold text-[10px] text-[var(--muted)]">
                    {clk.filled}/{clk.segments}
                  </span>
                </button>
              );
            })}
          </div>

          {selectedClock && (
            <div
              id="clock-popover"
              data-testid="clock-popover"
              role="region"
              aria-label={`Clock details: ${selectedClock.name}`}
              className="px-3 sm:px-4 py-2 bg-[var(--surface-alt)] border-t border-[var(--border)] flex items-start justify-between gap-2.5 text-xs"
            >
              <div className="flex items-start gap-2 min-w-0">
                <ClockPieSvg
                  filled={selectedClock.filled}
                  segments={selectedClock.segments}
                  color={CLOCK_KIND_COLORS[selectedClock.kind] || '#ef4444'}
                  size={20}
                  className="mt-0.5"
                />
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-[var(--text)]">{selectedClock.name}</span>
                    <span className="font-mono-tab text-[11px] font-bold text-[var(--muted)]">
                      {selectedClock.filled}/{selectedClock.segments}
                    </span>
                    <span
                      className={`font-mono-tab text-[10px] font-bold uppercase px-1.5 py-0.5 rounded border ${
                        selectedClock.kind === 'danger'
                          ? 'text-[#ef4444] border-[#ef4444]/40 bg-[#ef4444]/10'
                          : selectedClock.kind === 'rival'
                            ? 'text-[#f59e0b] border-[#f59e0b]/40 bg-[#f59e0b]/10'
                            : 'text-[#38bdf8] border-[#38bdf8]/40 bg-[#38bdf8]/10'
                      }`}
                    >
                      {selectedClock.kind}
                    </span>
                  </div>
                  <p className="m-0 text-[11px] text-[var(--muted)] leading-snug">
                    <span className="font-semibold text-[var(--text)]/85">When full:</span>{' '}
                    {selectedClock.trigger || 'Immediate world consequence triggers.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                data-testid="clock-popover-close"
                aria-label="Close clock details"
                onClick={() => setOpenClockId(null)}
                className="min-h-[26px] min-w-[26px] rounded-md border border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--text)] inline-flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Upgraded Tactical Combat Banner */}
      {campaign.combat?.active && (
        <div
          id="tactical-banner"
          data-testid="tactical-banner"
          className="bg-[var(--danger)]/10 border-b border-[var(--danger)]/45 px-3 sm:px-4 py-2 text-xs shrink-0"
        >
          <button
            type="button"
            onClick={() => setCombatExpanded((prev) => !prev)}
            className="w-full flex items-center justify-between gap-2 font-semibold text-[var(--text)] cursor-pointer text-left"
            aria-expanded={combatExpanded}
          >
            <span className="inline-flex items-center gap-1.5 flex-wrap min-w-0">
              <Swords className="w-3.5 h-3.5 text-[var(--danger)] shrink-0" aria-hidden="true" />
              <span className="text-[var(--danger)] tracking-wide uppercase font-bold text-[11px]">
                COMBAT
              </span>
              <span className="text-[var(--muted)]" aria-hidden="true">·</span>
              <span className="text-[var(--text)]">
                Cover:{' '}
                <strong
                  className={
                    /exposed/i.test(campaign.combat.playerCover || campaign.combat.cover || 'Exposed')
                      ? 'text-[var(--danger)]'
                      : /hard|hidden|flank/i.test(campaign.combat.playerCover || campaign.combat.cover || '')
                        ? 'text-[var(--success)]'
                        : 'text-[var(--accent)]'
                  }
                >
                  {campaign.combat.playerCover || campaign.combat.cover || 'Exposed'}
                </strong>
              </span>
              <span className="text-[var(--muted)]" aria-hidden="true">·</span>
              <span className="text-[var(--text)]">
                Range: <strong className="font-mono-tab">{campaign.combat.range || 'Close'}</strong>
              </span>
            </span>
            {combatExpanded ? (
              <ChevronDown className="w-4 h-4 text-[var(--muted)] shrink-0" aria-hidden="true" />
            ) : (
              <ChevronRight className="w-4 h-4 text-[var(--muted)] shrink-0" aria-hidden="true" />
            )}
          </button>

          {combatExpanded && (
            <div className="mt-2 space-y-1.5">
              {campaign.combat.environment && (
                <div className="text-[11px] text-[var(--muted)]">
                  Field: <span className="text-[var(--text)]">{campaign.combat.environment}</span>
                </div>
              )}
              {campaign.combat.enemies.length > 0 && (
                <div className="space-y-1" data-testid="tactical-enemy-list">
                  {campaign.combat.enemies.map((enemy, idx) => {
                    const maxHp = Math.max(1, enemy.maxHp ?? 2);
                    const isDown =
                      (enemy.hp !== undefined && enemy.hp <= 0) ||
                      /^(down|dead|defeated|slain|surrendered|fled|escaped)$/i.test(enemy.status || '');
                    const curHp = isDown ? 0 : Math.min(maxHp, Math.max(0, enemy.hp ?? maxHp));
                    return (
                      <div
                        key={idx}
                        data-testid={`combat-enemy-${idx}`}
                        className={`flex flex-wrap items-center justify-between gap-x-2.5 gap-y-1 rounded-lg px-2.5 py-1.5 border ${
                          isDown
                            ? 'bg-[var(--surface)]/55 border-[var(--border)]/60 opacity-65'
                            : 'bg-[var(--surface)]/90 border-[var(--danger)]/35'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0 flex-wrap">
                          <span
                            className={`font-semibold ${
                              isDown ? 'line-through text-[var(--muted)]' : 'text-[var(--text)]'
                            }`}
                          >
                            {enemy.name}
                          </span>
                          {isDown ? (
                            <span className="font-mono-tab text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-[var(--surface-alt)] text-[var(--muted)] border border-[var(--border)]">
                              DOWN
                            </span>
                          ) : (
                            <span
                              className="inline-flex items-center gap-1.5 font-mono-tab text-[11px]"
                              aria-label={`${curHp} of ${maxHp} HP`}
                            >
                              <span className="inline-flex items-center gap-0.5" aria-hidden="true">
                                {Array.from({ length: maxHp }).map((_, pipIdx) => (
                                  <span
                                    key={pipIdx}
                                    className={`inline-block w-2 h-2 rounded-[2px] border ${
                                      pipIdx < curHp
                                        ? 'bg-[var(--danger)] border-[var(--danger)]'
                                        : 'bg-transparent border-[var(--muted)]/60'
                                    }`}
                                  />
                                ))}
                              </span>
                              <span className="text-[var(--text)] font-semibold">
                                {curHp}/{maxHp} HP
                              </span>
                            </span>
                          )}
                          <span className="text-[11px] text-[var(--muted)]">
                            {enemy.distance || 'Close'}
                          </span>
                        </div>
                        {!isDown && enemy.intent && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded bg-[var(--danger)]/15 border border-[var(--danger)]/35 text-[var(--text)]">
                            <ArrowRight className="w-3 h-3 text-[var(--danger)] shrink-0" aria-hidden="true" />
                            <span>{enemy.intent}</span>
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Narrative Stream */}
      <div
        ref={chatScrollRef}
        data-testid="chat-log"
        className="flex-1 min-h-0 min-w-0 w-full overflow-y-auto overflow-x-hidden px-3 sm:px-4 py-3.5 space-y-3.5"
      >
        {campaign.chat.map((msg) => {
          if (msg.role === 'gm') {
            return (
              <article
                key={msg.id}
                className="w-full min-w-0 break-words rounded-2xl bg-[var(--surface)] border border-[var(--border)] px-3.5 sm:px-4 py-3.5"
              >
                <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--muted)] mb-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="font-semibold text-[var(--accent)]">Game Master</span>
                    {msg.model && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">{msg.model}</span>
                      </>
                    )}
                    {msg.truncated && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-[var(--danger)] font-semibold">Cut off</span>
                      </>
                    )}
                  </div>
                  <span className="font-mono-tab shrink-0">
                    {msg.time}
                    {msg.elapsed ? ` · ${msg.elapsed}s` : ''}
                  </span>
                </div>

                <MarkdownText text={msg.text} />

                {msg.beats && msg.beats.length > 0 && (
                  <div className="mt-3 space-y-1.5" data-testid="world-beats-list">
                    {msg.beats.map((beat) => {
                      const borderClass =
                        beat.kind === 'danger'
                          ? 'border-l-[#ef4444]'
                          : beat.kind === 'rival'
                            ? 'border-l-[#f59e0b]'
                            : beat.kind === 'stage'
                              ? 'border-l-[#eab308]'
                              : 'border-l-[#38bdf8]';
                      const titleColorClass =
                        beat.kind === 'danger'
                          ? 'text-[#ef4444]'
                          : beat.kind === 'rival'
                            ? 'text-[#f59e0b]'
                            : beat.kind === 'stage'
                              ? 'text-[#eab308]'
                              : 'text-[#38bdf8]';
                      return (
                        <div
                          key={beat.id}
                          data-testid="world-beat-card"
                          data-beat-kind={beat.kind}
                          className={`world-beat-card rounded-lg bg-[var(--bg)]/85 border border-[var(--border)] border-l-[3px] ${borderClass} px-3 py-2 flex items-start gap-2.5`}
                        >
                          {beat.clock && (
                            <ClockPieSvg
                              filled={beat.clock.filled}
                              segments={beat.clock.segments}
                              color={beat.clock.color}
                              size={18}
                              className="mt-0.5"
                            />
                          )}
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div
                              className={`font-mono-tab text-[11px] font-bold tracking-wide uppercase truncate ${titleColorClass}`}
                            >
                              {beat.title}
                            </div>
                            {beat.detail && (
                              <div className="text-xs text-[var(--text)]/90 leading-snug">
                                {beat.detail}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {msg.deltas && msg.deltas.length > 0 && (
                  <div className="mt-3 pt-2.5 border-t border-[var(--border)] flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono-tab">
                    {msg.deltas.map((d, idx) => (
                      <span
                        key={idx}
                        className={
                          d.tone === 'pos'
                            ? 'text-[var(--success)]'
                            : d.tone === 'neg'
                              ? 'text-[var(--danger)]'
                              : 'text-[var(--muted)]'
                        }
                      >
                        {d.text}
                      </span>
                    ))}
                  </div>
                )}
              </article>
            );
          }

          if (msg.role === 'roll' && msg.displayRoll) {
            const dr = msg.displayRoll;
            const toneClass =
              dr.tone === 'success'
                ? 'text-[var(--success)]'
                : dr.tone === 'warn'
                  ? 'text-[var(--accent)]'
                  : 'text-[var(--danger)]';
            return (
              <div
                key={msg.id}
                className="rounded-xl bg-[var(--surface-alt)] border border-[var(--accent)]/60 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <span className="font-semibold text-[var(--text)]">
                  d100 Check · {dr.skill}{' '}
                  <span className="font-mono-tab text-[var(--muted)]">(Target {dr.target}%)</span>
                </span>
                <span className={`font-mono-tab font-bold ${toneClass}`}>
                  Rolled {dr.roll} · {dr.outcome}
                </span>
              </div>
            );
          }

          if (msg.role === 'system') {
            return (
              <div
                key={msg.id}
                className="rounded-xl bg-[var(--surface-alt)]/70 border border-dashed border-[var(--border)] px-4 py-3 text-xs text-[var(--muted)]"
              >
                <div className="flex items-center justify-between mb-1.5 text-[11px]">
                  <span className="font-semibold text-[var(--accent-2)]">System Summary</span>
                  <span className="font-mono-tab">{msg.time}</span>
                </div>
                <pre className="m-0 whitespace-pre-wrap font-mono-tab text-[12px] leading-relaxed text-[var(--text)]/90">
                  {msg.text}
                </pre>
              </div>
            );
          }

          return (
            <div key={msg.id} className="flex justify-end">
              <div className="max-w-[88%] rounded-2xl bg-[var(--surface-elev)] border border-[var(--border)] px-4 py-3">
                <div className="flex items-center justify-between gap-3 text-[11px] text-[var(--muted)] mb-1">
                  <span className="font-semibold text-[var(--accent-2)]">{campaign.character.name}</span>
                  <span className="font-mono-tab">{msg.time}</span>
                </div>
                <p className="m-0 text-[14.5px] leading-relaxed whitespace-pre-wrap text-[var(--text)]">
                  {msg.text}
                </p>
              </div>
            </div>
          );
        })}

        {/* Live Streaming Card */}
        {isBusy && (
          <article
            data-testid="streaming-message"
            className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] px-4 py-3.5"
          >
            <div className="flex items-center justify-between text-[11px] text-[var(--muted)] mb-2">
              <span className="font-semibold text-[var(--accent)]">Game Master</span>
              <span className="font-mono-tab">{streamingStatus || 'thinking...'}</span>
            </div>
            {streamingText ? (
              <MarkdownText text={streamingText} />
            ) : (
              <div className="text-sm text-[var(--muted)]">Weaving the next scene...</div>
            )}
          </article>
        )}

        <div ref={chatEndRef} />
      </div>

      {/* Actionable Error Banner */}
      {errorBanner && (
        <div
          role="alert"
          data-testid="play-error-banner"
          className="mx-3 sm:mx-4 mb-2 rounded-xl bg-[var(--danger)]/12 border border-[var(--danger)]/55 px-3.5 py-3 text-xs space-y-2.5 shrink-0"
        >
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-[var(--danger)] shrink-0 mt-0.5" aria-hidden="true" />
            <div className="min-w-0 space-y-0.5">
              <div className="font-semibold text-[var(--text)]">{errorBanner.title}</div>
              <div className="text-[var(--muted)] leading-relaxed break-words">{errorBanner.message}</div>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {errorBanner.kind === 'auth' && (
              <button
                type="button"
                data-testid="error-open-key-btn"
                onClick={onOpenApiKeySettings}
                className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[var(--accent)] text-[#0b0d11] font-semibold inline-flex items-center gap-1.5 hover:opacity-90 cursor-pointer"
              >
                <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Open API Key Settings</span>
              </button>
            )}
            {errorBanner.kind === 'rate_limit' && (
              <button
                type="button"
                data-testid="error-switch-flash-lite-btn"
                onClick={onSwitchModelAndRetry}
                className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[var(--accent)] text-[#0b0d11] font-semibold inline-flex items-center gap-1.5 hover:opacity-90 cursor-pointer"
              >
                <Zap className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Switch to Flash-Lite &amp; Retry</span>
              </button>
            )}
            <button
              type="button"
              data-testid="error-retry-btn"
              onClick={onRetryFailed}
              className={`min-h-[36px] px-3 py-1.5 rounded-lg font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                errorBanner.kind === 'auth' || errorBanner.kind === 'rate_limit'
                  ? 'bg-[var(--surface-alt)] border border-[var(--border)] text-[var(--text)] hover:border-[var(--accent)]'
                  : 'bg-[var(--accent)] text-[#0b0d11] hover:opacity-90'
              }`}
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Retry Turn</span>
            </button>
            <button
              type="button"
              data-testid="error-dismiss-btn"
              onClick={onDismissError}
              className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[var(--surface-alt)] border border-[var(--border)] text-[var(--muted)] hover:text-[var(--text)] font-medium cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Pending Roll Lock Card */}
      {campaign.pendingRoll && campaign.status === 'ALIVE' && !isBusy && (
        <div
          data-testid="roll-lock-card"
          className="mx-4 mb-2 rounded-2xl bg-[var(--surface-alt)] border border-[var(--accent)] p-4 shrink-0 space-y-3"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-xs font-semibold text-[var(--accent)]">Skill Check Required</div>
              <h3 className="font-display text-lg font-semibold text-[var(--text)] mt-0.5">
                {campaign.pendingRoll.skill}
              </h3>
              <div className="text-xs text-[var(--muted)] mt-1 space-x-2">
                <span className="font-mono-tab">Base {campaign.pendingRoll.base_pct}%</span>
                {(campaign.pendingRoll.modifiers || []).map((mod, idx) => (
                  <span
                    key={idx}
                    className={`font-mono-tab ${
                      mod.value >= 0 ? 'text-[var(--success)]' : 'text-[var(--danger)]'
                    }`}
                  >
                    · {mod.label} {mod.value >= 0 ? `+${mod.value}%` : `${mod.value}%`}
                  </span>
                ))}
              </div>
            </div>
            <div className="text-right shrink-0">
              <div className="text-[11px] text-[var(--muted)]">Target</div>
              <div className="font-mono-tab text-2xl font-bold text-[var(--accent)]">
                {campaign.pendingRoll.target_pct}%
              </div>
            </div>
          </div>

          <p className="m-0 text-xs text-[var(--muted)]">
            Stakes: <span className="text-[var(--text)]">{campaign.pendingRoll.stakes}</span>
          </p>

          {lockRollReq && (
            <div className="space-y-2">
              <VirtualDiceCanvas
                rollRequest={lockRollReq}
                height={96}
                onSettled={handleLockRollSettled}
                onBounce={() => onPlaySound('dice')}
                testId="roll-lock-dice-canvas"
              />
              {lockSettledVerdict && (
                <div className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-[var(--bg)] border border-[var(--border)] text-xs font-mono-tab font-bold">
                  <span
                    className={
                      lockSettledVerdict.tone === 'success'
                        ? 'text-[var(--success)]'
                        : lockSettledVerdict.tone === 'warn'
                          ? 'text-[var(--accent)]'
                          : 'text-[var(--danger)]'
                    }
                  >
                    Rolled {lockSettledVerdict.roll} vs {lockSettledVerdict.target}%
                  </span>
                  <span className="text-[var(--text)]">{lockSettledVerdict.outcome}</span>
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={lockRolling || isBusy}
              onClick={handleExecuteLockedRoll}
              className="min-h-[44px] rounded-xl bg-[var(--accent)] text-[#0b0d11] font-semibold text-sm hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              Roll d100
            </button>
            <button
              type="button"
              disabled={lockRolling || isBusy}
              onClick={onCancelLockedRoll}
              className="min-h-[44px] rounded-xl bg-[var(--surface)] border border-[var(--border)] text-[var(--text)] font-semibold text-sm hover:border-[var(--accent)] disabled:opacity-50 cursor-pointer"
            >
              Change Action
            </button>
          </div>
        </div>
      )}

      {/* Interactive Button Storefront (#shop-card) */}
      {campaign.activeShop && campaign.activeShop.items.length > 0 && campaign.status === 'ALIVE' && (
        <section
          id="shop-card"
          data-testid="shop-card"
          aria-label={`Storefront: ${campaign.activeShop.vendor}`}
          className="mx-3 sm:mx-4 mb-2 rounded-2xl bg-[var(--surface-alt)] border border-[var(--accent-2)]/70 shadow-lg shrink-0 overflow-hidden"
        >
          <div className="px-3.5 py-2.5 bg-[var(--surface)]/90 border-b border-[var(--border)] flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setShopExpanded((prev) => !prev)}
              aria-expanded={shopExpanded}
              className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
            >
              <Store className="w-4 h-4 text-[var(--accent-2)] shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <div className="font-display text-sm font-semibold text-[var(--text)] truncate">
                  {campaign.activeShop.vendor}
                </div>
                {campaign.activeShop.subtitle && (
                  <div className="text-[11px] text-[var(--muted)] truncate">
                    {campaign.activeShop.subtitle}
                  </div>
                )}
              </div>
              {shopExpanded ? (
                <ChevronDown className="w-4 h-4 text-[var(--muted)] shrink-0" aria-hidden="true" />
              ) : (
                <ChevronRight className="w-4 h-4 text-[var(--muted)] shrink-0" aria-hidden="true" />
              )}
            </button>

            <div className="flex items-center gap-2 shrink-0">
              <div
                data-testid="shop-balance"
                className="font-mono-tab text-xs font-bold text-[var(--accent)] px-2 py-1 rounded-lg bg-[var(--bg)] border border-[var(--border)] whitespace-nowrap"
              >
                {formatMoney(campaign.character.currency1, campaign.hudConfig.currency1Symbol)}
              </div>
              <button
                type="button"
                data-testid="shop-close-btn"
                onClick={onCloseShop}
                aria-label="Close shop"
                className="min-h-[32px] px-2.5 rounded-lg bg-[var(--surface-alt)] border border-[var(--border)] text-xs font-semibold text-[var(--muted)] hover:text-[var(--text)] hover:border-[var(--accent-2)] inline-flex items-center gap-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Close</span>
              </button>
            </div>
          </div>

          {shopExpanded && (
            <>
              <div className="max-h-[195px] overflow-y-auto divide-y divide-[var(--border)]/70 px-3.5">
                {campaign.activeShop.items.map((item, idx) => {
                  const repeatable = isShopItemRepeatable(item);
                  const alreadyBought = Boolean(item.purchased) && !repeatable;
                  const canAfford = campaign.character.currency1 >= item.price;
                  const priceLabel = formatMoney(item.price, campaign.hudConfig.currency1Symbol);
                  const selectedZone = shopZones[idx] ?? item.zoneIdx ?? 1;
                  const typeLabel = item.type.toUpperCase();
                  const badgeTone =
                    item.type === 'heal'
                      ? 'text-[var(--success)] border-[var(--success)]/40 bg-[var(--success)]/10'
                      : item.type === 'ammo'
                        ? 'text-[var(--accent)] border-[var(--accent)]/40 bg-[var(--accent)]/10'
                        : item.type === 'service'
                          ? 'text-[var(--accent-2)] border-[var(--accent-2)]/40 bg-[var(--accent-2)]/10'
                          : 'text-[var(--muted)] border-[var(--border)] bg-[var(--bg)]';

                  return (
                    <div
                      key={`${item.name}-${idx}`}
                      data-testid={`shop-item-${idx}`}
                      className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-semibold text-[var(--text)]">
                            {item.name}
                            {(item.qty ?? 1) > 1 ? ` ×${item.qty}` : ''}
                          </span>
                          <span
                            className={`text-[10px] font-mono-tab font-bold px-1.5 py-0.5 rounded border ${badgeTone}`}
                          >
                            {typeLabel}
                          </span>
                        </div>
                        {item.notes && (
                          <p className="m-0 text-[11px] text-[var(--muted)] leading-snug break-words">
                            {item.notes}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0 flex-wrap sm:flex-nowrap">
                        {item.type === 'item' && !alreadyBought && (
                          <select
                            aria-label={`Storage zone for ${item.name}`}
                            data-testid={`shop-zone-${idx}`}
                            value={selectedZone}
                            onChange={(e) =>
                              setShopZones((prev) => ({
                                ...prev,
                                [idx]: Number(e.target.value),
                              }))
                            }
                            className="min-h-[34px] max-w-[140px] px-2 rounded-lg bg-[var(--bg)] border border-[var(--border)] text-[11px] text-[var(--text)] focus:outline-none focus:border-[var(--accent-2)] cursor-pointer"
                          >
                            {campaign.hudConfig.zones.map((zLabel, zIdx) => (
                              <option key={zIdx} value={zIdx}>
                                {zLabel}
                              </option>
                            ))}
                          </select>
                        )}

                        <button
                          type="button"
                          data-testid={`shop-buy-${idx}`}
                          disabled={alreadyBought || !canAfford || isBusy}
                          onClick={() => onBuyShopItem(idx, selectedZone)}
                          className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold font-mono-tab inline-flex items-center justify-center gap-1 whitespace-nowrap transition-colors ${
                            alreadyBought
                              ? 'bg-[var(--success)]/15 border border-[var(--success)]/45 text-[var(--success)] cursor-default'
                              : canAfford
                                ? 'bg-[var(--accent-2)] text-[#0b0d11] hover:opacity-90 cursor-pointer'
                                : 'bg-[var(--surface)] border border-[var(--border)] text-[var(--muted)] opacity-60 cursor-not-allowed'
                          }`}
                        >
                          {alreadyBought ? (
                            <span>Bought ✓</span>
                          ) : (
                            <span>Buy ({priceLabel})</span>
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const q = vendorQuery.trim();
                  if (!q || isBusy) return;
                  setVendorQuery('');
                  onAskVendor(q);
                }}
                className="px-3.5 py-2 bg-[var(--surface)]/80 border-t border-[var(--border)] flex items-center gap-2"
              >
                <input
                  type="text"
                  data-testid="shop-ask-input"
                  value={vendorQuery}
                  onChange={(e) => setVendorQuery(e.target.value)}
                  disabled={isBusy}
                  aria-label="Ask vendor for other items"
                  placeholder="Ask for something else, e.g. long-range suppressed rifle..."
                  className="flex-1 min-w-0 min-h-[34px] px-2.5 rounded-lg bg-[var(--bg)] border border-[var(--border)] text-xs text-[var(--text)] placeholder:text-[var(--muted)] focus:outline-none focus:border-[var(--accent-2)]"
                />
                <button
                  type="submit"
                  data-testid="shop-ask-btn"
                  disabled={!vendorQuery.trim() || isBusy}
                  className="min-h-[34px] px-3 rounded-lg bg-[var(--surface-alt)] border border-[var(--accent-2)]/60 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent-2)] disabled:opacity-45 cursor-pointer whitespace-nowrap"
                >
                  Ask Vendor
                </button>
              </form>
            </>
          )}
        </section>
      )}

      {/* Celebratory Campaign Completion Banner with Open-World Handoff */}
      {campaign.storyArc?.completed && campaign.status === 'ALIVE' && (
        <div className="px-3 sm:px-4 py-2 border-t border-[var(--border)] bg-[var(--bg)] shrink-0">
          <div
            data-testid="campaign-completed-banner"
            role="region"
            aria-label="Campaign Completed"
            className="rounded-2xl bg-[var(--success)]/12 border border-[var(--success)]/55 px-3.5 py-2.5 sm:px-4 sm:py-3 space-y-2.5"
          >
            <div className="flex items-start gap-2.5">
              <Trophy className="w-5 h-5 text-[var(--success)] shrink-0 mt-0.5" aria-hidden="true" />
              <div className="min-w-0 space-y-0.5">
                <div className="font-display text-sm font-semibold text-[var(--text)]">
                  {campaign.storyArc.mode === 'oneshot'
                    ? 'One-Shot Complete!'
                    : campaign.storyArc.mode === 'mission'
                      ? 'Mission Accomplished!'
                      : 'Story Arc Complete!'}
                </div>
                <p className="m-0 text-xs text-[var(--muted)] leading-relaxed">
                  {campaign.character.name} saw this {campaign.storyArc.mode === 'oneshot' ? 'encounter' : campaign.storyArc.mode === 'mission' ? 'operation' : 'story'} through to the end. Keep playing indefinitely in Open World mode or manage your slots in the Roster.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {onContinueSandbox && (
                <button
                  type="button"
                  data-testid="btn-continue-sandbox"
                  onClick={onContinueSandbox}
                  className="min-h-[38px] px-3.5 rounded-xl bg-[var(--success)] text-[#0b0d11] text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-90 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Continue in Open World</span>
                </button>
              )}
              {onOpenRoster && (
                <button
                  type="button"
                  data-testid="btn-completed-roster"
                  onClick={onOpenRoster}
                  className="min-h-[38px] px-3.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--accent)] text-xs font-semibold text-[var(--text)] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Users className="w-3.5 h-3.5 text-[var(--accent)]" aria-hidden="true" />
                  <span>Open Roster</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Reality Check Banner (Layer 1 Pre-Flight & Layer 2 GM <<<BLOCK>>>) */}
      {realityCheck && (
        <div
          id="reality-check-banner"
          data-testid="reality-check-banner"
          role="alert"
          className="px-3 sm:px-4 py-2.5 bg-[#f59e0b]/12 border-t border-[#f59e0b]/45 shrink-0 min-w-0 w-full space-y-2"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2 min-w-0">
              <AlertTriangle
                className="w-4 h-4 text-[#f59e0b] shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div className="min-w-0 space-y-0.5">
                {realityCheck.kind === 'block' && (
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#fbbf24]">
                    Reality Check
                  </div>
                )}
                <p className="m-0 text-xs sm:text-[13px] text-[var(--text)] leading-snug break-words">
                  {realityCheck.message}
                </p>
              </div>
            </div>
            {onDismissRealityCheck && (
              <button
                type="button"
                data-testid="btn-reality-dismiss"
                aria-label="Dismiss reality check"
                onClick={onDismissRealityCheck}
                className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface-alt)] cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2 pl-6">
            {realityCheck.kind === 'combat' && onRealityEscape && (
              <button
                type="button"
                data-testid="btn-reality-escape"
                disabled={isBusy}
                onClick={onRealityEscape}
                className="min-h-[34px] px-3 rounded-lg bg-[#f59e0b] text-[#0b0d11] text-xs font-semibold hover:opacity-90 disabled:opacity-40 cursor-pointer"
              >
                {realityCheck.primaryButtonLabel || 'Attempt Desperate Escape'}
              </button>
            )}
            {realityCheck.kind === 'unsafe_rest' && onRealityFindShelter && (
              <button
                type="button"
                data-testid="btn-reality-shelter"
                disabled={isBusy}
                onClick={onRealityFindShelter}
                className="min-h-[34px] px-3 rounded-lg bg-[#f59e0b] text-[#0b0d11] text-xs font-semibold hover:opacity-90 disabled:opacity-40 cursor-pointer"
              >
                {realityCheck.primaryButtonLabel || 'Attempt to Escape / Find Shelter'}
              </button>
            )}
            {realityCheck.kind === 'absent_npc' &&
              realityCheck.travelTargetId &&
              realityCheck.travelTargetName &&
              onRealityTravel && (
                <button
                  type="button"
                  data-testid="btn-reality-travel"
                  disabled={isBusy}
                  onClick={() =>
                    onRealityTravel(realityCheck.travelTargetId!, realityCheck.travelTargetName!)
                  }
                  className="min-h-[34px] px-3 rounded-lg bg-[#f59e0b] text-[#0b0d11] text-xs font-semibold hover:opacity-90 disabled:opacity-40 cursor-pointer"
                >
                  {realityCheck.primaryButtonLabel || `Travel to ${realityCheck.travelTargetName}`}
                </button>
              )}
            {realityCheck.kind === 'empty_ammo' &&
              realityCheck.suggestedAction &&
              onRealityDoSuggested && (
                <button
                  type="button"
                  data-testid="btn-reality-reload"
                  disabled={isBusy}
                  onClick={() => onRealityDoSuggested(realityCheck.suggestedAction!)}
                  className="min-h-[34px] px-3 rounded-lg bg-[#f59e0b] text-[#0b0d11] text-xs font-semibold hover:opacity-90 disabled:opacity-40 cursor-pointer"
                >
                  {realityCheck.primaryButtonLabel || 'Reload Weapon'}
                </button>
              )}
            {realityCheck.kind === 'block' &&
              realityCheck.suggestedAction &&
              onRealityDoSuggested && (
                <button
                  type="button"
                  data-testid="btn-reality-suggested"
                  disabled={isBusy}
                  onClick={() => onRealityDoSuggested(realityCheck.suggestedAction!)}
                  className="min-h-[34px] max-w-full px-3 py-1 rounded-lg bg-[#f59e0b] text-[#0b0d11] text-xs font-semibold hover:opacity-90 disabled:opacity-40 text-left whitespace-normal break-words cursor-pointer"
                >
                  Do: &ldquo;{realityCheck.suggestedAction}&rdquo;
                </button>
              )}
            {onRealityEditAction && (
              <button
                type="button"
                data-testid="btn-reality-edit"
                onClick={() => onRealityEditAction(realityCheck.originalInput)}
                className="min-h-[34px] px-3 rounded-lg bg-[var(--surface)] border border-[#f59e0b]/50 text-xs font-semibold text-[var(--text)] hover:border-[#f59e0b] cursor-pointer"
              >
                Edit Action
              </button>
            )}
          </div>
        </div>
      )}

      {/* Recommended Actions Tray (collapsible; cut-off recovery button always stays accessible) */}
      {(showContinue || (showActionTray && choices.length > 0)) && (
        <div
          id="action-chips"
          data-testid="auto-action-tray"
          className="px-3 sm:px-4 pt-2 pb-1.5 bg-[var(--surface)] border-t border-[var(--border)] space-y-1.5 shrink-0 min-w-0 w-full"
        >
          {showActionTray && choices.length > 0 && (
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-[var(--muted)]">
                <Sparkles className="w-3 h-3 text-[var(--accent)]" aria-hidden="true" />
                <span>Recommended Actions</span>
              </span>
              <button
                type="button"
                data-testid="tray-collapse-btn"
                aria-label="Hide recommended actions"
                onClick={onToggleActionTray}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface-alt)] transition-colors cursor-pointer"
              >
                <span>Hide</span>
                <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          )}
          <div className="flex flex-wrap gap-2 min-w-0 w-full">
            {showContinue && (
              <button
                type="button"
                onClick={() =>
                  onSendTurn('Continue seamlessly from where your last sentence cut off, then give the <<<STATE>>> block.')
                }
                className="min-h-[38px] max-w-full px-3 py-1.5 rounded-xl text-xs font-semibold bg-[var(--accent)]/15 border border-[var(--accent)] text-[var(--accent)] hover:bg-[var(--accent)]/25 text-left whitespace-normal break-words cursor-pointer"
              >
                Continue cut-off scene
              </button>
            )}
            {showActionTray &&
              choices.map((ch, idx) => (
                <button
                  key={idx}
                  type="button"
                  data-testid={`action-choice-${idx}`}
                  onClick={() => onSendTurn(ch)}
                  className="min-h-[38px] max-w-full px-3 py-1.5 rounded-xl text-xs font-medium bg-[var(--bg)] border border-[var(--border)] text-[var(--text)] hover:border-[var(--accent)] hover:bg-[var(--surface-alt)] text-left whitespace-normal break-words transition-colors cursor-pointer"
                >
                  {ch}
                </button>
              ))}
          </div>
        </div>
      )}

      {/* Composer + Visual Dice Tray */}
      <div className="bg-[var(--surface)] border-t border-[var(--border)] px-3 sm:px-3.5 py-2.5 shrink-0 min-w-0 w-full">
        {diceOpen && (
          <div
            data-testid="dice-tray"
            className="mb-3 rounded-xl bg-[var(--bg)] border border-[var(--border)] p-3 space-y-2.5"
          >
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[var(--text)]">Virtual Dice Tray</span>
              <span data-testid="tray-result" className="font-mono-tab text-[var(--accent)]">
                {trayDetail}
              </span>
            </div>

            <VirtualDiceCanvas
              rollRequest={trayRollReq}
              height={102}
              idleLabel="Tap any die below to roll in the tray"
              onSettled={handleTraySettled}
              onBounce={() => onPlaySound('dice')}
              testId="tray-dice-canvas"
            />

            <div className="grid grid-cols-6 gap-1.5">
              {STANDARD_DICE.map((die) => (
                <button
                  key={die}
                  type="button"
                  disabled={trayRolling}
                  onClick={() => handleRollTray(die)}
                  className="min-h-[38px] rounded-lg bg-[var(--surface-alt)] border border-[var(--border)] font-mono-tab text-xs font-bold hover:border-[var(--accent)] disabled:opacity-55 cursor-pointer"
                >
                  {die}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <input
                type="text"
                value={customExpr}
                onChange={(e) => setCustomExpr(e.target.value)}
                aria-label="Custom dice expression"
                placeholder="e.g. 2d6+3"
                className="flex-1 min-h-[38px] px-2.5 rounded-lg bg-[var(--surface)] border border-[var(--border)] font-mono-tab text-xs text-[var(--text)] focus:outline-none focus:border-[var(--accent)]"
              />
              <button
                type="button"
                disabled={trayRolling}
                onClick={() => handleRollTray(customExpr || '2d6')}
                className="min-h-[38px] px-3 rounded-lg bg-[var(--surface-alt)] border border-[var(--border)] text-xs font-semibold hover:border-[var(--accent)] disabled:opacity-55 cursor-pointer whitespace-nowrap"
              >
                Roll
              </button>
              <button
                type="button"
                disabled={!lastTrayDetail || inputLocked}
                onClick={() => {
                  if (!lastTrayDetail) return;
                  setDiceOpen(false);
                  onSendTurn(`[Manual Dice Roll] ${lastTrayDetail}`);
                }}
                className="min-h-[38px] px-3 rounded-lg bg-[var(--accent)] text-[#0b0d11] text-xs font-semibold disabled:opacity-40 cursor-pointer whitespace-nowrap"
              >
                Log to Scene
              </button>
            </div>
          </div>
        )}

        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-1 sm:gap-1.5 min-w-0 flex-wrap">
            <button
              type="button"
              onClick={() => setDiceOpen((prev) => !prev)}
              aria-expanded={diceOpen}
              className={`inline-flex items-center gap-1 sm:gap-1.5 min-h-[34px] px-2 sm:px-2.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                diceOpen
                  ? 'bg-[var(--accent)] text-[#0b0d11] border-[var(--accent)]'
                  : 'bg-[var(--surface-alt)] border-[var(--border)] text-[var(--text)] hover:border-[var(--accent)]'
              }`}
            >
              <Dices className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Dice</span>
            </button>
            {onOpenCodex && (
              <button
                id="btn-open-codex"
                type="button"
                data-testid="btn-open-codex"
                onClick={onOpenCodex}
                title={`Open ${campaign.hudConfig.abilitiesLabel || 'Abilities & Spells'}`}
                className="inline-flex items-center gap-1 min-h-[34px] px-2 sm:px-2.5 rounded-lg bg-[var(--surface-alt)] border border-[var(--border)] text-xs font-semibold text-[var(--text)] hover:border-[var(--accent-2)] cursor-pointer whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5 text-[var(--accent-2)]" aria-hidden="true" />
                <span>{(campaign.hudConfig.abilitiesLabel || 'Abilities').split(' ')[0]}</span>
              </button>
            )}
            <button
              id="btn-open-board"
              type="button"
              data-testid="btn-open-board"
              aria-expanded={boardOpen}
              onClick={() => setBoardOpen((prev) => !prev)}
              title="Open Story Board (NPC Dossiers & Loose Ends)"
              className={`relative inline-flex items-center gap-1 min-h-[34px] px-2 sm:px-2.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                boardOpen
                  ? 'bg-[var(--accent)] text-[#0b0d11] border-[var(--accent)]'
                  : 'bg-[var(--surface-alt)] border-[var(--border)] text-[var(--text)] hover:border-[var(--accent)]'
              }`}
            >
              <ClipboardList className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Board</span>
              {hasBoardNotification(campaign) && !boardOpen && (
                <span
                  data-testid="board-notify-dot"
                  aria-label="Active hot loose end or recent NPC shift"
                  className="w-1.5 h-1.5 rounded-full bg-[#ef4444] animate-pulse shrink-0"
                />
              )}
            </button>
            <button
              type="button"
              disabled={isBusy || campaign.status === 'DEAD' || campaign.undoStack.length === 0}
              onClick={onUndo}
              className="inline-flex items-center gap-1 min-h-[34px] px-2 sm:px-2.5 rounded-lg bg-[var(--surface-alt)] border border-[var(--border)] text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)] disabled:opacity-40 cursor-pointer whitespace-nowrap"
            >
              <Undo2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Undo</span>
            </button>
            <button
              type="button"
              disabled={isBusy || campaign.status === 'DEAD' || campaign.undoStack.length === 0}
              onClick={onReroll}
              className="inline-flex items-center gap-1 min-h-[34px] px-2 sm:px-2.5 rounded-lg bg-[var(--surface-alt)] border border-[var(--border)] text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)] disabled:opacity-40 cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Reroll</span>
            </button>
            <button
              type="button"
              data-testid="toggle-action-tray-btn"
              aria-pressed={showActionTray}
              aria-label={showActionTray ? 'Hide recommended actions' : 'Show recommended actions'}
              title={showActionTray ? 'Hide recommended actions tray' : 'Show recommended actions tray'}
              onClick={onToggleActionTray}
              className={`inline-flex items-center gap-1 min-h-[34px] px-2 sm:px-2.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                showActionTray
                  ? 'bg-[var(--surface-alt)] border-[var(--accent)]/50 text-[var(--text)] hover:border-[var(--accent)]'
                  : 'bg-[var(--bg)] border-[var(--border)] text-[var(--muted)] hover:text-[var(--text)] hover:border-[var(--accent)]'
              }`}
            >
              {showActionTray ? (
                <Eye className="w-3.5 h-3.5 text-[var(--accent)]" aria-hidden="true" />
              ) : (
                <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span className="sm:hidden">Actions</span>
              <span className="hidden sm:inline">
                {showActionTray ? 'Hide Actions' : 'Show Actions'}
              </span>
              {!showActionTray && choices.length > 0 && (
                <span className="font-mono-tab text-[10px] text-[var(--accent)]">
                  ({choices.length})
                </span>
              )}
            </button>
            {isBusy && (
              <button
                type="button"
                onClick={onCancelGen}
                className="inline-flex items-center gap-1 min-h-[34px] px-2 sm:px-2.5 rounded-lg bg-[var(--danger)]/15 border border-[var(--danger)]/60 text-xs font-semibold text-[#fca5a5] cursor-pointer whitespace-nowrap"
              >
                <Square className="w-3 h-3 fill-current" aria-hidden="true" />
                <span>Stop</span>
              </button>
            )}
          </div>
          <span className="hidden sm:inline font-mono-tab text-[11px] text-[var(--muted)] whitespace-nowrap shrink-0">
            Turn {campaign.turnCount}
          </span>
        </div>

        <div className="flex items-end gap-2">
          <textarea
            id="player-input"
            ref={textareaRef}
            rows={1}
            value={inputVal}
            disabled={inputLocked}
            onChange={(e) => {
              setInputVal(e.target.value);
              e.target.style.height = 'auto';
              e.target.style.height = `${Math.min(e.target.scrollHeight, 120)}px`;
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSend();
              }
            }}
            aria-label="Action or dialogue input"
            placeholder={
              campaign.status === 'DEAD'
                ? 'Character has fallen. Open Roster to continue.'
                : campaign.pendingRoll
                  ? 'Roll the d100 check above or choose Change Action...'
                  : 'Act, speak, or /status, /quests...'
            }
            className="flex-1 min-h-[44px] max-h-[120px] resize-none rounded-xl bg-[var(--bg)] border border-[var(--border)] px-3 py-2.5 text-sm text-[var(--text)] placeholder:text-[var(--muted)] focus:outline-none focus:border-[var(--accent)] disabled:opacity-50"
          />
          <button
            type="button"
            disabled={inputLocked || !inputVal.trim()}
            onClick={handleSend}
            aria-label="Send action"
            className="min-h-[44px] min-w-[44px] px-4 rounded-xl bg-[var(--accent)] text-[#0b0d11] font-semibold text-sm inline-flex items-center justify-center gap-1.5 hover:opacity-90 disabled:opacity-40 cursor-pointer shrink-0"
          >
            <Send className="w-4 h-4" aria-hidden="true" />
            <span className="hidden sm:inline">Send</span>
          </button>
        </div>
      </div>

      <StoryBoardDrawer
        open={boardOpen}
        campaign={campaign}
        isBusy={isBusy}
        onClose={() => setBoardOpen(false)}
        onDismissLooseEnd={onDismissLooseEnd}
        onOpenMap={() => {
          setBoardOpen(false);
          onOpenMap();
        }}
        onCanonSync={() => {
          onSendTurn('/canon_check');
        }}
      />
    </div>
  );
};
