import {
  CURRENT_SCHEMA_VERSION,
  type AppSettings,
  type Campaign,
  type CampaignScope,
  type GeminiModelId,
  type GmStyleKey,
  type ThemePalette,
} from './types';

export interface CampaignScopeDef {
  label: string;
  badge: string;
  desc: string;
  stages: number;
}

export const CAMPAIGN_SCOPES: Record<CampaignScope, CampaignScopeDef> = {
  oneshot: {
    label: 'Quick Session',
    badge: 'ONE-SHOT',
    desc: '15-30 min tight encounter (3 micro-zones, instant action, decisive ending)',
    stages: 3,
  },
  mission: {
    label: 'Medium Mission',
    badge: 'MISSION',
    desc: '1-2 hr self-contained op (Prep -> Execution -> Extraction, 4-5 zones)',
    stages: 3,
  },
  linear: {
    label: 'Linear Story',
    badge: 'STORY ARC',
    desc: '6-chapter narrative campaign with sequential milestones and finale',
    stages: 6,
  },
  sandbox: {
    label: 'Persistent World',
    badge: 'OPEN WORLD',
    desc: 'Endless living sandbox with open travel, factions, and permadeath legacy',
    stages: 0,
  },
};

export const CAMPAIGN_SCOPE_ORDER: CampaignScope[] = ['oneshot', 'mission', 'linear', 'sandbox'];

export const MODEL_OPTIONS: Array<{
  id: GeminiModelId;
  label: string;
  tier: string;
}> = [
  {
    id: 'gemini-4-hydrogen',
    label: 'Gemini 4 Flash (Hydrogen) — Free-tier friendly (Default)',
    tier: 'Free-tier friendly',
  },
  {
    id: 'gemini-3.1-flash-lite',
    label: 'Gemini 3.1 Flash-Lite — Fast & lightweight',
    tier: 'Fast / Lightweight',
  },
  {
    id: 'gemini-4-argon',
    label: 'Gemini 4 Argon — Paid frontier reasoning',
    tier: 'Paid Frontier',
  },
];

export const DEFAULT_RULES_MD = `# CLASSIC DUNGEON CRAWL: SIMPLE SOLO RPG RULES
A fast, classic D&D-inspired dungeon delving ruleset built for exploration, traps, clever tactics, treasure hunting, and smooth d100 rolls.

## 1. App HUD & Storage Configuration
- Currency 1: Gold (gp) — Weapons, armor, potions, torches, tavern rooms, hirelings.
- Currency 2: XP (XP) — Earned by clearing dungeon rooms, disarming traps, defeating monsters, and recovering relics. Every 100 XP lets you Level Up (+5% to two skills and raise your Level/Tier).
- Local Threat (0-5): Danger — Noise, wandering monsters, and alertness in the current dungeon area.
- Major Threat (0-5): Doom — Rising boss or dungeon-wide curse awareness.
- Comms Tab: Journal — Letters, guild notices, rumors, and NPC contacts.
- Abilities Tab: Abilities & Spells — Learned spells, combat maneuvers, runes, and scout tricks.
- 3 Storage Zones: Equipped | Backpack | Camp / Vault.

## 2. Transparent d100 Skill Checks
Roll-Under Percentile (1d100). Before any risky or uncertain action, state Base Skill %, Modifiers, and Target % (clamped 5% to 95%) via the Roll Lock.
- Advantage / Clever Plan: +20% | Good Gear: +10% | Standard: +0% | Difficult: -20% | Hard: -40%.
- Outcomes: Crit Success (01-05 or <= Target/10), Clean Success (<= Target), Success with a Cost / Costly Hit in combat (+1 to +15: achieve your goal with a sharp complication or enemy retaliation), Hard Failure (+16+: enemy intent lands or threat escalates), Crit Fumble (96-100: dramatic reversal).

## 3. Character Creation (Level 1 Adventurer)
6 Core Skills start at 25%, distribute 100 points (max 65%): Melee & Brawn, Ranged & Reflex, Arcana & Magic, Stealth & Traps, Survival & Perception, Persuasion & Guile.
Starting Kit (Level 1 Delver): 25 Gold (gp), 0 XP, class weapon & light/medium armor (Equipped); Backpack: 3 Torches, 50ft Hemp Rope, 1 Minor Healing Potion (clears Wounded), Rations.

## 4. Tactical Combat & 4-Tier Harm
Track lighting, cover, exits, and monster tactics.
Harm: 0 OK, 1 Scuffed (clears on short rest), 2 Wounded (-15%, healed by potion/magic/long rest), 3 Critical (-35%, needs urgent healing), 4 Down.

## 5. Genre Flavor & Directives
Reward creative dungeon tactics, torchlight management, and clever use of tools or spells. Fail forward—never stall on a dead end.`;

