import { THEME_PRESETS } from './defaults';
import type {
  Campaign,
  HudConfig,
  LocationBiome,
  LocationNode,
  MoodLightingKey,
  ThemePalette,
  WorldGenre,
} from './types';

export interface ActiveMoodInfo {
  key: Exclude<MoodLightingKey, 'auto'>;
  label: string;
  sublabel: string;
  isNight: boolean;
}

export interface ParsedWorldGuide {
  worldName: string;
  genre: WorldGenre;
  theme: ThemePalette;
  hudConfig: HudConfig;
  locations: LocationNode[];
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
      /\b(cyberpunk|megacorp|cyberware|netrunner|ripperdoc|arcology|holo|wetware|black-ice|sprawl|mag-rail|neon|chrome|hacker|corp|syndicate|drone|substation|street runner)\b/g
    ) * 3;

  scores.scifi +=
    countMatches(
      /\b(starship|orbital|nebula|asteroid|sector|jump-gate|freighter|star system|cryo|airlock|reactor|precursor|singularity|exo-|space station|galaxy|hyperdrive|colony|planet|moon|void-watcher|star-bar)\b/g
    ) * 3;

  scores.noir +=
    countMatches(
      /\b(noir|detective|precinct|speakeasy|jazz|194\d|193\d|192\d|alderman|private eye|homicide|tenement|mob|syndicate boss|manor|trenchcoat|gumshoe|rail yard|streetlamp)\b/g
    ) * 3;

  scores.wasteland +=
    countMatches(
      /\b(wasteland|apocalypse|post-apocalyptic|mutant|rad|radiation|scrap|raider|bunker|fallout|ruined highway|scavenger|badlands|rust-belt|oasis|dust bowl)\b/g
    ) * 3;

  scores.maritime +=
    countMatches(
      /\b(pirate|archipelago|galleon|schooner|corsair|atoll|kraken|reef|high seas|brigantine|privateer|nautical|buccaneer|lighthouse|sea-chart|island chain)\b/g
    ) * 3;

  scores.fantasy +=
    countMatches(
      /\b(dungeon|goblin|kobold|tavern|apothecary|blacksmith|dragon|wizard|arcane|elf|dwarf|dwarven|sword|crypt|keep|village|wayshrine|potion|quest|magic|rune|fantasy|knight|sunken keep|guild)\b/g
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

export function inferWorldTheme(
  worldMd = '',
  worldName = '',
  locations?: LocationNode[]
): ThemePalette {
  const genre = inferWorldGenre(worldMd, worldName, locations);
  const paletteLineMatch = String(worldMd || '').match(/palette\s*:\s*([^\n]+)/i);
  const paletteHint = (paletteLineMatch ? paletteLineMatch[1] : '').toLowerCase();

  // First honor explicit palette hints if present in World Guide
  if (/starlight|space|void|nebula|orbital|cosmos/.test(paletteHint)) {
    return { ...THEME_PRESETS.starlight, name: `${worldName || 'World'} · Starlight` };
  }
  if (/neon|cyber|magenta|terminal|holo/.test(paletteHint) || (genre === 'cyberpunk' && /cyan/.test(paletteHint))) {
    return { ...THEME_PRESETS.cyber, name: `${worldName || 'World'} · Neon` };
  }
  if (/crimson|noir|jazz|midnight|blood/.test(paletteHint)) {
    return { ...THEME_PRESETS.noir, name: `${worldName || 'World'} · Noir` };
  }
  if (/ember|rust|moss|wasteland|ash|desert/.test(paletteHint)) {
    return { ...THEME_PRESETS.wasteland, name: `${worldName || 'World'} · Ember` };
  }
  if (/parchment|brass|stone|gold|aged/.test(paletteHint) && genre === 'fantasy') {
    if (/torch|slate|obsidian/.test(paletteHint)) {
      return { ...THEME_PRESETS.universal, name: `${worldName || 'World'} · Torchlit` };
    }
    return { ...THEME_PRESETS.parchment, name: `${worldName || 'World'} · Parchment` };
  }
  if (/sea|ocean|abyss|maritime|teal|harbor/.test(paletteHint)) {
    return { ...THEME_PRESETS.maritime, name: `${worldName || 'World'} · Maritime` };
  }

  switch (genre) {
    case 'cyberpunk':
      return { ...THEME_PRESETS.cyber, name: `${worldName || 'Sprawl'} · Neon` };
    case 'scifi':
      return { ...THEME_PRESETS.starlight, name: `${worldName || 'Sector'} · Starlight` };
    case 'noir':
      return { ...THEME_PRESETS.noir, name: `${worldName || 'City'} · Noir` };
    case 'wasteland':
      return { ...THEME_PRESETS.wasteland, name: `${worldName || 'Wastes'} · Ember` };
    case 'maritime':
      return { ...THEME_PRESETS.maritime, name: `${worldName || 'Seas'} · Maritime` };
    default:
      return { ...THEME_PRESETS.universal, name: `${worldName || 'Realm'} · Torchlit` };
  }
}

export function inferHudConfigForGenre(genre: WorldGenre): HudConfig {
  switch (genre) {
    case 'cyberpunk':
      return {
        currency1Label: 'Credits',
        currency1Symbol: 'cr',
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

export function inferSceneMood(
  camp: Campaign | null,
  worldMd = '',
  override: MoodLightingKey = 'auto'
): ActiveMoodInfo {
  const mins = (((camp?.clock?.minutes ?? 540) % 1440) + 1440) % 1440;
  const hour = Math.floor(mins / 60);
  const isNight = hour >= 20 || hour < 6;
  const isDusk = hour >= 17 && hour < 20;
  const timeTag = isNight ? 'Night' : isDusk ? 'Dusk' : hour < 10 ? 'Dawn' : 'Day';

  if (override === 'off') {
    return { key: 'off', label: 'Lighting Off', sublabel: 'Neutral', isNight };
  }
  if (override !== 'auto') {
    const manualMeta: Record<Exclude<MoodLightingKey, 'auto' | 'off'>, { label: string; sublabel: string }> = {
      calm: { label: 'Calm Ambient', sublabel: `${timeTag} · Balanced` },
      firelight: { label: 'Firelight', sublabel: 'Warm Hearth Flicker' },
      neon: { label: 'Neon Glow', sublabel: 'Cyan & Magenta Haze' },
      stealth: { label: 'Stealth Shadow', sublabel: 'Deep Vignette' },
      tense: { label: 'High Tension', sublabel: 'Amber Alert' },
      combat: { label: 'Combat Pulse', sublabel: 'Crimson Danger' },
      starlight: { label: 'Starlight', sublabel: 'Orbital Cold Glow' },
    };
    const m = manualMeta[override];
    return { key: override, label: m.label, sublabel: m.sublabel, isNight };
  }

  if (!camp) {
    return { key: 'calm', label: 'Ambient', sublabel: 'Ready', isNight: false };
  }

  const genre = inferWorldGenre(worldMd, camp.worldName, camp.locations);
  const curLoc = camp.locations.find((l) => l.id === camp.character.locationId);
  const recentText = [
    camp.sceneState?.objective || '',
    ...(camp.sceneState?.facts || []),
    ...camp.chat.slice(-2).map((m) => m.text),
    curLoc?.name || '',
    curLoc?.subtitle || '',
  ]
    .join(' ')
    .toLowerCase();

  // 1. Active combat always takes top priority
  if (camp.combat?.active || camp.character.harmTier >= 3) {
    return {
      key: 'combat',
      label: 'Combat',
      sublabel: camp.combat?.active ? `${timeTag} · Hostiles Engaged` : 'Critical Harm',
      isNight,
    };
  }

  // 2. Stealth cues (active sneaking/infiltration/shadows)
  if (
    /\b(sneak|stealth|shadow|shadows|crouch|hide|hiding|quietly|unseen|creep|infiltrat|slip past|ambush|dark alley)\b/.test(
      recentText
    ) ||
    (camp.pendingRoll && /stealth|sneak|hide|lockpick|infiltrat/i.test(camp.pendingRoll.skill))
  ) {
    return {
      key: 'stealth',
      label: 'Stealth',
      sublabel: `${timeTag} · Deep Shadows`,
      isNight,
    };
  }

  // 3. Genre-primary ambient lighting for Cyberpunk / Sci-Fi (unless standing beside an active fire)
  const explicitFire = /\b(campfire|fireplace|brazier|ember|flames)\b/.test(recentText);
  if (!explicitFire && genre === 'cyberpunk') {
    return {
      key: 'neon',
      label: isNight ? 'Neon Night' : 'Neon Sprawl',
      sublabel: 'Electric Haze',
      isNight,
    };
  }
  if (!explicitFire && genre === 'scifi') {
    return {
      key: 'starlight',
      label: 'Starlight',
      sublabel: 'Cold Telemetry',
      isNight,
    };
  }

  // 4. Firelight / tavern / campfire / forge / torch cues
  if (
    /\b(campfire|hearth|fireplace|torch|torchlit|lantern|brazier|ember|forge|tavern|inn|candle|firelight|flames)\b/.test(
      recentText
    ) ||
    curLoc?.biome === 'volcanic'
  ) {
    return {
      key: 'firelight',
      label: isNight ? 'Night · Firelight' : 'Hearth & Torch',
      sublabel: isNight ? 'Flickering Warmth' : 'Warm Glow',
      isNight,
    };
  }

  // 5. Scene-specific neon or starlight keywords in other genres
  if (/\b(neon|holo|arcade|megacorp|sprawl|cyber)\b/.test(recentText)) {
    return {
      key: 'neon',
      label: isNight ? 'Neon Night' : 'Neon Sprawl',
      sublabel: 'Electric Haze',
      isNight,
    };
  }

  if (/\b(airlock|orbital|starship|nebula|asteroid|cryo)\b/.test(recentText)) {
    return {
      key: 'starlight',
      label: 'Starlight',
      sublabel: 'Cold Telemetry',
      isNight,
    };
  }

  // 5. High tension / threat or pending roll
  if (
    camp.pendingRoll ||
    camp.character.localThreat >= 3 ||
    camp.character.majorThreat >= 3 ||
    (curLoc?.threat ?? 0) >= 3
  ) {
    return {
      key: 'tense',
      label: 'Tense',
      sublabel: `${timeTag} · Threat ${Math.max(camp.character.localThreat, curLoc?.threat || 0)}/5`,
      isNight,
    };
  }

  // 6. Nighttime defaults
  if (isNight) {
    return {
      key: genre === 'noir' ? 'stealth' : 'firelight',
      label: genre === 'noir' ? 'Midnight Noir' : 'Night Watch',
      sublabel: genre === 'noir' ? 'Fog & Shadows' : 'Dim Emberlight',
      isNight: true,
    };
  }

  return {
    key: 'calm',
    label: `${timeTag} Ambient`,
    sublabel: curLoc?.name || 'Exploring',
    isNight: false,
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

export function parseWorldGuideLocations(worldMd: string): ParsedWorldGuide {
  const md = String(worldMd || '').trim();
  const titleMatch = md.match(/^#\s*(?:WORLD GUIDE:\s*)?(.+)$/im);
  const worldName = titleMatch ? titleMatch[1].trim().slice(0, 48) : 'Custom World';
  const genre = inferWorldGenre(md, worldName);
  const hudConfig = inferHudConfigForGenre(genre);

  const lines = md.split(/\r?\n/);
  const parsed: LocationNode[] = [];

  // Match numbered or bulleted location definitions like:
  // "1. Neon Arcade [id: neon_arcade] (Safe Hub, Threat 0/5, Street Fixers): Noodle Bar 99, Ripperdoc. Connects: magrail_hub, dock_seven."
  // Or simpler: "1. Starport Alpha (Orbital Hub, Threat 1/5): Bar, Hangar."
  let inLocationsSection = false;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (/^##\s+/i.test(line)) {
      const heading = line.toLowerCase();
      inLocationsSection =
        /location|district|region|system|sector|precinct|zone|place|island|settlement|map|world/.test(
          heading
        ) && !/npc|character|hook|faction|rule|quest/.test(heading);
      continue;
    }

    const hasExplicitId = /\[id\s*:\s*[a-z0-9_-]+\]/i.test(line);
    const hasConnectsOrThreat = /connects\s*:|threat\s*\d/i.test(line);
    const itemMatch = line.match(/^(?:\d+\.|[-*])\s+(.+)$/);
    if (!itemMatch) continue;
    if (!inLocationsSection && !hasExplicitId && !hasConnectsOrThreat) continue;

    let body = itemMatch[1].trim();
    // Extract Connects: ...
    let connections: string[] = [];
    const connMatch = body.match(/connects?\s*:\s*([^.;\n]+)/i);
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

    // Split before/after colon for POIs / subtitle
    let headerPart = body;
    let detailPart = '';
    const colonIdx = body.indexOf(':');
    if (colonIdx > 0) {
      headerPart = body.slice(0, colonIdx).trim();
      detailPart = body.slice(colonIdx + 1).replace(/\.$/, '').trim();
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
        const tm = mp.match(/threat\s*(\d)/i);
        if (tm) {
          threat = Math.max(0, Math.min(5, parseInt(tm[1], 10)));
        } else if (!subtitle) {
          subtitle = mp;
        } else {
          faction = mp;
        }
      }
    }

    const name = headerPart.replace(/\*\*/g, '').replace(/\.$/, '').trim();
    if (!name) continue;
    if (!id) id = slugifyId(name, parsed.length);

    const pois = detailPart
      ? detailPart
          .split(/[,;]+/)
          .map((p) => p.replace(/\.+$/, '').trim())
          .filter((p) => p.length > 1 && p.length <= 44)
          .slice(0, 5)
      : [];

    const biome = inferBiomeForParsedLoc(`${name} ${subtitle} ${faction} ${detailPart}`, genre);
    parsed.push({
      id,
      name,
      subtitle: subtitle || detailPart || `${faction} territory.`,
      x: 50,
      y: 33,
      biome,
      faction,
      threat,
      surveillance: threat >= 3 ? 'High Alert' : threat >= 1 ? 'Patrolled' : 'Local Watch',
      connections,
      pois,
    });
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

  return {
    worldName,
    genre,
    theme,
    hudConfig,
    locations: parsed,
  };
}
