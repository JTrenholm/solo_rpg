import { DEFAULT_RULES_MD, THEME_PRESETS } from './defaults';
import type {
  Campaign,
  CampaignManifest,
  HudConfig,
  LocationBiome,
  LocationNode,
  MoodLightingKey,
  ThemeFontStyle,
  ThemePalette,
  WorldGenre,
} from './types';

export interface ActiveMoodInfo {
  key: Exclude<MoodLightingKey, 'auto'>;
  label: string;
  sublabel: string;
  isNight: boolean;
  timeOfDay: 'dawn' | 'day' | 'dusk' | 'night';
  isAuto: boolean;
}

export interface ParsedWorldGuide {
  worldName: string;
  genre: WorldGenre;
  theme: ThemePalette;
  hudConfig: HudConfig;
  locations: LocationNode[];
  manifest: CampaignManifest;
}

export function inferWorldGenre(
  worldMd = '',
  worldName = '',
  locations?: LocationNode[]
): WorldGenre {
  const locBlob = (locations || [])
    .map((l) => `${l.name} ${l.subtitle} ${l.faction} ${(l.pois || []).join(' ')}`)
    .join(' ');
  const text = `${worldName}\n${worldMd}\n${locBlob}`.toLowerCase();

  const scores: Record<WorldGenre, number> = {
    fantasy: 0,
    cyberpunk: 0,
    scifi: 0,
    noir: 0,
    wasteland: 0,
    maritime: 0,
  };

  const countMatches = (re: RegExp) => (text.match(re) || []).length;

  scores.cyberpunk +=
    countMatches(
      /\b(cyberpunk|megacorp|cyberware|netrunner|ripperdoc|arcology|holo|wetware|black-ice|sprawl|mag-rail|neon|chrome|hacker|corp|syndicate|drone|substation|street runner|eurodollar|eddies|nuyen)\b/g
    ) * 3;

  scores.scifi +=
    countMatches(
      /\b(starship|orbital|nebula|asteroid|sector|jump-gate|freighter|star system|cryo|airlock|reactor|precursor|singularity|exo-|space station|galaxy|hyperdrive|colony|planet|moon|void-watcher|star-bar|spaceship|laser|mars|lunar)\b/g
    ) * 3;

  scores.noir +=
    countMatches(
      /\b(noir|detective|precinct|speakeasy|jazz|194\d|193\d|192\d|195\d|alderman|private eye|homicide|tenement|mob|mafia|gangster|prohibition|bootlegger|syndicate boss|manor|trenchcoat|gumshoe|rail yard|streetlamp|chicago|new york|dollar|dollars)\b/g
    ) * 3;

  scores.wasteland +=
    countMatches(
      /\b(wasteland|apocalypse|post-apocalyptic|mutant|rad|radiation|scrap|raider|bunker|fallout|ruined highway|scavenger|badlands|rust-belt|oasis|dust bowl|bottlecaps|caps|nuclear|irradiated)\b/g
    ) * 3;

  scores.maritime +=
    countMatches(
      /\b(pirate|archipelago|galleon|schooner|corsair|atoll|kraken|reef|high seas|brigantine|privateer|nautical|buccaneer|lighthouse|sea-chart|island chain|doubloon|doubloons|frigate|captain)\b/g
    ) * 3;

  scores.fantasy +=
    countMatches(
      /\b(dungeon|goblin|kobold|tavern|apothecary|blacksmith|dragon|wizard|arcane|elf|dwarf|dwarven|sword|crypt|keep|village|wayshrine|potion|quest|magic|rune|fantasy|knight|sunken keep|guild|kingdom|sorcerer|castle)\b/g
    ) * 2;

  let best: WorldGenre = 'fantasy';
  let bestScore = 0;
  (Object.keys(scores) as WorldGenre[]).forEach((g) => {
    if (scores[g] > bestScore) {
      bestScore = scores[g];
      best = g;
    }
  });
  return bestScore > 0 ? best : 'fantasy';
}

export function inferFontStyleForGenre(genre: WorldGenre, worldMd = ''): ThemeFontStyle {
  const fontHint = String(worldMd || '').match(/font\s*(?:style)?\s*:\s*(serif|sans|mono)/i);
  if (fontHint) return fontHint[1].toLowerCase() as ThemeFontStyle;
  if (genre === 'cyberpunk' || genre === 'scifi') return 'mono';
  if (genre === 'fantasy' || genre === 'maritime') return 'serif';
  return 'sans';
}

export function inferWorldTheme(
  worldMd = '',
  worldName = '',
  locations?: LocationNode[]
): ThemePalette {
  const genre = inferWorldGenre(worldMd, worldName, locations);
  const fontStyle = inferFontStyleForGenre(genre, worldMd);
  const paletteLineMatch = String(worldMd || '').match(/palette\s*:\s*([^\n]+)/i);
  const paletteHint = (paletteLineMatch ? paletteLineMatch[1] : '').toLowerCase();

  let base: ThemePalette;
  if (/starlight|space|void|nebula|orbital|cosmos/.test(paletteHint)) {
    base = { ...THEME_PRESETS.starlight, name: `${worldName || 'World'} · Starlight` };
  } else if (
    /neon|cyber|magenta|terminal|holo/.test(paletteHint) ||
    (genre === 'cyberpunk' && /cyan/.test(paletteHint))
  ) {
    base = { ...THEME_PRESETS.cyber, name: `${worldName || 'World'} · Neon` };
  } else if (/crimson|noir|jazz|midnight|blood/.test(paletteHint)) {
    base = { ...THEME_PRESETS.noir, name: `${worldName || 'World'} · Noir` };
  } else if (/ember|rust|moss|wasteland|ash|desert/.test(paletteHint)) {
    base = { ...THEME_PRESETS.wasteland, name: `${worldName || 'World'} · Ember` };
  } else if (/parchment|brass|stone|gold|aged/.test(paletteHint) && genre === 'fantasy') {
    base = /torch|slate|obsidian/.test(paletteHint)
      ? { ...THEME_PRESETS.universal, name: `${worldName || 'World'} · Torchlit` }
      : { ...THEME_PRESETS.parchment, name: `${worldName || 'World'} · Parchment` };
  } else if (/sea|ocean|abyss|maritime|teal|harbor/.test(paletteHint)) {
    base = { ...THEME_PRESETS.maritime, name: `${worldName || 'World'} · Maritime` };
  } else {
    switch (genre) {
      case 'cyberpunk':
        base = { ...THEME_PRESETS.cyber, name: `${worldName || 'Sprawl'} · Neon` };
        break;
      case 'scifi':
        base = { ...THEME_PRESETS.starlight, name: `${worldName || 'Sector'} · Starlight` };
        break;
      case 'noir':
        base = { ...THEME_PRESETS.noir, name: `${worldName || 'City'} · Noir` };
        break;
      case 'wasteland':
        base = { ...THEME_PRESETS.wasteland, name: `${worldName || 'Wastes'} · Ember` };
        break;
      case 'maritime':
        base = { ...THEME_PRESETS.maritime, name: `${worldName || 'Seas'} · Maritime` };
        break;
      default:
        base = { ...THEME_PRESETS.universal, name: `${worldName || 'Realm'} · Torchlit` };
        break;
    }
  }

  return ensureWcagThemePalette({ ...base, fontStyle }, base);
}