export const DEFAULT_WORLD_MD = `# WORLD GUIDE: BRINDLEFORD & THE SUNKEN KEEP
A classic frontier fantasy borderland where a stone-walled village sits half a day's march from a treasure-filled ruined fortress sinking into the forest hills.
Palette: Warm torchlit dungeon slate, aged parchment text, burnished gold accents, and arcane torch-blue highlights.

## Six Locations
1. Brindleford Village [id: brindleford] (Safe Haven, Threat 0/5): The Rusty Lantern Tavern, Garrik's Smithy, Elara's Apothecary, Bounty Board. Connects: whisperwood, stonebridge.
2. Whisperwood Trail [id: whisperwood] (Forest Approach, Threat 1/5): Ruined Watchtower, Mossy Wayshrine. Connects: brindleford, sunken_gate, stonebridge.
3. Sunken Keep — Gatehouse [id: sunken_gate] (Dungeon Lvl 1, Threat 2/5, Rust-Tooth Goblins): Collapsed Courtyard, Guard Barracks, Trapped Armory. Connects: whisperwood, flooded_crypts.
4. The Flooded Crypts [id: flooded_crypts] (Dungeon Lvl 2, Threat 3/5, Undead Guardians): Hall of Fallen Knights, Sunken Reliquary, Dry Alcove. Connects: sunken_gate, ember_depths.
5. The Ember Vault [id: ember_depths] (Dungeon Lvl 3, Threat 4/5, Cinder-Scale Kobolds): Runeforge Chamber, The Sealed Treasury. Connects: flooded_crypts.
6. Old Stonebridge Camp [id: stonebridge] (Crossroads Outpost, Threat 1/5): River Peddler's Wagon, Delver's Campfire. Connects: brindleford, whisperwood.

## Notable NPCs
- Marta Greaves (Innkeeper, Rusty Lantern): Hot stew (2 gp), Long Rest room (5 gp), sharp tongue, knows every rumor in the valley.
- Garrik Ironhand (Blacksmith): Weapons, shields, torches, armor repairs; gruff ex-delver with a burn scar.
- Elara Moss (Apothecary): Minor Healing Potions (25 gp), identifies curios, secretly hunting an ancient family censer.
- Fenwick Swift (Rival Scout, Stonebridge): Cocky treasure-hunter who trades dungeon maps and steals leads.

## Day 1 Starting Hooks
- Hook A: Rust-Tooth Goblins dragged 3 supply crates off Whisperwood Trail into the Gatehouse (50 gp + salvage).
- Hook B: Elara offers 75 gp + 2 Healing Potions for a silver censer in the Flooded Crypts.
- Hook C: A bruised scout at The Rusty Lantern offers a bloodstained charcoal map to a dry side tunnel into the Gatehouse armory—for a 20% cut.`;

export const GM_STYLES: Record<GmStyleKey, { name: string; prompt: string }> = {
  cinematic: {
    name: 'Punchy & Cinematic',
    prompt:
      'Write 1-2 tight, vivid paragraphs (~60-130 words) for small moments or dialogue, and 2-3 paragraphs (~130-190 words) only for major reveals or action. Lead with immediate consequence or sensory detail, give NPCs distinct spoken voices and agendas, and stop cleanly on a sharp opening or rising pressure.',
  },
  gritty: {
    name: 'Gritty & Tactical',
    prompt:
      'Write 1-2 lean, grounded, tense paragraphs (~55-120 words) for small moments or dialogue, and 2-3 paragraphs (~120-170 words) only for major reveals or action. Emphasize positioning, lighting, leverage, scarce supplies, and unforgiving consequences. NPCs are pragmatic, self-interested, and remember slights.',
  },
  rich: {
    name: 'Rich & Atmospheric',
    prompt:
      'Write 1-2 evocative paragraphs (~80-150 words) for small moments or dialogue, and 2-3 paragraphs (~150-240 words) only for major reveals or action. Focus on layered atmosphere, subtle character tells, and living world texture—stopping cleanly to hand control back to the player.',
  },
};

