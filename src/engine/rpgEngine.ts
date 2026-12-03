import { GM_STYLES } from './defaults';
import type {
  AppSettings,
  Campaign,
  CharacterSheet,
  DeltaPill,
  DisplayRoll,
  GameClock,
  ParsedTurnOutput,
  PendingRoll,
  RollModifier,
  StateDeltas,
} from './types';

export const PROSE_STATE_CONTRACT = `OUTPUT FORMAT:
1. Write engaging Markdown prose strictly in SECOND PERSON ("you", "your"). Never write the player's choices, dialogue, or internal thoughts.
2. End with ONE compact JSON block wrapped in <<<STATE>>> and <<<END>>>. Omit unchanged fields to keep it fast:
<<<STATE>>>
{"choices":["Short bold/direct option","Short clever/sneaky option","Short social/cautious option"],"pending_roll":null,"state_deltas":{"time_minutes_elapsed":5,"scene":{"present_npcs":["Name"],"objective":"Short active goal","facts":["Key scene fact"]}}}
<<<END>>>
Optional fields inside pending_roll (ONLY when an uncertain risky action needs a d100 roll—set choices to [] when rolling):
{"skill":"Skill Name","base_pct":45,"modifiers":[{"label":"Reason","value":-10}],"target_pct":35,"stakes":"What happens on success vs failure"}
Optional fields inside state_deltas (include ONLY what actually changed this turn—ALL *_delta fields are RELATIVE changes, NEVER target totals):
currency1_delta, currency1_reason, currency2_delta, currency2_reason, local_threat_delta (-2 to +2), major_threat_delta (-2 to +2), location_id, harm_tier (0-4), harm_tier_delta, tier_label, is_dead (bool), cause_of_death, injuries_add:[{name,tier,penaltyPct}], injuries_remove:[name], skill_changes:[{name,delta}], items_add:[{name,zoneIdx,concealed,qty,ammo,maxAmmo,notes}], items_remove:[name], items_ammo_delta:[{name,delta,setHot}], npcs_upsert:[{name,role,faction,trust_delta,status,location,notes}], messages_add:[{sender,text}], scanner_add:[{headline,detail}], jobs_upsert:[{title,client,locationId,pay,status}], locations_upsert:[{id,name,x,y,faction,threat,biome,elevationFt,poi_add}], combat:{active,range,cover,environment,enemies:[{name,status,distance}]}`;

export const BOOTSTRAP_JSON_CONTRACT = `Return ONLY valid JSON matching the exact setting, currency, tone, and locations described in the RULES and WORLD files (never force fantasy terms into sci-fi/noir/modern/custom worlds):
{"worldName":"","manifest":{"worldName":"","theme":{"bg":"#0c0e13","surface":"#141821","text":"#e8ecf2","accent":"#d97706","danger":"#ef4444","fontStyle":"sans"},"hudConfig":{"currency1Label":"Currency","currency1Symbol":"$","currency2Label":"Progress","currency2Symbol":"","localThreatLabel":"Threat","majorThreatLabel":"Crisis","commsLabel":"Journal","zones":["Equipped","Pack","Stash"]},"map":[{"id":"loc_1","name":"","x":25,"y":36,"connections":["loc_2"],"status":"Safe Hub","description":"","faction":"","threat":0,"pois":[""]}]},"sessionTheme":{"name":"","bg":"#0c0e13","surface":"#141821","surfaceAlt":"#1b212e","surfaceElev":"#222938","text":"#e8ecf2","muted":"#8b95a7","accent":"#d97706","accent2":"#38bdf8","danger":"#ef4444","success":"#22c55e","border":"#2a3242","fontStyle":"sans"},"hudConfig":{"currency1Label":"Currency","currency1Symbol":"$","currency2Label":"Progress","currency2Symbol":"","localThreatLabel":"Threat","majorThreatLabel":"Crisis","commsLabel":"Journal","zones":["Equipped","Pack","Stash"]},"character":{"name":"","alias":"","tier":"Tier 1","background":"","complication":"","currency1":25,"currency2":0,"localThreat":0,"majorThreat":0,"harmTier":0,"locationId":"loc_1","transportName":"","transportLocationId":"loc_1","skills":[{"name":"","value":40}],"injuries":[]},"inventory":[{"name":"","zoneIdx":0,"concealed":false,"qty":1,"ammo":null,"maxAmmo":null,"condition":"Good","hot":false,"notes":""}],"locations":[{"id":"loc_1","name":"","subtitle":"","x":25,"y":36,"faction":"","threat":1,"surveillance":"","connections":["loc_2"],"pois":[""]}],"npcs":[{"name":"","role":"","faction":"","trust":10,"status":"ALIVE","location":"","debt":"","notes":""}],"messages":[{"sender":"","text":""}],"scanner":[{"headline":"","detail":""}],"jobs":[{"title":"","client":"","locationId":"","pay":"","status":"ACTIVE","notes":""}],"openingChoices":["Bold first move","Clever/sneaky move","Social/gather info move"],"openingNarrative":"A punchy, immersive 2-3 paragraph opening scene strictly in SECOND PERSON (you/your) dropping the player right into an active moment with an NPC or immediate hook."}`;

export function toFiniteInt(v: unknown): number | null {
  if (typeof v === 'number') {
    return Number.isFinite(v) ? Math.round(v) : null;
  }
  if (typeof v === 'string') {
    const cleaned = v.trim().replace(/%$/, '');
    if (!cleaned) return null;
    const n = Number(cleaned);
    return Number.isFinite(n) ? Math.round(n) : null;
  }
  return null;
}

export function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

export function uid(prefix = 'id'): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

export function estTokens(str: string): number {
  return Math.ceil(String(str || '').length / 3.6);
}

export function trimClean(str: string, maxChars: number): string {
  const s = String(str || '').trim();
  if (s.length <= maxChars) return s;
  const cut = s.slice(0, maxChars);
  const lastNl = cut.lastIndexOf('\n');
  return `${(lastNl > maxChars * 0.6 ? cut.slice(0, lastNl) : cut).trim()}\n[...trimmed]`;
}

