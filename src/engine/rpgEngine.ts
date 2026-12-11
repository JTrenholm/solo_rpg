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
  Campaign,
  CampaignScope,
  CharacterSheet,
  CombatEnemy,
  CombatState,
  DeltaPill,
  DisplayRoll,
  GameClock,
  LoreEntry,
  NarrationPov,
  ParsedTurnOutput,
  PendingRoll,
  RollModifier,
  ShopItem,
  ShopItemType,
  ShopOffer,
  SkillEntry,
  StateDeltas,
  StoryArcState,
} from './types';

export { CAMPAIGN_SCOPES, CAMPAIGN_SCOPE_ORDER };

export const PROSE_STATE_CONTRACT = `OUTPUT FORMAT (DECISION-FIRST — LINE 1 MUST ALWAYS START WITH A DECISION TAG BEFORE ANY PROSE):
- IF A ROLL IS REQUIRED (any combat, violence, defense, stealth, magic/abilities under pressure, traps, lockpicking, contested persuasion, random oracle count/timer/luck, or real risk of failure):
<<<ROLL>>>{"skill":"Exact Skill Name","dice":"1d100","mode":"under","base_pct":45,"modifiers":[{"label":"Reason","value":10}],"target_pct":55,"stakes":"Success vs failure stakes"}<<<PROSE>>>
[Write ONLY a 2-sentence freeze right BEFORE the shot, strike, or attempt lands. NEVER narrate hit/miss, damage, ability charges spent, or ammo spent yet.]
<<<STATE>>>{"choices":[],"state_deltas":{"combat":{"active":true,"range":"Close","playerCover":"Light Cover","environment":"Flickering hall","enemies":[{"name":"Guard 1","hp":2,"maxHp":2,"status":"Fresh","distance":"Close","intent":"Aiming pistol at target's position"}]}}}<<<END>>>

- IF NO ROLL IS REQUIRED (trivial/safe actions, OR when PLAYER_INPUT starts with [D100 ROLL RESOLVED], [DICE ROLL RESOLVED], or [ORACLE ROLL RESOLVED]):
<<<NARRATE>>>
[Write concise Markdown prose strictly following the active POV law above, resolving ONLY the player's input or the resolved roll. Never write the player's choices, dialogue, or internal thoughts.]
<<<STATE>>>{"choices":["Option 1","Option 2","Option 3"],"pending_roll":null,"state_deltas":{"time_minutes_elapsed":5,"scene":{"present_npcs":["Name"],"objective":"Short active goal","facts":["Key scene fact"]}}}<<<END>>>

CRITICAL PRE-ROLL RULE: NEVER deduct ammo, spend ability uses, inflict harm, or kill/wound targets during a <<<ROLL>>> turn—only apply ammo/uses/harm/combat outcomes AFTER [D100 ROLL RESOLVED] / [DICE ROLL RESOLVED] / [ORACLE ROLL RESOLVED].

OPTIONAL TOP-LEVEL "shop_offer" INSIDE <<<STATE>>> (use WHENEVER an NPC offers, shows, quotes, or sells gear, ammo, healing, or paid services):
"shop_offer":{"vendor":"Vendor Name","subtitle":"Shop / Stall Name","items":[{"name":"Item Name","price":120,"type":"item","zoneIdx":1,"qty":1,"ammo":null,"maxAmmo":null,"notes":"Mechanical effect"},{"name":"Ammo Pack","price":40,"type":"ammo","qty":1,"notes":"Refills matching weapon"},{"name":"Stitch-Up & Tonic","price":180,"type":"heal","notes":"Clears Wounded and active injuries"},{"name":"Paid Intel / Passage","price":50,"type":"service","notes":"Unlocks lead or access"}]}
Supported shop_offer item "type" values: "item" (adds to inventory), "ammo" (refills matching weapon or adds ammo), "heal" (clears Harm and injuries), "service" (narrative/intel unlock).

Optional fields inside state_deltas (include ONLY what actually changed this turn—ALL *_delta fields are RELATIVE changes, NEVER target totals):
currency1_delta, currency1_reason, currency2_delta, currency2_reason, local_threat_delta (-2 to +2), major_threat_delta (-2 to +2), location_id, harm_tier (0-4), harm_tier_delta, tier_label, is_dead (bool), cause_of_death, injuries_add:[{name,tier,penaltyPct}], injuries_remove:[name], skill_changes:[{name,delta}], items_add:[{name,zoneIdx,concealed,qty,ammo,maxAmmo,notes}], items_remove:[name], items_ammo_delta:[{name,delta,setHot}], abilities_upsert:[{name,category,cost,effect,uses,maxUses,uses_delta,notes}], abilities_remove:[name], abilities_reset_uses:true, story_arc:{mode,currentChapter,totalChapters,chapterTitle,chapterGoal,completed}, npcs_upsert:[{name,role,faction,trust_delta,status,location,debt,notes}], messages_add:[{sender,text}], scanner_add:[{headline,detail}], jobs_upsert:[{title,client,locationId,pay,status}], locations_upsert:[{id,name,subtitle,x,y,faction,threat,biome,elevationFt,connections:[existing_id],poi_add}], combat:{active,range,playerCover,environment,enemies:[{name,hp,maxHp,status,distance,intent}]}`;