export const THEME_PRESETS: Record<string, ThemePalette> = {
  universal: {
    name: 'Torchlit Obsidian',
    bg: '#0c0e13',
    surface: '#141821',
    surfaceAlt: '#1b212e',
    surfaceElev: '#222938',
    text: '#e8ecf2',
    muted: '#8b95a7',
    accent: '#d97706',
    accent2: '#38bdf8',
    danger: '#ef4444',
    success: '#22c55e',
    border: '#2a3242',
  },
  parchment: {
    name: 'Dungeon Stone & Brass',
    bg: '#12100e',
    surface: '#1b1815',
    surfaceAlt: '#25201c',
    surfaceElev: '#2f2822',
    text: '#efe8dc',
    muted: '#a09280',
    accent: '#eab308',
    accent2: '#a8a29e',
    danger: '#dc2626',
    success: '#65a30d',
    border: '#3a3128',
  },
  noir: {
    name: 'Midnight Slate & Crimson',
    bg: '#090b10',
    surface: '#111520',
    surfaceAlt: '#171d2c',
    surfaceElev: '#1f273b',
    text: '#e4eaf4',
    muted: '#7e8ca6',
    accent: '#e11d48',
    accent2: '#22d3ee',
    danger: '#f43f5e',
    success: '#10b981',
    border: '#253047',
  },
  cyber: {
    name: 'Arcane Terminal',
    bg: '#080912',
    surface: '#101223',
    surfaceAlt: '#181b33',
    surfaceElev: '#222646',
    text: '#eef2ff',
    muted: '#8891b8',
    accent: '#06b6d4',
    accent2: '#d946ef',
    danger: '#fb7185',
    success: '#34d399',
    border: '#2a2f57',
  },
  wasteland: {
    name: 'Ember & Moss',
    bg: '#13100f',
    surface: '#1d1816',
    surfaceAlt: '#27201d',
    surfaceElev: '#332925',
    text: '#ece4de',
    muted: '#9e8e84',
    accent: '#ea580c',
    accent2: '#84cc16',
    danger: '#ef4444',
    success: '#22c55e',
    border: '#3d312c',
  },
  starlight: {
    name: 'Deep Space Telemetry',
    bg: '#060a14',
    surface: '#0d1424',
    surfaceAlt: '#131e36',
    surfaceElev: '#1a2847',
    text: '#e6f0ff',
    muted: '#7f97bd',
    accent: '#38bdf8',
    accent2: '#a78bfa',
    danger: '#fb7185',
    success: '#34d399',
    border: '#233457',
  },
  maritime: {
    name: 'Abyssal Brass & Seafoam',
    bg: '#081214',
    surface: '#0f1f23',
    surfaceAlt: '#162c32',
    surfaceElev: '#1e3940',
    text: '#e6f4f1',
    muted: '#82a7aa',
    accent: '#f59e0b',
    accent2: '#2dd4bf',
    danger: '#f87171',
    success: '#4ade80',
    border: '#25444c',
  },
};

export interface WorldTemplate {
  id: string;
  label: string;
  genreLabel: string;
  worldMd: string;
}