export function formatClock(clock?: GameClock): string {
  const d = clock?.day || 1;
  const mins = (((clock?.minutes ?? 480) % 1440) + 1440) % 1440;
  return `D${d} ${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
}

export function advanceClock(clock: GameClock, deltaMin: number): void {
  const add = Math.max(0, Math.round(Number(deltaMin) || 0));
  let total = (clock.minutes ?? 480) + add;
  let day = clock.day || 1;
  while (total >= 1440) {
    total -= 1440;
    day += 1;
  }
  clock.day = day;
  clock.minutes = total;
}

export function formatMoney(val: number, symbol = 'gp'): string {
  const n = Math.round(Number(val) || 0);
  const abs = Math.abs(n).toLocaleString();
  const sign = n < 0 ? '-' : '';
  if (!symbol) return sign + abs;
  return /^[A-Za-z]/.test(symbol) ? `${sign}${abs} ${symbol}` : `${sign}${symbol}${abs}`;
}

export function detectActiveWorldTitle(worldMd: string): string {
  const m = String(worldMd || '').match(/^#\s*(?:WORLD GUIDE:\s*)?(.+)$/im);
  return m ? m[1].trim().slice(0, 38) : 'Custom World';
}

export function stripThinkBlocks(raw: string): { text: string; isThinking: boolean } {
  const s = String(raw || '');
  const cleaned = s.replace(/<think>[\s\S]*?<\/think>/gi, '');
  const openIdx = cleaned.search(/<think>/i);
  if (openIdx >= 0) return { text: cleaned.slice(0, openIdx).trim(), isThinking: true };
  return { text: cleaned.trimStart(), isThinking: false };
}

export function extractStreamingProse(raw: string): {
  prose: string;
  inStateBlock: boolean;
  isThinking: boolean;
} {
  const { text: clean, isThinking } = stripThinkBlocks(raw);
  if (isThinking && !clean) return { prose: '', inStateBlock: false, isThinking: true };

  const trimmed = clean.trimStart();
  if (trimmed.startsWith('{')) {
    const m = clean.match(/"narrative"\s*:\s*"/);
    if (!m || m.index === undefined) return { prose: '', inStateBlock: false, isThinking: false };
    let i = m.index + m[0].length;
    let out = '';
    while (i < clean.length) {
      const ch = clean[i];
      if (ch === '\\') {
        if (i + 1 >= clean.length) break;
        const nxt = clean[i + 1];
        if (nxt === 'n') out += '\n';
        else if (nxt === 'r') out += '';
        else if (nxt === 't') out += '\t';
        else if (nxt === '"') out += '"';
        else if (nxt === '\\') out += '\\';
        else out += nxt;
        i += 2;
      } else if (ch === '"') {
        return { prose: out, inStateBlock: true, isThinking: false };
      } else {
        out += ch;
        i++;
      }
    }
    return { prose: out, inStateBlock: false, isThinking: false };
  }

  const tagIdx = clean.indexOf('<<<STATE');
  if (tagIdx >= 0) return { prose: clean.slice(0, tagIdx).trimEnd(), inStateBlock: true, isThinking: false };

  const partialTag = clean.search(/<{1,3}(?:S(?:T(?:A(?:T(?:E)?)?)?)?)?$/);
  if (partialTag >= 0 && clean.length - partialTag <= 9) {
    return { prose: clean.slice(0, partialTag).trimEnd(), inStateBlock: false, isThinking: false };
  }
  return { prose: clean, inStateBlock: false, isThinking: false };
}

export function safeParseJson<T = Record<string, unknown>>(raw: string): T {
  const { text } = stripThinkBlocks(raw);
  let s = String(text || '').trim();

  const tryParse = (candidate: string): T | null => {
    try {
      return JSON.parse(candidate) as T;
    } catch {
      // ignore
    }
    const noTrailing = candidate.replace(/,\s*([}\]])/g, '$1');
    try {
      return JSON.parse(noTrailing) as T;
    } catch {
      return null;
    }
  };

  let res = tryParse(s);
  if (res) return res;

  s = s.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
  res = tryParse(s);
  if (res) return res;

  const start = s.indexOf('{');
  if (start >= 0) {
    const end = s.lastIndexOf('}');
    if (end > start) {
      res = tryParse(s.slice(start, end + 1));
      if (res) return res;
    }
    let partial = s.slice(start).replace(/,\s*$/, '');
    let inStr = false;
    let escNext = false;
    const stack: string[] = [];
    for (let i = 0; i < partial.length; i++) {
      const c = partial[i];
      if (escNext) {
        escNext = false;
        continue;
      }
      if (c === '\\' && inStr) {
        escNext = true;
        continue;
      }
      if (c === '"') {
        inStr = !inStr;
        continue;
      }
      if (!inStr) {
        if (c === '{') stack.push('}');
        else if (c === '[') stack.push(']');
        else if ((c === '}' || c === ']') && stack.length) stack.pop();
      }
    }
    if (inStr) partial += '"';
    partial = partial.replace(/,\s*$/, '') + stack.reverse().join('');
    res = tryParse(partial);
    if (res) return res;
  }
  throw new Error('Could not parse JSON block.');
}

export function parseGameplayOutput(raw: string): ParsedTurnOutput {
  const { text: clean } = stripThinkBlocks(raw);
  const text = String(clean || '').trim();
  if (!text) throw new Error('Model returned an empty response.');

  if (text.startsWith('{') || text.startsWith('```json')) {
    try {
      const obj = safeParseJson<Partial<ParsedTurnOutput> & { deltas?: StateDeltas }>(text);
      if (typeof obj.narrative === 'string') {
        return {
          narrative: obj.narrative,
          pending_roll: obj.pending_roll || null,
          choices: Array.isArray(obj.choices) ? obj.choices.filter(Boolean).slice(0, 3) : [],
          state_deltas: obj.state_deltas || obj.deltas || null,
        };
      }
    } catch {
      // fall through
    }
  }

  const tagMatch = text.match(/<<<STATE>>>([\s\S]*?)(?:<<<END>>>|$)/i);
  if (tagMatch && tagMatch.index !== undefined) {
    const prose = text.slice(0, tagMatch.index).trim();
    let parsedState: Partial<ParsedTurnOutput> & { deltas?: StateDeltas } = {};
    try {
      parsedState = safeParseJson(tagMatch[1]);
    } catch {
      // keep prose even if state block was truncated
    }
    return {
      narrative: prose || parsedState.narrative || '(Scene continued.)',
      pending_roll: parsedState.pending_roll || null,
      choices: Array.isArray(parsedState.choices) ? parsedState.choices.filter(Boolean).slice(0, 3) : [],
      state_deltas: parsedState.state_deltas || parsedState.deltas || null,
    };
  }

  return { narrative: text, pending_roll: null, choices: [], state_deltas: null };
}

