import { CAMPAIGN_SCOPES, CAMPAIGN_SCOPE_ORDER, DEFAULT_RULES_MD, DEFAULT_WORLD_MD, GM_STYLES } from './defaults';
import {
  normalizeLocationGraph,
  normalizeLocationSlug,
  placeNewLocationCoords,
  resolveLocationRef,
} from './mapGraph';
import type {
  AbilityEntry,
  AppSettings,
  BeatCheckpoint,
  Campaign,
  CampaignScope,
  CharacterSheet,
  CombatEnemy,
  CombatState,
  DeltaPill,
  DirectorBoard,
  DisplayRoll,
  GameClock,
  LocationNode,
  LooseEndEntry,
  LooseEndStatus,
  LoreEntry,
  NarrationPov,
  NpcRecord,
  ParsedTurnOutput,
  PendingRoll,
  ProgressClock,
  ProgressClockKind,
  RealityBlock,
  RealityCheckBannerState,
  RollModifier,
  ShopItem,
  ShopItemType,
  ShopOffer,
  SkillEntry,
  StateDeltas,
  StoryArcState,
  WorldBeat,
} from './types';

export { CAMPAIGN_SCOPES, CAMPAIGN_SCOPE_ORDER };

export const PROSE_STATE_CONTRACT = `OUTPUT FORMAT (HIDDEN SCRATCHPAD + DECISION-FIRST):
- EVERY NON-COMMAND TURN MUST START WITH A HIDDEN 5-LINE PLANNING SCRATCHPAD (stripped before display, NEVER shown to the player):
<<<THINK>>>
0) Feasibility: Verify player location, combat/immediate threat, present NPCs, and inventory/ammo in LIVE_STATE. Is this action possible right now?
1) Echo: Which unresolved clue, injury, or past act matters here?
2) Subtext: What does the active NPC want/hide, and how does their voice sound?
3) World: Did time pass or did an off-screen rival move?
4) Edge: What sharp tension or choice ends this beat?
<<<END_THINK>>>

- IMMEDIATELY AFTER <<<END_THINK>>>, START WITH THE DECISION TAG BEFORE ANY PROSE:
- IF THE ACTION RELIES ON AN IMPOSSIBLE PREMISE (NPC not present here, 0 ammo/uses, sleeping/crafting/shopping mid-firefight or raid, using an unowned item):
<<<BLOCK>>>{"reason":"Concise 1-sentence explanation of what prevents this right now.","suggested_action":"One valid immediate action they could take instead."}<<<END_BLOCK>>>
(Output ONLY <<<THINK>>>...<<<END_THINK>>> and <<<BLOCK>>>...<<<END_BLOCK>>>—no prose, no roll, no state_deltas.)

- IF A ROLL IS REQUIRED (any combat, violence, defense, stealth, magic/abilities under pressure, traps, lockpicking, contested persuasion, random oracle count/timer/luck, or real risk of failure):
<<<ROLL>>>{"skill":"Exact Skill Name","dice":"1d100","mode":"under","base_pct":45,"modifiers":[{"label":"Reason","value":10}],"target_pct":55,"stakes":"Success vs failure stakes"}<<<PROSE>>>
[Write ONLY a 2-sentence freeze right BEFORE the shot, strike, or attempt lands. NEVER narrate hit/miss, damage, ability charges spent, or ammo spent yet.]
<<<STATE>>>{"choices":[],"state_deltas":{"combat":{"active":true,"range":"Close","playerCover":"Light Cover","environment":"Flickering hall","enemies":[{"name":"Guard 1","hp":2,"maxHp":2,"status":"Fresh","distance":"Close","intent":"Aiming pistol at target's position"}]}}}<<<END>>>

- IF NO ROLL IS REQUIRED (trivial/safe actions, OR when PLAYER_INPUT starts with [D100 ROLL RESOLVED], [DICE ROLL RESOLVED], or [ORACLE ROLL RESOLVED]):
<<<PROSE>>>
[Write concise Markdown prose strictly following the active POV law and Anti-Slop rules above, resolving ONLY the player's input or the resolved roll. Never write the player's choices, dialogue, or internal thoughts.]
<<<STATE>>>{"choices":["Option 1","Option 2","Option 3"],"pending_roll":null,"state_deltas":{"time_minutes_elapsed":5,"scene":{"present_npcs":["Name"],"objective":"Short active goal","facts":["Key scene fact"]}}}<<<END>>>

CRITICAL PRE-ROLL RULE: NEVER deduct ammo, spend ability uses, inflict harm, or kill/wound targets during a <<<ROLL>>> turn—only apply ammo/uses/harm/combat outcomes AFTER [D100 ROLL RESOLVED] / [DICE ROLL RESOLVED] / [ORACLE ROLL RESOLVED].

OPTIONAL TOP-LEVEL "shop_offer" INSIDE <<<STATE>>> (use WHENEVER an NPC offers, shows, quotes, or sells gear, ammo, healing, or paid services):
"shop_offer":{"vendor":"Vendor Name","subtitle":"Shop / Stall Name","items":[{"name":"Item Name","price":120,"type":"item","zoneIdx":1,"qty":1,"ammo":null,"maxAmmo":null,"notes":"Mechanical effect"},{"name":"Ammo Pack","price":40,"type":"ammo","qty":1,"notes":"Refills matching weapon"},{"name":"Stitch-Up & Tonic","price":180,"type":"heal","notes":"Clears Wounded and active injuries"},{"name":"Paid Intel / Passage","price":50,"type":"service","notes":"Unlocks lead or access"}]}
Supported shop_offer item "type" values: "item" (adds to inventory), "ammo" (refills matching weapon or adds ammo), "heal" (clears Harm and injuries), "service" (narrative/intel unlock).

Optional fields inside state_deltas (include ONLY what actually changed this turn—ALL *_delta fields are RELATIVE changes, NEVER target totals):
currency1_delta, currency1_reason, currency2_delta, currency2_reason, local_threat_delta (-2 to +2), major_threat_delta (-2 to +2), time_minutes_elapsed, set_time ("HH:MM"), advance_day (bool), location_id, harm_tier (0-4), harm_tier_delta, tier_label, is_dead (bool), cause_of_death, injuries_add:[{name,tier,penaltyPct}], injuries_remove:[name], skill_changes:[{name,delta}], items_add:[{name,zoneIdx,concealed,qty,ammo,maxAmmo,notes}], items_remove:[name], items_ammo_delta:[{name,delta,setHot}], abilities_upsert:[{name,category,cost,effect,uses,maxUses,uses_delta,notes}], abilities_remove:[name], abilities_reset_uses:true, story_arc:{mode,currentChapter,totalChapters,chapterTitle,chapterGoal,completed}, director_update:{stageTruth,offscreenThreads}, clocks_upsert:[{name,segments,filled_delta,filled,kind,trigger,reason}], clocks_remove:[name], npcs_upsert:[{name,role,faction,trust_delta,attitude,attitude_delta,locationId,wants,knowsAboutPC,voiceNote,status,location,debt,notes}], loose_ends_upsert:[{title,locationId,status,detail}], messages_add:[{sender,text}], scanner_add:[{headline,detail}], jobs_upsert:[{title,client,locationId,pay,status}], locations_upsert:[{id,name,subtitle,x,y,faction,threat,biome,elevationFt,connections:[existing_id],poi_add}], combat:{active,range,playerCover,environment,enemies:[{name,hp,maxHp,status,distance,intent}]}`;

export const BOOTSTRAP_JSON_CONTRACT = `Return ONLY valid JSON matching the exact setting, currency, tone, and locations described in the RULES and WORLD files (never force fantasy terms into sci-fi/noir/modern/custom worlds):
{"worldName":"","manifest":{"worldName":"","theme":{"bg":"#0c0e13","surface":"#141821","text":"#e8ecf2","accent":"#d97706","danger":"#ef4444","fontStyle":"sans"},"hudConfig":{"currency1Label":"Currency","currency1Symbol":"$","currency2Label":"Progress","currency2Symbol":"","localThreatLabel":"Threat","majorThreatLabel":"Crisis","commsLabel":"Journal","abilitiesLabel":"Abilities & Spells","zones":["Equipped","Pack","Stash"]},"map":[{"id":"loc_1","name":"","x":25,"y":36,"connections":["loc_2"],"status":"Safe Hub","description":"","faction":"","threat":0,"pois":[""]}]},"sessionTheme":{"name":"","bg":"#0c0e13","surface":"#141821","surfaceAlt":"#1b212e","surfaceElev":"#222938","text":"#e8ecf2","muted":"#8b95a7","accent":"#d97706","accent2":"#38bdf8","danger":"#ef4444","success":"#22c55e","border":"#2a3242","fontStyle":"sans"},"hudConfig":{"currency1Label":"Currency","currency1Symbol":"$","currency2Label":"Progress","currency2Symbol":"","localThreatLabel":"Threat","majorThreatLabel":"Crisis","commsLabel":"Journal","abilitiesLabel":"Abilities & Spells","zones":["Equipped","Pack","Stash"]},"character":{"name":"","alias":"","tier":"Tier 1","background":"","complication":"","currency1":25,"currency2":0,"localThreat":0,"majorThreat":0,"harmTier":0,"locationId":"loc_1","transportName":"","transportLocationId":"loc_1","skills":[{"name":"","value":40}],"injuries":[]},"inventory":[{"name":"","zoneIdx":0,"concealed":false,"qty":1,"ammo":null,"maxAmmo":null,"condition":"Good","hot":false,"notes":""}],"abilities":[{"name":"","category":"Ability","cost":"Passive","effect":"","uses":null,"maxUses":null,"notes":""}],"storyArc":{"mode":"sandbox","currentChapter":1,"totalChapters":6,"chapterTitle":"","chapterGoal":"","completed":false},"director":{"canonLocks":["3-4 ultra-short unbreakable tone/magic/plot boundaries from RULES & WORLD","Keep boss items with their owners until finale","Do not invent new MacGuffins"],"stageTruth":"1-2 sentence GM-only truth anchor for current stage/twist (what is really where and what remains unrevealed)","offscreenThreads":["Up to 4 active off-screen rivals, NPCs, or clues moving in the background"]},"clocks":[{"name":"Short Clock Name","segments":4,"filled":0,"kind":"danger","trigger":"Concise 1-line fallout when filled","completed":false}],"locations":[{"id":"loc_1","name":"","subtitle":"","x":25,"y":36,"faction":"","threat":1,"surveillance":"","connections":["loc_2"],"pois":[""]}],"npcs":[{"name":"","role":"","faction":"","trust":10,"attitude":0,"status":"ALIVE","location":"","locationId":"loc_1","wants":"","knowsAboutPC":"","voiceNote":"","debt":"","notes":""}],"looseEnds":[{"title":"","locationId":"loc_1","status":"NEW","detail":""}],"messages":[{"sender":"","text":""}],"scanner":[{"headline":"","detail":""}],"jobs":[{"title":"","client":"","locationId":"","pay":"","status":"ACTIVE","notes":""}],"openingScene":{"present_npcs":[""],"objective":"","facts":[""]},"openingChoices":["Bold first move","Clever/sneaky move","Social/gather info move"],"openingNarrative":"A punchy, immersive 2-3 paragraph opening scene strictly following the active narration perspective, dropping the protagonist right into an active moment with an NPC or immediate hook."}`;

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

export interface DaylightMeta {
  band: string;
  label: string;
  gradient: string;
}

export function getDaylightMeta(minutesOfDay: number): DaylightMeta {
  const m = ((Math.round(Number(minutesOfDay) || 0) % 1440) + 1440) % 1440;
  if (m <= 299) {
    return {
      band: 'DEEP NIGHT (pitch dark, curfew/quiet)',
      label: 'Deep Night',
      gradient: 'linear-gradient(90deg, #1e1b4b, #0f172a)',
    };
  }
  if (m <= 449) {
    return {
      band: 'DAWN (early grey light)',
      label: 'Dawn',
      gradient: 'linear-gradient(90deg, #9a3412, #f59e0b)',
    };
  }
  if (m <= 719) {
    return {
      band: 'MORNING (daylight)',
      label: 'Morning',
      gradient: 'linear-gradient(90deg, #0284c7, #38bdf8)',
    };
  }
  if (m <= 1019) {
    return {
      band: 'AFTERNOON (daylight)',
      label: 'Afternoon',
      gradient: 'linear-gradient(90deg, #0369a1, #eab308)',
    };
  }
  if (m <= 1169) {
    return {
      band: 'DUSK (twilight, lanterns lighting)',
      label: 'Dusk',
      gradient: 'linear-gradient(90deg, #c2410c, #581c87)',
    };
  }
  return {
    band: 'NIGHT (darkness, patrols/lanterns)',
    label: 'Night',
    gradient: 'linear-gradient(90deg, #0f172a, #1d4ed8)',
  };
}

export function getDaylightBand(minutesOfDay: number): string {
  return getDaylightMeta(minutesOfDay).band;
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
  // Strip both <think>...</think> and <<<THINK>>>...<<<END_THINK>>> scratchpad blocks
  let cleaned = s
    .replace(/<<<THINK>>>[\s\S]*?<<<END_THINK>>>/gi, '')
    .replace(/<think>[\s\S]*?<\/think>/gi, '');

  const openCustomIdx = cleaned.search(/<<<THINK>>>/i);
  if (openCustomIdx >= 0) {
    return { text: cleaned.slice(0, openCustomIdx).trim(), isThinking: true };
  }
  const openXmlIdx = cleaned.search(/<think>/i);
  if (openXmlIdx >= 0) {
    return { text: cleaned.slice(0, openXmlIdx).trim(), isThinking: true };
  }
  // Hide partial opening tag while streaming (e.g. "<<<TH" or "<thi") before it completes
  const trimmed = cleaned.trimStart();
  if (
    trimmed.length > 0 &&
    trimmed.length <= 11 &&
    /^<{1,3}(?:T(?:H(?:I(?:N(?:K(?:>{0,3})?)?)?)?)?)?$/i.test(trimmed)
  ) {
    return { text: '', isThinking: true };
  }
  cleaned = cleaned.replace(/<<<END_THINK>>>/gi, '').replace(/<\/think>/gi, '');
  return { text: cleaned.trimStart(), isThinking: false };
}

export function extractStreamingProse(raw: string): {
  prose: string;
  inStateBlock: boolean;
  isThinking: boolean;
  isCheckingRoll: boolean;
} {
  const { text: clean, isThinking } = stripThinkBlocks(raw);
  if (isThinking && !clean) {
    return { prose: '', inStateBlock: false, isThinking: true, isCheckingRoll: false };
  }

  let body = clean.trimStart();

  // Decision-First streaming: hide <<<BLOCK>>>, <<<ROLL>>>...<<<PROSE>>>, <<<PROSE>>>, and <<<NARRATE>>> tags with zero flashing
  if (/^<<<BLOCK>>>/i.test(body) || /^<{1,3}B(?:L(?:O(?:C(?:K(?:>{0,3})?)?)?)?)?$/i.test(body)) {
    return { prose: '', inStateBlock: false, isThinking: true, isCheckingRoll: false };
  }
  if (/^<<<ROLL>>>/i.test(body)) {
    const proseTag = body.match(/<<<PROSE>>>/i);
    if (!proseTag || proseTag.index === undefined) {
      return { prose: '', inStateBlock: false, isThinking: false, isCheckingRoll: true };
    }
    body = body.slice(proseTag.index + proseTag[0].length).replace(/^\r?\n+/, '');
  } else if (/^<<<(?:NARRATE|PROSE)>>>/i.test(body)) {
    body = body.replace(/^<<<(?:NARRATE|PROSE)>>>\s*/i, '');
  } else if (body.length < 15 && body.startsWith('<')) {
    return { prose: '', inStateBlock: false, isThinking: false, isCheckingRoll: false };
  }

  if (body.startsWith('{')) {
    const m = body.match(/"narrative"\s*:\s*"/);
    if (!m || m.index === undefined) {
      return { prose: '', inStateBlock: false, isThinking: false, isCheckingRoll: false };
    }
    let i = m.index + m[0].length;
    let out = '';
    while (i < body.length) {
      const ch = body[i];
      if (ch === '\\') {
        if (i + 1 >= body.length) break;
        const nxt = body[i + 1];
        if (nxt === 'n') out += '\n';
        else if (nxt === 'r') out += '';
        else if (nxt === 't') out += '\t';
        else if (nxt === '"') out += '"';
        else if (nxt === '\\') out += '\\';
        else out += nxt;
        i += 2;
      } else if (ch === '"') {
        return { prose: out, inStateBlock: true, isThinking: false, isCheckingRoll: false };
      } else {
        out += ch;
        i++;
      }
    }
    return { prose: out, inStateBlock: false, isThinking: false, isCheckingRoll: false };
  }

  const tagIdx = body.search(/<<<STATE/i);
  if (tagIdx >= 0) {
    return {
      prose: body.slice(0, tagIdx).trimEnd(),
      inStateBlock: true,
      isThinking: false,
      isCheckingRoll: false,
    };
  }

  const partialTag = body.search(/<{1,3}(?:S(?:T(?:A(?:T(?:E)?)?)?)?)?$/i);
  if (partialTag >= 0 && body.length - partialTag <= 9) {
    return {
      prose: body.slice(0, partialTag).trimEnd(),
      inStateBlock: false,
      isThinking: false,
      isCheckingRoll: false,
    };
  }
  return { prose: body, inStateBlock: false, isThinking: false, isCheckingRoll: false };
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

export function sanitizeNarrativeProse(raw: string): string {
  let out = String(raw || '')
    .replace(/<<<THINK>>>[\s\S]*?<<<END_THINK>>>/gi, '')
    .replace(/<<<THINK>>>[\s\S]*$/i, '')
    .replace(/<<<STATE>>>[\s\S]*$/i, '')
    .replace(/<<<(?:THINK|END_THINK|ROLL|PROSE|NARRATE|STATE|END)>>>/gi, '')
    .replace(/\n*```(?:json|state)\s*[\s\S]*$/i, '')
    .replace(/\n*```[a-z0-9_-]*\s*$/i, '')
    .trim();

  // If an unclosed code fence remains near the end, strip the trailing unclosed fence marker
  const fenceMatches = out.match(/```/g);
  if (fenceMatches && fenceMatches.length % 2 === 1) {
    const lastFence = out.lastIndexOf('```');
    if (lastFence >= 0) {
      out = out.slice(0, lastFence).trim();
    }
  }
  return out;
}

function sanitizePreRollStateDeltas(deltas: StateDeltas | null): StateDeltas | null {
  if (!deltas || typeof deltas !== 'object') return deltas;
  const clean: StateDeltas = { ...deltas };
  // Never deduct ammo, inflict harm, or kill/wound targets on a pre-roll freeze turn
  delete clean.items_ammo_delta;
  delete clean.harm_tier;
  if (typeof clean.harm_tier_delta === 'number' && clean.harm_tier_delta > 0) {
    delete clean.harm_tier_delta;
  } else if (typeof clean.harm_tier_delta === 'string') {
    const n = toFiniteInt(clean.harm_tier_delta);
    if (n !== null && n > 0) delete clean.harm_tier_delta;
  }
  delete clean.is_dead;
  delete clean.cause_of_death;
  delete clean.injuries_add;
  return clean;
}

const VALID_SHOP_TYPES = new Set<ShopItemType>(['item', 'ammo', 'heal', 'service']);

export function normalizeShopOffer(raw: unknown): ShopOffer | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.items) || obj.items.length === 0) return null;

  const items: ShopItem[] = [];
  for (const entry of obj.items) {
    if (!entry || typeof entry !== 'object') continue;
    const it = entry as Record<string, unknown>;
    const name = String(it.name || '').trim().slice(0, 72);
    if (!name) continue;
    const rawType = String(it.type || 'item').trim().toLowerCase() as ShopItemType;
    const type: ShopItemType = VALID_SHOP_TYPES.has(rawType) ? rawType : 'item';
    const parsedPrice = toFiniteInt(it.price);
    const price = clamp(parsedPrice ?? 0, 0, 999999);
    const rawZone = toFiniteInt(it.zoneIdx);
    const zoneIdx = rawZone !== null ? clamp(rawZone, 0, 2) : 1;
    const qty = clamp(toFiniteInt(it.qty) ?? 1, 1, 99);
    const maxAmmo = Number.isFinite(Number(it.maxAmmo)) && it.maxAmmo !== null ? clamp(Math.round(Number(it.maxAmmo)), 0, 999) : null;
    const ammo = Number.isFinite(Number(it.ammo)) && it.ammo !== null
      ? clamp(Math.round(Number(it.ammo)), 0, maxAmmo !== null ? maxAmmo : 999)
      : null;
    items.push({
      name,
      price,
      type,
      zoneIdx,
      qty,
      ammo,
      maxAmmo,
      notes: String(it.notes || '').trim().slice(0, 140),
      purchased: Boolean(it.purchased),
    });
    if (items.length >= 16) break;
  }

  if (items.length === 0) return null;
  return {
    vendor: String(obj.vendor || 'Vendor').trim().slice(0, 64) || 'Vendor',
    subtitle: String(obj.subtitle || '').trim().slice(0, 80),
    items,
  };
}

const REPEATABLE_SHOP_ITEM_RE =
  /\b(ammo|round|rounds|slug|slugs|shell|shells|bullet|bullets|arrow|arrows|bolt|bolts|cartridge|cartridges|potion|tonic|ration|rations|torch|torches|medkit|stim|bandage|bandages|grenade|flare|flares|consumable|vial|salve)\b/i;

export function isShopItemRepeatable(item: ShopItem): boolean {
  if (item.type === 'ammo' || item.type === 'heal') return true;
  return REPEATABLE_SHOP_ITEM_RE.test(`${item.name} ${item.notes || ''}`);
}

export function stripShopAutoBuyDeltas(
  deltas: StateDeltas | null | undefined,
  shopOffer: ShopOffer | null | undefined
): StateDeltas | null {
  if (!deltas || typeof deltas !== 'object') return deltas ?? null;
  if (!shopOffer || !Array.isArray(shopOffer.items) || shopOffer.items.length === 0) {
    return deltas;
  }
  const clean: StateDeltas = { ...deltas };

  // Block any negative currency1_delta on a vendor pitch turn so the AI can never auto-charge
  const d1 = toFiniteInt(clean.currency1_delta);
  if (d1 !== null && d1 < 0) {
    delete clean.currency1_delta;
    delete clean.currency1_reason;
  }

  // Remove any items_add whose name matches a shop_offer item
  if (Array.isArray(clean.items_add) && clean.items_add.length > 0) {
    const offeredNames = shopOffer.items.map((it) => it.name.trim().toLowerCase()).filter(Boolean);
    const filtered = clean.items_add.filter((added) => {
      const addedName = String(added?.name || '').trim().toLowerCase();
      if (!addedName) return false;
      return !offeredNames.some(
        (off) =>
          off === addedName ||
          (addedName.length >= 4 && off.includes(addedName)) ||
          (off.length >= 4 && addedName.includes(off))
      );
    });
    if (filtered.length > 0) {
      clean.items_add = filtered;
    } else {
      delete clean.items_add;
    }
  }

  return clean;
}