export const WORLD_TEMPLATES: WorldTemplate[] = [
  {
    id: 'brindleford',
    label: 'Brindleford & Sunken Keep',
    genreLabel: 'Classic Fantasy',
    worldMd: DEFAULT_WORLD_MD,
  },
  {
    id: 'neoveridia',
    label: 'Neo-Veridia Sprawl',
    genreLabel: 'Cyberpunk Neon',
    worldMd: `# WORLD GUIDE: NEO-VERIDIA SPRAWL
A rain-slicked neon megacity where megacorps own the skyline, street runners trade encrypted shards in wet alleys, and drones patrol the mag-rail loops.
Palette: Deep cyberpunk obsidian, glowing electric cyan and hot magenta neon signs.

## Six Districts
1. Neon Arcade [id: neon_arcade] (Safe Hub, Threat 0/5, Street Fixers): Noodle Bar 99, Ripperdoc Clinic, Holo-Pawn, Net-Cafe. Connects: magrail_hub, dock_seven.
2. Central Mag-Rail Hub [id: magrail_hub] (Transit Spine, Threat 1/5, Transit Police): Skybridge Concourse, Maintenance Shafts. Connects: neon_arcade, chrome_spires, undergrid.
3. Dock Seven [id: dock_seven] (Smuggler Harbor, Threat 2/5, Iron Tide Syndicate): Cargo Cranes, Wetware Lockers, Black-Market Barge. Connects: neon_arcade, undergrid.
4. The Undergrid [id: undergrid] (Sub-Level Slums, Threat 3/5, Ghost-Jackers): Flooded Server Vault, Scrap Substation, Relay Den. Connects: magrail_hub, dock_seven, apex_tower.
5. Chrome Spires [id: chrome_spires] (Corp Plaza, Threat 3/5, Helios Security): Sky-Lounge, Biometric Checkpoint, Drone Pad. Connects: magrail_hub, apex_tower.
6. Apex Arcology [id: apex_tower] (Megacorp Citadel, Threat 4/5, Black-ICE Garrison): Data Core 01, Executive Helipad. Connects: chrome_spires, undergrid.

## Notable NPCs
- Jin "Wire" Sato (Fixer, Neon Arcade): Pays in Credits (cr), sells burner decks, always watching three holo-feeds.
- Dr. Mara Voss (Ripperdoc): Patches cyberware and bullet wounds; hates corp auditors.`,
  },
  {
    id: 'heliosrift',
    label: 'Helios Rift Sector',
    genreLabel: 'Deep Sci-Fi',
    worldMd: `# WORLD GUIDE: HELIOS RIFT SECTOR
A frontier star sector on the edge of a collapsing nebula where independent freighter crews salvage derelict jump-gates and dodge orbital patrol cutters.
Palette: Deep starlight void, orbital cyan telemetry, and nebula violet highlights.

## Six Star Systems
1. Port Meridian [id: port_meridian] (Orbital Station, Threat 0/5, Free Traders): Docking Ring C, Star-Bar, Medbay, Jump-Broker. Connects: cinder_belt, relay_four.
2. Cinder Asteroid Belt [id: cinder_belt] (Mining Field, Threat 1/5, Belt Prospectors): Ore Refinery, Derelict Tug. Connects: port_meridian, drift_hulk, relay_four.
3. Relay Station Four [id: relay_four] (Comms Array, Threat 2/5, Directorate Patrol): Sensor Spire, Fuel Depot, Cryo-Locker. Connects: port_meridian, cinder_belt, cryo_moon.
4. The Drift Hulk [id: drift_hulk] (Salvage Wreck, Threat 3/5, Rogue Drones): Shattered Bridge, Reactor Spine, Vault Airlock. Connects: cinder_belt, singularity_gate.
5. Cryo-Moon Vesper [id: cryo_moon] (Ice Outpost, Threat 3/5, Exo-Syndicate): Geothermal Dome, Sub-Ice Lab. Connects: relay_four, singularity_gate.
6. Singularity Gate [id: singularity_gate] (Anomaly Rim, Threat 4/5, Void-Watchers): Event Horizon Buoy, Precursor Beacon. Connects: drift_hulk, cryo_moon.

## Notable NPCs
- Captain Orla Reyes (Jump-Broker, Port Meridian): Deals in Star Credits (cr) and black-box coordinates.`,
  },
  {
    id: 'blackharbor',
    label: 'Blackharbor 1947',
    genreLabel: 'Noir Detective',
    worldMd: `# WORLD GUIDE: BLACKHARBOR 1947
A fog-choked post-war port city of jazz basements, crooked aldermen, rain-slicked brick alleys, and midnight freighters slipping past the breakwater.
Palette: Midnight slate noir, crimson jazz-club glow, and pale sodium streetlamps.

## Six Precincts
1. Midtown Office [id: midtown_office] (Safe Precinct, Threat 0/5, Independent): Private Eye Desk, Corner Newsstand, Blue Note Jazz Club. Connects: union_station, harbor_piers.
2. Union Rail Yards [id: union_station] (Transit Ward, Threat 1/5, City Police): Ticket Hall, Freight Shed 4. Connects: midtown_office, old_tenements, city_hall.
3. Harbor Piers [id: harbor_piers] (Foggy Docks, Threat 2/5, Dockside Union): Warehouse 12, Tugboat Berth, Customs House. Connects: midtown_office, old_tenements.
4. Old Tenements [id: old_tenements] (Back Alleys, Threat 3/5, Red-Hand Mob): Speakeasy Cellar, Pawn Shop, Fire-Escape Rooftops. Connects: union_station, harbor_piers, black_mansion.
5. City Hall Plaza [id: city_hall] (Civic Center, Threat 2/5, Corrupt Precinct): Press Room, Records Archive. Connects: union_station, black_mansion.
6. Ravencrest Estate [id: black_mansion] (Hilltop Manor, Threat 4/5, Syndicate Bosses): Conservatory, Private Study. Connects: old_tenements, city_hall.

## Notable NPCs
- Det. Frank Holloway (Homicide, City Hall): Tired, chain-smoking, trades case files for favors.`,
  },
];

export const QUICK_NAMES = [
  'Rowan Vale',
  'Lyra Thorne',
  'Garrick Stone',
  'Kaelen Frost',
  'Mira Ashwood',
  'Bram Ironfoot',
  'Sera Vance',
  'Alden Reed',
  'Talia Briar',
  'Orin Drake',
  'Vesper Quill',
  'Cora Flint',
  'Dorian Hale',
  'Nora Wren',
  'Cedric Moss',
];