export interface ParsedDiceExpr {
  count: number;
  sides: number;
  mod: number;
  label: string;
}

export function parseDiceExpr(raw: string): ParsedDiceExpr | null {
  const clean = String(raw || '').trim().toLowerCase().replace(/\s+/g, '');
  const m = clean.match(/^(\d*)d(\d+)([+-]\d+)?$/);
  if (!m) return null;
  const count = clamp(parseInt(m[1] || '1', 10), 1, 20);
  const sides = clamp(parseInt(m[2], 10), 2, 1000);
  const mod = m[3] ? parseInt(m[3], 10) : 0;
  return {
    count,
    sides,
    mod,
    label: `${count}d${sides}${mod > 0 ? `+${mod}` : mod < 0 ? `${mod}` : ''}`,
  };
}

export function rollDiceExpr(
  exprStr: string,
  rng: () => number = Math.random
): { parsed: ParsedDiceExpr; rolls: number[]; total: number; detail: string } | null {
  const parsed = parseDiceExpr(exprStr);
  if (!parsed) return null;
  const rolls: number[] = [];
  for (let i = 0; i < parsed.count; i++) {
    rolls.push(Math.floor(rng() * parsed.sides) + 1);
  }
  const sum = rolls.reduce((a, b) => a + b, 0);
  const total = sum + parsed.mod;
  const detail =
    rolls.length > 1 || parsed.mod
      ? `${parsed.label} = ${total} [${rolls.join(', ')}]${
          parsed.mod ? (parsed.mod > 0 ? ` +${parsed.mod}` : ` ${parsed.mod}`) : ''
        }`
      : `${parsed.label} = ${total}`;
  return { parsed, rolls, total, detail };
}

export function resolveD100Roll(skill: string, targetPct: number, rollVal: number): DisplayRoll {
  const target = clamp(Math.round(Number(targetPct) || 50), 5, 95);
  const roll = clamp(Math.round(Number(rollVal) || 50), 1, 100);
  const critThresh = Math.max(5, Math.floor(target / 10));

  if (roll <= critThresh) {
    return { skill, roll, target, outcome: 'CRITICAL SUCCESS', tone: 'success' };
  }
  if (roll <= target) {
    return { skill, roll, target, outcome: 'CLEAN SUCCESS', tone: 'success' };
  }
  if (roll >= 96) {
    return { skill, roll, target, outcome: 'CRITICAL FUMBLE', tone: 'danger' };
  }
  if (roll - target <= 15) {
    return { skill, roll, target, outcome: 'MARGINAL FAILURE', tone: 'warn' };
  }
  return { skill, roll, target, outcome: 'HARD FAILURE', tone: 'danger' };
}

export function resolvePendingRollFromSheet(
  pendingRoll: PendingRoll,
  character: CharacterSheet
): PendingRoll {
  const rawSkill = String(pendingRoll.skill || 'General Check').trim();
  const norm = rawSkill.toLowerCase();

  // Find authoritative skill value on the character sheet
  const skills = character.skills || [];
  let matched = skills.find((s) => s.name.toLowerCase() === norm);
  if (!matched) {
    matched = skills.find((s) => {
      const sn = s.name.toLowerCase();
      return sn.includes(norm) || norm.includes(sn);
    });
  }
  if (!matched) {
    const tokens = norm.split(/[^a-z0-9]+/).filter((t) => t.length >= 3);
    matched = skills.find((s) => {
      const sn = s.name.toLowerCase();
      return tokens.some((tok) => sn.includes(tok));
    });
  }

  const fallbackBase = toFiniteInt(pendingRoll.base_pct) ?? 40;
  const basePct = clamp(matched ? Math.round(matched.value) : fallbackBase, 5, 95);
  const skillLabel = matched ? matched.name : rawSkill;

  // Normalize modifiers and remove zero/invalid entries
  const cleanMods: RollModifier[] = [];
  if (Array.isArray(pendingRoll.modifiers)) {
    for (const m of pendingRoll.modifiers) {
      const val = toFiniteInt(m?.value);
      if (val === null || val === 0) continue;
      cleanMods.push({
        label: String(m.label || 'Modifier').trim().slice(0, 42),
        value: clamp(val, -60, 60),
      });
    }
  }

  // Ensure active injuries apply their penalty without double-counting
  const activeInjuries = (character.injuries || []).filter((inj) => (toFiniteInt(inj.penaltyPct) ?? 0) < 0);
  for (const inj of activeInjuries) {
    const pen = clamp(toFiniteInt(inj.penaltyPct) ?? -15, -50, -5);
    const injLower = inj.name.toLowerCase();
    const alreadyPresent = cleanMods.some((m) => {
      const ml = m.label.toLowerCase();
      return (
        ml.includes(injLower) ||
        ml.includes('injur') ||
        ml.includes('wound') ||
        ml.includes('harm') ||
        ml.includes('critical')
      );
    });
    if (!alreadyPresent) {
      cleanMods.push({ label: `Injury: ${inj.name}`, value: pen });
    }
  }

  const modSum = cleanMods.reduce((acc, m) => acc + m.value, 0);
  const targetPct = clamp(basePct + modSum, 5, 95);

  return {
    skill: skillLabel,
    base_pct: basePct,
    modifiers: cleanMods,
    target_pct: targetPct,
    stakes: String(pendingRoll.stakes || 'Success advances your goal; failure escalates danger.'),
  };
}

export function buildEmptyCampaign(slotId: number): Campaign {
  return {
    schemaVersion: 2,
    slotId,
    status: 'ALIVE',
    createdAt: Date.now(),
    updatedAt: Date.now(),
    turnCount: 0,
    lastCompressedTurn: 0,
    worldName: 'Custom World',
    rulesMd: '',
    worldMd: '',
    manifest: null,
    sessionTheme: null,
    hudConfig: {
      currency1Label: 'Currency',
      currency1Symbol: '',
      currency2Label: 'Progress',
      currency2Symbol: '',
      localThreatLabel: 'Threat',
      majorThreatLabel: 'Crisis',
      commsLabel: 'Journal',
      zones: ['Equipped', 'Pack', 'Stash'],
    },
    character: {
      name: 'Unnamed',
      alias: '',
      tier: 'Tier 1',
      background: '',
      complication: '',
      currency1: 25,
      currency2: 0,
      localThreat: 0,
      majorThreat: 0,
      harmTier: 0,
      injuries: [],
      skills: [],
      locationId: '',
      transportLocationId: '',
      transportName: '',
    },
    clock: { day: 1, minutes: 540 },
    inventory: [],
    locations: [],
    npcs: [],
    messages: [],
    scanner: [],
    jobs: [],
    chronicle: [],
    lorebook: [],
    graveyard: [],
    sceneState: { presentNpcs: [], objective: '', facts: [] },
    suggestedChoices: [],
    recentTransactions: [],
    combat: { active: false, range: '', cover: '', environment: '', enemies: [] },
    pendingRoll: null,
    chat: [],
    undoStack: [],
    obituary: null,
  };
}