export const BOOTSTRAP_JSON_CONTRACT = `Return ONLY valid JSON matching the exact setting, currency, tone, and locations described in the RULES and WORLD files (never force fantasy terms into sci-fi/noir/modern/custom worlds):
{"worldName":"","manifest":{"worldName":"","theme":{"bg":"#0c0e13","surface":"#141821","text":"#e8ecf2","accent":"#d97706","danger":"#ef4444","fontStyle":"sans"},"hudConfig":{"currency1Label":"Currency","currency1Symbol":"$","currency2Label":"Progress","currency2Symbol":"","localThreatLabel":"Threat","majorThreatLabel":"Crisis","commsLabel":"Journal","abilitiesLabel":"Abilities & Spells","zones":["Equipped","Pack","Stash"]},"map":[{"id":"loc_1","name":"","x":25,"y":36,"connections":["loc_2"],"status":"Safe Hub","description":"","faction":"","threat":0,"pois":[""]}]},"sessionTheme":{"name":"","bg":"#0c0e13","surface":"#141821","surfaceAlt":"#1b212e","surfaceElev":"#222938","text":"#e8ecf2","muted":"#8b95a7","accent":"#d97706","accent2":"#38bdf8","danger":"#ef4444","success":"#22c55e","border":"#2a3242","fontStyle":"sans"},"hudConfig":{"currency1Label":"Currency","currency1Symbol":"$","currency2Label":"Progress","currency2Symbol":"","localThreatLabel":"Threat","majorThreatLabel":"Crisis","commsLabel":"Journal","abilitiesLabel":"Abilities & Spells","zones":["Equipped","Pack","Stash"]},"character":{"name":"","alias":"","tier":"Tier 1","background":"","complication":"","currency1":25,"currency2":0,"localThreat":0,"majorThreat":0,"harmTier":0,"locationId":"loc_1","transportName":"","transportLocationId":"loc_1","skills":[{"name":"","value":40}],"injuries":[]},"inventory":[{"name":"","zoneIdx":0,"concealed":false,"qty":1,"ammo":null,"maxAmmo":null,"condition":"Good","hot":false,"notes":""}],"abilities":[{"name":"","category":"Ability","cost":"Passive","effect":"","uses":null,"maxUses":null,"notes":""}],"storyArc":{"mode":"sandbox","currentChapter":1,"totalChapters":6,"chapterTitle":"","chapterGoal":"","completed":false},"locations":[{"id":"loc_1","name":"","subtitle":"","x":25,"y":36,"faction":"","threat":1,"surveillance":"","connections":["loc_2"],"pois":[""]}],"npcs":[{"name":"","role":"","faction":"","trust":10,"status":"ALIVE","location":"","debt":"","notes":""}],"messages":[{"sender":"","text":""}],"scanner":[{"headline":"","detail":""}],"jobs":[{"title":"","client":"","locationId":"","pay":"","status":"ACTIVE","notes":""}],"openingScene":{"present_npcs":[""],"objective":"","facts":[""]},"openingChoices":["Bold first move","Clever/sneaky move","Social/gather info move"],"openingNarrative":"A punchy, immersive 2-3 paragraph opening scene strictly following the active narration perspective, dropping the protagonist right into an active moment with an NPC or immediate hook."}`;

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
  isCheckingRoll: boolean;
} {
  const { text: clean, isThinking } = stripThinkBlocks(raw);
  if (isThinking && !clean) {
    return { prose: '', inStateBlock: false, isThinking: true, isCheckingRoll: false };
  }

  let body = clean.trimStart();

  // Decision-First streaming: hide <<<ROLL>>>...<<<PROSE>>> and <<<NARRATE>>> tags with zero flashing
  if (/^<<<ROLL>>>/i.test(body)) {
    const proseTag = body.match(/<<<PROSE>>>/i);
    if (!proseTag || proseTag.index === undefined) {
      return { prose: '', inStateBlock: false, isThinking: false, isCheckingRoll: true };
    }
    body = body.slice(proseTag.index + proseTag[0].length).replace(/^\r?\n+/, '');
  } else if (/^<<<NARRATE>>>/i.test(body)) {
    body = body.replace(/^<<<NARRATE>>>\s*/i, '');
  } else if (body.length < 13 && body.startsWith('<')) {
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
    .replace(/<<<STATE>>>[\s\S]*$/i, '')
    .replace(/<<<(?:ROLL|PROSE|NARRATE|STATE|END)>>>/gi, '')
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
    text = text.replace(/^<<<NARRATE>>>\s*/i, '');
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
  combatActive: boolean;
  looksRisky: boolean;
  narrationPov?: NarrationPov;
}): string {
  const povNote =
    opts.narrationPov === 'second'
      ? 'SECOND PERSON ("you"/"your")'
      : 'STRICT 3RD PERSON using the character name and he/she/they (never "you" outside NPC dialogue)';
  if (opts.isRoll) {
    return `[D100 ROLL ALREADY RESOLVED ABOVE. Start Line 1 with <<<NARRATE>>>, narrate the immediate hit/miss outcome and consequences in ${povNote}, apply ammo/uses/harm/enemy updates in state_deltas, set pending_roll to null, and provide 3 choices. End with <<<STATE>>>...<<<END>>>.]`;
  }
  if (opts.isFixState) {
    return `[/fix_state CORRECTION: Start Line 1 with <<<NARRATE>>>, briefly acknowledge the correction in 1 sentence, apply the exact corrective changes in state_deltas (currency, items, abilities, location, injuries, NPCs, combat), set pending_roll to null, and provide 3 normal next-step choices. End with <<<STATE>>>...<<<END>>>.]`;
  }
  if (opts.combatActive || opts.looksRisky) {
    return `[MANDATORY ROLL LOCK: The player's action involves combat, violence, stealth, magic/abilities under pressure, or high risk. Line 1 MUST start with <<<ROLL>>>{...}<<<PROSE>>>. Write ONLY a 2-sentence tense freeze right BEFORE the shot/strike/attempt lands. Do NOT narrate hit/miss, do NOT deduct ammo or uses, and set choices to [].]`;
  }
  return `[DECIDE FIRST ON LINE 1: Start Line 1 with <<<ROLL>>>{...}<<<PROSE>>> if the player's action involves real risk of failure (freezing in 2 sentences right BEFORE impact with choices: []), OR start Line 1 with <<<NARRATE>>> if safe/conversational—narrate ONLY the world/NPC reaction in ${povNote} without puppeteering the player, stop, and end with <<<STATE>>>...<<<END>>>.]`;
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
    combat: { active: false, range: '', cover: '', playerCover: 'Exposed', environment: '', enemies: [] },
    activeShop: null,
    pendingRoll: null,
    chat: [],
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
  });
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
  camp.combat = normalizeCombatState(camp.combat);
  if (camp.activeShop === undefined) {
    camp.activeShop = null;
  } else if (camp.activeShop !== null) {
    camp.activeShop = normalizeShopOffer(camp.activeShop);
  }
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
  const locById = new Map(camp.locations.map((l) => [l.id, l]));
  const curLoc = locById.get(camp.character.locationId) || null;
  const presentNames = new Set((camp.sceneState?.presentNpcs || []).map((x) => x.toLowerCase()));
  const activeJobClients = new Set(
    camp.jobs
      .filter((j) => j.status === 'ACTIVE' && j.client)
      .map((j) => j.client.toLowerCase())
  );

  const nearbyNpcs = camp.npcs
    .filter(
      (n) =>
        !compactMode ||
        presentNames.has(n.name.toLowerCase()) ||
        activeJobClients.has(n.name.toLowerCase()) ||
        Boolean(n.debt && n.debt.trim()) ||
        (curLoc && (n.location || '').toLowerCase().includes(curLoc.name.toLowerCase()))
    )
    .slice(0, compactMode ? 10 : 18)
    .map((n) => ({
      name: n.name,
      role: n.role,
      trust: n.trust,
      status: n.status,
      ...(n.debt && n.debt.trim() ? { debt: n.debt.trim().slice(0, 80) } : {}),
      notes: (n.notes || '').slice(0, 90),
    }));

  const deadNpcs = camp.npcs
    .filter((n) => /^(dead|deceased|killed|slain)$/i.test(String(n.status || '').trim()))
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
    npcs: nearbyNpcs,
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
3. MANDATORY ROLL LOCK (FREEZE BEFORE IMPACT) — UNIVERSAL MULTI-DICE SYSTEM:
- DECISION-FIRST LINE 1: Any combat attack, improvised throw, block/parry, dodge, grapple, spellcast/ability under pressure, stealth attempt, trap disarm, lockpick, or contested persuasion MUST start Line 1 with \`<<<ROLL>>>{...}<<<PROSE>>>\` (with \`choices: []\`) UNLESS \`PLAYER_INPUT\` starts with \`[D100 ROLL RESOLVED]\`, \`[DICE ROLL RESOLVED]\`, or \`[ORACLE ROLL RESOLVED]\`.
- FREEZE BEFORE OUTCOME: When emitting \`pending_roll\`, write ONLY a taut 2–3 sentence setup stopping right BEFORE impact (e.g., as the blade swings down or as the projectile leaves hand). NEVER narrate whether an attack hits, misses, blocks, kills, or escapes before the player rolls, and NEVER deduct ammo, ability uses, or Harm pre-roll.
- ONE CHECK AT A TIME: Never bundle a defense and a counterattack (or two risky moves) into one turn. Pause on the first contested move, emit \`pending_roll\`, and wait for the roll.
- DEFAULT d100 ROLL-UNDER (\`"dice":"1d100","mode":"under"\`): Compute target from character sheet skill + situational modifiers, clamped 10%–95%: Ambush/Clever Setup/Prep +20%, Good Tool/Recon +15%, Minor Edge +10%, Standard 0%, Alerted/Rushed -15%, Heavy Crossfire/Exposed -30%. Outcome bands: \`<= max(5, target/10)\` Crit Success, \`<= target\` Clean Success, \`+1 to +15\` Costly Hit / Success With a Cost, \`+16+\` Hard Failure, \`96–100\` Crit Fumble.
- SPECIALTY ORACLE DICE (\`"mode":"oracle"\` with \`1d4\`, \`1d6\`, \`2d6\`, or \`1d10\`): Use when rolling random enemy counts, patrol timers, hazard severity, luck checks, or loot drops.
- COMBAT STATE: The moment hostilities break out, set \`combat.active: true\` and list current enemies in \`state_deltas.combat\` so combat tracking stays active.
- Note on Player Agency: Do NOT narrate unstated player actions, reactions, or travel. Only narrate the world/NPC setup or reaction to what the player explicitly typed.
4. COHESIVE MAP & SETTING FIDELITY: Always use this world's currency (${c1Desc}), threat meter (${camp.hudConfig.localThreatLabel}), and terminology—never slip into mismatched genres. Only move location_id along connected loc.exits (or narrate multi-hop travel). When discovering a brand-new location, add it via locations_upsert with "connections":[current_location_id] so the map stays connected and cohesive.
5. EXACT MATH: currency1_delta, currency2_delta, local_threat_delta, major_threat_delta, and harm_tier_delta are RELATIVE CHANGE ONLY—never emit a target total as a delta! Threat changes are normally -1, +1, or +2. Never double-pay (check recent_tx & done_jobs).
6. FAIRNESS: Never spawn authorities accusing the protagonist of a crime unless they committed one or threat >= 2.
7. /fix_state: If PLAYER_INPUT starts with /fix_state, briefly acknowledge the correction in 1 sentence, apply the exact corrective changes in state_deltas (currency, items, abilities, location, injuries, NPCs, combat), set pending_roll to null, and provide 3 normal next-step choices.
8. COMBAT & PROGRESSION BOOKKEEPING: Track every active enemy in state_deltas.combat.enemies with clear hp, maxHp, status (Fresh, Wounded, Staggered, Down), distance, and intent. When all enemies are down, surrendered, or escaped, set combat.active: false and award earned Currency 2 (XP/Rep) and loot deltas cleanly in state_deltas.
9. INTERACTIVE STOREFRONT LAW (NO AUTO-BUYING): NEVER deduct currency1_delta or add shop items in state_deltas when an NPC offers, shows, quotes, or recommends gear, ammo, healing, or services. ALWAYS present vendor wares using "shop_offer" inside <<<STATE>>> so the player clicks Buy buttons in the UI. Only modify currency1_delta directly for loot, quest payouts, theft, or explicit narrative bribes the player already confirmed.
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

  const elapsedMin = toFiniteInt(deltas.time_minutes_elapsed);
  if (elapsedMin !== null && elapsedMin > 0) {
    const safeMin = clamp(elapsedMin, 1, 1440);
    advanceClock(camp.clock, safeMin);
    pills.push({ text: `+${safeMin}m`, tone: '' });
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
  if (deltas.location_id) {
    const resolvedTarget = resolveLocationRef(deltas.location_id, camp.locations);
    if (resolvedTarget && c.locationId !== resolvedTarget) {
      c.locationId = resolvedTarget;
      movedLocation = true;
      const loc = camp.locations.find((l) => l.id === resolvedTarget)!;
      pills.push({ text: `Moved: ${loc.name}`, tone: '' });
    }
  }

  if (deltas.transport_location_id) {
    const resolvedTrans = resolveLocationRef(deltas.transport_location_id, camp.locations);
    if (resolvedTrans) {
      c.transportLocationId = resolvedTrans;
    }
  }

  if (deltas.tier_label) {
    c.tier = deltas.tier_label;
    pills.push({ text: `Rank: ${deltas.tier_label}`, tone: 'pos' });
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
    } else if (c.injuries.length > 0) {
      const maxInjTier = Math.max(...c.injuries.map((i) => clamp(i.tier || 1, 1, maxNonLethalHarm)));
      if (c.harmTier < maxInjTier) c.harmTier = maxInjTier;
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
      if (!npc) {
        npc = {
          id: uid('npc'),
          name: cleanName,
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
      const rawTrustDelta = toFiniteInt(u.trust_delta);
      const rawTrustSet = toFiniteInt(u.trust_set);
      if (rawTrustDelta !== null && rawTrustDelta !== 0) {
        const dt = clamp(rawTrustDelta, -35, 35);
        const before = clamp(npc.trust || 0, -100, 100);
        const after = clamp(before + dt, -100, 100);
        const actual = after - before;
        npc.trust = after;
        if (actual !== 0) {
          pills.push({
            text: `${npc.name} ${actual > 0 ? '+' : ''}${actual} trust`,
            tone: actual > 0 ? 'pos' : 'neg',
          });
        }
      } else if (rawTrustSet !== null) {
        const before = clamp(npc.trust || 0, -100, 100);
        const step = clamp(rawTrustSet - before, -35, 35);
        npc.trust = clamp(before + step, -100, 100);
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

  if (deltas.combat && typeof deltas.combat === 'object') {
    camp.combat = normalizeCombatState(deltas.combat, camp.combat);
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
    }
    if (camp.storyArc.completed && !wasCompleted) {
      const doneLabel =
        camp.storyArc.mode === 'oneshot'
          ? 'One-Shot Complete!'
          : camp.storyArc.mode === 'mission'
            ? 'Mission Complete!'
            : 'Campaign Complete!';
      pills.push({ text: doneLabel, tone: 'pos' });
    }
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