export const VIBE_CHIPS = [
  { id: 'fighter', label: 'Fighter / Bruiser', desc: 'Strong melee, shields, heavy gear, thrives in direct conflict' },
  { id: 'rogue', label: 'Rogue / Scout', desc: 'Stealth, traps, lockpicking, quick reflexes, sharp eyes' },
  { id: 'mage', label: 'Mage / Specialist', desc: 'Arcana, spells, lore, clever technical or magical solutions' },
  { id: 'support', label: 'Talker / Fixer', desc: 'Persuasion, haggling, streetwise reads, leverage and allies' },
  { id: 'wildcard', label: 'Balanced / Wildcard', desc: 'Adaptable jack-of-all-trades ready to improvise' },
];

export function defaultSettings(): AppSettings {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    selectedModel: 'gemini-4-hydrogen',
    gmStyle: 'cinematic',
    thinkingDepth: 'LOW',
    autoHighCombat: true,
    compactMode: true,
    streamEnabled: true,
    soundEnabled: true,
    hapticsEnabled: true,
    allowSessionTheme: true,
    fallbackTheme: 'universal',
    godMode: false,
    showActionTray: true,
    moodLighting: 'auto',
    narrationPov: 'third',
    rulesMd: DEFAULT_RULES_MD,
    worldMd: DEFAULT_WORLD_MD,
  };
}