export function ensureCampaignFields(camp: Campaign): Campaign {
  if (!camp.schemaVersion || camp.schemaVersion < 2) camp.schemaVersion = 2;
  if (!camp.worldName) camp.worldName = 'Custom World';
  if (!camp.hudConfig) {
    camp.hudConfig = {
      currency1Label: 'Currency',
      currency1Symbol: '',
      currency2Label: 'Progress',
      currency2Symbol: '',
      localThreatLabel: 'Threat',
      majorThreatLabel: 'Crisis',
      commsLabel: 'Journal',
      zones: ['Equipped', 'Pack', 'Stash'],
    };
  }
  if (!Array.isArray(camp.hudConfig.zones) || camp.hudConfig.zones.length < 3) {
    camp.hudConfig.zones = ['Equipped', 'Pack', 'Stash'];
  }
  if (!camp.clock || typeof camp.clock.day !== 'number') camp.clock = { day: 1, minutes: 540 };
  if (!camp.character) {
    camp.character = buildEmptyCampaign(camp.slotId || 1).character;
  }
  if (!Array.isArray(camp.character.skills)) camp.character.skills = [];
  if (!Array.isArray(camp.character.injuries)) camp.character.injuries = [];
  if (!Array.isArray(camp.inventory)) camp.inventory = [];
  if (!Array.isArray(camp.locations)) camp.locations = [];
  if (!Array.isArray(camp.npcs)) camp.npcs = [];
  if (!Array.isArray(camp.messages)) camp.messages = [];
  if (!Array.isArray(camp.scanner)) camp.scanner = [];
  if (!Array.isArray(camp.jobs)) camp.jobs = [];
  if (!camp.sceneState) camp.sceneState = { presentNpcs: [], objective: '', facts: [] };
  if (!Array.isArray(camp.suggestedChoices)) camp.suggestedChoices = [];
  if (!Array.isArray(camp.recentTransactions)) camp.recentTransactions = [];
  if (!Array.isArray(camp.undoStack)) camp.undoStack = [];
  if (!Array.isArray(camp.lorebook)) camp.lorebook = [];
  if (!Array.isArray(camp.chronicle)) camp.chronicle = [];
  if (!Array.isArray(camp.graveyard)) camp.graveyard = [];
  if (!Array.isArray(camp.chat)) camp.chat = [];
  if (!camp.combat) camp.combat = { active: false, range: '', cover: '', environment: '', enemies: [] };
  return camp;
}

export function selectRelevantLore(camp: Campaign, userText: string) {
  const curLoc = camp.locations.find((l) => l.id === camp.character.locationId);
  const haystack = [
    userText || '',
    curLoc?.name || '',
    curLoc?.faction || '',
    ...camp.chat.slice(-2).map((m) => m.text),
  ]
    .join(' ')
    .toLowerCase();

  return (camp.lorebook || [])
    .filter(
      (entry) =>
        (entry.keywords || []).some((k) => k && haystack.includes(k.toLowerCase())) ||
        haystack.includes((entry.title || '').toLowerCase())
    )
    .slice(0, 5);
}