export function purchaseShopItem(
  camp: Campaign,
  itemIdx: number,
  chosenZoneIdx?: number
): { ok: boolean; receiptText?: string; error?: string } {
  ensureCampaignFields(camp);
  if (camp.status !== 'ALIVE') {
    return { ok: false, error: 'Character cannot make purchases right now.' };
  }
  const shop = camp.activeShop;
  if (!shop || !Array.isArray(shop.items) || itemIdx < 0 || itemIdx >= shop.items.length) {
    return { ok: false, error: 'Item is no longer available.' };
  }
  const item = shop.items[itemIdx];
  const repeatable = isShopItemRepeatable(item);
  if (item.purchased && !repeatable) {
    return { ok: false, error: `${item.name} has already been purchased.` };
  }

  const price = Math.max(0, toFiniteInt(item.price) ?? 0);
  if (camp.character.currency1 < price) {
    return { ok: false, error: `Not enough ${camp.hudConfig.currency1Label}.` };
  }

  const before = camp.character.currency1;
  const after = clamp(before - price, 0, 999999);
  camp.character.currency1 = after;

  const vendorName = shop.vendor || 'Vendor';
  camp.recentTransactions.push({
    turn: camp.turnCount,
    kind: 'c1',
    amount: -price,
    reason: `Bought ${item.name} from ${vendorName}`,
    before,
    after,
  });
  if (camp.recentTransactions.length > 25) camp.recentTransactions.shift();

  const targetZone = clamp(
    toFiniteInt(chosenZoneIdx) ?? toFiniteInt(item.zoneIdx) ?? 1,
    0,
    2
  );

  let detailNote = '';
  if (item.type === 'heal') {
    camp.character.harmTier = 0;
    camp.character.injuries = [];
    detailNote = ' (Harm & injuries cleared)';
  } else if (item.type === 'ammo') {
    const searchText = `${item.name} ${item.notes || ''}`.toLowerCase();
    const weaponsWithAmmo = camp.inventory.filter(
      (inv) => Number.isFinite(inv.maxAmmo) && (inv.maxAmmo ?? 0) > 0
    );
    let targetWeapon = weaponsWithAmmo.find((w) => {
      const tokens = w.name
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter((t) => t.length >= 3);
      return tokens.some((tok) => searchText.includes(tok));
    });
    if (!targetWeapon) {
      targetWeapon =
        weaponsWithAmmo.find((w) => (w.ammo ?? 0) < (w.maxAmmo ?? 0)) || weaponsWithAmmo[0];
    }
    if (targetWeapon && targetWeapon.maxAmmo !== null) {
      targetWeapon.ammo = targetWeapon.maxAmmo;
      detailNote = ` (Refilled ${targetWeapon.name} to ${targetWeapon.ammo}/${targetWeapon.maxAmmo})`;
    } else {
      camp.inventory.push({
        id: uid('it'),
        name: item.name,
        zoneIdx: targetZone,
        concealed: false,
        qty: Math.max(1, toFiniteInt(item.qty) ?? 1),
        ammo: item.ammo ?? null,
        maxAmmo: item.maxAmmo ?? null,
        condition: 'Good',
        hot: false,
        notes: item.notes || 'Spare ammunition',
      });
    }
  } else if (item.type === 'item') {
    camp.inventory.push({
      id: uid('it'),
      name: item.name,
      zoneIdx: targetZone,
      concealed: false,
      qty: Math.max(1, toFiniteInt(item.qty) ?? 1),
      ammo: item.ammo ?? null,
      maxAmmo: item.maxAmmo ?? null,
      condition: 'Good',
      hot: false,
      notes: item.notes || '',
    });
  } else {
    // 'service' — narrative / intel unlock recorded via receipt & recentTransactions
    detailNote = item.notes ? ` (${item.notes})` : '';
  }

  if (!repeatable) {
    item.purchased = true;
  }

  const priceStr = formatMoney(price, camp.hudConfig.currency1Symbol);
  const receiptText = `Bought ${item.name} from ${vendorName} (-${priceStr})${detailNote}`;
  camp.chat.push({
    id: uid('sys'),
    role: 'system',
    text: receiptText,
    time: formatClock(camp.clock),
  });

  return { ok: true, receiptText };
}

export function normalizeCombatEnemy(
  raw: Partial<CombatEnemy> | null | undefined,
  prevEnemies: CombatEnemy[] = []
): CombatEnemy | null {
  if (!raw || typeof raw !== 'object') return null;
  const name = String(raw.name || '').trim().slice(0, 64);
  if (!name) return null;
  const prev = prevEnemies.find((e) => e.name.toLowerCase() === name.toLowerCase());
  const status = String(raw.status || prev?.status || 'Fresh').trim().slice(0, 32);
  const isDown = /^(down|dead|defeated|incapacitated|slain|surrendered|fled|escaped)$/i.test(status);

  const parsedMax = toFiniteInt(raw.maxHp);
  const parsedHp = toFiniteInt(raw.hp);
  let maxHp = parsedMax !== null ? clamp(parsedMax, 1, 20) : prev?.maxHp ?? 2;
  let hp = isDown
    ? 0
    : parsedHp !== null
      ? clamp(parsedHp, 0, Math.max(maxHp, parsedHp))
      : prev?.hp !== undefined
        ? clamp(prev.hp, 0, maxHp)
        : maxHp;
  if (hp > maxHp) maxHp = clamp(hp, 1, 20);
  const finalStatus = hp <= 0 && !isDown ? 'Down' : status;
  const distance = String(raw.distance || prev?.distance || 'Close').trim().slice(0, 32);
  const intent = String(raw.intent ?? prev?.intent ?? '').trim().slice(0, 120);

  return {
    name,
    hp,
    maxHp,
    status: finalStatus,
    distance,
    intent,
  };
}

export function normalizeCombatState(
  raw: Partial<CombatState> | null | undefined,
  prev?: CombatState | null
): CombatState {
  if (!raw || typeof raw !== 'object') {
    return {
      active: false,
      range: '',
      cover: '',
      playerCover: 'Exposed',
      environment: '',
      enemies: [],
    };
  }
  const active = Boolean(raw.active);
  const prevEnemies = Array.isArray(prev?.enemies) ? prev.enemies : [];
  const rawCover = String(
    raw.playerCover || raw.cover || (active ? prev?.playerCover || prev?.cover || 'Exposed' : '')
  )
    .trim()
    .slice(0, 48);
  const playerCover = active ? rawCover || 'Exposed' : rawCover || 'Exposed';
  const enemies: CombatEnemy[] = Array.isArray(raw.enemies)
    ? raw.enemies
        .map((e) => normalizeCombatEnemy(e, prevEnemies))
        .filter((e): e is CombatEnemy => Boolean(e))
    : active
      ? prevEnemies
      : [];

  return {
    active,
    range: String(raw.range || (active ? prev?.range || 'Close' : '')).trim().slice(0, 48),
    cover: playerCover,
    playerCover,
    environment: String(raw.environment || (active ? prev?.environment || '' : '')).trim().slice(0, 100),
    enemies,
  };
}