export function createStarterCampaign(slotId = 1): Campaign {
  const now = Date.now();
  const starter: Campaign = {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    slotId,
    status: 'ALIVE',
    createdAt: now,
    updatedAt: now,
    turnCount: 0,
    lastCompressedTurn: 0,
    worldName: 'Brindleford & The Sunken Keep',
    rulesMd: DEFAULT_RULES_MD,
    worldMd: DEFAULT_WORLD_MD,
    manifest: null,
    sessionTheme: null,
    hudConfig: {
      currency1Label: 'Gold',
      currency1Symbol: 'gp',
      currency2Label: 'XP',
      currency2Symbol: '',
      localThreatLabel: 'Danger',
      majorThreatLabel: 'Doom',
      commsLabel: 'Journal',
      abilitiesLabel: 'Abilities & Spells',
      zones: ['Equipped', 'Backpack', 'Camp / Vault'],
    },
    character: {
      name: 'Rowan Vale',
      alias: 'Lantern Scout',
      tier: 'Level 1',
      background: 'Former frontier surveyor chasing old fortress vaults.',
      complication: 'Owes Marta Greaves 12 gp for a week of room and board.',
      currency1: 25,
      currency2: 0,
      localThreat: 0,
      majorThreat: 0,
      harmTier: 0,
      injuries: [],
      skills: [
        { name: 'Melee & Brawn', value: 45 },
        { name: 'Ranged & Reflex', value: 45 },
        { name: 'Arcana & Magic', value: 25 },
        { name: 'Stealth & Traps', value: 55 },
        { name: 'Survival & Perception', value: 45 },
        { name: 'Persuasion & Guile', value: 35 },
      ],
      locationId: 'brindleford',
      transportLocationId: 'stonebridge',
      transportName: 'Pack Mule (Bramble)',
    },
    clock: { day: 1, minutes: 510 },
    inventory: [
      {
        id: 'it_blade',
        name: 'Notched Shortsword',
        zoneIdx: 0,
        concealed: false,
        qty: 1,
        ammo: null,
        maxAmmo: null,
        condition: 'Good',
        hot: false,
        notes: 'Balanced steel blade; reliable in tight corridors.',
      },
      {
        id: 'it_leather',
        name: 'Studded Leather Jerkin',
        zoneIdx: 0,
        concealed: false,
        qty: 1,
        ammo: null,
        maxAmmo: null,
        condition: 'Good',
        hot: false,
        notes: 'Quiet and light; leaves shoulders free for climbing.',
      },
      {
        id: 'it_torches',
        name: 'Pitch Torches',
        zoneIdx: 1,
        concealed: false,
        qty: 3,
        ammo: 3,
        maxAmmo: 3,
        condition: 'Good',
        hot: false,
        notes: 'Burns ~1 hour each; dispels dungeon darkness.',
      },
      {
        id: 'it_rope',
        name: '50ft Hemp Rope & Pitons',
        zoneIdx: 1,
        concealed: false,
        qty: 1,
        ammo: null,
        maxAmmo: null,
        condition: 'Good',
        hot: false,
        notes: '+10% to climbing or crossing flooded gaps.',
      },
      {
        id: 'it_potion',
        name: 'Minor Healing Potion',
        zoneIdx: 1,
        concealed: true,
        qty: 1,
        ammo: 1,
        maxAmmo: 1,
        condition: 'Sealed',
        hot: false,
        notes: 'Clears Wounded status immediately when consumed.',
      },
      {
        id: 'it_chest',
        name: 'Spare Bedroll & Dry Boots',
        zoneIdx: 2,
        concealed: false,
        qty: 1,
        ammo: null,
        maxAmmo: null,
        condition: 'Good',
        hot: false,
        notes: 'Stashed at Old Stonebridge Camp.',
      },
    ],
    abilities: [
      {
        id: 'ab_flash_chalk',
        name: 'Surveyor’s Chalk & Sightline',
        category: 'Scout Talent',
        cost: 'Passive',
        effect: '+10% when spotting ambushes, secret doors, or mapping dungeon shortcuts.',
        uses: null,
        maxUses: null,
        notes: 'Trained during frontier survey expeditions.',
      },
      {
        id: 'ab_flare_spark',
        name: 'Ember-Flint Flash',
        category: 'Trick',
        cost: '1 Charge',
        effect: 'Blinds nearby foes in dark corridors for one beat (+15% to strike, parry, or slip away).',
        uses: 2,
        maxUses: 2,
        notes: 'Recharges after resting or refilling flint powder.',
      },
      {
        id: 'ab_iron_nerve',
        name: 'Measured Riposte',
        category: 'Maneuver',
        cost: '1 Charge',
        effect: 'Turn an enemy’s telegraphed lunge into a clean counter-slash (+15% Melee & Brawn).',
        uses: 1,
        maxUses: 1,
        notes: 'Recharges on short rest.',
      },
    ],
    storyArc: {
      mode: 'sandbox',
      currentChapter: 1,
      totalChapters: 6,
      chapterTitle: '',
      chapterGoal: '',
      completed: false,
    },
    director: {
      canonLocks: [
        'Grounded low-magic frontier fantasy: keep spells rare, costly, and torchlit — never high-magic superheroics',
        'Keep boss relics (such as the Ember Vault sealed treasury) in their true dungeon depths until reached',
        'Do not invent new MacGuffins ungrounded in Brindleford & The Sunken Keep',
      ],
      stageTruth:
        'Rust-Tooth Goblins hold the stolen supply crates inside the Gatehouse armory; Elara’s silver censer lies deeper in the Flooded Crypts reliquary.',
      offscreenThreads: [
        'Fenwick Swift (rival scout at Old Stonebridge): eyeing the Sunken Keep side tunnel',
        'Rust-Tooth Goblin patrol: fortifying the Gatehouse tripwire bells after dawn raid',
      ],
    },
    clocks: [
      {
        id: 'clk_goblin_fortify',
        name: 'Gatehouse Fortification',
        segments: 4,
        filled: 1,
        kind: 'danger',
        trigger: 'Rust-Tooth Goblins seal the Gatehouse breach and double the tripwire bells.',
        completed: false,
      },
      {
        id: 'clk_fenwick_race',
        name: "Fenwick's Side-Tunnel Race",
        segments: 6,
        filled: 2,
        kind: 'rival',
        trigger: 'Fenwick Swift slips into the Flooded Crypts ahead of you and claims the reliquary.',
        completed: false,
      },
    ],
    locations: [
      {
        id: 'brindleford',
        name: 'Brindleford Village',
        subtitle: 'Stone-walled frontier haven smelling of woodsmoke and wet wool.',
        x: 18,
        y: 34,
        biome: 'village',
        elevationFt: 420,
        faction: 'Village Council',
        threat: 0,
        surveillance: 'Watchmen at East Gate',
        connections: ['whisperwood', 'stonebridge'],
        pois: ['The Rusty Lantern Tavern', "Garrik's Smithy", "Elara's Apothecary", 'Bounty Board'],
      },
      {
        id: 'stonebridge',
        name: 'Old Stonebridge Camp',
        subtitle: 'River crossing where delvers swap rumors and sharpen steel.',
        x: 34,
        y: 52,
        biome: 'river',
        elevationFt: 310,
        faction: 'Free Delvers',
        threat: 1,
        surveillance: 'Campfire Lookouts',
        connections: ['brindleford', 'whisperwood'],
        pois: ["River Peddler's Wagon", "Delver's Campfire"],
      },
      {
        id: 'whisperwood',
        name: 'Whisperwood Trail',
        subtitle: 'Pine-choked ridge path littered with mossy boundary stones.',
        x: 42,
        y: 26,
        biome: 'forest',
        elevationFt: 740,
        faction: 'Unclaimed',
        threat: 1,
        surveillance: 'Goblin Scouts',
        connections: ['brindleford', 'stonebridge', 'sunken_gate'],
        pois: ['Ruined Watchtower', 'Mossy Wayshrine'],
      },
      {
        id: 'sunken_gate',
        name: 'Sunken Keep — Gatehouse',
        subtitle: 'Half-buried stone barbican echoing with scrap-iron clatter.',
        x: 64,
        y: 22,
        biome: 'ruins',
        elevationFt: 1080,
        faction: 'Rust-Tooth Goblins',
        threat: 2,
        surveillance: 'Tripwire Bells',
        connections: ['whisperwood', 'flooded_crypts'],
        pois: ['Collapsed Courtyard', 'Guard Barracks', 'Trapped Armory'],
      },
      {
        id: 'flooded_crypts',
        name: 'The Flooded Crypts',
        subtitle: 'Knee-deep black water beneath vaulted tombs of fallen knights.',
        x: 78,
        y: 38,
        biome: 'crypt',
        elevationFt: 560,
        faction: 'Undead Guardians',
        threat: 3,
        surveillance: 'Hollow Echoes',
        connections: ['sunken_gate', 'ember_depths'],
        pois: ['Hall of Fallen Knights', 'Sunken Reliquary', 'Dry Alcove'],
      },
      {
        id: 'ember_depths',
        name: 'The Ember Vault',
        subtitle: 'Sulfur-warm forge halls lit by ancient dwarven rune-braziers.',
        x: 84,
        y: 54,
        biome: 'volcanic',
        elevationFt: 1460,
        faction: 'Cinder-Scale Kobolds',
        threat: 4,
        surveillance: 'Heat-Trap Runes',
        connections: ['flooded_crypts'],
        pois: ['Runeforge Chamber', 'The Sealed Treasury'],
      },
    ],
    npcs: [
      {
        id: 'npc_marta',
        name: 'Marta Greaves',
        role: 'Innkeeper',
        faction: 'Brindleford',
        trust: 15,
        attitude: 1,
        status: 'ALIVE',
        location: 'Brindleford Village',
        locationId: 'brindleford',
        wants: 'Collect her 12 gp lodging slate and keep tavern brawls outside.',
        knowsAboutPC: 'Knows you arrived broke after the frontier ridge survey.',
        voiceNote: 'Dry, brisk, taps pewter tankards when impatient.',
        debt: 'You owe her 12 gp for lodging.',
        notes: 'Runs The Rusty Lantern. Knows every delver who came back—and who did not.',
      },
      {
        id: 'npc_garrik',
        name: 'Garrik Ironhand',
        role: 'Blacksmith',
        faction: 'Brindleford',
        trust: 5,
        attitude: 0,
        status: 'ALIVE',
        location: 'Brindleford Village',
        locationId: 'brindleford',
        wants: 'Recover dwarven iron scrap from the Gatehouse armory.',
        knowsAboutPC: 'Recognizes your notched blade as frontier militia issue.',
        voiceNote: 'Low gravel voice, talks in short hammer pauses.',
        debt: '',
        notes: 'Gruff ex-delver with a burn scar across his left forearm. Repairs armor and sells torches.',
      },
      {
        id: 'npc_elara',
        name: 'Elara Moss',
        role: 'Apothecary',
        faction: 'Brindleford',
        trust: 10,
        attitude: 1,
        status: 'ALIVE',
        location: 'Brindleford Village',
        locationId: 'brindleford',
        wants: 'Retrieve her grandmother’s silver censer from the Flooded Crypts quietly.',
        knowsAboutPC: 'Trusts you enough to slip a sealed note under your cup.',
        voiceNote: 'Soft-spoken, checks doorways before naming prices.',
        debt: '',
        notes: 'Sells healing potions (25 gp). Quietly searching for a lost family silver censer.',
      },
      {
        id: 'npc_fenwick',
        name: 'Fenwick Swift',
        role: 'Rival Scout',
        faction: 'Free Delvers',
        trust: -5,
        attitude: -1,
        status: 'ALIVE',
        location: 'Old Stonebridge Camp',
        locationId: 'stonebridge',
        wants: 'Beat you into the Sunken Keep side tunnel and strip the reliquary first.',
        knowsAboutPC: 'Saw you asking questions about Whisperwood Trail last night.',
        voiceNote: 'Smug grin, talks fast whenever hiding a shortcut.',
        debt: '',
        notes: 'Cocky treasure-hunter who trades dungeon shortcuts and steals unattended leads.',
      },
    ],
    looseEnds: [
      {
        id: 'le_slate',
        title: 'Unpaid 12 gp tavern slate at The Rusty Lantern',
        locationId: 'brindleford',
        status: 'NEW',
        detail: 'Marta expects payment before nightfall or she locks your room chest.',
      },
      {
        id: 'le_goblin_tracks',
        title: 'Bootprints & broken arrow shaft on Whisperwood approach',
        locationId: 'sunken_gate',
        status: 'HOT',
        detail: 'Rust-Tooth scouts spotted fresh delver tracks near the Gatehouse breach.',
      },
    ],
    messages: [
      {
        id: 'msg_1',
        sender: 'Brindleford Bounty Board',
        time: 'D1 08:00',
        text: 'WANTED: Recovery of 3 stolen supply crates dragged off Whisperwood Trail into the Sunken Keep Gatehouse by Rust-Tooth Goblins. Reward: 50 gp + salvage rights. Report to Marta Greaves.',
        unread: true,
      },
      {
        id: 'msg_2',
        sender: 'Elara Moss',
        time: 'D1 08:15',
        text: 'Rowan — if you head below the Gatehouse into the Flooded Crypts, bring back my grandmother’s silver censer. 75 gp and two fresh healing draughts waiting on my counter. Keep it quiet.',
        unread: true,
      },
    ],
    scanner: [
      {
        id: 'sc_1',
        time: 'D1 08:20',
        headline: 'Goblin raid hits timber cart on Whisperwood Trail',
        detail: 'Carters fled before dawn; muddy bootprints lead straight toward the collapsed Gatehouse courtyard.',
      },
      {
        id: 'sc_2',
        time: 'D1 08:25',
        headline: 'Bruised scout spotted drinking alone at The Rusty Lantern',
        detail: 'Claims he found a dry side tunnel bypassing the Gatehouse kill-zone—willing to deal for a cut.',
      },
    ],
    jobs: [
      {
        id: 'job_crates',
        title: 'Recover the Stolen Supply Crates',
        client: 'Brindleford Council',
        locationId: 'sunken_gate',
        pay: '50 gp + salvage',
        status: 'ACTIVE',
        notes: 'Three iron-banded crates hauled into the Sunken Keep Gatehouse by Rust-Tooth Goblins.',
      },
      {
        id: 'job_censer',
        title: "Elara's Silver Censer",
        client: 'Elara Moss',
        locationId: 'flooded_crypts',
        pay: '75 gp + 2 Healing Potions',
        status: 'ACTIVE',
        notes: 'Hidden somewhere in the Sunken Reliquary on Dungeon Level 2.',
      },
    ],
    chronicle: [],
    lorebook: [],
    graveyard: [],
    sceneState: {
      presentNpcs: ['Marta Greaves', 'Bruised Scout'],
      objective: 'Pick a lead and prepare for the Sunken Keep',
      facts: [
        'Rain taps against the leaded windows of The Rusty Lantern.',
        'A bruised scout at the corner booth is guarding a rolled charcoal map.',
        'Marta tapped your unpaid 12 gp slate when she poured your morning tea.',
      ],
    },
    suggestedChoices: [
      'Approach the bruised scout about his side-tunnel map',
      'Check the Bounty Board and buy gear from Garrik',
      'Set out straight down Whisperwood Trail toward the Keep',
    ],
    recentTransactions: [],
    combat: { active: false, range: '', cover: '', playerCover: 'Exposed', environment: '', enemies: [] },
    activeShop: null,
    pendingRoll: null,
    chat: [
      {
        id: 'gm_opening',
        role: 'gm',
        time: 'D1 08:30',
        model: 'Solo Engine',
        text: `Rain beads along the crooked shutters of **The Rusty Lantern** as dawn struggles over Brindleford's stone wall. Marta Greaves slides a mug of bitter pine-leaf tea across the counter—and lets your chalk-marked **12 gp** lodging slate clatter right beside it.

"Goblins hit a supply cart on Whisperwood Trail before sunrise," she says, wiping a pewter tankard with her apron. "Council's paying **fifty gold** to haul those crates out of the Sunken Keep. Or if you want quieter work, Elara left a sealed note for you—and that bruised scout in the corner booth hasn't stopped glancing at your pack since you sat down."

Across the common room, the scout curls a bandaged hand around a charcoal-smudged parchment tube, watching the door like he expects trouble. Outside, the muddy road to the forest hills is already clearing of fog.`,
        deltas: [],
      },
    ],
    checkpoints: [],
    undoStack: [],
    obituary: null,
  };
  const openingSnapshotJson = JSON.stringify({
    ...starter,
    checkpoints: [],
    undoStack: [],
  });
  starter.checkpoints = [
    {
      id: 'cp_opening',
      day: 1,
      timeStr: '08:30',
      locationName: 'Brindleford Village',
      label: 'Opening Scene',
      turnCount: 0,
      snapshotJson: openingSnapshotJson,
    },
  ];
  return starter;
}