export function extractExtraWorldSnippet(
  worldMd: string,
  capChars: number,
  camp: Campaign,
  userText: string
): string {
  if (!worldMd || worldMd.length <= capChars) return '';
  const remainder = worldMd.slice(capChars);
  const curLoc = camp.locations.find((l) => l.id === camp.character.locationId);
  const terms = [
    curLoc?.name,
    curLoc?.faction,
    ...(camp.sceneState?.presentNpcs || []),
    ...(userText || '')
      .split(/\W+/)
      .filter((w) => w.length >= 5)
      .slice(0, 8),
  ]
    .filter(Boolean)
    .map((t) => String(t).toLowerCase());

  const chunks = remainder.split(/\n(?=#{2,3}\s|\d+\.\s|- )/);
  const hits = chunks.filter((c) => terms.some((t) => c.toLowerCase().includes(t))).slice(0, 3);
  return hits.length ? trimClean(hits.join('\n'), 900) : '';
}

export function buildCompactStateSnapshot(camp: Campaign, compactMode = true) {
  ensureCampaignFields(camp);
  const curLoc = camp.locations.find((l) => l.id === camp.character.locationId);
  const presentNames = new Set((camp.sceneState?.presentNpcs || []).map((x) => x.toLowerCase()));
  const nearbyNpcs = camp.npcs
    .filter(
      (n) =>
        !compactMode ||
        presentNames.has(n.name.toLowerCase()) ||
        (curLoc && (n.location || '').toLowerCase().includes(curLoc.name.toLowerCase()))
    )
    .slice(0, compactMode ? 8 : 16)
    .map((n) => ({
      name: n.name,
      role: n.role,
      trust: n.trust,
      status: n.status,
      notes: (n.notes || '').slice(0, 80),
    }));

  return {
    world: camp.worldName,
    turn: camp.turnCount,
    clock: formatClock(camp.clock),
    char: {
      name: camp.character.name,
      alias: camp.character.alias,
      tier: camp.character.tier,
      bg: camp.character.background,
      hook: camp.character.complication,
      c1: camp.character.currency1,
      c2: camp.character.currency2,
      threat: camp.character.localThreat,
      major: camp.character.majorThreat,
      harm: camp.character.harmTier,
      injuries: camp.character.injuries.map((i) => `${i.name}(${i.penaltyPct}%)`),
      skills: Object.fromEntries(camp.character.skills.map((s) => [s.name, s.value])),
    },
    loc: curLoc
      ? {
          id: curLoc.id,
          name: curLoc.name,
          faction: curLoc.faction,
          threat: curLoc.threat,
          watch: curLoc.surveillance,
        }
      : null,
    map_ids: camp.locations.map((l) => `${l.id}:${l.name}`),
    scene: camp.sceneState,
    recent_tx: camp.recentTransactions
      .slice(-5)
      .map((t) => `T${t.turn}:${t.kind}${t.amount > 0 ? '+' : ''}${t.amount}(${t.reason})`),
    gear: camp.inventory.map(
      (i) =>
        `${i.name}[z${i.zoneIdx}${Number.isFinite(i.ammo) ? `,${i.ammo}/${i.maxAmmo}` : ''}${
          i.hot ? ',HOT' : ''
        }]`
    ),
    jobs: camp.jobs
      .filter((j) => j.status === 'ACTIVE')
      .map((j) => ({ title: j.title, pay: j.pay, loc: j.locationId })),
    done_jobs: camp.jobs
      .filter((j) => j.status === 'COMPLETED')
      .slice(0, 4)
      .map((j) => j.title),
    npcs: nearbyNpcs,
    combat: camp.combat?.active ? camp.combat : { active: false },
  };
}

export function buildStaticSystemPrompt(camp: Campaign, settings: AppSettings): string {
  const compact = !!settings.compactMode;
  const rulesCap = compact ? 3600 : 12000;
  const worldCap = compact ? 4000 : 14000;
  const pcName = camp.character.name;
  const pcCall = camp.character.alias || pcName;
  const style = GM_STYLES[settings.gmStyle] || GM_STYLES.cinematic;

  const effectiveRules = camp.rulesMd?.trim() ? camp.rulesMd : settings.rulesMd;
  const effectiveWorld = camp.worldMd?.trim() ? camp.worldMd : settings.worldMd;
  const c1Desc = camp.hudConfig.currency1Symbol
    ? `${camp.hudConfig.currency1Label} (${camp.hudConfig.currency1Symbol})`
    : camp.hudConfig.currency1Label;

  return `You are a charismatic, sharp-paced Tabletop Game Master running an unforgettable solo RPG using the RULES and WORLD below.

GAMEPLAY CRAFT (MAKE IT FUN & ALIVE):
- ${style.prompt}
- LIVING WORLD: NPCs are never passive mannequins. Give them distinct voices, body language, deals, impatience, and secrets. Have things happen around the player—footsteps, shifting loyalties, ticking opportunities.
- FAIL FORWARD: Failed rolls NEVER mean "nothing happens." Turn failures into dramatic costs, partial wins with a catch, alarms, or unexpected twists that accelerate the story.
- ALWAYS GIVE 3 DISTINCT CHOICES in <<<STATE>>> "choices" (3-8 words each: e.g. bold, sneaky/clever, social) unless pending_roll is set.

ENGINE LAWS:
1. SECOND PERSON ONLY ("you", "your"). Never write "${pcName} does..." or control the player's words/thoughts. NPCs may call you "${pcCall}".
2. CONTINUITY & SETTING FIDELITY: Respect LIVE_STATE, recent chat, and scene facts. Always use this world's currency (${c1Desc}), threat meter (${camp.hudConfig.localThreatLabel}), and terminology—never slip into mismatched genres. Update "scene" in state_deltas when NPCs/goals/facts change.
3. ROLL LOCK: For genuinely risky/uncertain actions, describe the tense setup and emit pending_roll (target_pct 5-95) instead of auto-resolving. Do NOT ask for rolls on trivial actions (walking, chatting, buying normal goods).
4. EXACT MATH: currency1_delta, currency2_delta, local_threat_delta, major_threat_delta, and harm_tier_delta are RELATIVE CHANGE ONLY—never emit a target total as a delta! Threat changes are normally -1, +1, or +2. Never double-pay (check recent_tx & done_jobs).
5. FAIRNESS: Never spawn authorities accusing you of a crime unless you committed one or threat >= 2.

${PROSE_STATE_CONTRACT}

--- RULES ---
${trimClean(effectiveRules, rulesCap)}

--- WORLD ---
${trimClean(effectiveWorld, worldCap)}`;
}

export function packRollingHistory(
  playableMsgs: Array<{ role: string; text: string }>,
  tokenBudget: number
): Array<{ role: 'user' | 'model'; text: string }> {
  const selected: Array<{ role: 'user' | 'model'; text: string }> = [];
  let used = 0;
  for (let i = playableMsgs.length - 1; i >= 0; i--) {
    const m = playableMsgs[i];
    const t = estTokens(m.text) + 12;
    if (selected.length >= 4 && used + t > tokenBudget) break;
    selected.unshift({ role: m.role === 'gm' ? 'model' : 'user', text: m.text });
    used += t;
    if (selected.length >= 16) break;
  }
  return selected;
}

export function applyStateDeltas(
  camp: Campaign,
  deltas: StateDeltas | null | undefined
): { pills: DeltaPill[]; gotMessage: boolean; diedCause: string | null } {
  ensureCampaignFields(camp);
  const pills: DeltaPill[] = [];
  let gotMessage = false;
  let diedCause: string | null = null;
  if (!deltas || typeof deltas !== 'object') return { pills, gotMessage, diedCause };

  const c = camp.character;
  const h = camp.hudConfig;

  const isDuplicateTx = (kind: 'c1' | 'c2', amount: number, reason: string) => {
    const cleanReason = String(reason || '').trim().toLowerCase();
    if (!cleanReason || amount <= 0) return false;
    return camp.recentTransactions.some(
      (tx) =>
        tx.kind === kind &&
        tx.amount === amount &&
        tx.reason.toLowerCase() === cleanReason &&
        camp.turnCount - tx.turn <= 3
    );
  };

  const d1 = toFiniteInt(deltas.currency1_delta);
  if (d1 !== null && d1 !== 0) {
    const reason1 = String(deltas.currency1_reason || '').trim();
    if (isDuplicateTx('c1', d1, reason1)) {
      pills.push({ text: `Blocked dup ${h.currency1Label} +${d1}`, tone: '' });
    } else {
      const before = Math.max(0, toFiniteInt(c.currency1) ?? 0);
      const after = Math.max(0, before + d1);
      const actualDelta = after - before;
      c.currency1 = after;
      if (actualDelta !== 0) {
        camp.recentTransactions.push({
          turn: camp.turnCount + 1,
          kind: 'c1',
          amount: actualDelta,
          reason: reason1 || 'Turn delta',
          before,
          after,
        });
        if (camp.recentTransactions.length > 25) camp.recentTransactions.shift();
        pills.push({
          text: `${h.currency1Label} ${actualDelta > 0 ? '+' : ''}${formatMoney(actualDelta, h.currency1Symbol)}`,
          tone: actualDelta > 0 ? 'pos' : 'neg',
        });
      }
    }
  }

  const d2 = toFiniteInt(deltas.currency2_delta);
  if (d2 !== null && d2 !== 0) {
    const reason2 = String(deltas.currency2_reason || '').trim();
    if (isDuplicateTx('c2', d2, reason2)) {
      pills.push({ text: `Blocked dup ${h.currency2Label} +${d2}`, tone: '' });
    } else {
      const before = Math.max(0, toFiniteInt(c.currency2) ?? 0);
      const after = Math.max(0, before + d2);
      const actualDelta = after - before;
      c.currency2 = after;
      if (actualDelta !== 0) {
        camp.recentTransactions.push({
          turn: camp.turnCount + 1,
          kind: 'c2',
          amount: actualDelta,
          reason: reason2 || 'Turn delta',
          before,
          after,
        });
        if (camp.recentTransactions.length > 25) camp.recentTransactions.shift();
        pills.push({
          text: `${h.currency2Label} ${actualDelta > 0 ? '+' : ''}${formatMoney(actualDelta, h.currency2Symbol)}`,
          tone: actualDelta > 0 ? 'pos' : 'neg',
        });
      }
    }
  }

  const rawDt = toFiniteInt(deltas.local_threat_delta);
  if (rawDt !== null && rawDt !== 0) {
    const before = clamp(toFiniteInt(c.localThreat) ?? 0, 0, 5);
    const cappedDt = deltas.is_dead ? clamp(rawDt, -5, 5) : clamp(rawDt, -3, 3);
    const after = clamp(before + cappedDt, 0, 5);
    const actualDt = after - before;
    c.localThreat = after;
    if (actualDt !== 0) {
      pills.push({
        text: `${h.localThreatLabel} ${actualDt > 0 ? '+' : ''}${actualDt} (${before}→${after})`,
        tone: actualDt > 0 ? 'neg' : 'pos',
      });
    }
  }

  const rawDm = toFiniteInt(deltas.major_threat_delta);
  if (rawDm !== null && rawDm !== 0) {
    const before = clamp(toFiniteInt(c.majorThreat) ?? 0, 0, 5);
    const cappedDm = deltas.is_dead ? clamp(rawDm, -5, 5) : clamp(rawDm, -3, 3);
    const after = clamp(before + cappedDm, 0, 5);
    const actualDm = after - before;
    c.majorThreat = after;
    if (actualDm !== 0) {
      pills.push({
        text: `${h.majorThreatLabel} ${actualDm > 0 ? '+' : ''}${actualDm} (${before}→${after})`,
        tone: actualDm > 0 ? 'neg' : 'pos',
      });
    }
  }

  const elapsedMin = toFiniteInt(deltas.time_minutes_elapsed);
  if (elapsedMin !== null && elapsedMin > 0) {
    const safeMin = clamp(elapsedMin, 1, 1440);
    advanceClock(camp.clock, safeMin);
    pills.push({ text: `+${safeMin}m`, tone: '' });
  }

  if (deltas.location_id && camp.locations.some((l) => l.id === deltas.location_id)) {
    if (c.locationId !== deltas.location_id) {
      c.locationId = deltas.location_id;
      const loc = camp.locations.find((l) => l.id === deltas.location_id)!;
      pills.push({ text: `Moved: ${loc.name}`, tone: '' });
    }
  }

  if (deltas.transport_location_id && camp.locations.some((l) => l.id === deltas.transport_location_id)) {
    c.transportLocationId = deltas.transport_location_id;
  }

  if (deltas.tier_label) {
    c.tier = deltas.tier_label;
    pills.push({ text: `Rank: ${deltas.tier_label}`, tone: 'pos' });
  }

  const harmDelta = toFiniteInt(deltas.harm_tier_delta);
  const explicitHarm = toFiniteInt(deltas.harm_tier);
  if (harmDelta !== null && harmDelta !== 0) {
    const prev = clamp(toFiniteInt(c.harmTier) ?? 0, 0, 4);
    const nextHarm = clamp(prev + clamp(harmDelta, -3, 3), 0, 4);
    if (nextHarm !== prev) {
      c.harmTier = nextHarm;
      pills.push({
        text: `Harm: ${['OK', 'Scuffed', 'Wounded', 'Critical', 'DOWN'][c.harmTier]}`,
        tone: nextHarm > prev ? 'neg' : 'pos',
      });
    }
  } else if (explicitHarm !== null) {
    const prev = clamp(toFiniteInt(c.harmTier) ?? 0, 0, 4);
    const nextHarm = clamp(explicitHarm, 0, 4);
    if (nextHarm !== prev) {
      c.harmTier = nextHarm;
      pills.push({
        text: `Harm: ${['OK', 'Scuffed', 'Wounded', 'Critical', 'DOWN'][c.harmTier]}`,
        tone: nextHarm > prev ? 'neg' : 'pos',
      });
    }
  }

  if (Array.isArray(deltas.injuries_add)) {
    deltas.injuries_add.forEach((inj) => {
      if (!inj?.name) return;
      if (c.injuries.some((x) => x.name.toLowerCase() === inj.name.toLowerCase())) return;
      const tier = clamp(toFiniteInt(inj.tier) ?? 2, 1, 4);
      const rawPen = toFiniteInt(inj.penaltyPct);
      const penaltyPct = rawPen !== null ? -Math.abs(clamp(rawPen, -50, 50)) : tier >= 3 ? -35 : -15;
      c.injuries.push({ id: uid('inj'), name: inj.name, tier, penaltyPct, notes: inj.notes || '' });
      if (tier > c.harmTier) c.harmTier = clamp(tier, 0, 4);
      pills.push({ text: `Injury: ${inj.name} (${penaltyPct}%)`, tone: 'neg' });
    });
  }

  if (Array.isArray(deltas.injuries_remove)) {
    deltas.injuries_remove.forEach((name) => {
      const idx = c.injuries.findIndex((x) => x.name.toLowerCase() === String(name).toLowerCase());
      if (idx >= 0) {
        pills.push({ text: `Healed: ${c.injuries[idx].name}`, tone: 'pos' });
        c.injuries.splice(idx, 1);
      }
    });
    if (!c.injuries.length && c.harmTier < 4 && explicitHarm === null && harmDelta === null) {
      c.harmTier = 0;
    } else if (c.injuries.length > 0) {
      const maxInjTier = Math.max(...c.injuries.map((i) => clamp(i.tier || 1, 1, 4)));
      if (c.harmTier < maxInjTier) c.harmTier = maxInjTier;
    }
  }

  if (Array.isArray(deltas.skill_changes)) {
    deltas.skill_changes.forEach((sc) => {
      const delta = toFiniteInt(sc?.delta);
      if (!sc?.name || delta === null || delta === 0) return;
      let sk = c.skills.find((s) => s.name.toLowerCase() === sc.name.toLowerCase());
      if (!sk) {
        sk = { name: sc.name, value: 25 };
        c.skills.push(sk);
      }
      const before = clamp(toFiniteInt(sk.value) ?? 25, 5, 95);
      const after = clamp(before + clamp(delta, -25, 25), 5, 95);
      const actualDelta = after - before;
      sk.value = after;
      if (actualDelta !== 0) {
        pills.push({
          text: `${sk.name} ${actualDelta > 0 ? '+' : ''}${actualDelta}% (${before}→${after}%)`,
          tone: actualDelta > 0 ? 'pos' : 'neg',
        });
      }
    });
  }

  if (Array.isArray(deltas.items_add)) {
    deltas.items_add.forEach((it) => {
      if (!it?.name) return;
      camp.inventory.push({
        id: uid('it'),
        name: it.name,
        zoneIdx: clamp(Number(it.zoneIdx) || 0, 0, 2),
        concealed: !!it.concealed,
        qty: Math.max(1, Number(it.qty) || 1),
        ammo: Number.isFinite(it.ammo) ? Math.max(0, Number(it.ammo)) : null,
        maxAmmo: Number.isFinite(it.maxAmmo) ? Math.max(0, Number(it.maxAmmo)) : null,
        condition: it.condition || 'Good',
        hot: !!it.hot,
        notes: it.notes || '',
      });
      pills.push({ text: `+${it.name}`, tone: 'pos' });
    });
  }

  if (Array.isArray(deltas.items_remove)) {
    deltas.items_remove.forEach((name) => {
      const idx = camp.inventory.findIndex((x) => x.name.toLowerCase() === String(name).toLowerCase());
      if (idx >= 0) {
        pills.push({ text: `-${camp.inventory[idx].name}`, tone: 'neg' });
        camp.inventory.splice(idx, 1);
      }
    });
  }

  if (Array.isArray(deltas.items_ammo_delta)) {
    deltas.items_ammo_delta.forEach((am) => {
      const it = camp.inventory.find((x) =>
        x.name.toLowerCase().includes(String(am.name || '').toLowerCase())
      );
      if (it) {
        if (Number.isFinite(it.ammo) && Number.isFinite(am.delta)) {
          const d = Math.round(am.delta!);
          it.ammo = clamp((it.ammo ?? 0) + d, 0, Number.isFinite(it.maxAmmo) ? Number(it.maxAmmo) : 999);
          pills.push({ text: `${it.name} ${d > 0 ? '+' : ''}${d}`, tone: d > 0 ? 'pos' : '' });
        }
        if (am.setHot === true) {
          it.hot = true;
          pills.push({ text: `${it.name} [Marked]`, tone: 'neg' });
        }
      }
    });
  }

  if (Array.isArray(deltas.npcs_upsert)) {
    deltas.npcs_upsert.forEach((u) => {
      if (!u?.name) return;
      let npc = camp.npcs.find((n) => n.name.toLowerCase() === u.name.toLowerCase());
      if (!npc) {
        npc = {
          id: uid('npc'),
          name: u.name,
          role: u.role || 'Contact',
          faction: u.faction || 'Independent',
          trust: 0,
          status: 'ALIVE',
          location: u.location || '',
          debt: u.debt || '',
          notes: u.notes || '',
        };
        camp.npcs.push(npc);
        pills.push({ text: `Met: ${npc.name}`, tone: '' });
      }
      if (u.role) npc.role = u.role;
      if (u.faction) npc.faction = u.faction;
      if (u.location) npc.location = u.location;
      if (u.debt !== undefined && u.debt !== '') npc.debt = u.debt;
      if (u.notes) npc.notes = u.notes;
      if (Number.isFinite(u.trust_delta) && u.trust_delta !== 0) {
        const dt = Math.round(u.trust_delta!);
        npc.trust = clamp((npc.trust || 0) + dt, -100, 100);
        pills.push({
          text: `${npc.name} ${dt > 0 ? '+' : ''}${dt} trust`,
          tone: dt > 0 ? 'pos' : 'neg',
        });
      }
      if (Number.isFinite(u.trust_set)) {
        npc.trust = clamp(Math.round(u.trust_set!), -100, 100);
      }
      if (u.status && npc.status !== u.status) {
        npc.status = u.status;
        pills.push({ text: `${npc.name}: ${u.status}`, tone: '' });
      }
    });
  }

  if (Array.isArray(deltas.messages_add) && deltas.messages_add.length) {
    deltas.messages_add.forEach((m) => {
      if (!m?.text) return;
      const sender = String(m.sender || 'Unknown').trim();
      if (/^(system|bank|payout|receipt|job completed|quest completed)$/i.test(sender)) return;
      camp.messages.unshift({
        id: uid('m'),
        sender,
        time: formatClock(camp.clock),
        text: m.text,
        unread: true,
      });
      pills.push({ text: `Note: ${sender}`, tone: 'pos' });
      gotMessage = true;
    });
  }

  if (Array.isArray(deltas.scanner_add)) {
    deltas.scanner_add.forEach((s) => {
      if (!s?.headline) return;
      camp.scanner.unshift({
        id: uid('sc'),
        time: formatClock(camp.clock),
        headline: s.headline,
        detail: s.detail || '',
      });
      pills.push({ text: `Rumor: ${s.headline.slice(0, 26)}`, tone: '' });
    });
  }

  if (Array.isArray(deltas.jobs_upsert)) {
    deltas.jobs_upsert.forEach((j) => {
      if (!j?.title) return;
      let job = camp.jobs.find((x) => x.title.toLowerCase() === j.title.toLowerCase());
      if (!job) {
        job = {
          id: uid('job'),
          title: j.title,
          client: j.client || '',
          locationId: j.locationId || '',
          pay: j.pay || '',
          status: j.status || 'ACTIVE',
          notes: j.notes || '',
        };
        camp.jobs.unshift(job);
        pills.push({ text: `Quest: ${job.title}`, tone: 'pos' });
      } else {
        if (j.status && j.status !== job.status) {
          job.status = j.status;
          pills.push({
            text: `Quest ${j.status}: ${job.title}`,
            tone: j.status === 'COMPLETED' ? 'pos' : '',
          });
        }
        if (j.pay) job.pay = j.pay;
        if (j.locationId) job.locationId = j.locationId;
        if (j.notes) job.notes = j.notes;
      }
    });
  }

  if (Array.isArray(deltas.locations_upsert)) {
    deltas.locations_upsert.forEach((ul) => {
      if (!ul?.id) return;
      let loc = camp.locations.find((l) => l.id === ul.id);
      if (!loc) {
        loc = {
          id: ul.id,
          name: ul.name || ul.id,
          subtitle: ul.subtitle || '',
          x: clamp(toFiniteInt(ul.x) ?? 50, 10, 90),
          y: clamp(toFiniteInt(ul.y) ?? 31, 8, 54),
          faction: ul.faction || 'Contested',
          threat: clamp(toFiniteInt(ul.threat) ?? 1, 0, 5),
          surveillance: ul.surveillance || 'Unknown',
          connections: Array.isArray(ul.connections) ? ul.connections : [],
          pois: ul.poi_add ? [ul.poi_add] : [],
          biome: ul.biome,
          elevationFt: toFiniteInt(ul.elevationFt) ?? undefined,
        };
        camp.locations.push(loc);
        pills.push({ text: `Map: +${loc.name}`, tone: 'pos' });
      } else {
        if (ul.faction) loc.faction = ul.faction;
        const tVal = toFiniteInt(ul.threat);
        if (tVal !== null) loc.threat = clamp(tVal, 0, 5);
        if (ul.surveillance) loc.surveillance = ul.surveillance;
        if (ul.biome) loc.biome = ul.biome;
        const elevVal = toFiniteInt(ul.elevationFt);
        if (elevVal !== null) loc.elevationFt = elevVal;
        if (ul.poi_add && !loc.pois.includes(ul.poi_add)) {
          loc.pois.push(ul.poi_add);
          pills.push({ text: `POI: ${ul.poi_add}`, tone: '' });
        }
      }
    });
  }

  if (deltas.combat && typeof deltas.combat === 'object') {
    camp.combat = {
      active: !!deltas.combat.active,
      range: deltas.combat.range || '',
      cover: deltas.combat.cover || '',
      environment: deltas.combat.environment || '',
      enemies: Array.isArray(deltas.combat.enemies) ? deltas.combat.enemies : [],
    };
  }

  if (deltas.scene && typeof deltas.scene === 'object') {
    if (Array.isArray(deltas.scene.present_npcs)) {
      camp.sceneState.presentNpcs = deltas.scene.present_npcs.slice(0, 8);
    }
    if (typeof deltas.scene.objective === 'string') {
      camp.sceneState.objective = deltas.scene.objective;
    }
    if (Array.isArray(deltas.scene.facts)) {
      camp.sceneState.facts = deltas.scene.facts.slice(0, 6);
    }
  }

  if (deltas.is_dead === true) {
    camp.status = 'DEAD';
    camp.character.harmTier = 4;
    camp.pendingRoll = null;
    camp.suggestedChoices = [];
    camp.undoStack = [];
    diedCause = deltas.cause_of_death || 'Fell in battle.';
    camp.obituary = {
      name: camp.character.name,
      alias: camp.character.alias,
      worldName: camp.worldName,
      tier: camp.character.tier,
      daysSurvived: camp.clock.day,
      turnsPlayed: camp.turnCount,
      finalCash: `${h.currency1Label}: ${formatMoney(c.currency1, h.currency1Symbol)} | ${h.currency2Label}: ${formatMoney(c.currency2, h.currency2Symbol)}`,
      cause: diedCause,
      highlights: camp.chronicle.slice(-4).map((ch) => ch.summary),
      diedAt: new Date().toLocaleDateString(),
    };
  }

  return { pills, gotMessage, diedCause };
}

export function buildSlashCommandResponse(camp: Campaign, raw: string): string | null {
  const cmd = raw.trim().toLowerCase();
  const c = camp.character;
  const h = camp.hudConfig;

  if (cmd === '/status') {
    const sk = c.skills.map((s) => `${s.name}: ${s.value}%`).join(' | ');
    const inj = c.injuries.length ? c.injuries.map((i) => `${i.name} (${i.penaltyPct}%)`).join(', ') : 'None';
    return `STATUS — ${c.name} (${c.tier})\n${h.currency1Label}: ${formatMoney(c.currency1, h.currency1Symbol)} | ${h.currency2Label}: ${formatMoney(c.currency2, h.currency2Symbol)}\n${h.localThreatLabel}: ${c.localThreat}/5 | ${h.majorThreatLabel}: ${c.majorThreat}/5\nInjuries: ${inj}\nSkills: ${sk}`;
  }
  if (cmd === '/quests' || cmd === '/empire') {
    const jobs =
      camp.jobs
        .filter((j) => j.status === 'ACTIVE')
        .map((j) => `• ${j.title} (${j.pay || 'TBD'})`)
        .join('\n') || 'None';
    const allies =
      camp.npcs
        .filter((n) => n.trust >= 15 && n.status === 'ALIVE')
        .map((n) => `• ${n.name} (${n.role}, Trust ${n.trust})`)
        .join('\n') || 'None';
    return `QUESTS & CONTACTS\nRank: ${c.tier}\nActive Quests:\n${jobs}\nAllied Contacts:\n${allies}`;
  }
  if (cmd === '/memory') {
    return [
      `CHARACTER: ${c.name} | ${c.tier} | Loc: ${c.locationId}`,
      `RESOURCES: ${h.currency1Label} ${c.currency1} | ${h.currency2Label} ${c.currency2}`,
      `SCENE: ${camp.sceneState?.objective || 'Open'} | Present: ${(camp.sceneState?.presentNpcs || []).join(', ') || 'None'}`,
      `NPCS: ${camp.npcs.slice(0, 10).map((n) => `${n.name} (${n.status}, T:${n.trust})`).join('; ')}`,
      `CHRONICLE:\n${camp.chronicle.map((ch) => `[${ch.turnRange}] ${ch.summary}`).join('\n') || 'Early campaign.'}`,
    ].join('\n');
  }
  return null;
}