export function inferHudConfigForGenre(genre: WorldGenre): HudConfig {
  switch (genre) {
    case 'cyberpunk':
      return {
        currency1Label: 'Credits',
        currency1Symbol: '¢',
        currency2Label: 'Rep',
        currency2Symbol: '',
        localThreatLabel: 'Heat',
        majorThreatLabel: 'Corp Alert',
        commsLabel: 'Comms',
        zones: ['Cyber / Gear', 'Stash Pack', 'Safehouse'],
      };
    case 'scifi':
      return {
        currency1Label: 'Credits',
        currency1Symbol: 'cr',
        currency2Label: 'Fuel',
        currency2Symbol: '',
        localThreatLabel: 'Alert',
        majorThreatLabel: 'Sector Threat',
        commsLabel: 'Subspace',
        zones: ['Loadout', 'Utility Pack', 'Ship Cargo'],
      };
    case 'noir':
      return {
        currency1Label: 'Cash',
        currency1Symbol: '$',
        currency2Label: 'Leads',
        currency2Symbol: '',
        localThreatLabel: 'Heat',
        majorThreatLabel: 'Syndicate',
        commsLabel: 'Casebook',
        zones: ['On Person', 'Coat / Kit', 'Office Safe'],
      };
    case 'wasteland':
      return {
        currency1Label: 'Scrap',
        currency1Symbol: 'sc',
        currency2Label: 'Water',
        currency2Symbol: '',
        localThreatLabel: 'Danger',
        majorThreatLabel: 'Storm',
        commsLabel: 'Radio',
        zones: ['Worn', 'Rucksack', 'Rig / Stash'],
      };
    case 'maritime':
      return {
        currency1Label: 'Doubloons',
        currency1Symbol: 'db',
        currency2Label: 'Infamy',
        currency2Symbol: '',
        localThreatLabel: 'Peril',
        majorThreatLabel: 'Armada',
        commsLabel: 'Logbook',
        zones: ['On Deck', 'Satchel', 'Ship Hold'],
      };
    default:
      return {
        currency1Label: 'Gold',
        currency1Symbol: 'gp',
        currency2Label: 'XP',
        currency2Symbol: '',
        localThreatLabel: 'Danger',
        majorThreatLabel: 'Doom',
        commsLabel: 'Journal',
        zones: ['Equipped', 'Backpack', 'Camp / Vault'],
      };
  }
}

function parseCurrencyToken(raw: string): { label: string; symbol: string } | null {
  const clean = raw.replace(/\*\*/g, '').trim();
  if (!clean) return null;
  // Format: "Dollars ($)" or "Gold (gp)" or "Bottlecaps (caps)"
  const paren = clean.match(/^([A-Za-z][A-Za-z0-9\s/-]{1,22})\s*\(([^)]{1,10})\)/);
  if (paren) {
    return { label: paren[1].trim().slice(0, 18), symbol: paren[2].trim().slice(0, 6) };
  }
  // Format: "$ (Dollars)" or "€ Euros"
  const symFirst = clean.match(/^([$€£¥¢₩₽₿])\s*(?:\(?([A-Za-z][A-Za-z\s]{1,18})\)?)?/);
  if (symFirst) {
    const defaultLabelMap: Record<string, string> = {
      $: 'Cash',
      '€': 'Euros',
      '£': 'Pounds',
      '¥': 'Yen',
      '¢': 'Credits',
      '₿': 'Coin',
    };
    return {
      label: (symFirst[2] || defaultLabelMap[symFirst[1]] || 'Cash').trim().slice(0, 18),
      symbol: symFirst[1],
    };
  }
  return null;
}