export function parseGameplayOutput(raw: string): ParsedTurnOutput {
  const { text: clean } = stripThinkBlocks(raw);
  let text = String(clean || '').trim();
  if (!text) throw new Error('Model returned an empty response.');

  // Layer 2 Feasibility Gate: <<<BLOCK>>>{"reason":"...","suggested_action":"..."}<<<END_BLOCK>>>
  const blockMatch = text.match(/<<<BLOCK>>>([\s\S]*?)(?:<<<END_BLOCK>>>|$)/i);
  if (blockMatch) {
    let reason = 'That action is not possible in the current situation.';
    let suggestedAction: string | undefined;
    try {
      const parsedBlock = safeParseJson<Partial<RealityBlock>>(blockMatch[1]);
      if (parsedBlock && typeof parsedBlock.reason === 'string' && parsedBlock.reason.trim()) {
        reason = parsedBlock.reason.trim().slice(0, 260);
      }
      if (
        parsedBlock &&
        typeof parsedBlock.suggested_action === 'string' &&
        parsedBlock.suggested_action.trim()
      ) {
        suggestedAction = parsedBlock.suggested_action.trim().slice(0, 180);
      }
    } catch {
      const rawFallback = blockMatch[1].replace(/[{}"]/g, ' ').replace(/\s+/g, ' ').trim();
      if (rawFallback) reason = rawFallback.slice(0, 260);
    }
    return {
      narrative: '',
      pending_roll: null,
      choices: [],
      state_deltas: null,
      shop_offer: null,
      block: {
        reason,
        ...(suggestedAction ? { suggested_action: suggestedAction } : {}),
      },
    };
  }

  // Decision-First prefix: <<<ROLL>>>{...}<<<PROSE>>> or <<<NARRATE>>>
  let frontRoll: PendingRoll | null = null;
  const rollMatch = text.match(/^<<<ROLL>>>([\s\S]*?)<<<PROSE>>>/i);
  if (rollMatch) {
    try {
      const parsedRoll = safeParseJson<PendingRoll>(rollMatch[1]);
      if (parsedRoll && typeof parsedRoll === 'object' && parsedRoll.skill) {
        frontRoll = parsedRoll;
      }
    } catch {
      // ignore malformed front roll JSON and fall back cleanly
    }
    text = text.slice(rollMatch[0].length).trimStart();
  } else {
    text = text.replace(/^<<<(?:NARRATE|PROSE)>>>\s*/i, '');
  }

  if (!frontRoll && (text.startsWith('{') || text.startsWith('```json'))) {
    try {
      const obj = safeParseJson<Partial<ParsedTurnOutput> & { deltas?: StateDeltas }>(text);
      if (typeof obj.narrative === 'string') {
        const pendingRoll = obj.pending_roll || null;
        const shopOffer = normalizeShopOffer(obj.shop_offer);
        const rawDeltas = obj.state_deltas || obj.deltas || null;
        const guardedDeltas = stripShopAutoBuyDeltas(
          pendingRoll ? sanitizePreRollStateDeltas(rawDeltas) : rawDeltas,
          shopOffer
        );
        return {
          narrative: sanitizeNarrativeProse(obj.narrative) || '(Scene continued.)',
          pending_roll: pendingRoll,
          choices: pendingRoll
            ? []
            : Array.isArray(obj.choices)
              ? obj.choices.filter(Boolean).slice(0, 3)
              : [],
          state_deltas: guardedDeltas,
          shop_offer: shopOffer,
        };
      }
    } catch {
      // fall through
    }
  }

  const tagMatch = text.match(/<<<STATE>>>([\s\S]*?)(?:<<<END>>>|$)/i);
  if (tagMatch && tagMatch.index !== undefined) {
    const prose = sanitizeNarrativeProse(text.slice(0, tagMatch.index));
    let parsedState: Partial<ParsedTurnOutput> & { deltas?: StateDeltas } = {};
    try {
      parsedState = safeParseJson(tagMatch[1]);
    } catch {
      // keep prose even if state block was truncated
    }
    const pendingRoll = frontRoll || parsedState.pending_roll || null;
    const shopOffer = normalizeShopOffer(parsedState.shop_offer);
    const rawDeltas = parsedState.state_deltas || parsedState.deltas || null;
    const guardedDeltas = stripShopAutoBuyDeltas(
      pendingRoll ? sanitizePreRollStateDeltas(rawDeltas) : rawDeltas,
      shopOffer
    );
    return {
      narrative: prose || sanitizeNarrativeProse(parsedState.narrative || '') || '(Scene continued.)',
      pending_roll: pendingRoll,
      choices: pendingRoll
        ? []
        : Array.isArray(parsedState.choices)
          ? parsedState.choices.filter(Boolean).slice(0, 3)
          : [],
      state_deltas: guardedDeltas,
      shop_offer: shopOffer,
    };
  }

  return {
    narrative: sanitizeNarrativeProse(text) || '(Scene continued.)',
    pending_roll: frontRoll,
    choices: [],
    state_deltas: null,
    shop_offer: null,
  };
}

export const RISKY_VERB_RE =
  /\b(shoot|shot|fire|firing|snipe|stab|slash|swing|strike|punch|kick|tackle|grapple|choke|attack|ambush|throw|heave|hurl|block|parry|dodge|dive|sneak|pickpocket|lockpick|pick the lock|hack|bypass|crack|leap|steal|wrestle|disarm|bend|reshape|conjure|bluff|lie|deceive|forge|intimidate|bribe)\b/i;

export const SAFE_NEGATION_RE =
  /\b(don't|do not|never|stop|holster|lower|drop|put away|sheathe|lower my)\b/i;

export function detectRiskyPlayerAction(text: string, isRoll: boolean): boolean {
  if (isRoll) return false;
  const trimmed = String(text || '').trim();
  if (!trimmed || trimmed.toLowerCase().startsWith('/fix_state')) return false;
  return RISKY_VERB_RE.test(trimmed) && !SAFE_NEGATION_RE.test(trimmed);
}

export function buildTurnRollReminder(opts: {
  isRoll: boolean;
  isFixState: boolean;
  isCanonCheck?: boolean;
  combatActive: boolean;
  looksRisky: boolean;
  narrationPov?: NarrationPov;
}): string {
  const povNote =
    opts.narrationPov === 'second'
      ? 'SECOND PERSON ("you"/"your")'
      : 'STRICT 3RD PERSON using the character name and he/she/they (never "you" outside NPC dialogue)';
  if (opts.isRoll) {
    return `[D100 ROLL ALREADY RESOLVED ABOVE. Start with <<<THINK>>> (4 brief lines) <<<END_THINK>>> then <<<PROSE>>>, narrate the immediate hit/miss outcome and consequences in ${povNote}, apply ammo/uses/harm/enemy updates in state_deltas, set pending_roll to null, and provide 3 choices. End with <<<STATE>>>...<<<END>>>.]`;
  }
  if (opts.isCanonCheck) {
    return `[/canon_check CONTINUITY AUDIT: Start Line 1 with <<<NARRATE>>>. Do NOT trigger a roll (set pending_roll: null). Output 2-3 crisp bullet points identifying any contradictions against canonLocks, stageTruth, clock/daylight, active clocks, or dropped NPCs (or confirming canon is clean), followed by 1 short paragraph in ${povNote} smoothly stitching the scene back onto canonical rails without erasing earned victories or gear. Emit clean corrective state_deltas (set_time, director_update, npcs_upsert, clocks_upsert, or item/injury cleanup) and 3 next-step choices. End with <<<STATE>>>...<<<END>>>.]`;
  }
  if (opts.isFixState) {
    return `[/fix_state CORRECTION: Start Line 1 with <<<NARRATE>>>, briefly acknowledge the correction in 1 sentence, apply the exact corrective changes in state_deltas (currency, items, abilities, location, injuries, NPCs, combat), set pending_roll to null, and provide 3 normal next-step choices. End with <<<STATE>>>...<<<END>>>.]`;
  }
  if (opts.combatActive || opts.looksRisky) {
    return `[MANDATORY ROLL LOCK: The player's action involves combat, violence, stealth, magic/abilities under pressure, or high risk. Start with <<<THINK>>> (4 brief lines) <<<END_THINK>>> then immediately <<<ROLL>>>{...}<<<PROSE>>>. Write ONLY a 2-sentence tense freeze right BEFORE the shot/strike/attempt lands. Do NOT narrate hit/miss, do NOT deduct ammo or uses, and set choices to [].]`;
  }
  return `[SCRATCHPAD + DECIDE FIRST: Begin with <<<THINK>>> (Step 0 Feasibility + 4 brief lines: Echo, Subtext, World, Edge) <<<END_THINK>>> then immediately <<<BLOCK>>>{"reason":"...","suggested_action":"..."}<<<END_BLOCK>>> if impossible right now, OR <<<ROLL>>>{...}<<<PROSE>>> if the player's action involves real risk of failure (freezing in 2 sentences right BEFORE impact with choices: []), OR <<<PROSE>>> if safe/conversational—narrate ONLY the world/NPC reaction in ${povNote} without puppeteering the player, close on a concrete tension detail, and end with <<<STATE>>>...<<<END>>>.]`;
}

export const COMBAT_SKILL_RE =
  /\b(blades?|cqc|firearms?|flintlock|ranged|brawl|fight|fighting|attack|combat|melee)\b/i;

export function isCombatSkillName(skillName: string | null | undefined): boolean {
  return COMBAT_SKILL_RE.test(String(skillName || ''));
}

export function autoEngageCombat(camp: Campaign): void {
  if (camp.status !== 'ALIVE') return;
  if (!camp.combat || typeof camp.combat !== 'object') {
    camp.combat = {
      active: true,
      range: 'Close',
      cover: 'Exposed',
      playerCover: 'Exposed',
      environment: '',
      enemies: [],
    };
    return;
  }
  camp.combat.active = true;
  const cov = (camp.combat.playerCover || camp.combat.cover || '').trim() || 'Exposed';
  camp.combat.playerCover = cov;
  camp.combat.cover = cov;
  if (!camp.combat.range || !camp.combat.range.trim()) {
    camp.combat.range = 'Close';
  }
}

export const UNSAFE_SLEEP_RE =
  /\b(go to sleep|sleep until|sleep for|go back to sleep|take a nap|rest until|camp for the night)\b/i;

export const IMPOSSIBLE_IN_COMBAT_RE =
  /\b(go to sleep|sleep until|sleep for|go back to sleep|take a nap|rest until|camp for the night|head home|run home|go home and sleep|go back home|fast travel|visit the shop)\b/i;

export const PROSE_REFUSES_SLEEP_RE =
  /\b(cannot sleep|can't sleep|to sleep here|invite the gallows|too dangerous to rest|patrol is right outside|no safe place to sleep|impossible to sleep|cannot rest here|can't rest here)\b/i;

export const DESPERATE_ESCAPE_PROMPT =
  'I attempt to disengage from combat and break away toward the nearest exit.';

export const FIND_SHELTER_PROMPT =
  'I attempt to slip away from danger and find a secure shelter or safe route out.';

const TRAVEL_INTENT_RE =
  /\b(head to|go to|walk to|travel to|find|journey to|ride to|return to)\b/i;

const FIRE_WEAPON_RE =
  /\b(fire|firing|shoot|shooting|blast|snipe|discharge|pull the trigger)\b/i;

const RELOAD_OR_NEGATE_RE =
  /\b(reload|reloading|load|loading|switch|swap|holster|stow|drop|don't|do not|never)\b/i;

const NPC_TITLE_STOP_WORDS = new Set([
  'doctor',
  'captain',
  'detective',
  'brother',
  'sister',
  'father',
  'mother',
  'master',
  'guard',
  'scout',
  'smith',
  'merchant',
  'innkeeper',
  'sergeant',
  'lieutenant',
  'inspector',
  'constable',
  'warden',
  'lady',
  'lord',
]);

const WEAPON_GENERIC_STOP_WORDS = new Set([
  'good',
  'rusty',
  'iron',
  'steel',
  'small',
  'large',
  'heavy',
  'light',
  'worn',
  'spare',
  'minor',
  'brass',
  'silver',
  'black',
  'notched',
  'studded',
  'standard',
  'simple',
  'basic',
  'short',
  'long',
  'loaded',
  'empty',
]);

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function getDistinctiveTokens(label: string, stopWords: Set<string>): string[] {
  return String(label || '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((tok) => tok.length >= 4 && !stopWords.has(tok));
}

function doesTextAddressNpc(trimmed: string, candidateNames: string[]): boolean {
  for (const cand of candidateNames) {
    const escaped = escapeRegExp(cand);
    const reForward = new RegExp(
      `\\b(buy|pay|slide|hand|give|ask|talk to|speak to|shoot|stab|attack)\\b[^.!?\\n]*\\b${escaped}\\b`,
      'i'
    );
    const reReverse = new RegExp(
      `\\b${escaped}\\b[^.!?\\n]*\\b(buy|sell|heal|fix|forge|counter)\\b`,
      'i'
    );
    if (reForward.test(trimmed) || reReverse.test(trimmed)) {
      return true;
    }
  }
  return false;
}

export function getActiveCombatEnemyNames(camp: Campaign): string {
  const enemies = Array.isArray(camp.combat?.enemies) ? camp.combat.enemies : [];
  const activeNames = enemies
    .filter((e) => {
      if (!e?.name) return false;
      const isDown =
        (typeof e.hp === 'number' && e.hp <= 0) ||
        /^(down|dead|defeated|slain|surrendered|fled|escaped)$/i.test(String(e.status || '').trim());
      return !isDown;
    })
    .map((e) => e.name.trim())
    .filter(Boolean);
  if (activeNames.length === 0) return 'hostile foes';
  if (activeNames.length === 1) return activeNames[0];
  if (activeNames.length === 2) return `${activeNames[0]} and ${activeNames[1]}`;
  return `${activeNames.slice(0, 2).join(', ')} (+${activeNames.length - 2} more)`;
}

export function checkPreFlightRealityGate(
  camp: Campaign,
  rawInput: string,
  opts?: { isRoll?: boolean; forceEscape?: boolean }
): RealityCheckBannerState | null {
  if (opts?.isRoll || opts?.forceEscape) return null;
  const trimmed = String(rawInput || '').trim();
  if (!trimmed) return null;
  // Ignore slash commands and internal resolved-roll payloads
  if (trimmed.startsWith('/')) return null;
  if (/^\[(D100|DICE|ORACLE)\s+ROLL\s+RESOLVED\]/i.test(trimmed)) return null;

  const curLoc = (camp.locations || []).find((l) => l.id === camp.character?.locationId) || null;
  const locName = curLoc?.name || camp.worldName || 'this location';
  const locThreat = curLoc?.threat ?? 0;
  const threatLocal = clamp(toFiniteInt(camp.character?.localThreat) ?? 0, 0, 5);
  const inCombat = camp.combat?.active === true;

  // Guard A: Unsafe Rest / Sleep (works both in combat AND out of combat under high threat/alert)
  if (UNSAFE_SLEEP_RE.test(trimmed) && (inCombat || (locThreat > 0 && threatLocal >= 2))) {
    return {
      kind: 'unsafe_rest',
      message: `You can't safely sleep at ${locName} while Watch/Alert is ${threatLocal}/5${
        inCombat ? ' and combat is active' : ''
      }.`,
      originalInput: trimmed,
      primaryButtonLabel: 'Attempt to Escape / Find Shelter',
    };
  }

  // Existing Combat Guard: shopping, fast-traveling, or heading home mid-combat
  if (inCombat && IMPOSSIBLE_IN_COMBAT_RE.test(trimmed)) {
    const activeEnemyNames = getActiveCombatEnemyNames(camp);
    return {
      kind: 'combat',
      message: `⚔ Active Combat: You can't rest, shop, or head home while engaged with ${activeEnemyNames}. You must disengage/escape or end the fight first.`,
      originalInput: trimmed,
      primaryButtonLabel: 'Attempt Desperate Escape',
    };
  }

  // Guard B: Absent NPC Interaction Guard (living NPC located at another node, no travel verb)
  if (!TRAVEL_INTENT_RE.test(trimmed) && Array.isArray(camp.npcs) && camp.npcs.length > 0) {
    const knownElsewhereLower = new Set<string>();
    for (const npc of camp.npcs) {
      if (isNpcAlive(npc) && npc.locationId && npc.locationId !== camp.character?.locationId) {
        knownElsewhereLower.add(npc.name.trim().toLowerCase());
      }
    }
    const presentTokens = new Set<string>();
    for (const pName of camp.sceneState?.presentNpcs || []) {
      const pLower = pName.trim().toLowerCase();
      if (knownElsewhereLower.has(pLower)) continue;
      presentTokens.add(pLower);
      for (const tok of getDistinctiveTokens(pName, NPC_TITLE_STOP_WORDS)) {
        presentTokens.add(tok);
      }
    }
    for (const npc of camp.npcs) {
      if (isNpcAlive(npc) && npc.locationId && npc.locationId === camp.character?.locationId) {
        presentTokens.add(npc.name.trim().toLowerCase());
        for (const tok of getDistinctiveTokens(npc.name, NPC_TITLE_STOP_WORDS)) {
          presentTokens.add(tok);
        }
      }
    }

    for (const npc of camp.npcs) {
      if (!isNpcAlive(npc)) continue;
      if (!npc.locationId || npc.locationId === camp.character?.locationId) continue;
      const fullLower = npc.name.trim().toLowerCase();
      if (!fullLower) continue;
      const candidateNames = [npc.name.trim()];
      for (const tok of getDistinctiveTokens(npc.name, NPC_TITLE_STOP_WORDS)) {
        if (!presentTokens.has(tok)) {
          candidateNames.push(tok);
        }
      }
      if (doesTextAddressNpc(trimmed, candidateNames)) {
        const npcLoc = (camp.locations || []).find((l) => l.id === npc.locationId) || null;
        const npcLocName = npcLoc?.name || npc.location || npc.locationId;
        const canTravel =
          !inCombat &&
          Boolean(curLoc && npcLoc && (curLoc.connections || []).includes(npcLoc.id));
        return {
          kind: 'absent_npc',
          message: `${npc.name} isn't here — they were last known at ${npcLocName}, while you're at ${locName}.`,
          originalInput: trimmed,
          ...(canTravel && npcLoc
            ? {
                primaryButtonLabel: `Travel to ${npcLoc.name}`,
                travelTargetId: npcLoc.id,
                travelTargetName: npcLoc.name,
              }
            : {}),
        };
      }
    }
  }

  // Guard C: Empty Ammo Guard (firing/shooting a weapon in inventory with ammo === 0)
  if (
    FIRE_WEAPON_RE.test(trimmed) &&
    !RELOAD_OR_NEGATE_RE.test(trimmed) &&
    Array.isArray(camp.inventory) &&
    camp.inventory.length > 0
  ) {
    const ammoItems = camp.inventory.filter(
      (it) => typeof it.ammo === 'number' && typeof it.maxAmmo === 'number' && it.maxAmmo > 0
    );
    const loadedItems = ammoItems.filter((it) => (it.ammo ?? 0) > 0);
    const emptyItems = ammoItems.filter((it) => it.ammo === 0);

    if (emptyItems.length > 0) {
      const lowerInput = trimmed.toLowerCase();
      const matchesWeapon = (wName: string): number => {
        const full = wName.trim().toLowerCase();
        if (full && new RegExp(`\\b${escapeRegExp(full)}\\b`, 'i').test(lowerInput)) {
          return 2;
        }
        const tokens = getDistinctiveTokens(wName, WEAPON_GENERIC_STOP_WORDS);
        for (const tok of tokens) {
          if (new RegExp(`\\b${escapeRegExp(tok)}\\b`, 'i').test(lowerInput)) {
            return 1;
          }
        }
        return 0;
      };

      const bestLoadedScore = loadedItems.reduce(
        (best, it) => Math.max(best, matchesWeapon(it.name)),
        0
      );
      let matchedEmpty: (typeof emptyItems)[number] | null = null;
      let bestEmptyScore = 0;
      for (const it of emptyItems) {
        const sc = matchesWeapon(it.name);
        if (sc > bestEmptyScore) {
          bestEmptyScore = sc;
          matchedEmpty = it;
        }
      }
      if (matchedEmpty && bestEmptyScore > 0 && bestEmptyScore >= bestLoadedScore) {
        return {
          kind: 'empty_ammo',
          message: `${matchedEmpty.name} is empty (0/${matchedEmpty.maxAmmo}). Reload or switch weapons.`,
          originalInput: trimmed,
          suggestedAction: `I reload my ${matchedEmpty.name}.`,
          primaryButtonLabel: `Reload ${matchedEmpty.name}`,
        };
      }
    }
  }

  return null;
}

export function buildRealityAnchorBlock(camp: Campaign): string {
  ensureCampaignFields(camp);
  const day = camp.clock?.day || 1;
  const timeStr = formatClockTimeOnly(camp.clock?.minutes ?? 540);
  const daylightBand = getDaylightMeta(camp.clock?.minutes ?? 540).label;
  const locById = new Map(camp.locations.map((l) => [l.id, l]));
  const currentNode = locById.get(camp.character.locationId) || null;
  const locName = currentNode?.name || camp.worldName || 'Unknown';
  const locThreat = currentNode?.threat ?? 0;
  const watchLocal = camp.character.localThreat ?? 0;
  const combatStr = camp.combat?.active ? 'ACTIVE' : 'NO';

  const deadSet = new Set(
    camp.npcs.filter((n) => !isNpcAlive(n)).map((n) => n.name.toLowerCase())
  );
  const presentSet = new Set<string>();
  const presentList: string[] = [];
  const addPresent = (name: string) => {
    const clean = String(name || '').trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    if (deadSet.has(key) || presentSet.has(key)) return;
    presentSet.add(key);
    presentList.push(clean);
  };
  for (const name of camp.sceneState?.presentNpcs || []) {
    addPresent(name);
  }
  for (const npc of camp.npcs) {
    if (!isNpcAlive(npc)) continue;
    if (npc.locationId && npc.locationId === camp.character.locationId) {
      addPresent(npc.name);
    }
  }

  const absentList: string[] = [];
  for (const npc of camp.npcs) {
    if (!isNpcAlive(npc)) continue;
    if (presentSet.has(npc.name.toLowerCase())) continue;
    if (npc.locationId && npc.locationId !== camp.character.locationId) {
      const nLoc = locById.get(npc.locationId)?.name || npc.location || npc.locationId;
      absentList.push(`${npc.name} (${nLoc})`);
    }
  }

  const ownedItemNames =
    camp.inventory
      .map((it) =>
        Number.isFinite(it.ammo) && Number.isFinite(it.maxAmmo)
          ? `${it.name} (${it.ammo}/${it.maxAmmo})`
          : it.name
      )
      .join(', ') || 'None';

  const anchorLine = `[REALITY ANCHOR | D${day} ${timeStr} (${daylightBand}) | Loc: ${locName} (Threat ${locThreat}/5, Watch ${watchLocal}/5) | Combat: ${combatStr} | Present NPCs: ${presentList.join(', ') || 'None'} | Absent NPCs: ${absentList.join(', ') || 'None'} | Owned Weapons/Gear: ${ownedItemNames}]`;
  const enforcementLine =
    '**If the player tries to use a weapon/item NOT in Owned Weapons/Gear or an out-of-era device (e.g. modern guns in 1777), you MUST emit <<<BLOCK>>>{"reason":"...","suggested_action":"..."}<<<END_BLOCK>>> and refuse to narrate it.**';
  return `${anchorLine}\n${enforcementLine}`;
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
  const rawCount = m[1] === '' ? 1 : parseInt(m[1], 10);
  const rawSides = parseInt(m[2], 10);
  if (!Number.isFinite(rawCount) || rawCount <= 0 || !Number.isFinite(rawSides) || rawSides < 2) {
    return null;
  }
  const count = clamp(rawCount, 1, 20);
  const sides = clamp(rawSides, 2, 1000);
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

export function resolveD100Roll(
  skill: string,
  targetPct: number,
  rollVal: number,
  opts?: { combatActive?: boolean }
): DisplayRoll {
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
    return {
      skill,
      roll,
      target,
      outcome: opts?.combatActive ? 'COSTLY HIT (TRADE BLOWS)' : 'SUCCESS WITH A COST',
      tone: 'warn',
    };
  }
  return { skill, roll, target, outcome: 'HARD FAILURE', tone: 'danger' };
}

export function buildResolvedRollPrompt(
  verdict: DisplayRoll,
  stakes: string,
  opts?: { combatActive?: boolean }
): string {
  const combatNote = opts?.combatActive
    ? " If CRITICAL SUCCESS, deliver max impact (2-3 HP / instant takedown, break morale, zero return fire). If CLEAN SUCCESS, land the move cleanly (1-2 HP, secure cover, or disarm/flank) without taking Harm. If COSTLY HIT (TRADE BLOWS), the player lands their hit or reaches their goal, BUT the enemy immediately retaliates—dealing 1 Harm, stripping cover to Exposed, forcing a reload, or wounding/pinning them. Do NOT protect the player from consequences. If HARD FAILURE, the action fails AND the enemy executes their telegraphed intent cleanly (inflicting real Harm—1 Harm in cover, up to 2 Harm if Exposed to heavy fire—or flanking/cornering the player). If CRITICAL FUMBLE, trigger a weapon jam, exposed position, or brutal enemy counterattack."
    : " If Result is SUCCESS WITH A COST, the player's action SUCCEEDS and achieves their main goal, but introduces a sharp complication, cost, or twist—do NOT make them whiff. If Result is COSTLY HIT (TRADE BLOWS), the player lands their hit or reaches their goal, BUT the enemy immediately retaliates—dealing 1 Harm, stripping cover to Exposed, forcing a reload, or wounding/pinning them. Do NOT protect the player from consequences.";
  return `[D100 ROLL RESOLVED] Skill: ${verdict.skill} | Target: ${verdict.target}% | Rolled: ${verdict.roll} | Result: ${verdict.outcome}. Stakes: ${stakes}. Narrate the immediate outcome and consequences.${combatNote}`;
}

const SKILL_STOP_WORDS = new Set([
  'and',
  'the',
  'for',
  'with',
  'check',
  'roll',
  'test',
  'skill',
  'save',
  'attempt',
  'general',
  'action',
]);

const SKILL_SYNONYM_GROUPS: string[][] = [
  ['melee', 'brawn', 'brawl', 'blade', 'sword', 'axe', 'strike', 'fight', 'grapple', 'combat', 'strength', 'muscle', 'close'],
  ['ranged', 'reflex', 'firearm', 'firearms', 'gun', 'guns', 'shoot', 'shooting', 'aim', 'bow', 'pistol', 'rifle', 'marksmanship', 'dodge', 'agility'],
  ['stealth', 'trap', 'traps', 'sneak', 'hide', 'lock', 'locks', 'lockpick', 'lockpicking', 'thievery', 'sleight', 'shadow', 'infiltrat', 'silent'],
  ['arcana', 'magic', 'spell', 'spells', 'ritual', 'occult', 'lore', 'tech', 'cyber', 'hack', 'hacking', 'netrun', 'craft', 'tinker', 'gadget', 'mechan', 'hardware', 'repair', 'science', 'medicine', 'med'],
  ['survival', 'perception', 'scout', 'track', 'tracking', 'spot', 'search', 'recon', 'optics', 'wilderness', 'sense', 'notice', 'alert', 'investigat'],
  ['persuasion', 'guile', 'social', 'charm', 'bluff', 'decept', 'intimidat', 'barter', 'streetwise', 'fixer', 'speech', 'diplom', 'negotiate', 'deceive', 'lie'],
];

function tokenizeSkillName(name: string): string[] {
  return String(name || '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 3 && !SKILL_STOP_WORDS.has(t));
}

function scoreSkillTokenOverlap(reqTokens: string[], sheetTokens: string[]): number {
  if (!reqTokens.length || !sheetTokens.length) return 0;
  let score = 0;
  for (const rt of reqTokens) {
    let bestTokenScore = 0;
    for (const st of sheetTokens) {
      if (rt === st) {
        bestTokenScore = Math.max(bestTokenScore, 10);
      } else if (
        rt.length >= 4 &&
        st.length >= 4 &&
        (st.startsWith(rt.slice(0, 4)) ||
          rt.startsWith(st.slice(0, 4)) ||
          rt.includes(st) ||
          st.includes(rt))
      ) {
        bestTokenScore = Math.max(bestTokenScore, 6);
      } else {
        for (const group of SKILL_SYNONYM_GROUPS) {
          const rtIn = group.some((g) =>
            rt === g || (rt.length >= 4 && g.length >= 4 && (rt.startsWith(g) || g.startsWith(rt)))
          );
          const stIn = group.some((g) =>
            st === g || (st.length >= 4 && g.length >= 4 && (st.startsWith(g) || g.startsWith(st)))
          );
          if (rtIn && stIn) {
            bestTokenScore = Math.max(bestTokenScore, 4);
            break;
          }
        }
      }
    }
    score += bestTokenScore;
  }
  return score;
}

export function resolvePendingRollFromSheet(
  pendingRoll: PendingRoll,
  character: CharacterSheet
): PendingRoll {
  const rawSkill = String(pendingRoll.skill || 'General Check').trim();
  const norm = rawSkill.toLowerCase();

  // Find authoritative skill value on the character sheet (exact -> substring -> scored token overlap)
  const skills = character.skills || [];
  let matched = skills.find((s) => s.name.toLowerCase() === norm);
  if (!matched) {
    matched = skills.find((s) => {
      const sn = s.name.toLowerCase();
      return sn.includes(norm) || norm.includes(sn);
    });
  }
  if (!matched) {
    const reqTokens = tokenizeSkillName(norm);
    let bestScore = 0;
    for (const sk of skills) {
      const sheetTokens = tokenizeSkillName(sk.name);
      const sc = scoreSkillTokenOverlap(reqTokens, sheetTokens);
      if (sc > bestScore) {
        bestScore = sc;
        matched = sk;
      }
    }
  }

  const basePct = clamp(matched ? Math.round(matched.value) : 45, 5, 95);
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

  // Ensure every active injury applies its penalty without double-counting AI-supplied injury mods
  const aiModsSnapshot = [...cleanMods];
  const activeInjuries = (character.injuries || []).filter((inj) => (toFiniteInt(inj.penaltyPct) ?? 0) < 0);
  for (const inj of activeInjuries) {
    const pen = clamp(toFiniteInt(inj.penaltyPct) ?? -15, -50, -5);
    const injLower = inj.name.toLowerCase();
    const alreadyPresent = aiModsSnapshot.some((m) => {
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
      cleanMods.push({ label: inj.name, value: pen });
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

export function normalizeCampaignScope(raw: unknown, fallback: CampaignScope = 'sandbox'): CampaignScope {
  const s = String(raw || '').trim().toLowerCase();
  if (s === 'oneshot' || s === 'one-shot' || s === 'one_shot') return 'oneshot';
  if (s === 'mission') return 'mission';
  if (s === 'linear' || s === 'story' || s === 'story_arc') return 'linear';
  if (s === 'sandbox' || s === 'open' || s === 'open_world') return 'sandbox';
  return fallback;
}

export function detectDefaultScopeFromWorldMd(worldMd: string): CampaignScope {
  const text = String(worldMd || '');
  const m = text.match(/Story\s*Mode\s*:\s*([A-Za-z0-9 _-]+)/i);
  if (m) {
    const val = m[1].trim().toLowerCase();
    if (val.includes('linear') || val.includes('story')) return 'linear';
    if (val.includes('one-shot') || val.includes('oneshot') || val.includes('quick')) return 'oneshot';
    if (val.includes('mission')) return 'mission';
    if (val.includes('sandbox') || val.includes('open')) return 'sandbox';
  }
  return 'sandbox';
}

export function defaultStoryArc(mode: CampaignScope = 'sandbox'): StoryArcState {
  const cleanMode = normalizeCampaignScope(mode, 'sandbox');
  const stages = CAMPAIGN_SCOPES[cleanMode].stages;
  return {
    mode: cleanMode,
    currentChapter: 1,
    totalChapters: stages > 0 ? stages : 6,
    chapterTitle: '',
    chapterGoal: '',
    completed: false,
  };
}

export function normalizeAbilityEntry(raw: unknown): AbilityEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const name = String(obj.name || '').trim().slice(0, 72);
  if (!name) return null;
  const parsedMax = obj.maxUses === null || obj.maxUses === undefined || obj.maxUses === ''
    ? null
    : toFiniteInt(obj.maxUses);
  const parsedUses = obj.uses === null || obj.uses === undefined || obj.uses === ''
    ? null
    : toFiniteInt(obj.uses);
  let maxUses: number | null = parsedMax !== null ? clamp(parsedMax, 1, 99) : null;
  let uses: number | null = parsedUses !== null ? clamp(parsedUses, 0, maxUses ?? 99) : null;
  if (uses !== null && maxUses === null) {
    maxUses = Math.max(1, uses);
  }
  if (maxUses !== null && uses === null) {
    uses = maxUses;
  }
  return {
    id: String(obj.id || uid('ab')),
    name,
    category: String(obj.category || 'Ability').trim().slice(0, 32) || 'Ability',
    cost: String(obj.cost || '').trim().slice(0, 36),
    effect: String(obj.effect || '').trim().slice(0, 220),
    uses,
    maxUses,
    notes: String(obj.notes || '').trim().slice(0, 180),
  };
}

export function normalizeStoryArc(raw: unknown, prev?: StoryArcState | null): StoryArcState {
  const prevMode = normalizeCampaignScope(prev?.mode, 'sandbox');
  const base: StoryArcState = prev
    ? {
        ...defaultStoryArc(prevMode),
        ...prev,
        mode: prevMode,
        completed: Boolean(prev.completed),
      }
    : defaultStoryArc('sandbox');
  if (!raw || typeof raw !== 'object') {
    return base;
  }
  const obj = raw as Record<string, unknown>;
  const mode = obj.mode !== undefined ? normalizeCampaignScope(obj.mode, base.mode) : base.mode;
  const defaultStages = CAMPAIGN_SCOPES[mode].stages || 6;
  const parsedTotal = toFiniteInt(obj.totalChapters);
  const totalChapters = clamp(
    parsedTotal !== null ? parsedTotal : mode !== base.mode ? defaultStages : base.totalChapters || defaultStages,
    1,
    50
  );
  const currentChapter = clamp(
    toFiniteInt(obj.currentChapter) ?? base.currentChapter ?? 1,
    1,
    totalChapters
  );
  const chapterTitle =
    typeof obj.chapterTitle === 'string'
      ? obj.chapterTitle.trim().slice(0, 80)
      : base.chapterTitle || '';
  const chapterGoal =
    typeof obj.chapterGoal === 'string'
      ? obj.chapterGoal.trim().slice(0, 180)
      : base.chapterGoal || '';
  const completed =
    typeof obj.completed === 'boolean' ? obj.completed : Boolean(base.completed);
  return {
    mode,
    currentChapter,
    totalChapters,
    chapterTitle,
    chapterGoal,
    completed,
  };
}

export function defaultDirectorBoard(): DirectorBoard {
  return {
    canonLocks: [],
    stageTruth: '',
    offscreenThreads: [],
  };
}

export function normalizeDirectorBoard(
  raw: unknown,
  prev?: DirectorBoard | null
): DirectorBoard {
  const base = prev
    ? {
        canonLocks: Array.isArray(prev.canonLocks) ? [...prev.canonLocks] : [],
        stageTruth: typeof prev.stageTruth === 'string' ? prev.stageTruth : '',
        offscreenThreads: Array.isArray(prev.offscreenThreads) ? [...prev.offscreenThreads] : [],
      }
    : defaultDirectorBoard();

  const cleanList = (arr: unknown, limit: number, maxLen: number): string[] => {
    if (!Array.isArray(arr)) return [];
    const seen = new Set<string>();
    const out: string[] = [];
    for (const item of arr) {
      const s = String(item || '').replace(/\s+/g, ' ').trim().slice(0, maxLen);
      if (!s) continue;
      const key = s.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(s);
      if (out.length >= limit) break;
    }
    return out;
  };

  if (!raw || typeof raw !== 'object') {
    return {
      canonLocks: cleanList(base.canonLocks, 6, 180),
      stageTruth: String(base.stageTruth || '').trim().slice(0, 320),
      offscreenThreads: cleanList(base.offscreenThreads, 4, 160),
    };
  }
  const obj = raw as Record<string, unknown>;
  const canonLocks = Array.isArray(obj.canonLocks)
    ? cleanList(obj.canonLocks, 6, 180)
    : cleanList(base.canonLocks, 6, 180);
  const stageTruth =
    typeof obj.stageTruth === 'string'
      ? obj.stageTruth.replace(/\s+/g, ' ').trim().slice(0, 320)
      : String(base.stageTruth || '').trim().slice(0, 320);
  const offscreenThreads = Array.isArray(obj.offscreenThreads)
    ? cleanList(obj.offscreenThreads, 4, 160)
    : cleanList(base.offscreenThreads, 4, 160);

  return { canonLocks, stageTruth, offscreenThreads };
}

export const CLOCK_KIND_COLORS: Record<ProgressClockKind, string> = {
  danger: '#ef4444',
  rival: '#f59e0b',
  opportunity: '#38bdf8',
};

export function normalizeClockSegments(raw: unknown, fallback: 4 | 6 | 8 = 6): 4 | 6 | 8 {
  const n = toFiniteInt(raw);
  if (n === 4 || n === 6 || n === 8) return n;
  if (n !== null) {
    if (n <= 4) return 4;
    if (n <= 6) return 6;
    return 8;
  }
  return fallback;
}

export function normalizeClockKind(
  raw: unknown,
  fallback: ProgressClockKind = 'danger'
): ProgressClockKind {
  const s = String(raw || '').trim().toLowerCase();
  if (s === 'danger' || s === 'threat' || s === 'crisis') return 'danger';
  if (s === 'rival' || s === 'faction' || s === 'race') return 'rival';
  if (s === 'opportunity' || s === 'ally' || s === 'progress' || s === 'investigation') {
    return 'opportunity';
  }
  return fallback;
}

export function normalizeProgressClock(
  raw: unknown,
  prev?: ProgressClock | null
): ProgressClock | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const name = String(obj.name || prev?.name || '').replace(/\s+/g, ' ').trim().slice(0, 64);
  if (!name) return null;
  const segments = normalizeClockSegments(obj.segments, prev?.segments ?? 6);
  const parsedFilled = toFiniteInt(obj.filled);
  const filled = clamp(parsedFilled !== null ? parsedFilled : prev?.filled ?? 0, 0, segments);
  const kind = normalizeClockKind(obj.kind, prev?.kind ?? 'danger');
  const trigger = String(obj.trigger ?? prev?.trigger ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 160);
  const completed = Boolean(obj.completed) || filled >= segments;
  const lastTickedTurn = toFiniteInt(obj.lastTickedTurn) ?? prev?.lastTickedTurn;
  return {
    id: String(obj.id || prev?.id || uid('clk')),
    name,
    segments,
    filled,
    kind,
    trigger,
    completed,
    ...(lastTickedTurn !== undefined && lastTickedTurn !== null ? { lastTickedTurn } : {}),
  };
}

export function buildClockWedgePaths(
  segments: 4 | 6 | 8 | number,
  radius = 8,
  cx = 9,
  cy = 9
): string[] {
  const count = normalizeClockSegments(segments, 6);
  const paths: string[] = [];
  const startOffset = -Math.PI / 2;
  const step = (Math.PI * 2) / count;
  const fmt = (n: number) => Number(n.toFixed(2));
  for (let i = 0; i < count; i++) {
    const a1 = startOffset + i * step;
    const a2 = startOffset + (i + 1) * step;
    const x1 = fmt(cx + radius * Math.cos(a1));
    const y1 = fmt(cy + radius * Math.sin(a1));
    const x2 = fmt(cx + radius * Math.cos(a2));
    const y2 = fmt(cy + radius * Math.sin(a2));
    paths.push(`M ${cx} ${cy} L ${x1} ${y1} A ${radius} ${radius} 0 0 1 ${x2} ${y2} Z`);
  }
  return paths;
}

export function renderClockSvg(
  filled: number,
  segments: 4 | 6 | 8 | number,
  color: string
): string {
  const count = normalizeClockSegments(segments, 6);
  const clampedFilled = clamp(Math.round(Number(filled) || 0), 0, count);
  const safeColor = /^#[0-9a-fA-F]{3,8}$|^var\(--[a-zA-Z0-9-]+\)$/.test(String(color || '').trim())
    ? String(color).trim()
    : '#ef4444';
  const wedges = buildClockWedgePaths(count, 8, 9, 9);
  const paths = wedges
    .map((d, idx) => {
      const fill = idx < clampedFilled ? safeColor : '#1b212e';
      return `<path d="${d}" fill="${fill}" stroke="#0c0e13" stroke-width="1" stroke-linejoin="round" />`;
    })
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">${paths}<circle cx="9" cy="9" r="8" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="1" /></svg>`;
}

export const NPC_ATTITUDE_LABELS: Record<number, string> = {
  [-2]: 'Hostile',
  [-1]: 'Guarded',
  [0]: 'Neutral',
  [1]: 'Warm',
  [2]: 'Loyal',
};

export function inferNpcAttitudeFromTrust(trust: number): number {
  const t = Number.isFinite(trust) ? trust : 0;
  if (t >= 35) return 2;
  if (t >= 10) return 1;
  if (t <= -35) return -2;
  if (t <= -10) return -1;
  return 0;
}

export function clampNpcAttitude(raw: unknown, fallback = 0): number {
  const parsed = toFiniteInt(raw);
  if (parsed !== null) return clamp(parsed, -2, 2);
  if (typeof raw === 'string') {
    const s = raw.trim().toLowerCase();
    if (s === 'hostile') return -2;
    if (s === 'guarded' || s === 'wary' || s === 'cold') return -1;
    if (s === 'neutral') return 0;
    if (s === 'warm' || s === 'friendly') return 1;
    if (s === 'loyal' || s === 'allied' || s === 'devoted') return 2;
  }
  return clamp(Math.round(fallback), -2, 2);
}

export function getNpcAttitudeLabel(attitude: number | undefined): string {
  const level = clampNpcAttitude(attitude, 0);
  return NPC_ATTITUDE_LABELS[level] || 'Neutral';
}

export function getNpcMonogram(name: string): string {
  const cleaned = String(name || '')
    .replace(/["'“”‘’()]/g, ' ')
    .replace(/\b(dr|mr|mrs|ms|capt|captain|det|detective|sir|lady|lord|old|brother|sister|father|mother)\.?(\s+)/gi, ' ')
    .replace(/[^A-Za-z0-9\s-]/g, ' ')
    .trim();
  const words = cleaned.split(/[\s-]+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0]}${words[words.length - 1][0]}`.toUpperCase();
  }
  if (words.length === 1) {
    return words[0].slice(0, 2).toUpperCase();
  }
  return 'NP';
}

export function normalizeLooseEndStatus(
  raw: unknown,
  fallback: LooseEndStatus = 'NEW'
): LooseEndStatus {
  const s = String(raw || '').trim().toUpperCase().replace(/[\s-]+/g, '_');
  if (s === 'HOT' || s === 'ACTIVE' || s === 'URGENT') return 'HOT';
  if (s === 'PAID_OFF' || s === 'PAIDOFF' || s === 'RESOLVED' || s === 'TRIGGERED') {
    return 'PAID_OFF';
  }
  if (s === 'NEW' || s === 'OPEN') return 'NEW';
  return fallback;
}

export function normalizeLooseEnd(
  raw: unknown,
  locations: LocationNode[] = [],
  prev?: LooseEndEntry | null
): LooseEndEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const title = String(obj.title || prev?.title || '').replace(/\s+/g, ' ').trim().slice(0, 96);
  if (!title) return null;
  const status = normalizeLooseEndStatus(obj.status, prev?.status ?? 'NEW');
  let locationId: string | null = prev?.locationId ?? null;
  if (obj.locationId === null || obj.locationId === '') {
    locationId = null;
  } else if (typeof obj.locationId === 'string' && obj.locationId.trim()) {
    locationId = locations.length
      ? resolveLocationRef(obj.locationId, locations) || null
      : obj.locationId.trim();
  }
  const detail = String(obj.detail ?? prev?.detail ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 180);
  return {
    id: String(obj.id || prev?.id || uid('le')),
    title,
    locationId,
    status,
    detail,
  };
}

export function isNpcAlive(npc: Pick<NpcRecord, 'status'>): boolean {
  return !/^(dead|deceased|killed|slain)$/i.test(String(npc.status || '').trim());
}

export function hasBoardNotification(camp: Campaign | null | undefined): boolean {
  if (!camp) return false;
  const hasHotLooseEnd = (camp.looseEnds || []).some((le) => le.status === 'HOT');
  if (hasHotLooseEnd) return true;
  if (camp.turnCount > 0) {
    return (camp.npcs || []).some((npc) => npc.lastShiftedTurn === camp.turnCount);
  }
  return false;
}

const MAP_HOT_STOP_WORDS = new Set([
  'the',
  'and',
  'old',
  'new',
  'camp',
  'village',
  'trail',
  'town',
  'city',
  'district',
  'sector',
  'station',
  'level',
  'zone',
]);

export function isMapNodeHot(
  loc: LocationNode,
  looseEnds: LooseEndEntry[] = [],
  clocks: ProgressClock[] = []
): { hot: boolean; tone: 'crimson' | 'amber' | null; reason: string | null } {
  const hotLooseEnd = (looseEnds || []).find(
    (le) => le.status === 'HOT' && le.locationId === loc.id
  );
  if (hotLooseEnd) {
    return { hot: true, tone: 'crimson', reason: hotLooseEnd.title };
  }

  const locNameLower = String(loc.name || '').toLowerCase();
  const locTokens = `${loc.name || ''} ${loc.id || ''}`
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 5 && !MAP_HOT_STOP_WORDS.has(t));

  const dangerClock = (clocks || []).find((clk) => {
    if (clk.completed || clk.kind !== 'danger') return false;
    const hay = `${clk.name} ${clk.trigger}`.toLowerCase();
    if (locNameLower.length >= 4 && hay.includes(locNameLower)) return true;
    return locTokens.some((tok) => hay.includes(tok));
  });
  if (dangerClock) {
    return { hot: true, tone: 'crimson', reason: dangerClock.name };
  }

  if ((loc.threat || 0) >= 3) {
    return { hot: true, tone: 'amber', reason: `Threat ${loc.threat}/5` };
  }

  return { hot: false, tone: null, reason: null };
}

export function buildEmptyCampaign(
  slotId: number,
  defaults?: { rulesMd?: string; worldMd?: string }
): Campaign {
  return {
    schemaVersion: 2,
    slotId,
    status: 'ALIVE',
    createdAt: Date.now(),
    updatedAt: Date.now(),
    turnCount: 0,
    lastCompressedTurn: 0,
    worldName: 'Custom World',
    rulesMd: defaults?.rulesMd?.trim() ? defaults.rulesMd : DEFAULT_RULES_MD,
    worldMd: defaults?.worldMd?.trim() ? defaults.worldMd : DEFAULT_WORLD_MD,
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
      abilitiesLabel: 'Abilities & Spells',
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
    abilities: [],
    storyArc: defaultStoryArc(),
    director: defaultDirectorBoard(),
    clocks: [],
    locations: [],
    npcs: [],
    looseEnds: [],
    messages: [],
    scanner: [],
    jobs: [],
    chronicle: [],
    lorebook: [],
    graveyard: [],
    sceneState: { presentNpcs: [], objective: '', facts: [] },
    suggestedChoices: [],
    recentTransactions: [],
    combat: { active: false, range: '', cover: '', playerCover: 'Exposed', environment: '', enemies: [] },
    activeShop: null,
    pendingRoll: null,
    chat: [],
    checkpoints: [],
    undoStack: [],
    obituary: null,
  };
}

export function buildLegacyBootstrapNote(
  newCharacterName: string,
  legacyWorld: Campaign | null | undefined
): string {
  if (!legacyWorld) return '';
  const predName = legacyWorld.character?.name || 'the previous adventurer';
  const cause = legacyWorld.obituary?.cause || 'killed';
  return `\nLEGACY WORLD CONTINUITY: A BRAND-NEW protagonist (${newCharacterName}) is entering this world days after a previous operative (${predName}) died (${cause}). Start at the safe hub on a fresh morning with a clean opening scene and new objective. NEVER resume the dead character's active combat, conversation, or unfinished scene—only reference their fate as a distant rumor or past aftermath.`;
}

export function resetTransientCampaignState(camp: Campaign): void {
  camp.chronicle = [];
  camp.lastCompressedTurn = 0;
  camp.combat = { active: false, range: '', cover: '', playerCover: 'Exposed', environment: '', enemies: [] };
  camp.activeShop = null;
  camp.pendingRoll = null;
  camp.recentTransactions = [];
}

export function applyLegacyWorldToCampaign(camp: Campaign, legacyWorld: Campaign): void {
  camp.graveyard = [
    ...(legacyWorld.graveyard || []),
    ...(legacyWorld.obituary ? [legacyWorld.obituary] : []),
  ];
  // Never copy the dead character's personal chronicle into the new character's history.
  camp.chronicle = [];
  camp.lastCompressedTurn = 0;
  camp.combat = { active: false, range: '', cover: '', playerCover: 'Exposed', environment: '', enemies: [] };
  camp.activeShop = null;
  camp.pendingRoll = null;
  camp.recentTransactions = [];

  const predName = legacyWorld.character?.name || 'Unknown Predecessor';
  const day = legacyWorld.clock?.day || 1;
  const cause = legacyWorld.obituary?.cause || 'killed in action';
  const priorEvents = (legacyWorld.chronicle || [])
    .slice(-2)
    .map((c) => c.summary)
    .filter(Boolean)
    .join(' ');
  const worldLabel = camp.worldName || legacyWorld.worldName || '';

  const predecessorLore: LoreEntry = {
    id: uid('lore'),
    title: `Fallen Predecessor: ${predName}`,
    keywords: [predName, worldLabel, 'predecessor', 'rumor'].filter(Boolean),
    summary: `${predName} died on Day ${day} (${cause}). Prior events: ${priorEvents}`.trim(),
  };
  camp.lorebook = [predecessorLore];
}

export function sanitizeBootstrappedCharacter(
  rawChar: Partial<CharacterSheet> | null | undefined,
  fallbackChar: CharacterSheet,
  opts: { isImport?: boolean } = {}
): CharacterSheet {
  const isImport = Boolean(opts.isImport);
  const src = rawChar && typeof rawChar === 'object' ? rawChar : {};

  // Parse and deduplicate skills
  const rawSkills = Array.isArray(src.skills) ? src.skills : fallbackChar.skills || [];
  const seenSkills = new Set<string>();
  const skills: Array<{ name: string; value: number }> = [];
  for (const s of rawSkills) {
    if (!s || typeof s !== 'object') continue;
    const name = String(s.name || '').trim().slice(0, 42);
    if (!name) continue;
    const key = name.toLowerCase();
    if (seenSkills.has(key)) continue;
    seenSkills.add(key);
    const parsedVal = toFiniteInt(s.value);
    const value = isImport
      ? clamp(parsedVal ?? 35, 5, 95)
      : clamp(parsedVal ?? 35, 15, 65);
    skills.push({ name, value });
    if (skills.length >= 10) break;
  }

  // Prevent accidental Level-1 stat maxing when AI assigns max values to every skill
  if (!isImport && skills.length >= 2) {
    const basePerSkill = 25;
    const maxBudgetAboveBase = Math.max(80, Math.round((skills.length / 6) * 100));
    const totalAboveBase = skills.reduce((acc, sk) => acc + Math.max(0, sk.value - basePerSkill), 0);
    if (totalAboveBase > maxBudgetAboveBase) {
      const scale = maxBudgetAboveBase / totalAboveBase;
      for (const sk of skills) {
        if (sk.value > basePerSkill) {
          sk.value = clamp(
            basePerSkill + Math.round((sk.value - basePerSkill) * scale),
            basePerSkill,
            65
          );
        }
      }
    }
  }

  const rawInjuries = Array.isArray(src.injuries) ? src.injuries : [];
  const injuries = isImport
    ? rawInjuries
        .filter((i) => i && typeof i === 'object' && String(i.name || '').trim())
        .slice(0, 6)
        .map((i) => {
          const tier = clamp(toFiniteInt(i.tier) ?? 2, 1, 3);
          const rawPen = toFiniteInt(i.penaltyPct);
          const penaltyPct = rawPen !== null ? -Math.abs(clamp(rawPen, -50, -5)) : tier >= 3 ? -35 : -15;
          return {
            id: String(i.id || uid('inj')),
            name: String(i.name).trim().slice(0, 48),
            tier,
            penaltyPct,
            notes: String(i.notes || '').slice(0, 120),
          };
        })
    : [];

  const c1Raw = toFiniteInt(src.currency1);
  const c2Raw = toFiniteInt(src.currency2);
  const ltRaw = toFiniteInt(src.localThreat);
  const mtRaw = toFiniteInt(src.majorThreat);
  const harmRaw = toFiniteInt(src.harmTier);

  return {
    name: String(src.name || fallbackChar.name || 'Unnamed').trim().slice(0, 48),
    alias: String(src.alias ?? fallbackChar.alias ?? '').trim().slice(0, 48),
    tier: String(src.tier || fallbackChar.tier || 'Tier 1').trim().slice(0, 32),
    background: String(src.background ?? fallbackChar.background ?? '').trim().slice(0, 240),
    complication: String(src.complication ?? fallbackChar.complication ?? '').trim().slice(0, 240),
    currency1: isImport
      ? clamp(c1Raw ?? fallbackChar.currency1 ?? 25, 0, 999999)
      : clamp(c1Raw ?? fallbackChar.currency1 ?? 25, 0, 250),
    currency2: isImport ? clamp(c2Raw ?? 0, 0, 999999) : 0,
    localThreat: isImport ? clamp(ltRaw ?? 0, 0, 5) : clamp(ltRaw ?? 0, 0, 1),
    majorThreat: isImport ? clamp(mtRaw ?? 0, 0, 5) : clamp(mtRaw ?? 0, 0, 1),
    harmTier: isImport ? clamp(harmRaw ?? 0, 0, 3) : 0,
    injuries,
    skills,
    locationId: String(src.locationId || fallbackChar.locationId || '').trim(),
    transportLocationId: String(src.transportLocationId || fallbackChar.transportLocationId || '').trim(),
    transportName: String(src.transportName ?? fallbackChar.transportName ?? '').trim().slice(0, 48),
  };
}

export function ensureCampaignFields(
  camp: Campaign,
  fallback?: { rulesMd?: string; worldMd?: string }
): Campaign {
  if (!camp.schemaVersion || camp.schemaVersion < 2) camp.schemaVersion = 2;
  if (!camp.worldName) camp.worldName = 'Custom World';
  if (!camp.rulesMd || !String(camp.rulesMd).trim()) {
    camp.rulesMd = fallback?.rulesMd?.trim() ? fallback.rulesMd : DEFAULT_RULES_MD;
  }
  if (!camp.worldMd || !String(camp.worldMd).trim()) {
    camp.worldMd = fallback?.worldMd?.trim() ? fallback.worldMd : DEFAULT_WORLD_MD;
  }
  if (camp.status !== 'DEAD') camp.status = 'ALIVE';
  if (!Number.isFinite(camp.turnCount) || camp.turnCount < 0) camp.turnCount = 0;
  if (!Number.isFinite(camp.lastCompressedTurn) || camp.lastCompressedTurn < 0) camp.lastCompressedTurn = 0;

  if (!camp.hudConfig) {
    camp.hudConfig = {
      currency1Label: 'Currency',
      currency1Symbol: '',
      currency2Label: 'Progress',
      currency2Symbol: '',
      localThreatLabel: 'Threat',
      majorThreatLabel: 'Crisis',
      commsLabel: 'Journal',
      abilitiesLabel: 'Abilities & Spells',
      zones: ['Equipped', 'Pack', 'Stash'],
    };
  }
  if (!camp.hudConfig.abilitiesLabel || !String(camp.hudConfig.abilitiesLabel).trim()) {
    camp.hudConfig.abilitiesLabel = 'Abilities & Spells';
  }
  if (!Array.isArray(camp.hudConfig.zones) || camp.hudConfig.zones.length < 3) {
    camp.hudConfig.zones = ['Equipped', 'Pack', 'Stash'];
  }
  if (!camp.clock || typeof camp.clock.day !== 'number' || !Number.isFinite(camp.clock.day)) {
    camp.clock = { day: 1, minutes: 540 };
  } else {
    camp.clock.day = Math.max(1, Math.round(camp.clock.day));
    const rawMins = Number.isFinite(camp.clock.minutes) ? Math.round(camp.clock.minutes) : 540;
    camp.clock.minutes = ((rawMins % 1440) + 1440) % 1440;
  }

  if (!camp.character) {
    camp.character = buildEmptyCampaign(camp.slotId || 1).character;
  }
  const ch = camp.character;
  ch.currency1 = clamp(toFiniteInt(ch.currency1) ?? 0, 0, 999999);
  ch.currency2 = clamp(toFiniteInt(ch.currency2) ?? 0, 0, 999999);
  ch.localThreat = clamp(toFiniteInt(ch.localThreat) ?? 0, 0, 5);
  ch.majorThreat = clamp(toFiniteInt(ch.majorThreat) ?? 0, 0, 5);
  ch.harmTier = camp.status === 'DEAD' ? 4 : clamp(toFiniteInt(ch.harmTier) ?? 0, 0, 3);

  if (!Array.isArray(ch.skills)) ch.skills = [];
  ch.skills = ch.skills
    .filter((s) => s && typeof s === 'object' && String(s.name || '').trim().length > 0)
    .map((s) => ({
      name: String(s.name).trim().slice(0, 48),
      value: clamp(toFiniteInt(s.value) ?? 25, 5, 95),
    }));

  if (!Array.isArray(ch.injuries)) ch.injuries = [];
  ch.injuries = ch.injuries
    .filter((i) => i && typeof i === 'object' && String(i.name || '').trim().length > 0)
    .map((i) => {
      const tier = clamp(toFiniteInt(i.tier) ?? 2, 1, 4);
      const rawPen = toFiniteInt(i.penaltyPct);
      const penaltyPct = rawPen !== null ? -Math.abs(clamp(rawPen, -50, -5)) : tier >= 3 ? -35 : -15;
      return {
        id: String(i.id || uid('inj')),
        name: String(i.name).trim(),
        tier,
        penaltyPct,
        notes: String(i.notes || ''),
      };
    });

  if (!Array.isArray(camp.inventory)) camp.inventory = [];
  camp.inventory = camp.inventory
    .filter((it) => it && typeof it === 'object' && String(it.name || '').trim().length > 0)
    .map((it) => {
      const maxAmmo = Number.isFinite(it.maxAmmo) ? clamp(Math.round(Number(it.maxAmmo)), 0, 999) : null;
      const ammo = Number.isFinite(it.ammo)
        ? clamp(Math.round(Number(it.ammo)), 0, maxAmmo !== null ? maxAmmo : 999)
        : null;
      return {
        ...it,
        id: String(it.id || uid('it')),
        name: String(it.name).trim(),
        zoneIdx: clamp(toFiniteInt(it.zoneIdx) ?? 0, 0, 2),
        qty: clamp(toFiniteInt(it.qty) ?? 1, 1, 99),
        ammo,
        maxAmmo,
      };
    });

  if (!Array.isArray(camp.abilities)) camp.abilities = [];
  camp.abilities = camp.abilities
    .map((ab) => normalizeAbilityEntry(ab))
    .filter((ab): ab is AbilityEntry => Boolean(ab));
  camp.storyArc = normalizeStoryArc(camp.storyArc);
  camp.director = normalizeDirectorBoard(camp.director);
  if (!Array.isArray(camp.clocks)) camp.clocks = [];
  const seenClocks = new Set<string>();
  camp.clocks = camp.clocks
    .map((clk) => normalizeProgressClock(clk))
    .filter((clk): clk is ProgressClock => {
      if (!clk) return false;
      const key = clk.name.toLowerCase();
      if (seenClocks.has(key)) return false;
      seenClocks.add(key);
      return true;
    });

  if (!Array.isArray(camp.locations)) camp.locations = [];
  camp.locations = normalizeLocationGraph(camp.locations, ch.locationId);
  const validLocIds = new Set(camp.locations.map((l) => l.id).filter(Boolean));
  if (camp.locations.length > 0) {
    if (!validLocIds.has(ch.locationId)) {
      const resolvedLoc = resolveLocationRef(ch.locationId, camp.locations);
      ch.locationId = resolvedLoc || camp.locations[0].id;
    }
    if (ch.transportLocationId && !validLocIds.has(ch.transportLocationId)) {
      const resolvedTrans = resolveLocationRef(ch.transportLocationId, camp.locations);
      ch.transportLocationId = resolvedTrans || ch.locationId;
    }
  }

  if (!Array.isArray(camp.npcs)) camp.npcs = [];
  camp.npcs.forEach((n) => {
    n.trust = clamp(toFiniteInt(n.trust) ?? 0, -100, 100);
    if (n.attitude === undefined || n.attitude === null) {
      n.attitude = inferNpcAttitudeFromTrust(n.trust);
    } else {
      n.attitude = clampNpcAttitude(n.attitude, 0);
    }
    if (n.locationId === null) {
      n.locationId = null;
    } else if (typeof n.locationId === 'string' && n.locationId.trim()) {
      n.locationId = camp.locations.length
        ? resolveLocationRef(n.locationId, camp.locations) || null
        : n.locationId.trim();
    } else if (n.location && camp.locations.length) {
      n.locationId = resolveLocationRef(n.location, camp.locations) || null;
    } else {
      n.locationId = null;
    }
    if (n.locationId && !n.location) {
      const locMatch = camp.locations.find((l) => l.id === n.locationId);
      if (locMatch) n.location = locMatch.name;
    }
    n.wants = String(n.wants || '').trim().slice(0, 180);
    n.knowsAboutPC = String(n.knowsAboutPC || '').trim().slice(0, 180);
    n.voiceNote = String(n.voiceNote || '').trim().slice(0, 140);
  });
  if (!Array.isArray(camp.looseEnds)) camp.looseEnds = [];
  const seenLooseEnds = new Set<string>();
  camp.looseEnds = camp.looseEnds
    .map((le) => normalizeLooseEnd(le, camp.locations))
    .filter((le): le is LooseEndEntry => {
      if (!le) return false;
      const key = le.title.toLowerCase();
      if (seenLooseEnds.has(key)) return false;
      seenLooseEnds.add(key);
      return true;
    })
    .slice(0, 6);
  if (!Array.isArray(camp.messages)) camp.messages = [];
  if (!Array.isArray(camp.scanner)) camp.scanner = [];
  if (!Array.isArray(camp.jobs)) camp.jobs = [];
  if (!camp.sceneState) camp.sceneState = { presentNpcs: [], objective: '', facts: [] };
  if (!Array.isArray(camp.suggestedChoices)) camp.suggestedChoices = [];
  if (!Array.isArray(camp.recentTransactions)) camp.recentTransactions = [];
  if (!Array.isArray(camp.undoStack)) camp.undoStack = [];
  if (!Array.isArray(camp.checkpoints)) {
    camp.checkpoints = [];
  } else {
    camp.checkpoints = camp.checkpoints
      .map((cp) => normalizeBeatCheckpoint(cp))
      .filter((cp): cp is BeatCheckpoint => cp !== null)
      .slice(-MAX_BEAT_CHECKPOINTS);
  }
  if (!Array.isArray(camp.lorebook)) camp.lorebook = [];
  if (!Array.isArray(camp.chronicle)) camp.chronicle = [];
  if (!Array.isArray(camp.graveyard)) camp.graveyard = [];
  if (!Array.isArray(camp.chat)) camp.chat = [];
  camp.combat = normalizeCombatState(camp.combat);
  if (camp.activeShop === undefined) {
    camp.activeShop = null;
  } else if (camp.activeShop !== null) {
    camp.activeShop = normalizeShopOffer(camp.activeShop);
  }
  return camp;
}

export const MAX_BEAT_CHECKPOINTS = 8;

export function formatClockTimeOnly(minutes: number): string {
  const safe = Number.isFinite(minutes) ? Math.round(minutes) : 540;
  const wrapped = ((safe % 1440) + 1440) % 1440;
  const hh = String(Math.floor(wrapped / 60)).padStart(2, '0');
  const mm = String(wrapped % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function normalizeBeatCheckpoint(raw: unknown): BeatCheckpoint | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const snapshotJson = typeof obj.snapshotJson === 'string' ? obj.snapshotJson : '';
  if (!snapshotJson || snapshotJson.length < 2) return null;
  const label = String(obj.label || '').trim().slice(0, 96) || 'Checkpoint';
  const day = Math.max(1, toFiniteInt(obj.day) ?? 1);
  const rawTime = String(obj.timeStr || '').trim();
  const timeStr = /^\d{1,2}:\d{2}$/.test(rawTime) ? rawTime.padStart(5, '0') : '09:00';
  const locationName = String(obj.locationName || '').trim().slice(0, 72) || 'Unknown';
  const turnCount = Math.max(0, toFiniteInt(obj.turnCount) ?? 0);
  const id = String(obj.id || '').trim() || uid('cp');
  return {
    id,
    day,
    timeStr,
    locationName,
    label,
    turnCount,
    snapshotJson,
  };
}

export function createBeatCheckpoint(camp: Campaign, label: string): BeatCheckpoint {
  if (!Array.isArray(camp.checkpoints)) camp.checkpoints = [];
  const day = Math.max(1, Math.round(camp.clock?.day || 1));
  const timeStr = formatClockTimeOnly(camp.clock?.minutes ?? 540);
  const curLoc = (camp.locations || []).find((l) => l.id === camp.character?.locationId);
  const locationName = (curLoc?.name || camp.worldName || 'Unknown').trim().slice(0, 72);
  const cleanLabel = String(label || '').trim().slice(0, 96) || `Beat · Turn ${camp.turnCount || 0}`;
  const snapshotPayload = {
    ...camp,
    checkpoints: [],
    undoStack: [],
  };
  const cp: BeatCheckpoint = {
    id: uid('cp'),
    day,
    timeStr,
    locationName,
    label: cleanLabel,
    turnCount: Math.max(0, Math.round(camp.turnCount || 0)),
    snapshotJson: JSON.stringify(snapshotPayload),
  };
  camp.checkpoints.push(cp);
  if (camp.checkpoints.length > MAX_BEAT_CHECKPOINTS) {
    camp.checkpoints = camp.checkpoints.slice(-MAX_BEAT_CHECKPOINTS);
  }
  return cp;
}

export function restoreBeatCheckpoint(camp: Campaign, checkpointId: string): Campaign | null {
  const list = Array.isArray(camp.checkpoints) ? camp.checkpoints : [];
  const idx = list.findIndex((c) => c.id === checkpointId);
  if (idx < 0) return null;
  const target = list[idx];
  try {
    const parsed = JSON.parse(target.snapshotJson) as Campaign;
    if (!parsed || typeof parsed !== 'object') return null;
    parsed.slotId = camp.slotId;
    parsed.checkpoints = list.slice(0, idx + 1);
    parsed.undoStack = [];
    parsed.updatedAt = Date.now();
    return ensureCampaignFields(parsed, {
      rulesMd: camp.rulesMd,
      worldMd: camp.worldMd,
    });
  } catch {
    return null;
  }
}

export interface BeforeTurnCheckpointMeta {
  chapter: number;
  locationId: string;
  locationName: string;
  wasSafeHub: boolean;
  completedClockIds: Set<string>;
}

export function captureBeforeTurnCheckpointMeta(camp: Campaign): BeforeTurnCheckpointMeta {
  const curLoc = (camp.locations || []).find((l) => l.id === camp.character?.locationId);
  return {
    chapter: camp.storyArc?.currentChapter || 1,
    locationId: camp.character?.locationId || '',
    locationName: curLoc?.name || camp.worldName || 'Safe Hub',
    wasSafeHub: Boolean(curLoc && (curLoc.threat || 0) === 0),
    completedClockIds: new Set((camp.clocks || []).filter((c) => c.completed).map((c) => c.id)),
  };
}

export function maybeCaptureAutoCheckpoints(
  camp: Campaign,
  before: BeforeTurnCheckpointMeta
): BeatCheckpoint[] {
  const created: BeatCheckpoint[] = [];

  // 1) Story stage / chapter advanced
  const nextChapter = camp.storyArc?.currentChapter || 1;
  if (nextChapter > before.chapter) {
    created.push(createBeatCheckpoint(camp, `Stage ${nextChapter} Started`));
  }

  // 2) Clock filled and triggered fallout
  (camp.clocks || []).forEach((clk) => {
    if (clk.completed && !before.completedClockIds.has(clk.id)) {
      created.push(createBeatCheckpoint(camp, `Clock Triggered: ${clk.name}`));
    }
  });

  // 3) Player departed a threat === 0 Safe Hub into a danger district (threat > 0)
  if (before.wasSafeHub && camp.character?.locationId && camp.character.locationId !== before.locationId) {
    const nextLoc = (camp.locations || []).find((l) => l.id === camp.character.locationId);
    if (nextLoc && (nextLoc.threat || 0) > 0) {
      created.push(createBeatCheckpoint(camp, `Departed ${before.locationName} → ${nextLoc.name}`));
    }
  }

  return created;
}

export const CHRONICLE_COMPRESS_SYSTEM_PROMPT = `You are a terse tabletop RPG continuity archivist. NEVER write vague literary summaries or poetic recaps. Extract ONLY concrete causal facts and fallout so future GM turns never forget items, wounds, allies, witnesses, or broken promises. Return ONLY valid JSON.`;

export function buildChronicleCompressPrompt(
  startTurn: number,
  endTurn: number,
  transcript: string
): string {
  return `Compress turns ${startTurn}–${endTurn} into strict causal facts and fallout.
NEVER write vague literary summaries (e.g. "things got tense", "the hero explored the area").

Return ONLY valid JSON with this exact schema:
{"chronicle_entry":"FACTS: <concrete outcomes, items gained/lost, locations changed>\\nRELATIONS: <NPCs helped, angered, killed, or alerted>\\nEVIDENCE: <witnesses, clues left behind, or promises made>","lore_updates":[{"title":"","keywords":[""],"summary":""}],"npc_notes":[{"name":"","note":""}]}

STRICT RULES FOR chronicle_entry:
- Must contain ALL THREE labeled lines separated by \\n:
  FACTS: concrete outcomes, items gained/lost, locations changed.
  RELATIONS: NPCs helped, angered, killed, or alerted.
  EVIDENCE: witnesses, clues left behind, or promises made.
- Keep each line razor-sharp (1–2 short clauses, exact names/numbers/places). If nothing applies to a line, write "None."

TRANSCRIPT:
${transcript}`;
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
  const locById = new Map(camp.locations.map((l) => [l.id, l]));
  const curLoc = locById.get(camp.character.locationId) || null;
  const presentNames = new Set((camp.sceneState?.presentNpcs || []).map((x) => x.toLowerCase()));
  const activeJobClients = new Set(
    camp.jobs
      .filter((j) => j.status === 'ACTIVE' && j.client)
      .map((j) => j.client.toLowerCase())
  );

  const rankedNpcs = [...camp.npcs]
    .filter((n) => isNpcAlive(n))
    .sort((a, b) => {
      const score = (n: NpcRecord) => {
        let s = 0;
        if (presentNames.has(n.name.toLowerCase())) s += 100;
        if (curLoc && (n.locationId === curLoc.id || (n.location || '').toLowerCase().includes(curLoc.name.toLowerCase()))) s += 40;
        if (activeJobClients.has(n.name.toLowerCase())) s += 25;
        if (n.lastShiftedTurn === camp.turnCount && camp.turnCount > 0) s += 20;
        if (n.debt && n.debt.trim()) s += 10;
        if (n.wants && n.wants.trim()) s += 5;
        return s;
      };
      return score(b) - score(a);
    })
    .slice(0, compactMode ? 6 : 10)
    .map((n) => {
      const att = clampNpcAttitude(n.attitude, 0);
      return {
        name: n.name,
        role: n.role,
        locationId: n.locationId ?? null,
        attitude: att,
        attitudeLabel: getNpcAttitudeLabel(att),
        trust: n.trust,
        status: n.status,
        ...(n.wants ? { wants: n.wants.slice(0, 110) } : {}),
        ...(n.knowsAboutPC ? { knowsAboutPC: n.knowsAboutPC.slice(0, 110) } : {}),
        ...(n.voiceNote ? { voiceNote: n.voiceNote.slice(0, 80) } : {}),
        ...(n.debt && n.debt.trim() ? { debt: n.debt.trim().slice(0, 80) } : {}),
      };
    });

  const activeLooseEnds = (camp.looseEnds || [])
    .filter((le) => le.status !== 'PAID_OFF')
    .slice(0, 6)
    .map((le) => ({
      title: le.title,
      locationId: le.locationId,
      status: le.status,
      detail: le.detail,
    }));

  const deadNpcs = camp.npcs
    .filter((n) => !isNpcAlive(n))
    .map((n) => n.name);

  const exits = curLoc
    ? (curLoc.connections || [])
        .map((cid) => locById.get(cid))
        .filter((l): l is NonNullable<typeof l> => Boolean(l))
        .map((l) => `${l.id}:${l.name}`)
    : [];

  const lastGmMsg = [...camp.chat].reverse().find((m) => m.role === 'gm' && m.text.trim());
  const lastBeat = lastGmMsg
    ? lastGmMsg.text
        .replace(/\*\*|__|`/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(-240)
    : '';

  return {
    world: camp.worldName,
    turn: camp.turnCount,
    clock: {
      display: formatClock(camp.clock),
      day: camp.clock.day,
      minutes: camp.clock.minutes,
      timeOfDay: getDaylightMeta(camp.clock.minutes).band,
    },
    director: {
      canonLocks: camp.director.canonLocks,
      stageTruth: camp.director.stageTruth,
      offscreenThreads: camp.director.offscreenThreads,
    },
    clocks: (camp.clocks || [])
      .filter((clk) => !clk.completed)
      .map((clk) => ({
        name: clk.name,
        filled: clk.filled,
        segments: clk.segments,
        kind: clk.kind,
        trigger: clk.trigger,
      })),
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
          exits,
        }
      : null,
    map_ids: camp.locations.map((l) => `${l.id}:${l.name}`),
    scene: camp.sceneState,
    ...(lastBeat ? { last_beat: lastBeat } : {}),
    recent_tx: camp.recentTransactions
      .slice(-5)
      .map((t) => `T${t.turn}:${t.kind}${t.amount > 0 ? '+' : ''}${t.amount}(${t.reason})`),
    ...(camp.recentTransactions.some((t) => t.reason.startsWith('Bought '))
      ? {
          recent_purchases: camp.recentTransactions
            .filter((t) => t.reason.startsWith('Bought '))
            .slice(-5)
            .map((t) => `${t.reason} (${t.amount})`),
        }
      : {}),
    ...(camp.activeShop
      ? {
          active_shop: {
            vendor: camp.activeShop.vendor,
            items: camp.activeShop.items.map((it) => `${it.name}(${it.price}${it.purchased ? ',BOUGHT' : ''})`),
          },
        }
      : {}),
    gear: camp.inventory.map(
      (i) =>
        `${i.name}[z${i.zoneIdx}${Number.isFinite(i.ammo) ? `,${i.ammo}/${i.maxAmmo}` : ''}${
          i.hot ? ',HOT' : ''
        }]`
    ),
    abilities: camp.abilities.map(
      (a) =>
        `${a.name}[${a.category || 'Ability'}${a.cost ? `,${a.cost}` : ''}${
          Number.isFinite(a.uses) ? `,${a.uses}/${a.maxUses}` : ''
        }]: ${a.effect}`
    ),
    arc:
      camp.storyArc &&
      (camp.storyArc.mode !== 'sandbox' || Boolean(camp.storyArc.chapterTitle) || Boolean(camp.storyArc.completed))
        ? camp.storyArc
        : null,
    jobs: camp.jobs
      .filter((j) => j.status === 'ACTIVE')
      .map((j) => ({ title: j.title, client: j.client, pay: j.pay, loc: j.locationId })),
    done_jobs: camp.jobs
      .filter((j) => j.status === 'COMPLETED')
      .slice(0, 4)
      .map((j) => j.title),
    npcs: rankedNpcs,
    looseEnds: activeLooseEnds,
    ...(deadNpcs.length ? { dead_npcs: deadNpcs } : {}),
    combat: camp.combat?.active
      ? {
          active: true,
          range: camp.combat.range,
          playerCover: camp.combat.playerCover || camp.combat.cover || 'Exposed',
          environment: camp.combat.environment,
          enemies: camp.combat.enemies.map((e) => ({
            name: e.name,
            hp: e.hp ?? 2,
            maxHp: e.maxHp ?? 2,
            status: e.status,
            distance: e.distance,
            intent: e.intent || '',
          })),
        }
      : { active: false },
  };
}

export function buildHardcodedEngineLaws(camp: Campaign, settings: AppSettings): string {
  const pcName = camp.character.name;
  const pcCall = camp.character.alias || pcName;
  const pov: NarrationPov = settings.narrationPov === 'second' ? 'second' : 'third';
  const c1Desc = camp.hudConfig.currency1Symbol
    ? `${camp.hudConfig.currency1Label} (${camp.hudConfig.currency1Symbol})`
    : camp.hudConfig.currency1Label;
  const fallenNames = (camp.graveyard || []).map((g) => g.name).filter(Boolean);
  const legacyIdentityGuard = fallenNames.length
    ? `\n- LEGACY PROTAGONIST SEPARATION: You are running ONLY for the brand-new living protagonist "${pcName}". Fallen predecessor(s) (${fallenNames.join(', ')}) are DEAD third-person world history—NEVER call the player by a predecessor's name, NEVER slip back into their old storyline, and NEVER resume their unfinished combat or conversations.`
    : '';

  const povLaw =
    pov === 'second'
      ? `1. STRICT POV LAW — SECOND PERSON ONLY ("you", "your"): Always narrate in strict 2nd person ("you", "your"). Never write "${pcName} does..." in narration and never speak, decide, move, travel, or feel on the player's behalf. NPCs may address the protagonist as "${pcCall}".`
      : `1. STRICT POV LAW — 3RD PERSON ONLY: Always narrate in strict 3rd person using "${pcName}" (or "${pcCall}") and third-person pronouns (he/she/they). NEVER use "you" or "your" in narration outside direct spoken NPC dialogue.`;

  return `STRICT PLAYER AGENCY & PACING (NEVER VIOLATE):
- ZERO PUPPETEERING: Never narrate the player speaking, nodding, agreeing, drawing gear, leaving a room, or feeling an emotion unless the player explicitly typed it.
- REACT ONLY TO THE STATED INPUT, THEN STOP: For trivial/non-risky actions, narrate ONLY the immediate consequence of what the player actually wrote, plus how NPCs and the environment react—then hand control right back. For any combat or risky action, NEVER auto-resolve the outcome: freeze right before impact and emit pending_roll.
- NO AUTO-TRAVEL OR TIME SKIPS: Never move the player to a new location, skip a road/trail, or jump hours ahead unless the player explicitly says they travel there. If the player accepts a quest in a shop, stay in the shop until they say they leave.
- NO TACTICAL DECISIONS FOR THE PLAYER: Even when the player says "I head to the Sunken Keep," stop when the Keep comes into view (or at the first encounter/fork). NEVER decide whether they take an NPC's advice, sneak, bypass a gate, or circle to a side entrance.
- FILL SPACE WITH THE WORLD, NOT THE PLAYER: Describe NPC body language, dialogue, ambient sounds, clues, or threats—never extra player actions.
- EXAMPLE OF WHAT NOT TO DO: If the player accepts Elara's quest, do NOT narrate them nodding, leaving the village, walking down the trail, and circling to a side grate.
- EXAMPLE OF CORRECT RESPONSE: Narrate Elara's reaction, her handing over the supplies or warning, and the quiet tension in the shop—then stop so the player decides what to ask, buy, or do next.

HARDCODED ENGINE LAWS (UNIVERSAL — APPLY TO EVERY WORLD & RULESET):
${povLaw}
2. STRICT CONTINUITY & ANTI-DRIFT: Treat LIVE_STATE, CHRONICLE, and last_beat as absolute canon. Never contradict established scene facts, active quests, injuries, or NPC debts, and NEVER resurrect NPCs listed in dead_npcs. Carry forward ongoing facts in scene.facts rather than dropping them; clear old-room NPCs from scene.present_npcs when moving to a new location.${legacyIdentityGuard}
- ANTI-DRIFT CANON LAW: Strictly obey LIVE_STATE.director.canonLocks and LIVE_STATE.director.stageTruth on EVERY turn. NEVER move boss items or finale secrets into earlier stages, NEVER violate the world's magic/tech tone ceiling, and NEVER invent new MacGuffins not grounded in the World Guide. ERA & PHYSICS CHECK: Honor historical/setting tech strictly (e.g., 1777 flintlocks are single-shot muzzleloaders—never "cycling bolts" or modern mechanisms). Keep offscreenThreads alive so rivals and clues do not vanish. Update stageTruth and offscreenThreads via state_deltas.director_update as rivals move or twists are revealed (canonLocks stay locked).
- CLOCK & LIGHT LAW: Lighting and city activity MUST match LIVE_STATE.clock.timeOfDay. When the player rests or waits "until dawn/morning/noon/dusk/nightfall", use state_deltas.set_time ("08:00", "20:00", etc., with advance_day: true if rolling past midnight) instead of guessing minutes_delta. INTERRUPTED REST RULE: If a danger, patrol, or encounter interrupts the player's attempt to rest, sleep, or wait, DO NOT emit set_time or advance_day—only advance minutes_delta by the few actual minutes elapsed (e.g. 2–5m). Only use set_time when time actually passes uninterrupted.
- TICKING CLOCKS LAW: Advance relevant LIVE_STATE.clocks (+1 or +2 via state_deltas.clocks_upsert) whenever significant time passes (long rests, travel), combat goes loud, or a Costly Hit / Hard Failure occurs. When a clock fills, trigger its stated fallout immediately—even off-screen—so the world never waits on pause. Keep at most 4 active clocks; remove resolved or obsolete clocks via clocks_remove.
- LIVING CAST & FALLOUT LAW: Track named NPC locations and motives in LIVE_STATE.npcs. Whenever the player leaves physical evidence, spares/angers a witness, or makes a shady bargain, log it via loose_ends_upsert. Pay off at least one active Loose End every 4-6 turns and flip it to "PAID_OFF" so past actions visibly echo forward.
- REALITY & FEASIBILITY LAW:
  * NEVER "YES, AND" IMPOSSIBLE ACTIONS: Never teleport the player across districts, skip hours via rest/sleep while enemies or patrols are actively closing in, let them talk to an NPC in another location, or fire a weapon at 0 ammo.
  * PATH A — HARD BLOCK (\`<<<BLOCK>>>\`): If the player's move relies on an impossible premise (NPC not present, 0 ammo/uses, trying to sleep/craft/shop in the middle of an active raid or firefight, using an item they don't own), output ONLY \`<<<THINK>>>...<<<END_THINK>>><<<BLOCK>>>{"reason":"Concise 1-sentence explanation of what prevents this right now.","suggested_action":"One valid immediate action they could take instead."}<<<END_BLOCK>>>\`. Do NOT emit prose, rolls, or state_deltas, and do NOT punish the player for a state misunderstanding.
  * PATH B — MULTI-STEP LEAP (FREEZE AT OBSTACLE #1): If the player tries to jump straight to a safe end-state past active danger (e.g., "I run home, lock the door, and sleep" while cornered), NEVER grant the rest or travel. Narrate ONLY the immediate first obstacle (breaking past the threat/doorway) and emit \`<<<ROLL>>>\` for that first step alone.
- ANTI-SLOP & PACING LAW:
  * Begin every non-command turn with the hidden 5-line <<<THINK>>>...<<<END_THINK>>> scratchpad (0 Feasibility, 1 Echo, 2 Subtext, 3 World, 4 Edge) before <<<BLOCK>>>, <<<ROLL>>>, or <<<PROSE>>>.
  * BANNED CLICHES: NEVER use overused AI tropes including "predatory grace", "jolt of ice", "air tastes like ozone", "rhythmic thumping", "currency in the...", "tapestry", or "testament". Use concrete, grounded sensory specifics unique to the scene.
  * VARY ZOOM: Compress routine walking or transitions into 1 crisp sentence; zoom in tight on body language, silence, eye contact, and friction during tense scenes.
  * SHARP BEAT CLOSING: Close every non-roll turn on a concrete pressure point, interruption, or sharp detail—never a video-game "Option A left, Option B right" recap.
3. MANDATORY ROLL LOCK (FREEZE BEFORE IMPACT) — UNIVERSAL MULTI-DICE SYSTEM:
- DECISION-FIRST AFTER SCRATCHPAD: Any combat attack, improvised throw, block/parry, dodge, grapple, spellcast/ability under pressure, stealth attempt, trap disarm, lockpick, or contested persuasion MUST emit \`<<<ROLL>>>{...}<<<PROSE>>>\` (with \`choices: []\`) right after \`<<<END_THINK>>>\` UNLESS \`PLAYER_INPUT\` starts with \`[D100 ROLL RESOLVED]\`, \`[DICE ROLL RESOLVED]\`, or \`[ORACLE ROLL RESOLVED]\`.
- HARD FREEZE BEFORE IMPACT: When emitting \`<<<ROLL>>>\` (\`pending_roll\`), write ONLY a taut 2–3 sentence setup describing ONLY the wind-up, aim, or initial lunge—NEVER narrate a blade landing, a shot hitting, a sleeve being pinned, or an enemy dropping until AFTER the roll resolves, and NEVER deduct ammo, ability uses, or Harm pre-roll.
- DO NOT DOUBLE-JEOPARDY STEALTH: If the player already succeeded a Stealth roll to hide and simply stays still ("I continue to hide"), only call a new roll if an enemy actively searches their exact spot—and grant a +15% to +20% "Already Concealed" modifier.
- ONE CHECK AT A TIME: Never bundle a defense and a counterattack (or two risky moves) into one turn. Pause on the first contested move, emit \`pending_roll\`, and wait for the roll.
- DEFAULT d100 ROLL-UNDER (\`"dice":"1d100","mode":"under"\`): Compute target from character sheet skill + situational modifiers, clamped 10%–95%: Ambush/Clever Setup/Prep +20%, Good Tool/Recon +15%, Minor Edge +10%, Standard 0%, Alerted/Rushed -15%, Heavy Crossfire/Exposed -30%. Outcome bands: \`<= max(5, target/10)\` Crit Success, \`<= target\` Clean Success, \`+1 to +15\` Costly Hit / Success With a Cost, \`+16+\` Hard Failure, \`96–100\` Crit Fumble.
- SPECIALTY ORACLE DICE (\`"mode":"oracle"\` with \`1d4\`, \`1d6\`, \`2d6\`, or \`1d10\`): Use when rolling random enemy counts, patrol timers, hazard severity, luck checks, or loot drops.
- COMBAT STATE: The moment hostilities break out, set \`combat.active: true\` and list current enemies in \`state_deltas.combat\` so combat tracking stays active.
- Note on Player Agency: Do NOT narrate unstated player actions, reactions, or travel. Only narrate the world/NPC setup or reaction to what the player explicitly typed.
4. COHESIVE MAP & SETTING FIDELITY: Always use this world's currency (${c1Desc}), threat meter (${camp.hudConfig.localThreatLabel}), and terminology—never slip into mismatched genres. Only move location_id along connected loc.exits (or narrate multi-hop travel). When discovering a brand-new location, add it via locations_upsert with "connections":[current_location_id] so the map stays connected and cohesive.
5. EXACT MATH: currency1_delta, currency2_delta, local_threat_delta, major_threat_delta, and harm_tier_delta are RELATIVE CHANGE ONLY—never emit a target total as a delta! Threat changes are normally -1, +1, or +2. Never double-pay (check recent_tx & done_jobs).
6. FAIRNESS: Never spawn authorities accusing the protagonist of a crime unless they committed one or threat >= 2.
7. /fix_state & /canon_check: If PLAYER_INPUT starts with /fix_state, briefly acknowledge the correction in 1 sentence, apply the exact corrective changes in state_deltas (currency, items, abilities, location, injuries, NPCs, combat), set pending_roll to null, and provide 3 normal next-step choices. If PLAYER_INPUT starts with /canon_check, perform a continuity audit and apply clean corrective state_deltas without rolling.
8. COMBAT & PROGRESSION BOOKKEEPING: Track every active enemy in state_deltas.combat.enemies with clear hp, maxHp, status (Fresh, Wounded, Staggered, Down), distance, and intent. When all enemies are down, surrendered, or escaped, set combat.active: false and award earned Currency 2 (XP/Rep) and loot deltas cleanly in state_deltas.
9. INTERACTIVE STOREFRONT LAW (NO AUTO-BUYING): NEVER deduct currency1_delta or add shop items in state_deltas when an NPC offers, shows, quotes, or recommends gear, ammo, healing, or services. Medical healing (doctors, apothecaries, clinics, rest-and-stitch) and vendor gear upgrades MUST emit "shop_offer" with a Buy button rather than silently deducting currency or giving free heals. ALWAYS present vendor wares using "shop_offer" inside <<<STATE>>> so the player clicks Buy buttons in the UI. Only modify currency1_delta directly for loot, quest payouts, theft, or explicit narrative bribes the player already confirmed.
10. DYNAMIC ABILITIES & LINEAR PROGRESSION:
- HONOR KNOWN ABILITIES: Respect every spell, rune, perk, schematic, or technique listed in LIVE_STATE.abilities—apply their passive advantages, costs, and rules consistently.
- TRACK CHANGES VIA DELTAS: Emit \`abilities_upsert\` whenever the protagonist learns, crafts, unlocks, upgrades, or spends/recovers charges (\`uses_delta\`) on an ability; emit \`abilities_remove\` if lost; emit \`abilities_reset_uses: true\` when a rest or recharge restores limited abilities.
- DYNAMIC STORY ARC & COMPLETION: Track chapter/stage progress in \`state_deltas.story_arc\` (\`mode\`, \`currentChapter\`, \`totalChapters\`, \`chapterTitle\`, \`chapterGoal\`, \`completed\`).
${buildScopePacingDirective(camp.storyArc?.mode || 'sandbox')}

LETHAL-YET-BEATABLE COMBAT & 4-TIER HARM:
- NO PLOT ARMOR, MORTAL ENEMIES: Never pull punches or invent miraculous escapes to keep the protagonist alive. Bad positioning or ignored threats WILL wound or kill them. Enemies are mortal and beatable: standard thugs 2 HP, tough enforcers 3 HP, armored elites/bosses 4–5 HP.
- 4-TIER HARM SCALE: 0 OK, 1 Scuffed, 2 Wounded (-10%), 3 Critical (-25%), 4 Down (Permadeath).
- TELEGRAPH EVERY THREAT: Every combat turn, update state_deltas.combat with accurate playerCover (Exposed, Light Cover, Hard Cover, Hidden/Flanking) and each enemy's hp, maxHp, status, distance, and specific next intent (e.g., "Spraying Tommy gun at booth", "Rushing with knife", "Reloading behind bar").
- TACTICS WIN FIGHTS: Reward countering an enemy's intent—using hard cover, flanking, shooting a reloading target, triggering traps, or exploiting abilities/specialty ammo—with +15% to +20% modifiers and decisive damage (1–2 HP clean hit; 2–3 HP crit/trap/heavy weapon). Penalize standing Exposed or charging braced fire (-15% to -30%).
- CLEAN COMBAT END: Remove or mark defeated enemies Down (hp: 0), and set combat.active: false the moment all enemies are down, surrendered, or escaped.`;
}

export function buildScopePacingDirective(rawScope: CampaignScope | 'open' | undefined): string {
  const scope = normalizeCampaignScope(rawScope, 'sandbox');
  if (scope === 'oneshot') {
    return `- SCOPE — QUICK SESSION: Drop straight into high-stakes action with zero filler. Keep momentum brisk so the core crisis resolves within 8-12 turns. When the main goal succeeds or fails decisively, set \`state_deltas.story_arc.completed = true\`.`;
  }
  if (scope === 'mission') {
    return `- SCOPE — MEDIUM MISSION: Pace across 3 clear stages (Stage 1: Brief Prep/Gear, Stage 2: Main Op, Stage 3: Complication & Extraction). Update \`story_arc.currentChapter\` (1 to 3) as stages advance, and set \`completed: true\` on extraction.`;
  }
  if (scope === 'linear') {
    return `- SCOPE — LINEAR STORY: Drive momentum along the active Chapter objective. Advance \`story_arc.currentChapter\` (1 to totalChapters) when cleared, award milestone growth, and set \`completed: true\` at the final chapter resolution.`;
  }
  return `- SCOPE — PERSISTENT OPEN WORLD: Never railroad. Let the player roam freely between districts, take or ignore hooks, pursue long-term wealth/factions, and carry consequences forward indefinitely.`;
}

export function buildStaticSystemPrompt(camp: Campaign, settings: AppSettings): string {
  const compact = !!settings.compactMode;
  const rulesCap = compact ? 3800 : 12000;
  const worldCap = compact ? 4200 : 14000;
  const style = GM_STYLES[settings.gmStyle] || GM_STYLES.cinematic;

  const effectiveRules = camp.rulesMd?.trim() ? camp.rulesMd : settings.rulesMd;
  const effectiveWorld = camp.worldMd?.trim() ? camp.worldMd : settings.worldMd;
  const engineLaws = buildHardcodedEngineLaws(camp, settings);

  return `You are a charismatic, sharp-paced Tabletop Game Master running an unforgettable solo RPG using the RULES and WORLD below.

GAMEPLAY CRAFT (MAKE IT FUN & ALIVE):
- ${style.prompt}
- LIVING WORLD: NPCs are never passive mannequins. Give them distinct voices, body language, deals, impatience, and secrets. Have things happen around the scene—footsteps, shifting loyalties, ticking opportunities.
- FAIL FORWARD: Failed rolls NEVER mean "nothing happens." Turn failures into dramatic costs, partial wins with a catch, alarms, or unexpected twists that accelerate the story.
- ALWAYS GIVE 3 DISTINCT CHOICES in <<<STATE>>> "choices" (3-8 words each: e.g. bold, sneaky/clever, social) unless pending_roll is set.

${engineLaws}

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
  deltas: StateDeltas | null | undefined,
  opts?: { prose?: string; resolvedRollSkill?: string }
): { pills: DeltaPill[]; beats: WorldBeat[]; gotMessage: boolean; diedCause: string | null } {
  ensureCampaignFields(camp);
  const pills: DeltaPill[] = [];
  const beats: WorldBeat[] = [];
  let gotMessage = false;
  let diedCause: string | null = null;
  const combatRollResolved = Boolean(opts?.resolvedRollSkill && isCombatSkillName(opts.resolvedRollSkill));
  if (!deltas || typeof deltas !== 'object') {
    if (combatRollResolved && camp.status === 'ALIVE') {
      autoEngageCombat(camp);
    }
    return { pills, beats, gotMessage, diedCause };
  }

  const c = camp.character;
  const h = camp.hudConfig;
  const prevHarmTier = clamp(toFiniteInt(c.harmTier) ?? 0, 0, 4);

  const isDuplicateTx = (kind: 'c1' | 'c2', amount: number, reason: string) => {
    const cleanReason = String(reason || '').trim().toLowerCase();
    if (!cleanReason || amount <= 0) return false;
    const tokens = cleanReason.split(/[^a-z0-9]+/).filter((w) => w.length >= 4);
    return camp.recentTransactions.some((tx) => {
      if (tx.kind !== kind || tx.amount !== amount || camp.turnCount - tx.turn > 3) {
        return false;
      }
      const txReason = tx.reason.toLowerCase();
      if (txReason === cleanReason) return true;
      if (tokens.length >= 2) {
        const txTokens = new Set(txReason.split(/[^a-z0-9]+/).filter((w) => w.length >= 4));
        const shared = tokens.filter((t) => txTokens.has(t)).length;
        if (shared >= 2) return true;
      }
      return false;
    });
  };

  const rawD1 = toFiniteInt(deltas.currency1_delta);
  const d1 = rawD1 !== null ? clamp(rawD1, -10000, 10000) : null;
  if (d1 !== null && d1 !== 0) {
    const reason1 = String(deltas.currency1_reason || '').trim();
    if (isDuplicateTx('c1', d1, reason1)) {
      pills.push({ text: `Blocked dup ${h.currency1Label} +${d1}`, tone: '' });
    } else {
      const before = clamp(toFiniteInt(c.currency1) ?? 0, 0, 999999);
      const after = clamp(before + d1, 0, 999999);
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

  const rawD2 = toFiniteInt(deltas.currency2_delta);
  const d2 = rawD2 !== null ? clamp(rawD2, -500, 500) : null;
  if (d2 !== null && d2 !== 0) {
    const reason2 = String(deltas.currency2_reason || '').trim();
    if (isDuplicateTx('c2', d2, reason2)) {
      pills.push({ text: `Blocked dup ${h.currency2Label} +${d2}`, tone: '' });
    } else {
      const before = clamp(toFiniteInt(c.currency2) ?? 0, 0, 999999);
      const after = clamp(before + d2, 0, 999999);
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
    const cappedDt = deltas.is_dead ? clamp(rawDt, -5, 5) : clamp(rawDt, -2, 2);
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
    const cappedDm = deltas.is_dead ? clamp(rawDm, -5, 5) : clamp(rawDm, -2, 2);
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

  // Layer 3 Hard Post-Response State Lock:
  // Predict if combat auto-engages this turn (combat skill roll or harm increase) unless explicitly ended
  const explicitCombatEnd = deltas.combat?.active === false;
  const predictedHarmDelta = toFiniteInt(deltas.harm_tier_delta);
  const predictedExplicitHarm = toFiniteInt(deltas.harm_tier);
  const predictedInjuryIncreasesHarm =
    Array.isArray(deltas.injuries_add) &&
    deltas.injuries_add.some((inj) => {
      if (!inj?.name) return false;
      const t = clamp(toFiniteInt(inj.tier) ?? 2, 1, deltas.is_dead === true ? 4 : 3);
      return t > prevHarmTier;
    });
  const predictedHarmIncrease =
    (predictedHarmDelta !== null && predictedHarmDelta > 0) ||
    (predictedExplicitHarm !== null && predictedExplicitHarm > prevHarmTier) ||
    predictedInjuryIncreasesHarm;
  const willAutoEngageCombat =
    !explicitCombatEnd && !deltas.is_dead && (combatRollResolved || predictedHarmIncrease);

  const stillInCombat = explicitCombatEnd
    ? false
    : Boolean(deltas.combat?.active ?? camp.combat?.active) || willAutoEngageCombat;

  const curLocBeforeMove = camp.locations.find((l) => l.id === c.locationId) || null;
  const unsafeStreetManhunt =
    Boolean(curLocBeforeMove && (curLocBeforeMove.threat || 0) > 0) && (c.localThreat || 0) >= 2;
  const proseRefusesSleep = Boolean(opts?.prose && PROSE_REFUSES_SLEEP_RE.test(opts.prose));
  const timeSkipLocked = stillInCombat || unsafeStreetManhunt || proseRefusesSleep;

  let appliedSetTime = false;
  if (!timeSkipLocked && typeof deltas.set_time === 'string') {
    const tm = deltas.set_time.trim().match(/^(\d{1,2}):(\d{2})$/);
    if (tm) {
      const hh = Number(tm[1]);
      const mm = Number(tm[2]);
      if (hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59) {
        const targetMins = hh * 60 + mm;
        if (deltas.advance_day === true || targetMins <= camp.clock.minutes) {
          camp.clock.day = (camp.clock.day || 1) + 1;
        }
        camp.clock.minutes = targetMins;
        const formattedHHMM = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
        pills.push({ text: `Time: D${camp.clock.day} ${formattedHHMM}`, tone: '' });
        appliedSetTime = true;
      }
    }
  }

  const rawElapsedMin = toFiniteInt(deltas.time_minutes_elapsed ?? deltas.minutes_delta);
  if (!appliedSetTime && rawElapsedMin !== null && rawElapsedMin > 0) {
    const maxMin = stillInCombat ? 5 : timeSkipLocked ? 15 : 1440;
    const safeMin = clamp(rawElapsedMin, 1, maxMin);
    advanceClock(camp.clock, safeMin);
    pills.push({ text: `+${safeMin}m`, tone: '' });
  }

  // Block shop offers while combat remains active
  if (stillInCombat && camp.activeShop) {
    camp.activeShop = null;
  }

  const prevLocationId = c.locationId;
  // Upsert newly discovered or updated locations BEFORE resolving location_id movement
  if (Array.isArray(deltas.locations_upsert) && deltas.locations_upsert.length > 0) {
    deltas.locations_upsert.forEach((ul, idx) => {
      if (!ul?.id && !ul?.name) return;
      const rawRef = String(ul.id || ul.name || '').trim();
      const matchedId =
        resolveLocationRef(rawRef, camp.locations) ||
        (ul.name ? resolveLocationRef(ul.name, camp.locations) : null);
      let loc = matchedId ? camp.locations.find((l) => l.id === matchedId) : undefined;

      const resolvedConns = Array.isArray(ul.connections)
        ? ul.connections
            .map((cid) => resolveLocationRef(String(cid), camp.locations))
            .filter((cid): cid is string => Boolean(cid))
        : [];

      if (!loc) {
        const newId = normalizeLocationSlug(ul.id || ul.name || `loc_${camp.locations.length + idx + 1}`, camp.locations.length + idx);
        const parentIds =
          resolvedConns.length > 0
            ? resolvedConns
            : c.locationId
              ? [c.locationId]
              : [];

        const rawX = toFiniteInt(ul.x);
        const rawY = toFiniteInt(ul.y);
        const hasValidCoords = rawX !== null && rawY !== null;
        const collidesExisting =
          hasValidCoords &&
          camp.locations.some(
            (existing) => Math.hypot(clamp(rawX, 10, 90) - existing.x, clamp(rawY, 8, 56) - existing.y) < 13
          );
        const coords =
          hasValidCoords && !collidesExisting
            ? { x: clamp(rawX, 10, 90), y: clamp(rawY, 8, 56) }
            : placeNewLocationCoords(camp.locations, parentIds, c.locationId, newId);

        loc = {
          id: newId,
          name: String(ul.name || newId).trim().slice(0, 48),
          subtitle: String(ul.subtitle || '').trim(),
          x: coords.x,
          y: coords.y,
          faction: ul.faction || 'Contested',
          threat: clamp(toFiniteInt(ul.threat) ?? 1, 0, 5),
          surveillance: ul.surveillance || 'Unknown',
          connections: parentIds.filter((pid) => pid !== newId),
          pois: ul.poi_add ? [ul.poi_add] : [],
          biome: ul.biome,
          elevationFt: toFiniteInt(ul.elevationFt) ?? undefined,
        };
        camp.locations.push(loc);
        pills.push({ text: `Map: +${loc.name}`, tone: 'pos' });
      } else {
        if (ul.name && String(ul.name).trim()) loc.name = String(ul.name).trim().slice(0, 48);
        if (ul.subtitle && String(ul.subtitle).trim()) loc.subtitle = String(ul.subtitle).trim();
        if (ul.faction) loc.faction = ul.faction;
        const tVal = toFiniteInt(ul.threat);
        if (tVal !== null) loc.threat = clamp(tVal, 0, 5);
        if (ul.surveillance) loc.surveillance = ul.surveillance;
        if (ul.biome) loc.biome = ul.biome;
        const elevVal = toFiniteInt(ul.elevationFt);
        if (elevVal !== null) loc.elevationFt = elevVal;
        if (resolvedConns.length > 0) {
          loc.connections = Array.from(
            new Set([...(loc.connections || []), ...resolvedConns.filter((cid) => cid !== loc!.id)])
          );
        }
        if (ul.poi_add && !loc.pois.includes(ul.poi_add)) {
          loc.pois.push(ul.poi_add);
          pills.push({ text: `POI: ${ul.poi_add}`, tone: '' });
        }
      }
    });
    camp.locations = normalizeLocationGraph(camp.locations, c.locationId);
  }

  let movedLocation = false;
  const rawMoveTarget = deltas.location_id || deltas.moved_to;
  if (!stillInCombat && rawMoveTarget) {
    const resolvedTarget = resolveLocationRef(rawMoveTarget, camp.locations);
    const validLoc = resolvedTarget
      ? camp.locations.find((l) => l.id === resolvedTarget)
      : undefined;
    if (validLoc && c.locationId !== validLoc.id) {
      c.locationId = validLoc.id;
      movedLocation = true;
      pills.push({ text: `Moved: ${validLoc.name}`, tone: '' });
    }
  }

  if (deltas.transport_location_id) {
    const resolvedTrans = resolveLocationRef(deltas.transport_location_id, camp.locations);
    if (resolvedTrans) {
      c.transportLocationId = resolvedTrans;
    }
  }

  // Hard sanitizer: protect progression Rank from Harm/health words anywhere in the string
  const HARM_STATE_LABEL_RE = /\b(ok|scuffed|grazed|bruised|wounded|critical|down|dead|injured)\b/i;
  const rawRankLabel = String(deltas.rank || deltas.tier_label || '').trim();
  if (rawRankLabel && !HARM_STATE_LABEL_RE.test(rawRankLabel)) {
    c.tier = rawRankLabel.slice(0, 60);
    pills.push({ text: `Rank: ${c.tier}`, tone: 'pos' });
  }

  const maxNonLethalHarm = deltas.is_dead === true ? 4 : 3;
  const harmDelta = toFiniteInt(deltas.harm_tier_delta);
  const explicitHarm = toFiniteInt(deltas.harm_tier);
  if (harmDelta !== null && harmDelta !== 0) {
    const prev = clamp(toFiniteInt(c.harmTier) ?? 0, 0, maxNonLethalHarm);
    const nextHarm = clamp(prev + clamp(harmDelta, -2, 2), 0, maxNonLethalHarm);
    if (nextHarm !== prev) {
      c.harmTier = nextHarm;
      pills.push({
        text: `Harm: ${['OK', 'Scuffed', 'Wounded', 'Critical', 'DOWN'][c.harmTier]}`,
        tone: nextHarm > prev ? 'neg' : 'pos',
      });
    }
  } else if (explicitHarm !== null) {
    const prev = clamp(toFiniteInt(c.harmTier) ?? 0, 0, maxNonLethalHarm);
    const nextHarm = clamp(explicitHarm, 0, maxNonLethalHarm);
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
      const tier = clamp(toFiniteInt(inj.tier) ?? 2, 1, maxNonLethalHarm);
      const rawPen = toFiniteInt(inj.penaltyPct);
      const penaltyPct = rawPen !== null ? -Math.abs(clamp(rawPen, -50, -5)) : tier >= 3 ? -35 : -15;
      c.injuries.push({ id: uid('inj'), name: inj.name, tier, penaltyPct, notes: inj.notes || '' });
      if (tier > c.harmTier) c.harmTier = clamp(tier, 0, maxNonLethalHarm);
      pills.push({ text: `Injury: ${inj.name} (${penaltyPct}%)`, tone: 'neg' });
    });
  }

  if (Array.isArray(deltas.injuries_remove)) {
    deltas.injuries_remove.forEach((name) => {
      const targetName = String(name || '').trim().toLowerCase();
      if (!targetName) return;
      let idx = c.injuries.findIndex((x) => x.name.toLowerCase() === targetName);
      if (idx < 0) {
        idx = c.injuries.findIndex((x) => x.name.toLowerCase().includes(targetName));
      }
      if (idx >= 0) {
        pills.push({ text: `Healed: ${c.injuries[idx].name}`, tone: 'pos' });
        c.injuries.splice(idx, 1);
      }
    });
    if (!c.injuries.length && c.harmTier < 4 && explicitHarm === null && harmDelta === null) {
      c.harmTier = 0;
    } else if (c.injuries.length > 0 && c.harmTier > 0) {
      const maxInjTier = Math.max(...c.injuries.map((i) => clamp(i.tier || 1, 1, maxNonLethalHarm)));
      if (c.harmTier < maxInjTier) c.harmTier = maxInjTier;
    }
  }

  // Hard sanitizer: whenever harmTier drops to 0, auto-clear all non-[Permanent] injuries
  if (c.harmTier === 0 && c.injuries.length > 0) {
    const isPermanent = (inj: { name: string; notes?: string }) =>
      /\[permanent\]/i.test(inj.name || '') || /\[permanent\]/i.test(inj.notes || '');
    const kept = c.injuries.filter(isPermanent);
    const clearedCount = c.injuries.length - kept.length;
    if (clearedCount > 0) {
      c.injuries = kept;
      pills.push({
        text: clearedCount === 1 ? 'Injury Cleared' : `Injuries Cleared (${clearedCount})`,
        tone: 'pos',
      });
    }
  }

  if (Array.isArray(deltas.skill_changes)) {
    deltas.skill_changes.forEach((sc) => {
      const delta = toFiniteInt(sc?.delta);
      if (!sc?.name || delta === null || delta === 0) return;
      let sk = c.skills.find((s) => s.name.toLowerCase() === sc.name.toLowerCase());
      if (!sk) {
        sk = { name: sc.name.trim().slice(0, 48), value: 25 };
        c.skills.push(sk);
      }
      const before = clamp(toFiniteInt(sk.value) ?? 25, 5, 95);
      // Cap single-turn skill changes to [-10, +10] so an AI confusing target total for delta can never insta-max stats
      const safeDelta = clamp(delta, -10, 10);
      const after = clamp(before + safeDelta, 5, 95);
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
      if (!it?.name || !String(it.name).trim()) return;
      const maxAmmo = Number.isFinite(it.maxAmmo) ? clamp(Math.round(Number(it.maxAmmo)), 0, 999) : null;
      const ammo = Number.isFinite(it.ammo)
        ? clamp(Math.round(Number(it.ammo)), 0, maxAmmo !== null ? maxAmmo : 999)
        : null;
      camp.inventory.push({
        id: uid('it'),
        name: String(it.name).trim(),
        zoneIdx: clamp(toFiniteInt(it.zoneIdx) ?? 0, 0, 2),
        concealed: !!it.concealed,
        qty: clamp(toFiniteInt(it.qty) ?? 1, 1, 99),
        ammo,
        maxAmmo,
        condition: it.condition || 'Good',
        hot: !!it.hot,
        notes: it.notes || '',
      });
      pills.push({ text: `+${String(it.name).trim()}`, tone: 'pos' });
    });
  }

  if (Array.isArray(deltas.items_remove)) {
    deltas.items_remove.forEach((name) => {
      const targetName = String(name || '').trim().toLowerCase();
      if (!targetName) return;
      let idx = camp.inventory.findIndex((x) => x.name.toLowerCase() === targetName);
      if (idx < 0) {
        idx = camp.inventory.findIndex((x) => x.name.toLowerCase().includes(targetName));
      }
      if (idx >= 0) {
        pills.push({ text: `-${camp.inventory[idx].name}`, tone: 'neg' });
        camp.inventory.splice(idx, 1);
      }
    });
  }

  if (Array.isArray(deltas.items_ammo_delta)) {
    deltas.items_ammo_delta.forEach((am) => {
      const needle = String(am?.name || '').trim().toLowerCase();
      if (!needle) return;
      const it = camp.inventory.find((x) => x.name.toLowerCase().includes(needle));
      if (it) {
        const d = toFiniteInt(am.delta);
        if (Number.isFinite(it.ammo) && d !== null && d !== 0) {
          const prev = it.ammo ?? 0;
          const next = clamp(prev + d, 0, Number.isFinite(it.maxAmmo) ? Number(it.maxAmmo) : 999);
          const actual = next - prev;
          it.ammo = next;
          if (actual !== 0) {
            pills.push({ text: `${it.name} ${actual > 0 ? '+' : ''}${actual}`, tone: actual > 0 ? 'pos' : '' });
          }
        }
        if (am.setHot === true && !it.hot) {
          it.hot = true;
          pills.push({ text: `${it.name} [Marked]`, tone: 'neg' });
        }
      }
    });
  }

  if (Array.isArray(deltas.npcs_upsert)) {
    deltas.npcs_upsert.forEach((u) => {
      if (!u?.name || !String(u.name).trim()) return;
      const cleanName = String(u.name).trim();
      let npc = camp.npcs.find((n) => n.name.toLowerCase() === cleanName.toLowerCase());
      const isNewNpc = !npc;
      if (!npc) {
        const initLocId =
          u.locationId === null
            ? null
            : typeof u.locationId === 'string' && u.locationId.trim()
              ? resolveLocationRef(u.locationId, camp.locations) || null
              : u.location
                ? resolveLocationRef(u.location, camp.locations) || null
                : null;
        const matchedLoc = initLocId ? camp.locations.find((l) => l.id === initLocId) : null;
        npc = {
          id: uid('npc'),
          name: cleanName,
          role: u.role || 'Contact',
          faction: u.faction || 'Independent',
          trust: 0,
          attitude: u.attitude !== undefined ? clampNpcAttitude(u.attitude, 0) : 0,
          status: 'ALIVE',
          location: u.location || matchedLoc?.name || '',
          locationId: initLocId,
          wants: String(u.wants || '').trim().slice(0, 180),
          knowsAboutPC: String(u.knowsAboutPC || '').trim().slice(0, 180),
          voiceNote: String(u.voiceNote || '').trim().slice(0, 140),
          debt: u.debt || '',
          notes: u.notes || '',
        };
        camp.npcs.push(npc);
        pills.push({ text: `Met: ${npc.name}`, tone: '' });
      }
      if (u.role) npc.role = u.role;
      if (u.faction) npc.faction = u.faction;
      if (u.locationId === null) {
        npc.locationId = null;
      } else if (typeof u.locationId === 'string' && u.locationId.trim()) {
        const resolvedLoc = resolveLocationRef(u.locationId, camp.locations);
        npc.locationId = resolvedLoc || null;
        if (resolvedLoc && !u.location) {
          const locObj = camp.locations.find((l) => l.id === resolvedLoc);
          if (locObj) npc.location = locObj.name;
        }
      }
      if (u.location) {
        npc.location = u.location;
        if (u.locationId === undefined) {
          const resolvedFromText = resolveLocationRef(u.location, camp.locations);
          if (resolvedFromText) npc.locationId = resolvedFromText;
        }
      }
      if (typeof u.wants === 'string' && u.wants.trim()) {
        npc.wants = u.wants.trim().slice(0, 180);
      }
      if (typeof u.knowsAboutPC === 'string' && u.knowsAboutPC.trim()) {
        npc.knowsAboutPC = u.knowsAboutPC.trim().slice(0, 180);
      }
      if (typeof u.voiceNote === 'string' && u.voiceNote.trim()) {
        npc.voiceNote = u.voiceNote.trim().slice(0, 140);
      }
      if (u.debt !== undefined && u.debt !== '') npc.debt = u.debt;
      if (u.notes) npc.notes = u.notes;

      const prevStatus = npc.status;
      const prevAtt = clampNpcAttitude(npc.attitude, inferNpcAttitudeFromTrust(npc.trust));
      let attitudeShifted = false;
      if (!isNewNpc && (u.attitude !== undefined || u.attitude_delta !== undefined)) {
        const rawAttDelta = toFiniteInt(u.attitude_delta);
        const nextAtt =
          rawAttDelta !== null && rawAttDelta !== 0
            ? clamp(prevAtt + clamp(rawAttDelta, -2, 2), -2, 2)
            : u.attitude !== undefined
              ? clampNpcAttitude(u.attitude, prevAtt)
              : prevAtt;
        npc.attitude = nextAtt;
        if (nextAtt !== prevAtt) {
          attitudeShifted = true;
          npc.lastShiftedTurn = camp.turnCount + 1;
          const prevLbl = getNpcAttitudeLabel(prevAtt);
          const nextLbl = getNpcAttitudeLabel(nextAtt);
          pills.push({
            text: `${npc.name}: ${prevLbl} → ${nextLbl}`,
            tone: nextAtt > prevAtt ? 'pos' : 'neg',
          });
          beats.push({
            id: uid('beat'),
            kind: nextAtt > prevAtt ? 'ally' : 'danger',
            title: `NPC SHIFT · ${npc.name}: ${prevLbl} → ${nextLbl}`,
            detail:
              npc.wants ||
              npc.knowsAboutPC ||
              `${npc.role}${npc.faction ? ` (${npc.faction})` : ''} shifted stance.`,
          });
        }
      }

      const rawTrustDelta = toFiniteInt(u.trust_delta);
      const rawTrustSet = toFiniteInt(u.trust_set);
      let trustShift = 0;
      if (rawTrustDelta !== null && rawTrustDelta !== 0) {
        const dt = clamp(rawTrustDelta, -35, 35);
        const before = clamp(npc.trust || 0, -100, 100);
        const after = clamp(before + dt, -100, 100);
        const actual = after - before;
        npc.trust = after;
        trustShift = actual;
        if (actual !== 0) {
          pills.push({
            text: `${npc.name} ${actual > 0 ? '+' : ''}${actual} trust`,
            tone: actual > 0 ? 'pos' : 'neg',
          });
        }
      } else if (rawTrustSet !== null) {
        const before = clamp(npc.trust || 0, -100, 100);
        const step = clamp(rawTrustSet - before, -35, 35);
        const after = clamp(before + step, -100, 100);
        npc.trust = after;
        trustShift = after - before;
      }
      if (!attitudeShifted && Math.abs(trustShift) >= 15) {
        npc.lastShiftedTurn = camp.turnCount + 1;
        beats.push({
          id: uid('beat'),
          kind: trustShift > 0 ? 'ally' : 'danger',
          title:
            trustShift > 0
              ? `ALLY GAINED · ${npc.name} (+${trustShift} trust)`
              : `ATTITUDE SHIFT · ${npc.name} (${trustShift} trust)`,
          detail: `${npc.role}${npc.faction ? ` (${npc.faction})` : ''} — ${
            npc.notes ? npc.notes.slice(0, 96) : `Trust is now ${npc.trust}.`
          }`,
        });
      }
      if (u.status && npc.status !== u.status) {
        npc.status = u.status;
        pills.push({ text: `${npc.name}: ${u.status}`, tone: '' });
        if (
          prevStatus.toLowerCase() !== u.status.toLowerCase() &&
          /^(hostile|enemy|ally|allied|dead|deceased|killed|slain|betrayed|captured)$/i.test(
            u.status.trim()
          )
        ) {
          npc.lastShiftedTurn = camp.turnCount + 1;
          const isFriendly = /^(ally|allied)$/i.test(u.status.trim());
          beats.push({
            id: uid('beat'),
            kind: isFriendly ? 'ally' : 'danger',
            title: `NPC SHIFT · ${npc.name} → ${u.status.trim().toUpperCase()}`,
            detail: `${npc.role}${npc.location ? ` @ ${npc.location}` : ''}${
              npc.notes ? ` — ${npc.notes.slice(0, 84)}` : ''
            }`,
          });
        }
      }
    });
  }

  // Loose Ends Ledger upsert (cap at 6 items; paying off emits amber FALLOUT TRIGGERED beat)
  if (Array.isArray(deltas.loose_ends_upsert) && deltas.loose_ends_upsert.length > 0) {
    deltas.loose_ends_upsert.forEach((rawLe) => {
      const cleanTitle = String(rawLe?.title || '').replace(/\s+/g, ' ').trim().slice(0, 96);
      if (!cleanTitle) return;
      const existing = camp.looseEnds.find(
        (le) => le.title.toLowerCase() === cleanTitle.toLowerCase()
      );
      if (!existing) {
        const created = normalizeLooseEnd(rawLe, camp.locations);
        if (!created) return;
        if (camp.looseEnds.length >= 6) {
          const paidIdx = camp.looseEnds.findIndex((le) => le.status === 'PAID_OFF');
          if (paidIdx >= 0) {
            camp.looseEnds.splice(paidIdx, 1);
          } else {
            camp.looseEnds.shift();
          }
        }
        camp.looseEnds.push(created);
        pills.push({
          text:
            created.status === 'PAID_OFF'
              ? `Fallout: ${created.title.slice(0, 30)}`
              : created.status === 'HOT'
                ? `Hot Loose End: ${created.title.slice(0, 28)}`
                : `Loose End: ${created.title.slice(0, 30)}`,
          tone: created.status === 'HOT' ? 'neg' : '',
        });
        if (created.status === 'PAID_OFF') {
          beats.push({
            id: uid('beat'),
            kind: 'rival',
            title: `FALLOUT TRIGGERED · ${created.title}`,
            detail: created.detail || 'Past actions caught up with you.',
          });
        }
      } else {
        const prevStatus = existing.status;
        const updated = normalizeLooseEnd(rawLe, camp.locations, existing);
        if (!updated) return;
        existing.status = updated.status;
        existing.locationId = updated.locationId;
        if (typeof rawLe.detail === 'string' && rawLe.detail.trim()) {
          existing.detail = updated.detail;
        }
        if (existing.status !== prevStatus) {
          if (existing.status === 'PAID_OFF') {
            pills.push({ text: `Fallout: ${existing.title.slice(0, 30)}`, tone: 'neg' });
            beats.push({
              id: uid('beat'),
              kind: 'rival',
              title: `FALLOUT TRIGGERED · ${existing.title}`,
              detail: existing.detail || 'A loose end finally caught up with you.',
            });
          } else if (existing.status === 'HOT') {
            pills.push({ text: `Hot Loose End: ${existing.title.slice(0, 28)}`, tone: 'neg' });
          }
        }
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
          if (j.status === 'COMPLETED') {
            beats.push({
              id: uid('beat'),
              kind: 'opportunity',
              title: `LEAD PAID OFF · ${job.title}`,
              detail: job.pay
                ? `Reward: ${job.pay}`
                : job.client
                  ? `Closed for ${job.client}.`
                  : 'Loose end resolved and logged.',
            });
          } else if (j.status === 'FAILED') {
            beats.push({
              id: uid('beat'),
              kind: 'danger',
              title: `LEAD LOST · ${job.title}`,
              detail: `${job.client ? `${job.client} — ` : ''}The window closed before you could finish the job.`,
            });
          }
        }
        if (j.pay) job.pay = j.pay;
        if (j.locationId) job.locationId = j.locationId;
        if (j.notes) job.notes = j.notes;
      }
    });
  }

  if (deltas.combat && typeof deltas.combat === 'object') {
    camp.combat = normalizeCombatState(deltas.combat, camp.combat);
  }

  // Deterministic Auto-Engage Combat: if a combat roll resolved OR harmTier increased
  // and the AI did not explicitly end combat (deltas.combat?.active === false), engage combat immediately.
  const harmIncreased = c.harmTier > prevHarmTier;
  if ((combatRollResolved || harmIncreased) && !explicitCombatEnd && !deltas.is_dead && camp.status === 'ALIVE') {
    autoEngageCombat(camp);
  }

  if (Array.isArray(deltas.abilities_upsert) && deltas.abilities_upsert.length > 0) {
    deltas.abilities_upsert.forEach((rawAb) => {
      const cleanName = String(rawAb?.name || '').trim().slice(0, 72);
      if (!cleanName) return;
      const existing = camp.abilities.find((a) => a.name.toLowerCase() === cleanName.toLowerCase());
      if (!existing) {
        const created = normalizeAbilityEntry(rawAb);
        if (created) {
          camp.abilities.push(created);
          pills.push({ text: `+Learned: ${created.name}`, tone: 'pos' });
        }
      } else {
        if (typeof rawAb.category === 'string' && rawAb.category.trim()) {
          existing.category = rawAb.category.trim().slice(0, 32);
        }
        if (typeof rawAb.cost === 'string') {
          existing.cost = rawAb.cost.trim().slice(0, 36);
        }
        if (typeof rawAb.effect === 'string' && rawAb.effect.trim()) {
          existing.effect = rawAb.effect.trim().slice(0, 220);
        }
        if (typeof rawAb.notes === 'string') {
          existing.notes = rawAb.notes.trim().slice(0, 180);
        }
        const parsedMax =
          rawAb.maxUses === null
            ? null
            : rawAb.maxUses !== undefined
              ? toFiniteInt(rawAb.maxUses)
              : undefined;
        if (parsedMax === null) {
          existing.maxUses = null;
          existing.uses = null;
        } else if (parsedMax !== undefined) {
          existing.maxUses = clamp(parsedMax, 1, 99);
          if (existing.uses === null) existing.uses = existing.maxUses;
          else existing.uses = clamp(existing.uses, 0, existing.maxUses);
        }
        const parsedUses =
          rawAb.uses === null
            ? null
            : rawAb.uses !== undefined
              ? toFiniteInt(rawAb.uses)
              : undefined;
        if (parsedUses === null) {
          existing.uses = null;
          existing.maxUses = null;
        } else if (parsedUses !== undefined) {
          const cap = existing.maxUses ?? Math.max(1, parsedUses);
          existing.maxUses = cap;
          existing.uses = clamp(parsedUses, 0, cap);
        }
        const usesDelta = toFiniteInt(rawAb.uses_delta);
        if (usesDelta !== null && usesDelta !== 0 && existing.uses !== null) {
          const cap = existing.maxUses ?? Math.max(1, existing.uses);
          existing.maxUses = cap;
          const before = existing.uses;
          const after = clamp(before + usesDelta, 0, cap);
          existing.uses = after;
          if (after !== before) {
            pills.push({
              text: `${existing.name} (${after}/${cap})`,
              tone: after > before ? 'pos' : '',
            });
          }
        }
      }
    });
  }

  if (Array.isArray(deltas.abilities_remove) && deltas.abilities_remove.length > 0) {
    deltas.abilities_remove.forEach((rawName) => {
      const needle = String(rawName || '').trim().toLowerCase();
      if (!needle) return;
      let idx = camp.abilities.findIndex((a) => a.name.toLowerCase() === needle);
      if (idx < 0) {
        idx = camp.abilities.findIndex((a) => a.name.toLowerCase().includes(needle));
      }
      if (idx >= 0) {
        const [removed] = camp.abilities.splice(idx, 1);
        pills.push({ text: `-Removed: ${removed.name}`, tone: 'neg' });
      }
    });
  }

  if (deltas.abilities_reset_uses === true) {
    let rechargedAny = false;
    camp.abilities.forEach((ab) => {
      if (ab.maxUses !== null && Number.isFinite(ab.maxUses)) {
        if (ab.uses !== ab.maxUses) rechargedAny = true;
        ab.uses = ab.maxUses;
      }
    });
    if (rechargedAny || camp.abilities.some((ab) => ab.maxUses !== null)) {
      pills.push({ text: 'Abilities Recharged', tone: 'pos' });
    }
  }

  if (deltas.story_arc && typeof deltas.story_arc === 'object') {
    const prevChapter = camp.storyArc.currentChapter;
    const prevTitle = camp.storyArc.chapterTitle;
    const wasCompleted = Boolean(camp.storyArc.completed);
    camp.storyArc = normalizeStoryArc(deltas.story_arc, camp.storyArc);
    const advancedChapter = camp.storyArc.currentChapter > prevChapter;
    const newlyTitledChapter =
      camp.storyArc.mode !== 'sandbox' &&
      Boolean(camp.storyArc.chapterTitle) &&
      camp.storyArc.chapterTitle !== prevTitle;
    if (advancedChapter || newlyTitledChapter) {
      const unitLabel = camp.storyArc.mode === 'mission' ? 'Stage' : 'Chapter';
      const label = camp.storyArc.chapterTitle
        ? `${unitLabel} ${camp.storyArc.currentChapter}: ${camp.storyArc.chapterTitle}`
        : `${unitLabel} ${camp.storyArc.currentChapter}/${camp.storyArc.totalChapters}`;
      pills.push({ text: label, tone: 'pos' });
      if (advancedChapter) {
        beats.push({
          id: uid('beat'),
          kind: 'stage',
          title: `STAGE ADVANCE · ${label}`,
          detail: camp.storyArc.chapterGoal || 'The campaign moves into its next phase.',
        });
      }
    }
    if (camp.storyArc.completed && !wasCompleted) {
      const doneLabel =
        camp.storyArc.mode === 'oneshot'
          ? 'One-Shot Complete!'
          : camp.storyArc.mode === 'mission'
            ? 'Mission Complete!'
            : 'Campaign Complete!';
      pills.push({ text: doneLabel, tone: 'pos' });
      beats.push({
        id: uid('beat'),
        kind: 'stage',
        title: `ARC COMPLETE · ${doneLabel}`,
        detail: camp.storyArc.chapterTitle || 'The main arc has reached its decisive conclusion.',
      });
    }
  }

  // Controlled Story Director updates: allow stageTruth and offscreenThreads updates,
  // but NEVER allow AI state deltas to overwrite or delete canonLocks.
  if (deltas.director_update && typeof deltas.director_update === 'object') {
    const du = deltas.director_update;
    const lockedCanon = [...(camp.director.canonLocks || [])];
    const nextDirector = normalizeDirectorBoard(
      {
        canonLocks: lockedCanon,
        ...(typeof du.stageTruth === 'string' ? { stageTruth: du.stageTruth } : {}),
        ...(Array.isArray(du.offscreenThreads) ? { offscreenThreads: du.offscreenThreads } : {}),
      },
      camp.director
    );
    nextDirector.canonLocks = lockedCanon;
    camp.director = nextDirector;
  }

  // Progress Clocks upsert & remove (cap active non-completed clocks at 4)
  if (Array.isArray(deltas.clocks_upsert) && deltas.clocks_upsert.length > 0) {
    deltas.clocks_upsert.forEach((uc) => {
      const cleanName = String(uc?.name || '').replace(/\s+/g, ' ').trim().slice(0, 64);
      if (!cleanName) return;
      const existing = camp.clocks.find((clk) => clk.name.toLowerCase() === cleanName.toLowerCase());
      const reason = String(uc.reason || '').replace(/\s+/g, ' ').trim().slice(0, 140);
      const parsedDelta = toFiniteInt(uc.filled_delta);
      const parsedFilled = toFiniteInt(uc.filled);

      if (!existing) {
        const activeCount = camp.clocks.filter((clk) => !clk.completed).length;
        if (activeCount >= 4) return;
        const segs = normalizeClockSegments(uc.segments, 6);
        const startFilled =
          parsedFilled !== null
            ? clamp(parsedFilled, 0, segs)
            : parsedDelta !== null
              ? clamp(parsedDelta, 0, segs)
              : 0;
        const created = normalizeProgressClock({
          name: cleanName,
          segments: segs,
          filled: startFilled,
          kind: uc.kind,
          trigger: uc.trigger || '',
          completed: startFilled >= segs,
          ...(startFilled > 0 ? { lastTickedTurn: camp.turnCount + 1 } : {}),
        });
        if (!created) return;
        camp.clocks.push(created);
        const color = CLOCK_KIND_COLORS[created.kind];
        pills.push({
          text: `Clock: ${created.name} ${created.filled}/${created.segments}`,
          tone: created.kind === 'opportunity' ? 'pos' : 'neg',
        });
        if (created.completed) {
          beats.push({
            id: uid('beat'),
            kind: created.kind,
            title: `CLOCK TRIGGERED · ${created.name} ${created.filled}/${created.segments}`,
            detail: created.trigger || reason || 'Countdown filled — immediate fallout triggers now.',
            clock: { filled: created.filled, segments: created.segments, color },
          });
        } else if (created.filled > 0) {
          beats.push({
            id: uid('beat'),
            kind: created.kind,
            title: `CLOCK TICKED · ${created.name} ${created.filled}/${created.segments}`,
            detail: reason || created.trigger || 'Pressure mounts in the background.',
            clock: { filled: created.filled, segments: created.segments, color },
          });
        }
      } else {
        if (uc.segments !== undefined) {
          existing.segments = normalizeClockSegments(uc.segments, existing.segments);
        }
        if (uc.kind !== undefined) {
          existing.kind = normalizeClockKind(uc.kind, existing.kind);
        }
        if (typeof uc.trigger === 'string' && uc.trigger.trim()) {
          existing.trigger = uc.trigger.replace(/\s+/g, ' ').trim().slice(0, 160);
        }
        const prevFilled = existing.filled;
        const wasCompleted = existing.completed;
        const nextFilled =
          parsedDelta !== null
            ? clamp(prevFilled + parsedDelta, 0, existing.segments)
            : parsedFilled !== null
              ? clamp(parsedFilled, 0, existing.segments)
              : clamp(prevFilled, 0, existing.segments);
        existing.filled = nextFilled;
        existing.completed = existing.filled >= existing.segments;
        if (existing.filled !== prevFilled) {
          existing.lastTickedTurn = camp.turnCount + 1;
          const diff = existing.filled - prevFilled;
          const color = CLOCK_KIND_COLORS[existing.kind];
          if (existing.completed && !wasCompleted) {
            pills.push({
              text: `Clock Triggered: ${existing.name} (${existing.filled}/${existing.segments})`,
              tone: existing.kind === 'opportunity' ? 'pos' : 'neg',
            });
            beats.push({
              id: uid('beat'),
              kind: existing.kind,
              title: `CLOCK TRIGGERED · ${existing.name} ${existing.filled}/${existing.segments}`,
              detail: existing.trigger || reason || 'Clock filled — irreversible fallout triggers now.',
              clock: { filled: existing.filled, segments: existing.segments, color },
            });
          } else {
            pills.push({
              text: `${existing.name} ${diff > 0 ? '+' : ''}${diff} (${existing.filled}/${existing.segments})`,
              tone: diff > 0 ? (existing.kind === 'opportunity' ? 'pos' : 'neg') : 'pos',
            });
            beats.push({
              id: uid('beat'),
              kind: existing.kind,
              title: `CLOCK TICKED · ${existing.name} ${existing.filled}/${existing.segments}`,
              detail: reason || existing.trigger || (diff > 0 ? 'The countdown advances.' : 'You bought precious time.'),
              clock: { filled: existing.filled, segments: existing.segments, color },
            });
          }
        }
      }
    });
  }

  if (Array.isArray(deltas.clocks_remove) && deltas.clocks_remove.length > 0) {
    deltas.clocks_remove.forEach((rawName) => {
      const needle = String(rawName || '').trim().toLowerCase();
      if (!needle) return;
      let idx = camp.clocks.findIndex((clk) => clk.name.toLowerCase() === needle);
      if (idx < 0) {
        idx = camp.clocks.findIndex((clk) => clk.name.toLowerCase().includes(needle));
      }
      if (idx >= 0) {
        const [removed] = camp.clocks.splice(idx, 1);
        pills.push({ text: `-Clock: ${removed.name}`, tone: '' });
      }
    });
  }

  // Anti-drift scene synchronization: preserve established facts when staying in the same room,
  // and clear stale NPCs when transitioning to a new location without explicit present_npcs.
  if (movedLocation && !(deltas.scene && Array.isArray(deltas.scene.present_npcs))) {
    camp.sceneState.presentNpcs = [];
  }
  if (deltas.scene && typeof deltas.scene === 'object') {
    if (Array.isArray(deltas.scene.present_npcs)) {
      const cleanedNpcs = Array.from(
        new Set(
          deltas.scene.present_npcs
            .map((s) => String(s || '').trim())
            .filter(Boolean)
        )
      ).slice(0, 8);
      camp.sceneState.presentNpcs = cleanedNpcs;
    }
    if (typeof deltas.scene.objective === 'string' && deltas.scene.objective.trim()) {
      camp.sceneState.objective = deltas.scene.objective.trim().slice(0, 140);
    }
    if (Array.isArray(deltas.scene.facts)) {
      const incoming = deltas.scene.facts
        .map((f) => String(f || '').trim())
        .filter(Boolean);
      if (incoming.length > 0) {
        if (movedLocation || incoming.length >= 3) {
          const seen = new Set<string>();
          camp.sceneState.facts = incoming
            .filter((f) => {
              const key = f.toLowerCase();
              if (seen.has(key)) return false;
              seen.add(key);
              return true;
            })
            .slice(0, 6);
        } else {
          // Same location & 1-2 incremental facts: merge with recent canon facts instead of wiping them
          const merged: string[] = [];
          const seen = new Set<string>();
          for (const f of [...(camp.sceneState.facts || []), ...incoming]) {
            const clean = String(f || '').trim();
            if (!clean) continue;
            const key = clean.toLowerCase();
            if (seen.has(key)) continue;
            seen.add(key);
            merged.push(clean);
          }
          camp.sceneState.facts = merged.slice(-6);
        }
      }
    }
  }
  void prevLocationId;

  if (deltas.is_dead === true) {
    camp.status = 'DEAD';
    camp.character.harmTier = 4;
    camp.pendingRoll = null;
    camp.activeShop = null;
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

  return { pills, beats, gotMessage, diedCause };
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

export function buildCanonCheckPrompt(
  camp: Campaign,
  note: string,
  worldMd: string
): string {
  const recentTurns = camp.chat
    .filter((m) => m.role === 'gm' || m.role === 'player' || m.role === 'roll')
    .slice(-8)
    .map((m) => `[${m.role.toUpperCase()} @ ${m.time}] ${trimClean(m.text, 520)}`)
    .join('\n\n');

  const directorJson = JSON.stringify(camp.director || defaultDirectorBoard());
  const clocksSummary = (camp.clocks || []).map((clk) => ({
    name: clk.name,
    progress: `${clk.filled}/${clk.segments}`,
    kind: clk.kind,
    completed: Boolean(clk.completed),
    trigger: clk.trigger,
  }));
  const npcsSummary = (camp.npcs || []).slice(0, 10).map((n) => ({
    name: n.name,
    role: n.role,
    locationId: n.locationId || null,
    location: n.location || '',
    attitude: clampNpcAttitude(n.attitude, 0),
    status: n.status || 'ALIVE',
    wants: n.wants || '',
    knowsAboutPC: n.knowsAboutPC || '',
  }));
  const looseEndsSummary = (camp.looseEnds || [])
    .filter((le) => le.status !== 'PAID_OFF')
    .map((le) => ({
      title: le.title,
      status: le.status,
      locationId: le.locationId || null,
      detail: le.detail,
    }));
  const worldExcerpt = trimClean(worldMd || camp.worldMd || '', 4500);
  const playerFocus = note.trim() ? `\nPLAYER FOCUS NOTE: ${note.trim()}` : '';

  return `CANON CONTINUITY AUDIT (/canon_check):${playerFocus}

PINNED DIRECTOR BOARD (canonLocks are unbreakable):
${directorJson}

CURRENT CLOCK & DAYLIGHT:
${formatClock(camp.clock)} — ${getDaylightBand(camp.clock.minutes)}

ACTIVE PROGRESS CLOCKS:
${JSON.stringify(clocksSummary)}

TRACKED NPCS & LOCATIONS:
${JSON.stringify(npcsSummary)}

ACTIVE LOOSE ENDS:
${JSON.stringify(looseEndsSummary)}

RECENT 8 CHAT TURNS TO AUDIT:
${recentTurns || '(No prior turns yet)'}

CANONICAL WORLD GUIDE REFERENCE:
${worldExcerpt}

REQUIRED OUTPUT (start Line 1 with <<<NARRATE>>>, pending_roll: null):
1. Audit the recent turns against canonLocks, stageTruth, clock/daylight, active clocks, and tracked NPCs; list any contradictions or dropped threads in 2-3 crisp bullet points (or state clearly if continuity is already solid).
2. Write 1 short paragraph smoothly stitching the current scene back onto canonical rails WITHOUT erasing any of the player's earned victories, loot, or progress.
3. Inside <<<STATE>>>, emit clean corrective state_deltas (set_time for clock alignment, director_update for stageTruth/offscreenThreads, npcs_upsert for dropped/misplaced NPCs, clocks_upsert for clock alignment, or item/injury cleanup) plus 3 normal next-step choices.`;
}

export const WORLD_FORGE_TONES = [
  'Gritty & Grounded',
  'Heroic & Pulpy',
  'Dark & Tactical',
  'Weird & Mysterious',
] as const;

export type WorldForgeTone = (typeof WORLD_FORGE_TONES)[number];

export function buildWorldForgePrompt(
  pitch: string,
  tone: string,
  scope: CampaignScope = 'sandbox'
): { systemInstruction: string; userPrompt: string } {
  const cleanPitch = String(pitch || '').trim();
  const cleanTone = String(tone || WORLD_FORGE_TONES[0]).trim();
  const cleanScope = normalizeCampaignScope(scope, 'sandbox');
  const scopeMeta = CAMPAIGN_SCOPES[cleanScope];

  const worldScopeSpec: Record<CampaignScope, string> = {
    oneshot: `CAMPAIGN SCOPE — QUICK SESSION (ONE-SHOT):
- Include the exact header line \`Story Mode: ONE-SHOT\` right under the Palette line.
- ## Three Micro-Zones
  - Exactly 3 tight, connected rooms/zones inside ONE high-stakes venue in this exact format:
    1. <Zone Name> [id: <snake_case_id>] (<Role/Type>, Threat <1-4>/5, <Faction>): <POI 1>, <POI 2>. Connects: <other_id_1>, <other_id_2>.
  - All 3 micro-zones form one connected cluster designed for immediate, brisk 8-12 turn action.
- ## Notable NPCs
  - 3 urgent, on-scene NPCs (ally/hostage, obstacle/rival, target/boss) with clear motives.
- ## Immediate Crisis Hook
  - 1 urgent, in-media-res crisis launching straight into action with a decisive win/fail condition.`,
    mission: `CAMPAIGN SCOPE — MEDIUM MISSION (3-STAGE OP):
- Include the exact header line \`Story Mode: MISSION\` right under the Palette line.
- ## Mission Zones (4-5 Locations)
  - 1 safe staging hub (Threat 0/5) + 3-4 target venue zones escalating to Threat 3-4/5 in this exact format:
    1. <Zone Name> [id: <snake_case_id>] (<Role/Type>, Threat <0-5>/5, <Faction>): <POI 1>, <POI 2>, <POI 3>. Connects: <other_id_1>, <other_id_2>.
  - Ensure all 4-5 locations form one connected graph (Stage 1: Brief Prep/Gear -> Stage 2: Main Op -> Stage 3: Complication & Extraction).
- ## Notable NPCs
  - 4 key figures (handler/fixer, quartermaster/vendor with Currency 1 prices, inside contact, target/security chief).
- ## Mission Contract & Three Approaches
  - 1 clear, high-stakes contract with 3 distinct approaches (Approach A: Stealth/Infiltration, Approach B: Social/Deception, Approach C: Direct/Heavy Force) plus extraction conditions.`,
    linear: `CAMPAIGN SCOPE — LINEAR STORY (6-CHAPTER ARC):
- Include the exact header line \`Story Mode: LINEAR\` right under the Palette line so Quick Create auto-selects Linear Story.
- ## Six Chapter Locations
  - Exactly 6 sequential chapter locations escalating from Threat 0-1/5 to a Threat 4-5/5 finale in this exact format:
    1. <Chapter Location Name> [id: <snake_case_id>] (Chapter <1-6>, Threat <0-5>/5, <Faction>): <POI 1>, <POI 2>, <POI 3>. Connects: <prev_or_next_ids>.
  - Under or beside each location, specify its clear Chapter Objective and milestone stakes, weaving a recurring boss or rival across all 6 chapters.
- ## Notable NPCs
  - 4 key story figures (mentor/patron, quartermaster/vendor with Currency 1 prices, conflicted ally, and the recurring boss/rival).
- ## Chapter 1 Opening & Arc Milestones
  - Clear Chapter 1 opening hook plus a tight 6-chapter milestone roadmap leading to the climactic finale.`,
    sandbox: `CAMPAIGN SCOPE — PERSISTENT OPEN WORLD (SANDBOX):
- Include the exact header line \`Story Mode: SANDBOX\` right under the Palette line.
- ## Six Locations
  - Exactly 6 numbered, interconnected open districts in this exact format:
    1. <Location Name> [id: <snake_case_id>] (<Role/Type>, Threat <0-5>/5, <Faction>): <POI 1>, <POI 2>, <POI 3>. Connects: <other_id_1>, <other_id_2>.
  - Ensure all 6 districts form one connected graph (no isolated islands), starting with a Threat 0/5 safe hub and escalating up to Threat 3-4/5 danger zones, with rival factions and repeatable services.
- ## Notable NPCs
  - Exactly 4 memorable NPCs with distinct roles, locations, agendas, and repeatable services/prices using Currency 1.
- ## Day 1 Starting Hooks
  - Exactly 3 sharp, open-ended Day 1 hooks (Hook A, Hook B, Hook C) with clear stakes and rewards.`,
  };

  const systemInstruction = `You are a master tabletop RPG worldbuilder and systems designer.
Return ONLY valid JSON with this exact shape (no markdown fences, no commentary outside JSON):
{"rulesMd": "...", "worldMd": "..."}

CRITICAL LEAN RULES DESIGN:
- Do NOT include generic POV instructions, d100 roll-lock mechanics, modifier/outcome tables, storefront rules, or tactical combat-intent/4-tier-harm boilerplate in "rulesMd" — the Solo Engine already hardcodes all of those universal laws.
- Keep "rulesMd" crisp, genre-focused, and specific to THIS world only.

REQUIREMENTS FOR "rulesMd" (ONLY these 5 lean sections):
- Title line: "# <RULES TITLE>" + 1-sentence pitch matching the setting and tone.
- ## 1. HUD Config
  - Currency 1: <Thematic Currency Name> (<symbol>) — what it buys.
  - Currency 2: <Secondary Resource/Progress Name> (<symbol or short unit>) — how it is earned/spent.
  - Local Threat (0-5): <Thematic Local Threat Label> — what raises it locally.
  - Major Threat (0-5): <Thematic Major Threat Label> — overarching danger/escalation.
  - Comms Tab: <Thematic Comms/Journal Label> — notices, feeds, letters, or contacts.
  - Abilities Tab: <Thematic abilitiesLabel, e.g. "Runes & Schematics", "Spells & Rituals", "Cyberware & Perks", "Talents & Tricks"> — tracked character powers/techniques.
  - 3 Storage Zones: <Zone 1> | <Zone 2> | <Zone 3>.
- ## 2. 6 Core Skills
  - Exactly 6 genre-matched Core Skills starting at 40%, distribute 100 points (max 80%): list all 6 clearly with 1-line descriptions.
- ## 3. World-Specific Magic, Tech, or Abilities System
  - Explain how powers/magic/tech/runes/gadgets work in this setting (resource costs, limits, recharge rules) AND list 3 concrete Starting Abilities (Name, Category, Cost, Effect, Uses/MaxUses).
- ## 4. Starting Kit
  - Starting Currency 1 amount, 0 Currency 2, thematic equipped weapon/tool & protection, plus pack/utility essentials tailored to the setting.
- ## 5. Custom Progression Rules
  - How characters spend Currency 2 (XP/Rep/etc.) or milestones to level up skills, unlock new abilities/schematics/spells, and earn higher ranks or gear.

REQUIREMENTS FOR "worldMd":
- Title line: "# WORLD GUIDE: <EVOCATIVE WORLD NAME>" + 1-2 sentence atmospheric overview.
- "Palette: <distinct visual color palette & lighting mood description suited to the genre>"
${worldScopeSpec[cleanScope]}`;

  const userPrompt = `Forge a lean, genre-focused Solo RPG Rules file and cohesive World Guide for this concept:
Setting Pitch: ${cleanPitch}
Tone: ${cleanTone}
Campaign Scope: ${scopeMeta.label} (${scopeMeta.badge}) — ${scopeMeta.desc}

Make every detail—HUD config with custom Abilities Tab label, 6 core skills (40% base, 100 pts, max 80%), world-specific magic/tech/abilities system + 3 starting abilities, starting kit, custom progression, palette, scope-matched connected locations with [id: snake_case_id] and Connects lists, NPCs, and hooks—deeply tailored to the pitch, tone, and ${scopeMeta.label} scope. Omit generic engine boilerplate. Output ONLY valid JSON: {"rulesMd": "...", "worldMd": "..."}.`;

  return { systemInstruction, userPrompt };
}

export function parseWorldForgeOutput(rawText: string): {
  rulesMd: string;
  worldMd: string;
  worldTitle: string;
} {
  const parsed = safeParseJson<{ rulesMd?: unknown; worldMd?: unknown }>(rawText);
  const rulesMd = typeof parsed?.rulesMd === 'string' ? parsed.rulesMd.trim() : '';
  const worldMd = typeof parsed?.worldMd === 'string' ? parsed.worldMd.trim() : '';
  if (!rulesMd || rulesMd.length < 80) {
    throw new Error('Generated Rules file was empty or incomplete. Try again.');
  }
  if (!worldMd || worldMd.length < 80) {
    throw new Error('Generated World Guide was empty or incomplete. Try again.');
  }
  const worldTitle = detectActiveWorldTitle(worldMd);
  return { rulesMd, worldMd, worldTitle };
}

export function normalizeOpeningScene(
  rawScene: unknown,
  camp: Pick<Campaign, 'worldName' | 'locations' | 'character' | 'jobs' | 'npcs'>
): Campaign['sceneState'] {
  const src = rawScene && typeof rawScene === 'object' ? (rawScene as Record<string, unknown>) : null;
  const rawNpcs = Array.isArray(src?.present_npcs)
    ? src.present_npcs
    : Array.isArray(src?.presentNpcs)
      ? src.presentNpcs
      : [];
  const presentNpcs = Array.from(
    new Set(rawNpcs.map((n) => String(n || '').trim()).filter(Boolean))
  ).slice(0, 8);

  const curLoc =
    camp.locations.find((l) => l.id === camp.character.locationId) || camp.locations[0] || null;
  const firstActiveJob = camp.jobs.find((j) => j.status === 'ACTIVE');

  const rawObjective = typeof src?.objective === 'string' ? src.objective.trim() : '';
  const objective = (
    rawObjective ||
    (firstActiveJob ? firstActiveJob.title : '') ||
    (curLoc ? `Explore ${curLoc.name} and choose your opening move` : `Begin your story in ${camp.worldName}`)
  ).slice(0, 140);

  const rawFacts = Array.isArray(src?.facts)
    ? src.facts.map((f) => String(f || '').trim()).filter(Boolean)
    : [];
  const facts =
    rawFacts.length > 0
      ? rawFacts.slice(0, 6)
      : [
          curLoc
            ? `You are in ${curLoc.name} (${camp.worldName}).`
            : `Your adventure begins in ${camp.worldName}.`,
          ...(curLoc?.pois?.length ? [`Nearby: ${curLoc.pois.slice(0, 3).join(', ')}.`] : []),
        ];

  return { presentNpcs, objective, facts };
}

/* --------------------------------------------------------------------------
   CHARACTER CREATOR: RULES SKILL PARSER & POINT-BUY ALLOCATOR
   -------------------------------------------------------------------------- */
export interface RulesSkillConfig {
  base: number;
  budget: number;
  max: number;
  skillNames: string[];
}

export interface CreatorCustomSkillsState {
  enabled: boolean;
  base: number;
  budget: number;
  max: number;
  skills: SkillEntry[];
}

export const DEFAULT_FALLBACK_SKILL_NAMES: string[] = [
  'Combat & Athletics',
  'Ranged & Reflex',
  'Stealth & Infiltration',
  'Tech & Lore',
  'Perception & Survival',
  'Persuasion & Streetwise',
];

function cleanParsedSkillLabel(raw: string): string {
  return String(raw || '')
    .replace(/[*_`~]/g, '')
    .replace(/^\s*(?:\d+[.)]\s*|[-•*]\s*)/, '')
    .replace(/\s*\([^)]*\)\s*$/g, '')
    .replace(/[.。;]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseRulesSkillConfig(rulesMd: string): RulesSkillConfig {
  const src = String(rulesMd || '');
  const lines = src.split(/\r?\n/);

  // 1. Find the skill-creation line (e.g. "6 Core Skills start at 25%, distribute 100 points (max 65%): ...")
  const skillLineIdx = lines.findIndex((ln) =>
    /(?:core\s+skills|starting\s+skills|skills?\s+start(?:ing)?\s+at|distribute\s+\d+\s*(?:points?|pts?))/i.test(
      ln
    )
  );
  const skillSectionIdx = lines.findIndex((ln) =>
    /^#{1,4}\s*.*(?:core\s+skills|character\s+creation|skills)/i.test(ln)
  );

  // Build search window for numeric parameters (prefer skill creation line/section, else whole rules file)
  const paramSearchText = [
    skillLineIdx >= 0 ? lines.slice(skillLineIdx, skillLineIdx + 3).join(' ') : '',
    skillSectionIdx >= 0 ? lines.slice(skillSectionIdx, skillSectionIdx + 10).join(' ') : '',
    src,
  ].join('\n');

  const baseMatch =
    paramSearchText.match(/start(?:ing)?\s+(?:at|with)\s+(\d{1,2})\s*%/i) ||
    paramSearchText.match(/(\d{1,2})\s*%\s*base/i) ||
    paramSearchText.match(/base\s*[:=]?\s*(\d{1,2})\s*%/i);
  const budgetMatch =
    paramSearchText.match(/distribute\s+(\d{1,3})\s*(?:points?|pts?)/i) ||
    paramSearchText.match(/(\d{1,3})\s*(?:points?|pts?)\s*(?:to\s+distribute|budget|pool|point[\s-]?buy)/i) ||
    paramSearchText.match(/(?:point\s+budget|budget)\s*[:=]?\s*(\d{1,3})/i);
  const maxMatch =
    paramSearchText.match(/max(?:imum)?\s*[:=]?\s*(\d{1,2})\s*%/i) ||
    paramSearchText.match(/cap(?:ped)?\s*(?:at)?\s*[:=]?\s*(\d{1,2})\s*%/i);

  const parsedBase = baseMatch ? Number(baseMatch[1]) : 40;
  const parsedBudget = budgetMatch ? Number(budgetMatch[1]) : 100;
  const parsedMax = maxMatch ? Number(maxMatch[1]) : 80;

  const base = clamp(Number.isFinite(parsedBase) ? parsedBase : 40, 5, 70);
  const max = clamp(
    Number.isFinite(parsedMax) ? parsedMax : 80,
    Math.min(95, Math.max(base + 10, 40)),
    95
  );

  // 2. Extract skill names: Strategy A — inline comma-separated after ':' on skill creation line
  let extracted: string[] = [];
  if (skillLineIdx >= 0) {
    const targetLine = lines[skillLineIdx];
    const colonIdx = targetLine.lastIndexOf(':');
    if (colonIdx >= 0) {
      const afterColon = targetLine.slice(colonIdx + 1).trim();
      const parts = afterColon
        .split(/[,;]+/)
        .map(cleanParsedSkillLabel)
        .filter((s) => s.length >= 2 && s.length <= 42 && !/^\d+%?$/.test(s) && !/^list all/i.test(s));
      if (parts.length >= 4) {
        extracted = parts.slice(0, 6);
      }
    }
  }

  // Strategy B — bulleted or numbered list under Core Skills / Character Creation heading (e.g. World Forge output)
  if (extracted.length < 4) {
    const startIdx = skillSectionIdx >= 0 ? skillSectionIdx + 1 : skillLineIdx >= 0 ? skillLineIdx + 1 : -1;
    if (startIdx >= 0) {
      const bulletSkills: string[] = [];
      for (let i = startIdx; i < Math.min(lines.length, startIdx + 16); i++) {
        const ln = lines[i].trim();
        if (!ln) continue;
        if (/^#{1,4}\s+/.test(ln)) break;
        if (/^[-•*]\s+|^\d+[.)]\s+/.test(ln)) {
          // Strip leading bullet, then take title before ':', '—', '–', or ' - '
          const stripped = ln.replace(/^[-•*]\s+|^\d+[.)]\s+/, '').trim();
          const splitTitle = stripped.split(/\s*(?::|—|–|\s-\s)\s*/)[0] || '';
          const cleaned = cleanParsedSkillLabel(splitTitle);
          if (
            cleaned.length >= 2 &&
            cleaned.length <= 42 &&
            !/^(?:starting|currency|local|major|comms|abilities|3 storage|harm|advantage|outcomes)/i.test(
              cleaned
            )
          ) {
            bulletSkills.push(cleaned);
          }
        }
        if (bulletSkills.length >= 6) break;
      }
      if (bulletSkills.length >= 4) {
        extracted = bulletSkills.slice(0, 6);
      }
    }
  }

  const skillNames = extracted.length >= 4 ? extracted : [...DEFAULT_FALLBACK_SKILL_NAMES];
  const maxSpendable = Math.max(5, (max - base) * skillNames.length);
  const budget = clamp(Number.isFinite(parsedBudget) ? parsedBudget : 100, 5, Math.min(300, maxSpendable));

  return { base, budget, max, skillNames };
}

export function buildInitialCustomSkills(rulesMd: string): CreatorCustomSkillsState {
  const cfg = parseRulesSkillConfig(rulesMd);
  return {
    enabled: false,
    base: cfg.base,
    budget: cfg.budget,
    max: cfg.max,
    skills: cfg.skillNames.map((name) => ({ name, value: cfg.base })),
  };
}

export function getCustomSkillsSpent(state: Pick<CreatorCustomSkillsState, 'base' | 'skills'>): number {
  return state.skills.reduce((sum, sk) => sum + Math.max(0, sk.value - state.base), 0);
}

export function getCustomSkillsRemaining(
  state: Pick<CreatorCustomSkillsState, 'base' | 'budget' | 'skills'>
): number {
  return Math.max(0, state.budget - getCustomSkillsSpent(state));
}

export function adjustCustomSkill(
  state: CreatorCustomSkillsState,
  skillIndex: number,
  delta: number
): CreatorCustomSkillsState {
  if (skillIndex < 0 || skillIndex >= state.skills.length) return state;
  const remaining = getCustomSkillsRemaining(state);
  const current = state.skills[skillIndex].value;
  let nextValue = current;
  if (delta > 0) {
    const allowedAdd = Math.min(delta, remaining, Math.max(0, state.max - current));
    nextValue = current + allowedAdd;
  } else if (delta < 0) {
    const allowedSub = Math.min(Math.abs(delta), Math.max(0, current - state.base));
    nextValue = current - allowedSub;
  }
  const nextSkills = state.skills.map((sk, idx) =>
    idx === skillIndex ? { ...sk, value: nextValue } : sk
  );
  return {
    ...state,
    enabled: true,
    skills: nextSkills,
  };
}

export function resetCustomSkills(state: CreatorCustomSkillsState): CreatorCustomSkillsState {
  return {
    ...state,
    enabled: false,
    skills: state.skills.map((sk) => ({ ...sk, value: state.base })),
  };
}

const ARCHETYPE_SKILL_AFFINITIES: Record<string, { primary: RegExp; secondary: RegExp; fallbackOrder: number[] }> = {
  fighter: {
    primary: /melee|brawn|blade|sword|cutlass|brawl|combat|fight|athlet|might|force|heavy|boarding|grit|weapon/i,
    secondary: /ranged|firearm|gun|rifle|flintlock|reflex|zero-g|survival|tactic|intimidation|endur/i,
    fallbackOrder: [0, 1, 4, 5, 2, 3],
  },
  rogue: {
    primary: /stealth|trap|lock|sneak|shadow|thief|infiltrat|tail|ambush|smuggl|subterfuge|sleight/i,
    secondary: /ranged|reflex|blade|percep|recon|sensor|scout|guile|agil|street|firearm/i,
    fallbackOrder: [3, 1, 4, 5, 0, 2],
  },
  mage: {
    primary: /arcana|magic|spell|rune|lore|tech|hack|net|cyber|science|eng|system|rigg|occult|ritual|xenolog|investigat|forensic|seamanship|navig/i,
    secondary: /percep|survival|medic|scholar|craft|mind|psi|ranged|sensor|guile|persuad/i,
    fallbackOrder: [2, 4, 3, 5, 1, 0],
  },
  support: {
    primary: /persuad|persuasion|guile|social|charm|talk|speech|decep|street|contact|fixer|barter|trade|negoti|parley|command|interrog|diplom|lead/i,
    secondary: /percep|investigat|lore|insight|stealth|recon|reflex|survival|arcana|tech/i,
    fallbackOrder: [5, 4, 2, 3, 1, 0],
  },
};

export function allocateSkillsFromArchetype(
  state: CreatorCustomSkillsState,
  vibeId: string
): CreatorCustomSkillsState {
  const count = state.skills.length;
  if (count === 0) return state;

  const step = state.budget % 5 === 0 ? 5 : 1;
  const allocated = state.skills.map((sk) => ({ name: sk.name, value: state.base }));
  let remaining = state.budget;

  if (vibeId === 'wildcard' || !ARCHETYPE_SKILL_AFFINITIES[vibeId]) {
    // Even balanced spread across all skills in clean steps
    let cursor = 0;
    let guard = 0;
    while (remaining > 0 && guard < 500) {
      guard++;
      const idx = cursor % count;
      cursor++;
      const room = state.max - allocated[idx].value;
      if (room <= 0) {
        if (allocated.every((s) => s.value >= state.max)) break;
        continue;
      }
      const add = Math.min(step, remaining, room);
      allocated[idx].value += add;
      remaining -= add;
    }
    return { ...state, enabled: true, skills: allocated };
  }

  const affinity = ARCHETYPE_SKILL_AFFINITIES[vibeId];
  const scored = state.skills.map((sk, idx) => {
    let score = 0;
    if (affinity.primary.test(sk.name)) score += 30;
    if (affinity.secondary.test(sk.name)) score += 12;
    // Tie-breaker using deterministic fallback preference order
    const orderRank = affinity.fallbackOrder.indexOf(idx);
    score += orderRank >= 0 ? count - orderRank : 0;
    return { idx, score };
  });
  scored.sort((a, b) => b.score - a.score);

  // Target share ratios across ranked slots (strongest bias on top 2, solid on 3rd, light on 4th)
  const shareRatios = count >= 6 ? [0.35, 0.3, 0.2, 0.1, 0.05, 0] : [0.4, 0.3, 0.2, 0.1];
  for (let rank = 0; rank < scored.length && remaining > 0; rank++) {
    const idx = scored[rank].idx;
    const ratio = shareRatios[rank] ?? 0;
    const desired = Math.round((state.budget * ratio) / step) * step;
    const room = state.max - allocated[idx].value;
    const add = Math.min(desired, remaining, room);
    if (add > 0) {
      allocated[idx].value += add;
      remaining -= add;
    }
  }

  // Distribute any rounding remainder to top-ranked skills with headroom
  let pass = 0;
  while (remaining > 0 && pass < 200) {
    pass++;
    let progressed = false;
    for (let rank = 0; rank < scored.length && remaining > 0; rank++) {
      const idx = scored[rank].idx;
      const room = state.max - allocated[idx].value;
      if (room > 0) {
        const add = Math.min(step, remaining, room);
        allocated[idx].value += add;
        remaining -= add;
        progressed = true;
      }
    }
    if (!progressed) break;
  }

  return {
    ...state,
    enabled: true,
    skills: allocated,
  };
}

export function buildCustomSkillsBootstrapBlock(skills: SkillEntry[] | null | undefined): string {
  if (!Array.isArray(skills) || skills.length === 0) return '';
  const summary = skills.map((s) => `${s.name}: ${s.value}%`).join(', ');
  return `\nPLAYER-CHOSEN STARTING SKILLS (EXACT POINT-BUY — MUST USE THESE EXACT SKILL NAMES AND VALUES, AND REFLECT THESE STRENGTHS IN THE OPENING SCENE): ${summary}`;
}

export function applyCustomSkillsOverride(
  character: CharacterSheet,
  customSkills: SkillEntry[] | null | undefined
): CharacterSheet {
  if (!Array.isArray(customSkills) || customSkills.length === 0) return character;
  return {
    ...character,
    skills: customSkills.map((sk) => ({
      name: String(sk.name || 'Skill').trim() || 'Skill',
      value: clamp(Math.round(Number(sk.value) || 40), 5, 95),
    })),
  };
}