export function extractCustomHudConfig(
  worldMd = '',
  rulesMd = '',
  genreOverride?: WorldGenre
): HudConfig {
  const genre = genreOverride || inferWorldGenre(worldMd);
  const hud: HudConfig = { ...inferHudConfigForGenre(genre), zones: [...inferHudConfigForGenre(genre).zones] as [string, string, string] };

  const worldStr = String(worldMd || '');
  // Only scan rulesMd for overrides if user customized it away from the auto-managed default
  const isCustomRules = !isAutoManagedRulesMd(rulesMd);
  const sources = isCustomRules ? [worldStr, String(rulesMd || '')] : [worldStr];

  let explicitCurrency1 = false;
  for (const src of sources) {
    if (!explicitCurrency1) {
      const c1Line = src.match(/(?:^|\n)\s*[-*]?\s*currency\s*1?\s*:\s*([^\n—–]+)/i);
      if (c1Line) {
        const parsed = parseCurrencyToken(c1Line[1]);
        if (parsed) {
          hud.currency1Label = parsed.label;
          hud.currency1Symbol = parsed.symbol;
          explicitCurrency1 = true;
        }
      }
    }

    const c2Line = src.match(/(?:^|\n)\s*[-*]?\s*currency\s*2\s*:\s*([^\n—–]+)/i);
    if (c2Line) {
      const parsed2 = parseCurrencyToken(c2Line[1]);
      if (parsed2) {
        hud.currency2Label = parsed2.label;
        hud.currency2Symbol = parsed2.symbol;
      } else {
        const bare = c2Line[1].replace(/\*\*/g, '').split(/[—–(-]/)[0].trim();
        if (bare) hud.currency2Label = bare.slice(0, 18);
      }
    }

    const localThreatLine = src.match(/(?:^|\n)\s*[-*]?\s*local\s*threat(?:\s*\([^)]*\))?\s*:\s*([A-Za-z][A-Za-z0-9\s/-]{1,20})/i);
    if (localThreatLine) {
      hud.localThreatLabel = localThreatLine[1].split(/[—–(-]/)[0].trim().slice(0, 16);
    }

    const majorThreatLine = src.match(/(?:^|\n)\s*[-*]?\s*major\s*threat(?:\s*\([^)]*\))?\s*:\s*([A-Za-z][A-Za-z0-9\s/-]{1,20})/i);
    if (majorThreatLine) {
      hud.majorThreatLabel = majorThreatLine[1].split(/[—–(-]/)[0].trim().slice(0, 18);
    }

    const commsLine = src.match(/(?:^|\n)\s*[-*]?\s*(?:comms|journal)\s*(?:tab)?\s*:\s*([A-Za-z][A-Za-z0-9\s/-]{1,18})/i);
    if (commsLine) {
      hud.commsLabel = commsLine[1].split(/[—–(-]/)[0].trim().slice(0, 16);
    }

    const zonesLine = src.match(/(?:^|\n)\s*[-*]?\s*(?:3\s*)?(?:storage\s*)?zones\s*:\s*([^\n]+)/i);
    if (zonesLine) {
      const parts = zonesLine[1]
        .replace(/\.$/, '')
        .split(/\s*\|\s*|\s*,\s*/)
        .map((z) => z.trim())
        .filter(Boolean);
      if (parts.length >= 3) {
        hud.zones = [parts[0].slice(0, 20), parts[1].slice(0, 20), parts[2].slice(0, 20)];
      }
    }
  }

  // If no explicit Currency: line was provided, detect currency symbols/names directly inside the World Guide text
  if (!explicitCurrency1 && worldStr.trim()) {
    if (/(?:\$\s*\d|\bdollars?\b|\busd\b|\bbucks\b)/i.test(worldStr)) {
      hud.currency1Label = 'Cash';
      hud.currency1Symbol = '$';
    } else if (/(?:€\s*\d|\beuros?\b)/i.test(worldStr)) {
      hud.currency1Label = 'Euros';
      hud.currency1Symbol = '€';
    } else if (/(?:£\s*\d|\bpounds?\s+sterling\b|\bshillings?\b|\b£\b)/i.test(worldStr)) {
      hud.currency1Label = 'Pounds';
      hud.currency1Symbol = '£';
    } else if (/(?:¥\s*\d|\bnuyen\b|\byen\b)/i.test(worldStr)) {
      hud.currency1Label = /\bnuyen\b/i.test(worldStr) ? 'Nuyen' : 'Yen';
      hud.currency1Symbol = '¥';
    } else if (/\b(?:eurodollars?|eddies|\d+\s*eb)\b/i.test(worldStr)) {
      hud.currency1Label = 'Eddies';
      hud.currency1Symbol = 'eb';
    } else if (/\b(?:bottle\s*caps?|caps)\b/i.test(worldStr) && /\b(wasteland|fallout|bunker|rad|scrap|vault)\b/i.test(worldStr)) {
      hud.currency1Label = 'Caps';
      hud.currency1Symbol = 'caps';
    } else if (/\b(?:star\s+credits?|credits?|\d+\s*cr)\b/i.test(worldStr)) {
      hud.currency1Label = 'Credits';
      hud.currency1Symbol = 'cr';
    } else if (/\b(?:doubloons?|pieces\s+of\s+eight)\b/i.test(worldStr)) {
      hud.currency1Label = 'Doubloons';
      hud.currency1Symbol = 'db';
    } else if (/\b(?:gold\s+pieces?|\d+\s*gp\b|\bgold\s+crowns?)\b/i.test(worldStr)) {
      hud.currency1Label = 'Gold';
      hud.currency1Symbol = 'gp';
    } else if (/\b(?:silver\s+pieces?|\d+\s*sp\b|\bsilver\s+stags?)\b/i.test(worldStr)) {
      hud.currency1Label = 'Silver';
      hud.currency1Symbol = 'sp';
    }
  }

  return hud;
}

const AUTO_RULES_MARKER = '<!-- AUTO_ADAPTED_RULES -->';

export function isAutoManagedRulesMd(rulesMd = ''): boolean {
  const clean = String(rulesMd || '').trim();
  if (!clean) return true;
  if (clean.startsWith(AUTO_RULES_MARKER)) return true;
  if (clean === DEFAULT_RULES_MD.trim()) return true;
  if (clean.startsWith('# CLASSIC DUNGEON CRAWL: SIMPLE SOLO RPG RULES')) return true;
  return false;
}

export function buildWorldAdaptedRulesMd(
  worldName: string,
  genre: WorldGenre,
  hud: HudConfig
): string {
  if (genre === 'fantasy' && hud.currency1Symbol.toLowerCase() === 'gp' && hud.currency1Label === 'Gold') {
    return DEFAULT_RULES_MD;
  }

  const c1Fmt = hud.currency1Symbol ? `${hud.currency1Label} (${hud.currency1Symbol})` : hud.currency1Label;
  const c2Fmt = hud.currency2Symbol ? `${hud.currency2Label} (${hud.currency2Symbol})` : hud.currency2Label;

  const genreSpec: Record<
    WorldGenre,
    {
      subtitle: string;
      skills: string;
      kit: string;
      harmHeal: string;
      startingAmt: string;
    }
  > = {
    cyberpunk: {
      subtitle: 'A razor-sharp cyberpunk solo ruleset built for netrunning, street deals, chrome loadouts, and d100 skill locks.',
      skills: 'Firearms & Reflex, Close Combat, Hacking & Netrunning, Stealth & Infiltration, Tech & Cyberware, Streetwise & Fixer',
      kit: `Starting Kit (Street Tier 1): 150 ${hud.currency1Symbol || hud.currency1Label}, 0 ${hud.currency2Label}, sidearm & armored jacket (${hud.zones[0]}); ${hud.zones[1]}: Burner Deck, Trauma Stim (clears Wounded), Lock-Bypass Kit, Commlink.`,
      harmHeal: 'Harm: 0 OK, 1 Scuffed (clears on breather), 2 Wounded (-15%, cleared by Trauma Stim or Ripperdoc), 3 Critical (-35%, needs emergency Ripperdoc), 4 Flatlined.',
      startingAmt: '150',
    },
    scifi: {
      subtitle: 'A frontier space-opera solo ruleset built for orbital salvage, ship operations, diplomacy, and transparent d100 checks.',
      skills: 'Zero-G & Firearms, Piloting & Helm, Engineering & Systems, Stealth & Sensors, Xenology & Recon, Negotiation & Trade',
      kit: `Starting Kit (Crew Tier 1): 200 ${hud.currency1Symbol || hud.currency1Label}, 2 ${hud.currency2Label}, vac-suit & stun pistol (${hud.zones[0]}); ${hud.zones[1]}: Multi-Scanner, Med-Gel Injector (clears Wounded), Mag-Tether, Comms Beacon.`,
      harmHeal: 'Harm: 0 OK, 1 Scuffed (clears on rest), 2 Wounded (-15%, cleared by Med-Gel or Medbay), 3 Critical (-35%, needs urgent Medbay), 4 Down.',
      startingAmt: '200',
    },
    noir: {
      subtitle: 'A hardboiled investigative solo ruleset built for clues, alibis, back-alley tension, and gritty d100 checks.',
      skills: 'Brawling & Grit, Firearms & Reflex, Investigation & Forensics, Stealth & Tail, Streetwise & Contacts, Persuasion & Interrogation',
      kit: `Starting Kit (Gumshoe Tier 1): 45 ${hud.currency1Symbol || hud.currency1Label}, 0 ${hud.currency2Label}, snub revolver & trenchcoat (${hud.zones[0]}); ${hud.zones[1]}: Notebook & Pencil, Lockpicks, Flask & Bandages (clears Scuffed), Press Pass / PI License.`,
      harmHeal: 'Harm: 0 OK, 1 Scuffed (clears after a night off), 2 Wounded (-15%, needs stitches/clinic & rest), 3 Critical (-35%, urgent hospital/doc), 4 Down.',
      startingAmt: '45',
    },
    wasteland: {
      subtitle: 'A harsh post-apocalyptic survival ruleset built for scavenging, radiation hazards, factions, and d100 skill locks.',
      skills: 'Melee & Brawn, Rifles & Reflex, Jury-Rigging & Tech, Stealth & Ambush, Wasteland Survival, Barter & Intimidation',
      kit: `Starting Kit (Scavenger Tier 1): 40 ${hud.currency1Symbol || hud.currency1Label}, 3 ${hud.currency2Label}, scrap rifle & patched leather (${hud.zones[0]}); ${hud.zones[1]}: Canteen, Field Medkit (clears Wounded), Crowbar, Flare.`,
      harmHeal: 'Harm: 0 OK, 1 Scuffed (clears on camp rest), 2 Wounded (-15%, cleared by Medkit or settlement doc), 3 Critical (-35%, urgent surgery), 4 Down.',
      startingAmt: '40',
    },
    maritime: {
      subtitle: 'A high-seas adventure ruleset built for boarding actions, island exploration, smuggling, and d100 skill checks.',
      skills: 'Cutlass & Boarding, Flintlock & Reflex, Seamanship & Sailing, Stealth & Smuggling, Navigation & Lore, Parley & Command',
      kit: `Starting Kit (Deckhand Tier 1): 35 ${hud.currency1Symbol || hud.currency1Label}, 0 ${hud.currency2Label}, cutlass & sea-coat (${hud.zones[0]}); ${hud.zones[1]}: Spyglass, Oil Lantern, Rum & Surgeon's Kit (clears Wounded), Grappling Hook.`,
      harmHeal:
        "Harm: 0 OK, 1 Scuffed (clears on watch rest), 2 Wounded (-15%, cleared by Surgeon's Kit or port rest), 3 Critical (-35%, urgent ship surgeon), 4 Lost at Sea.",
      startingAmt: '35',
    },
    fantasy: {
      subtitle: 'An adaptive solo tabletop ruleset tailored to this world for exploration, tactics, and transparent d100 rolls.',
      skills: 'Melee & Brawn, Ranged & Reflex, Arcana & Lore, Stealth & Traps, Survival & Perception, Persuasion & Guile',
      kit: `Starting Kit (Level 1): 25 ${hud.currency1Symbol || hud.currency1Label}, 0 ${hud.currency2Label}, starting weapon & light armor (${hud.zones[0]}); ${hud.zones[1]}: Light source, Rope/Kit, Healing Supply (clears Wounded), Rations.`,
      harmHeal: 'Harm: 0 OK, 1 Scuffed (clears on short rest), 2 Wounded (-15%, healed by tonic/magic/long rest), 3 Critical (-35%, needs urgent healing), 4 Down.',
      startingAmt: '25',
    },
  };

  const spec = genreSpec[genre];
  return `${AUTO_RULES_MARKER}
# SOLO ENGINE RULES: ${worldName.toUpperCase()}
${spec.subtitle}

## 1. App HUD & Storage Configuration
- Currency 1: ${c1Fmt} — Primary trade, gear, bribes, lodging, and services in ${worldName}.
- Currency 2: ${c2Fmt} — Tracked campaign progression or key resource.
- Local Threat (0-5): ${hud.localThreatLabel} — Immediate alertness, pursuit, or local danger.
- Major Threat (0-5): ${hud.majorThreatLabel} — Escalating world-level pressure or faction crisis.
- Comms Tab: ${hud.commsLabel} — Messages, contacts, world feed, and auto-chronicle.
- 3 Storage Zones: ${hud.zones.join(' | ')}.

## 2. Transparent d100 Skill Checks
Roll-Under Percentile (1d100). Before any risky or uncertain action, state Base Skill %, Modifiers, and Target % (clamped 5% to 95%) via the Roll Lock.
- Advantage / Clever Plan: +20% | Good Gear: +10% | Standard: +0% | Difficult: -20% | Hard: -40%.
- Outcomes: Crit Success (01-05 or <= Target/10), Clean Success (<= Target), Marginal Failure (+1 to +15: succeed at a cost or snag), Hard Failure (+16+: threat escalates), Crit Fumble (96-100: dramatic reversal).

## 3. Character Creation (Tier 1)
6 Core Skills start at 25%, distribute 100 points (max 65%): ${spec.skills}.
${spec.kit}

## 4. Tactical Combat & 4-Tier Harm
Track lighting, cover, exits, and enemy tactics. Always price goods and rewards strictly in ${c1Fmt}.
${spec.harmHeal}

## 5. GM Directives
Always narrate in SECOND PERSON ("you", "your"). Never control the player's thoughts, speech, or actions. Fail forward—never stall on a dead end.`;
}

export function adaptRulesIfAutoManaged(
  currentRulesMd: string,
  worldName: string,
  genre: WorldGenre,
  hud: HudConfig
): { rulesMd: string; adapted: boolean } {
  if (!isAutoManagedRulesMd(currentRulesMd)) {
    return { rulesMd: currentRulesMd, adapted: false };
  }
  return {
    rulesMd: buildWorldAdaptedRulesMd(worldName, genre, hud),
    adapted: true,
  };
}

export function inferSceneMood(
  camp: Campaign | null,
  worldMd = '',
  override: MoodLightingKey = 'auto'
): ActiveMoodInfo {
  const mins = (((camp?.clock?.minutes ?? 540) % 1440) + 1440) % 1440;
  const hour = Math.floor(mins / 60);
  const isNight = hour >= 20 || hour < 6;
  const isDusk = hour >= 17 && hour < 20;
  const isDawn = hour >= 6 && hour < 10;
  const timeOfDay: ActiveMoodInfo['timeOfDay'] = isNight
    ? 'night'
    : isDusk
      ? 'dusk'
      : isDawn
        ? 'dawn'
        : 'day';
  const timeTag = isNight ? 'Night' : isDusk ? 'Dusk' : isDawn ? 'Dawn' : 'Day';

  if (override === 'off') {
    return { key: 'off', label: 'Lighting Off', sublabel: 'Neutral', isNight, timeOfDay, isAuto: false };
  }
  if (override !== 'auto') {
    const manualMeta: Record<Exclude<MoodLightingKey, 'auto' | 'off'>, { label: string; sublabel: string }> = {
      calm: { label: 'Calm Ambient', sublabel: `${timeTag} · Manual` },
      firelight: { label: 'Firelight', sublabel: 'Warm Hearth · Manual' },
      neon: { label: 'Neon Glow', sublabel: 'City Wash · Manual' },
      stealth: { label: 'Stealth Shadow', sublabel: 'Deep Vignette · Manual' },
      tense: { label: 'High Tension', sublabel: 'Amber Alert · Manual' },
      combat: { label: 'Combat Pulse', sublabel: 'Crimson Danger · Manual' },
      starlight: { label: 'Starlight', sublabel: 'Orbital Glow · Manual' },
    };
    const m = manualMeta[override];
    return { key: override, label: m.label, sublabel: m.sublabel, isNight, timeOfDay, isAuto: false };
  }

  if (!camp) {
    return { key: 'calm', label: 'Ambient', sublabel: 'Auto · Ready', isNight: false, timeOfDay: 'day', isAuto: true };
  }

  const effectiveWorldMd = camp.worldMd || worldMd;
  const genre = inferWorldGenre(effectiveWorldMd, camp.worldName, camp.locations);
  const curLoc = camp.locations.find((l) => l.id === camp.character.locationId);

  // Use ONLY the latest GM narrative (plus the latest player message ONLY if it is newer than the last GM turn).
  // Never drag stale keywords from 2+ turns ago or lingering sceneState.facts so mood never gets stuck!
  const chat = camp.chat || [];
  let lastGmIdx = -1;
  for (let i = chat.length - 1; i >= 0; i--) {
    if (chat[i].role === 'gm') {
      lastGmIdx = i;
      break;
    }
  }
  const latestGmText = lastGmIdx >= 0 ? chat[lastGmIdx].text : '';
  const trailingPlayer =
    lastGmIdx >= 0 && lastGmIdx < chat.length - 1 && chat[chat.length - 1].role === 'player'
      ? chat[chat.length - 1].text
      : lastGmIdx < 0 && chat.length > 0
        ? chat[chat.length - 1].text
        : '';

  // Strip proper-noun inn/place names like "The Rusty Lantern" so naming a tavern doesn't trap morning scenes in Firelight
  const stripProperNouns = (s: string) =>
    s.replace(/\bthe\s+[A-Z][a-z]+\s+(?:Lantern|Torch|Flame|Shadow|Ember|Star|Neon)\b/g, '');

  const currentTurnText = stripProperNouns(`${latestGmText}\n${trailingPlayer}`).toLowerCase();
  const objectiveText = (camp.sceneState?.objective || '').toLowerCase();
  const locText = `${curLoc?.name || ''} ${curLoc?.subtitle || ''}`.toLowerCase();
  const isUnderground =
    curLoc?.biome === 'crypt' ||
    curLoc?.biome === 'volcanic' ||
    /\b(dungeon|crypt|catacomb|cavern|cave|tunnel|sewer|cellar|vault|sub-level|undergrid|bunker)\b/.test(
      `${currentTurnText} ${locText}`
    );

  // 1. Active combat ONLY when combat is genuinely active
  if (camp.combat?.active) {
    return {
      key: 'combat',
      label: 'Combat',
      sublabel: `${timeTag} · Hostiles Engaged`,
      isNight,
      timeOfDay,
      isAuto: true,
    };
  }

  // Detect explicit daylight / safe open transition in current turn so stealth/tension doesn't linger
  const openDaylightCue =
    !isNight &&
    !isUnderground &&
    /\b(morning sun|broad daylight|bright sunlight|sunny|open market|busy street|step outside into the day|dawn struggles|morning tea|clearing of fog)\b/.test(
      currentTurnText
    );

  // 2. Active Stealth — requires genuine stealth action in the CURRENT turn or an active stealth Roll Lock
  const inSafeLocation = (curLoc?.threat ?? 0) === 0;
  const activeStealthRoll = Boolean(
    camp.pendingRoll && /stealth|sneak|hide|lockpick|infiltrat|shadow|tail/i.test(camp.pendingRoll.skill)
  );
  const stealthSearchText = inSafeLocation ? currentTurnText : `${currentTurnText} ${objectiveText}`;
  const currentStealthCue =
    !openDaylightCue &&
    /\b(sneak(?:ing|s)?|crouch(?:ing|ed)?|infiltrat(?:e|ing)|slip(?:ping)?\s+past|stay(?:ing)?\s+unseen|out\s+of\s+sight|creep(?:ing)?\s+quietly|hid(?:e|ing)\s+(?:in|behind|from)|dark\s+alley|ambush(?:ing)?|hushed\s+whispers)\b/.test(
      stealthSearchText
    );

  if (activeStealthRoll || currentStealthCue) {
    return {
      key: 'stealth',
      label: 'Stealth',
      sublabel: `${timeTag} · Deep Shadows`,
      isNight,
      timeOfDay,
      isAuto: true,
    };
  }

  // 3. Explicit active Firelight (campfire, blazing hearth, torchlight in darkness/dungeons, volcanic forge)
  const explicitBlazeCue =
    /\b(campfire|crackling\s+fire|fireplace|hearthfire|blazing\s+hearth|brazier|runeforge|molten|lava|torchlight|torchlit|lit\s+torch|flickering\s+candle|candlelit|flames\s+lick|firelight)\b/.test(
      currentTurnText
    );
  const darkFireCue =
    (isNight || isDusk || isUnderground) &&
    /\b(torch|hearth|ember|forge|lantern|candle|fire)\b/.test(currentTurnText);

  if (explicitBlazeCue || darkFireCue || curLoc?.biome === 'volcanic') {
    return {
      key: 'firelight',
      label: isNight || isUnderground ? 'Firelight' : 'Hearth Glow',
      sublabel: isNight ? 'Night · Warm Flicker' : isUnderground ? 'Torchlit Depths' : 'Warm Hearth',
      isNight: isNight || isUnderground,
      timeOfDay,
      isAuto: true,
    };
  }

  // 4. Explicit Neon / Starlight cues in the current turn (or genre-native cyberpunk/scifi ambience)
  if (
    genre === 'cyberpunk' ||
    /\b(neon\s+sign|neon-lit|hologram|holo-sign|holo-billboard|neon\s+arcade|cybernetic\s+glow)\b/.test(
      currentTurnText
    )
  ) {
    return {
      key: 'neon',
      label: isNight ? 'Neon Night' : 'Neon Sprawl',
      sublabel: `${timeTag} · Electric Haze`,
      isNight,
      timeOfDay,
      isAuto: true,
    };
  }

  if (
    genre === 'scifi' ||
    /\b(airlock|orbital\s+window|starfield|nebula|hyperdrive|starship\s+bridge|cryo-chamber)\b/.test(
      currentTurnText
    )
  ) {
    return {
      key: 'starlight',
      label: 'Starlight',
      sublabel: `${timeTag} · Orbital Glow`,
      isNight,
      timeOfDay,
      isAuto: true,
    };
  }

  // 5. High Tension — active non-stealth Roll Lock, urgent scene danger, or high threat outside safe hubs
  const inSafeHub = (curLoc?.threat ?? 0) === 0;
  const urgentCue = /\b(alarm|sirens|cornered|surrounded|footsteps\s+closing|drawn\s+steel|gunfire|spotted\s+you|countdown|trapped)\b/.test(
    currentTurnText
  );
  const highThreat =
    !inSafeHub &&
    (camp.character.localThreat >= 3 ||
      camp.character.majorThreat >= 4 ||
      (curLoc?.threat ?? 0) >= 3);

  if (camp.pendingRoll || urgentCue || highThreat || (!inSafeHub && camp.character.harmTier >= 3)) {
    const reason = camp.pendingRoll
      ? 'Stakes High'
      : camp.character.harmTier >= 3
        ? 'Critical Condition'
        : `${camp.hudConfig.localThreatLabel} ${Math.max(camp.character.localThreat, curLoc?.threat || 0)}/5`;
    return {
      key: 'tense',
      label: 'Tense',
      sublabel: `${timeTag} · ${reason}`,
      isNight,
      timeOfDay,
      isAuto: true,
    };
  }

  // 6. Time-of-day & genre-aware ambient defaults (never stuck!)
  if (isNight) {
    if (genre === 'noir') {
      return {
        key: 'stealth',
        label: 'Midnight Noir',
        sublabel: 'Night · Fog & Lamplight',
        isNight: true,
        timeOfDay,
        isAuto: true,
      };
    }
    return {
      key: 'calm',
      label: 'Night Watch',
      sublabel: curLoc?.name ? `Night · ${curLoc.name}` : 'Moonlit Night',
      isNight: true,
      timeOfDay,
      isAuto: true,
    };
  }

  return {
    key: 'calm',
    label: isDusk ? 'Golden Dusk' : isDawn ? 'Dawn Light' : 'Daylight',
    sublabel: curLoc?.name || 'Exploring',
    isNight: false,
    timeOfDay,
    isAuto: true,
  };
}

function slugifyId(name: string, idx: number): string {
  const s = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 24);
  return s || `loc_${idx + 1}`;
}

function inferBiomeForParsedLoc(blob: string, genre: WorldGenre): LocationBiome {
  const t = blob.toLowerCase();
  if (genre === 'cyberpunk' || genre === 'noir') {
    if (/dock|pier|harbor|port|waterfront|river|canal/.test(t)) return 'coast';
    if (/under|sewer|sub-level|cellar|vault|crypt|tunnel/.test(t)) return 'crypt';
    if (/spire|tower|arcology|estate|manor|hilltop|sky/.test(t)) return 'mountain';
    return 'urban';
  }
  if (genre === 'scifi') {
    if (/belt|asteroid|crater|moon|ice|cryo/.test(t)) return 'mountain';
    if (/hulk|wreck|derelict|ruin|beacon|gate|singularity/.test(t)) return 'ruins';
    if (/station|port|hub|relay|outpost|dome/.test(t)) return 'urban';
    return 'hills';
  }
  if (/ember|volcan|lava|forge|magma|cinder|ash/.test(t)) return 'volcanic';
  if (/crypt|tomb|flood|sewer|catacomb|cavern|depths|under/.test(t)) return 'crypt';
  if (/keep|gatehouse|ruin|fortress|citadel|castle|tower|temple/.test(t)) return 'ruins';
  if (/bridge|river|ford|creek|marsh|swamp|lake/.test(t)) return 'river';
  if (/wood|forest|pine|grove|trail|jungle/.test(t)) return 'forest';
  if (/peak|mount|crag|summit|spire|cliff/.test(t)) return 'mountain';
  if (/coast|harbor|port|bay|dock|sea|island/.test(t)) return 'coast';
  if (/desert|dune|waste|badland|canyon|scrap/.test(t)) return 'desert';
  if (/village|town|haven|hamlet|outpost|camp/.test(t)) return 'village';
  if (/city|district|sector|plaza|arcade|sprawl/.test(t)) return 'urban';
  return 'hills';
}

function extractTitleFromWorldMd(md: string): string {
  const headingMatch = md.match(/^#\s*(?:WORLD GUIDE:\s*|SETTING:\s*|CAMPAIGN:\s*)?(.+)$/im);
  if (headingMatch) return headingMatch[1].replace(/\*\*/g, '').trim().slice(0, 48);
  const firstLine = md
    .split(/\r?\n/)
    .map((l) => l.trim())
    .find((l) => l.length > 2 && !/^[-*#]/.test(l));
  if (firstLine) {
    const beforePeriod = firstLine.split(/[.!?—–]/)[0].trim();
    if (beforePeriod.length <= 44) return beforePeriod;
    return `${beforePeriod.slice(0, 40).trim()}…`;
  }
  return 'Custom World';
}

export function buildManifestFromParsed(
  worldName: string,
  theme: ThemePalette,
  hudConfig: HudConfig,
  locations: LocationNode[]
): CampaignManifest {
  return {
    worldName,
    theme: {
      bg: theme.bg,
      surface: theme.surface,
      text: theme.text,
      accent: theme.accent,
      danger: theme.danger,
      fontStyle: theme.fontStyle || 'sans',
    },
    hudConfig,
    map: locations.map((loc) => ({
      id: loc.id,
      name: loc.name,
      x: loc.x,
      y: loc.y,
      connections: [...(loc.connections || [])],
      status: loc.status || loc.surveillance || 'Explorable',
      description: loc.description || loc.subtitle || '',
      faction: loc.faction,
      threat: loc.threat,
      pois: [...(loc.pois || [])],
    })),
  };
}

export function parseWorldGuideLocations(worldMd: string, rulesMd = ''): ParsedWorldGuide {
  const md = String(worldMd || '').trim();
  const worldName = extractTitleFromWorldMd(md);
  const genre = inferWorldGenre(md, worldName);
  const hudConfig = extractCustomHudConfig(md, rulesMd, genre);

  const lines = md.split(/\r?\n/);
  const parsed: LocationNode[] = [];

  let inLocationsSection = false;
  let inNonLocationSection = false;

  const pushParsedLine = (rawBody: string) => {
    let body = rawBody.trim();
    if (!body) return;

    // Extract Connects: ...
    let connections: string[] = [];
    const connMatch = body.match(/connects?\s*(?:to)?\s*:\s*([^.;\n]+)/i);
    if (connMatch) {
      connections = connMatch[1]
        .split(/[,|]+/)
        .map((s) => s.trim().toLowerCase().replace(/[^a-z0-9_-]/g, ''))
        .filter(Boolean);
      body = body.replace(connMatch[0], '').trim();
    }

    // Extract [id: foo]
    let id = '';
    const idMatch = body.match(/\[id\s*:\s*([a-z0-9_-]+)\]/i);
    if (idMatch) {
      id = idMatch[1].trim().toLowerCase();
      body = body.replace(idMatch[0], '').trim();
    }

    // Split before/after colon or em-dash for POIs / subtitle
    let headerPart = body;
    let detailPart = '';
    const colonIdx = body.indexOf(':');
    const dashMatch = body.match(/\s+[—–-]\s+/);
    if (colonIdx > 0 && (!dashMatch || (dashMatch.index !== undefined && colonIdx < dashMatch.index))) {
      headerPart = body.slice(0, colonIdx).trim();
      detailPart = body.slice(colonIdx + 1).replace(/\.$/, '').trim();
    } else if (dashMatch && dashMatch.index !== undefined && dashMatch.index > 2) {
      headerPart = body.slice(0, dashMatch.index).trim();
      detailPart = body.slice(dashMatch.index + dashMatch[0].length).replace(/\.$/, '').trim();
    }

    // Extract parenthetical metadata (Safe Hub, Threat 2/5, Faction Name)
    let subtitle = '';
    let threat = 1;
    let faction = 'Independent';
    const parenMatch = headerPart.match(/\(([^)]+)\)/);
    if (parenMatch) {
      const metaParts = parenMatch[1].split(',').map((p) => p.trim()).filter(Boolean);
      headerPart = headerPart.replace(parenMatch[0], '').trim();
      for (const mp of metaParts) {
        const tm = mp.match(/(?:threat|danger|heat|alert|peril)\s*(\d)/i);
        if (tm) {
          threat = Math.max(0, Math.min(5, parseInt(tm[1], 10)));
        } else if (/safe\s*(?:hub|haven|zone|precinct)/i.test(mp)) {
          subtitle = mp;
          threat = 0;
        } else if (!subtitle) {
          subtitle = mp;
        } else {
          faction = mp;
        }
      }
    }

    // Also allow "Threat X/5" in detailPart if not in parens
    if (detailPart) {
      const detailThreat = detailPart.match(/(?:threat|danger|heat|alert|peril)\s*(\d)(?:\s*\/\s*5)?/i);
      if (detailThreat) {
        threat = Math.max(0, Math.min(5, parseInt(detailThreat[1], 10)));
      }
    }

    const name = headerPart.replace(/\*\*/g, '').replace(/\.$/, '').trim().slice(0, 48);
    if (!name || /^(palette|currency|tone|rules|theme|font|starting|hook|note)/i.test(name)) return;
    if (!id) id = slugifyId(name, parsed.length);

    const pois = detailPart
      ? detailPart
          .split(/[,;]+/)
          .map((p) => p.replace(/\.+$/, '').trim())
          .filter((p) => p.length > 1 && p.length <= 44)
          .slice(0, 5)
      : [];

    const biome = inferBiomeForParsedLoc(`${name} ${subtitle} ${faction} ${detailPart}`, genre);
    const status = threat >= 3 ? 'High Alert' : threat >= 1 ? 'Patrolled' : 'Safe Hub';
    parsed.push({
      id,
      name,
      subtitle: subtitle || detailPart || `${faction} territory.`,
      description: detailPart || subtitle || `${faction} territory.`,
      status,
      x: 50,
      y: 33,
      biome,
      faction,
      threat,
      surveillance: status,
      connections,
      pois,
    });
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;

    // Detect ## section headings
    if (/^##\s+/i.test(line)) {
      const heading = line.toLowerCase();
      const isLocHeading =
        /location|district|region|system|sector|precinct|zone|place|island|settlement|map|cit|landmark|area|territory/.test(
          heading
        ) && !/npc|character|hook|faction|rule|quest|currency|gear|item/.test(heading);
      inLocationsSection = isLocHeading;
      inNonLocationSection = !isLocHeading;
      continue;
    }

    // Support ### Location Name headings inside a Locations section OR directly under # Title
    if (/^###\s+/.test(line)) {
      const subTitle = line.replace(/^###\s+/, '').trim();
      const lowerSub = subTitle.toLowerCase();
      if (/^(?:locations?|districts?|regions?|places?|map|sectors?|zones?)$/i.test(subTitle)) {
        inLocationsSection = true;
        inNonLocationSection = false;
      } else if (/^(?:npcs?|characters?|factions?|hooks?|rules?|quests?|currency|gear|items?|overview|tone|palette|notes?)\b/i.test(lowerSub)) {
        inLocationsSection = false;
        inNonLocationSection = true;
      } else if (inLocationsSection || !inNonLocationSection) {
        const nextLine = (lines[i + 1] || '').trim();
        const desc = nextLine && !/^#|^[-*]|\d+\./.test(nextLine) ? nextLine : '';
        pushParsedLine(desc ? `${subTitle}: ${desc}` : subTitle);
      }
      continue;
    }

    const hasExplicitId = /\[id\s*:\s*[a-z0-9_-]+\]/i.test(line);
    const hasConnectsOrThreat = /connects?\s*:|(?:threat|danger|heat|alert)\s*\d/i.test(line);
    const itemMatch = line.match(/^(?:\*\*)?(?:\d+\.|[-*•])\s*(.+)$/);
    if (!itemMatch) continue;
    if (inNonLocationSection && !hasExplicitId && !hasConnectsOrThreat) continue;
    if (!inLocationsSection && !hasExplicitId && !hasConnectsOrThreat) continue;

    pushParsedLine(itemMatch[1]);
  }

  // Fallback for free-form typed worlds with bulleted lines even without a "## Locations" header
  if (parsed.length === 0) {
    for (const rawLine of lines) {
      const line = rawLine.trim();
      const m = line.match(/^(?:\d+\.|[-*•])\s+(.+)$/);
      if (!m) continue;
      if (/^(currency|palette|font|tone|npc|hook|rule|theme|faction)\b/i.test(m[1])) continue;
      pushParsedLine(m[1]);
      if (parsed.length >= 6) break;
    }
  }

  // Distribute parsed coordinates cleanly across the 10..90 x 14..56 layout
  const layoutSlots: Array<[number, number]> = [
    [18, 34],
    [36, 50],
    [42, 22],
    [62, 24],
    [76, 40],
    [84, 54],
    [24, 18],
    [54, 48],
    [72, 16],
  ];

  parsed.forEach((loc, idx) => {
    const slot = layoutSlots[idx % layoutSlots.length];
    loc.x = slot[0];
    loc.y = slot[1];
  });

  // Ensure bidirectional connections and fallback chain if none provided
  const byId = new Map(parsed.map((l) => [l.id, l]));
  for (let i = 0; i < parsed.length; i++) {
    const loc = parsed[i];
    loc.connections = loc.connections.filter((cid) => cid !== loc.id && byId.has(cid));
    if (loc.connections.length === 0 && parsed.length > 1) {
      if (i > 0) loc.connections.push(parsed[i - 1].id);
      if (i < parsed.length - 1) loc.connections.push(parsed[i + 1].id);
    }
    for (const cid of loc.connections) {
      const target = byId.get(cid);
      if (target && !target.connections.includes(loc.id)) {
        target.connections.push(loc.id);
      }
    }
  }

  const theme = inferWorldTheme(md, worldName, parsed);
  const manifest = buildManifestFromParsed(worldName, theme, hudConfig, parsed);

  return {
    worldName,
    genre,
    theme,
    hudConfig,
    locations: parsed,
    manifest,
  };
}

/* --------------------------------------------------------------------------
   WCAG 2.1 CONTRAST VALIDATION & DYNAMIC MANIFEST CONVERSION
   -------------------------------------------------------------------------- */
function parseHexRgb(hex: string): [number, number, number] | null {
  const clean = String(hex || '').trim().replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(clean)) {
    return [
      parseInt(clean[0] + clean[0], 16),
      parseInt(clean[1] + clean[1], 16),
      parseInt(clean[2] + clean[2], 16),
    ];
  }
  if (/^[0-9a-f]{6}$/i.test(clean)) {
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16),
    ];
  }
  return null;
}

function rgbToHex(r: number, g: number, b: number): string {
  const c = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}

function mixHex(aHex: string, bHex: string, t: number): string {
  const a = parseHexRgb(aHex) || [18, 22, 30];
  const b = parseHexRgb(bHex) || [232, 236, 242];
  return rgbToHex(
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t
  );
}

export function relativeLuminance(hex: string): number {
  const rgb = parseHexRgb(hex);
  if (!rgb) return 0;
  const linear = rgb.map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

export function contrastRatio(fgHex: string, bgHex: string): number {
  const l1 = relativeLuminance(fgHex);
  const l2 = relativeLuminance(bgHex);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

function adjustColorForContrast(
  fgHex: string,
  bgHex: string,
  minRatio: number,
  fallbackLight = '#f1f5f9',
  fallbackDark = '#0f172a'
): string {
  const bgLum = relativeLuminance(bgHex);
  const target = bgLum < 0.45 ? fallbackLight : fallbackDark;
  if (!parseHexRgb(fgHex)) return target;
  if (contrastRatio(fgHex, bgHex) >= minRatio) return fgHex;

  for (let step = 1; step <= 12; step++) {
    const candidate = mixHex(fgHex, target, step / 12);
    if (contrastRatio(candidate, bgHex) >= minRatio) return candidate;
  }
  return target;
}

export function ensureWcagThemePalette(
  raw: {
    name?: string;
    bg?: string;
    surface?: string;
    text?: string;
    accent?: string;
    danger?: string;
    fontStyle?: 'serif' | 'sans' | 'mono';
  },
  fallback: ThemePalette = THEME_PRESETS.universal
): ThemePalette {
  const bg = parseHexRgb(raw.bg || '') ? raw.bg!.trim() : fallback.bg;
  const bgIsDark = relativeLuminance(bg) < 0.45;

  let surface = parseHexRgb(raw.surface || '') ? raw.surface!.trim() : fallback.surface;
  // Ensure surface is slightly separated from bg without clashing polarity
  if (bgIsDark && relativeLuminance(surface) > 0.35) {
    surface = mixHex(bg, '#ffffff', 0.07);
  } else if (!bgIsDark && relativeLuminance(surface) < 0.55) {
    surface = mixHex(bg, '#000000', 0.05);
  }

  const text = adjustColorForContrast(
    raw.text || fallback.text,
    surface,
    7.0,
    '#f3f5f8',
    '#111827'
  );
  const accent = adjustColorForContrast(
    raw.accent || fallback.accent,
    surface,
    4.5,
    '#fbbf24',
    '#b45309'
  );
  const danger = adjustColorForContrast(
    raw.danger || fallback.danger,
    surface,
    4.5,
    '#f87171',
    '#b91c1c'
  );
  const surfaceAlt = bgIsDark ? mixHex(surface, '#ffffff', 0.055) : mixHex(surface, '#000000', 0.045);
  const surfaceElev = bgIsDark ? mixHex(surface, '#ffffff', 0.11) : mixHex(surface, '#000000', 0.085);
  const muted = adjustColorForContrast(mixHex(text, surface, 0.38), surface, 4.5, '#cbd5e1', '#475569');
  const border = bgIsDark ? mixHex(surface, '#ffffff', 0.16) : mixHex(surface, '#000000', 0.16);
  const accent2 = adjustColorForContrast(
    bgIsDark ? '#38bdf8' : '#0369a1',
    surface,
    4.5,
    '#7dd3fc',
    '#0c4a6e'
  );
  const success = adjustColorForContrast(
    bgIsDark ? '#22c55e' : '#15803d',
    surface,
    4.5,
    '#4ade80',
    '#166534'
  );

  const fontStyle =
    raw.fontStyle === 'serif' || raw.fontStyle === 'mono' || raw.fontStyle === 'sans'
      ? raw.fontStyle
      : 'sans';

  return {
    name: String(raw.name || 'Custom Campaign Theme').slice(0, 48),
    bg,
    surface,
    surfaceAlt,
    surfaceElev,
    text,
    muted,
    accent,
    accent2,
    danger,
    success,
    border,
    fontStyle,
  };
}

export function manifestToLocations(
  manifestMap: Array<{
    id?: string;
    name?: string;
    x?: number;
    y?: number;
    connections?: string[];
    status?: string;
    description?: string;
    faction?: string;
    threat?: number;
    pois?: string[];
  }>,
  genre: WorldGenre
): LocationNode[] {
  const nodes: LocationNode[] = [];
  const seen = new Set<string>();
  const rawList = Array.isArray(manifestMap) ? manifestMap : [];

  rawList.forEach((entry, idx) => {
    const name = String(entry?.name || `Zone ${idx + 1}`).trim().slice(0, 48);
    let id = String(entry?.id || slugifyId(name, idx))
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '');
    if (!id || seen.has(id)) id = `loc_${idx + 1}`;
    seen.add(id);

    const rawX = Number(entry?.x);
    const rawY = Number(entry?.y);
    const x = Number.isFinite(rawX) ? Math.max(10, Math.min(90, Math.round(rawX))) : 18 + (idx % 3) * 30;
    const y = Number.isFinite(rawY) ? Math.max(12, Math.min(58, Math.round(rawY))) : 18 + Math.floor(idx / 3) * 24;

    const status = String(entry?.status || 'Explorable').trim().slice(0, 32);
    const description = String(entry?.description || '').trim().slice(0, 200);
    const threatNum = Number(entry?.threat);
    const threat = Number.isFinite(threatNum) ? Math.max(0, Math.min(5, Math.round(threatNum))) : 1;
    const faction = String(entry?.faction || 'Independent').trim().slice(0, 36);
    const pois = Array.isArray(entry?.pois)
      ? entry.pois.map((p) => String(p || '').replace(/\.+$/, '').trim()).filter(Boolean).slice(0, 5)
      : [];

    nodes.push({
      id,
      name,
      subtitle: description || status,
      description: description || status,
      status,
      x,
      y,
      biome: inferBiomeForParsedLoc(`${name} ${description} ${faction} ${pois.join(' ')}`, genre),
      faction,
      threat,
      surveillance: status,
      connections: Array.isArray(entry?.connections)
        ? entry.connections.map((c) => String(c || '').toLowerCase().trim()).filter(Boolean)
        : [],
      pois,
    });
  });

  // Validate bidirectional connections cleanly
  const byId = new Map(nodes.map((n) => [n.id, n]));
  nodes.forEach((loc, idx) => {
    loc.connections = loc.connections.filter((cid) => cid !== loc.id && byId.has(cid));
    if (loc.connections.length === 0 && nodes.length > 1) {
      if (idx > 0) loc.connections.push(nodes[idx - 1].id);
      if (idx < nodes.length - 1) loc.connections.push(nodes[idx + 1].id);
    }
    for (const cid of loc.connections) {
      const target = byId.get(cid);
      if (target && !target.connections.includes(loc.id)) {
        target.connections.push(loc.id);
      }
    }
  });

  return nodes;
}

