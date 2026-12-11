import assert from 'node:assert/strict';
import test from 'node:test';
import { createStarterCampaign, DEFAULT_RULES_MD, DEFAULT_WORLD_MD, defaultSettings, GM_STYLES } from './defaults';
import { normalizeLocationGraph, placeNewLocationCoords } from './mapGraph';
import {
  adjustCustomSkill,
  allocateSkillsFromArchetype,
  applyCustomSkillsOverride,
  applyLegacyWorldToCampaign,
  applyStateDeltas,
  BOOTSTRAP_JSON_CONTRACT,
  buildCompactStateSnapshot,
  buildCustomSkillsBootstrapBlock,
  buildEmptyCampaign,
  buildHardcodedEngineLaws,
  buildInitialCustomSkills,
  buildLegacyBootstrapNote,
  buildResolvedRollPrompt,
  buildScopePacingDirective,
  buildStaticSystemPrompt,
  buildTurnRollReminder,
  buildWorldForgePrompt,
  CAMPAIGN_SCOPES,
  DEFAULT_FALLBACK_SKILL_NAMES,
  detectDefaultScopeFromWorldMd,
  detectRiskyPlayerAction,
  ensureCampaignFields,
  extractStreamingProse,
  formatMoney,
  getCustomSkillsRemaining,
  isShopItemRepeatable,
  normalizeOpeningScene,
  normalizeStoryArc,
  parseGameplayOutput,
  parseRulesSkillConfig,
  parseWorldForgeOutput,
  PROSE_STATE_CONTRACT,
  purchaseShopItem,
  resetCustomSkills,
  resetTransientCampaignState,
  resolveD100Roll,
  resolvePendingRollFromSheet,
  rollDiceExpr,
  sanitizeBootstrappedCharacter,
  sanitizeNarrativeProse,
  selectRelevantLore,
  stripShopAutoBuyDeltas,
  WORLD_FORGE_TONES,
} from './rpgEngine';
import { buildTopoAtlas, computeShortestHops } from './topoMap';
import type { Campaign, LocationNode } from './types';
import {
  adaptRulesIfAutoManaged,
  ensureWcagThemePalette,
  extractCustomHudConfig,
  inferSceneMood,
  manifestToLocations,
  parseWorldGuideLocations,
} from './worldAtmosphere';

/* --------------------------------------------------------------------------
   1. ANTI-MAXING: BOOTSTRAP CHARACTER SANITIZATION
   -------------------------------------------------------------------------- */
test('sanitizeBootstrappedCharacter prevents fresh Level-1 AI stat maxing', () => {
  const empty = buildEmptyCampaign(1);
  const hallucinatedFresh = sanitizeBootstrappedCharacter(
    {
      name: 'Overpowered Rookie',
      currency1: 999999,
      currency2: 500,
      localThreat: 5,
      majorThreat: 4,
      harmTier: 3,
      skills: [
        { name: 'Bladework', value: 95 },
        { name: 'Ranged', value: 95 },
        { name: 'Stealth', value: 90 },
        { name: 'Persuasion', value: 85 },
        { name: 'Lore', value: 80 },
        { name: 'Survival', value: 85 },
      ],
    },
    empty.character,
    { isImport: false }
  );

  // Fresh Level-1 cap: every skill <= 65, total distributed points above base 25 <= 105 (rounding tolerance)
  assert.equal(hallucinatedFresh.skills.length, 6);
  for (const sk of hallucinatedFresh.skills) {
    assert.ok(sk.value >= 15 && sk.value <= 65, `Expected fresh skill ${sk.name} (${sk.value}) in 15..65`);
  }
  const totalSkillSum = hallucinatedFresh.skills.reduce((sum, s) => sum + s.value, 0);
  assert.ok(totalSkillSum <= 255, `Fresh Level-1 total skills (${totalSkillSum}) must stay within budget`);
  assert.ok(hallucinatedFresh.currency1 <= 250, `Fresh starting currency (${hallucinatedFresh.currency1}) must be capped`);
  assert.equal(hallucinatedFresh.currency2, 0);
  assert.ok(hallucinatedFresh.localThreat <= 1);
  assert.ok(hallucinatedFresh.majorThreat <= 1);
  assert.equal(hallucinatedFresh.harmTier, 0);
});

test('sanitizeBootstrappedCharacter preserves imported veterans while safely clamping extremes', () => {
  const empty = buildEmptyCampaign(2);
  const veteran = sanitizeBootstrappedCharacter(
    {
      name: 'Archmage Kael',
      currency1: 4200,
      currency2: 25,
      localThreat: 4,
      majorThreat: 3,
      harmTier: 4, // should cap to 3 for alive import
      skills: [
        { name: 'Arcana', value: 180 }, // extreme -> clamp to 95
        { name: 'Bladework', value: -20 }, // negative -> clamp to 5
        { name: 'Arcana', value: 50 }, // duplicate name -> deduplicated
        { name: 'Diplomacy', value: Number.NaN }, // NaN -> fallback 25
      ],
    },
    empty.character,
    { isImport: true }
  );

  assert.equal(veteran.currency1, 4200);
  assert.equal(veteran.currency2, 25);
  assert.equal(veteran.localThreat, 4);
  assert.equal(veteran.harmTier, 3);
  assert.equal(veteran.skills.length, 3);
  assert.equal(veteran.skills.find((s) => s.name === 'Arcana')?.value, 95);
  assert.equal(veteran.skills.find((s) => s.name === 'Bladework')?.value, 5);
  assert.equal(veteran.skills.find((s) => s.name === 'Diplomacy')?.value, 35);
});

/* --------------------------------------------------------------------------
   2. ANTI-MAXING & COHESION: STATE DELTA STRESS TESTS
   -------------------------------------------------------------------------- */
test('applyStateDeltas caps AI hallucinations on skills, threat, harm, currency, and trust', () => {
  const camp = createStarterCampaign(1);
  const startMelee = camp.character.skills.find((s) => s.name === 'Melee & Brawn')!.value; // 45
  const startGold = camp.character.currency1; // 25
  const startTrust = camp.npcs[0].trust; // 15

  applyStateDeltas(camp, {
    currency1_delta: 500000,
    currency2_delta: 99999,
    local_threat_delta: 5,
    major_threat_delta: 5,
    harm_tier_delta: 4,
    skill_changes: [{ name: 'Melee & Brawn', delta: 65 }],
    npcs_upsert: [{ name: camp.npcs[0].name, trust_delta: 95 }],
  });

  // Single-turn caps prevent instant accidental maxing
  assert.equal(camp.character.currency1, startGold + 10000);
  assert.equal(camp.character.currency2, 500);
  assert.equal(camp.character.localThreat, 2);
  assert.equal(camp.character.majorThreat, 2);
  assert.equal(camp.character.harmTier, 2); // capped delta +2 from 0
  assert.equal(camp.character.skills.find((s) => s.name === 'Melee & Brawn')!.value, startMelee + 10);
  assert.equal(camp.npcs[0].trust, startTrust + 35);
});

test('applyStateDeltas never leaves an ALIVE character stuck at harmTier 4 (DOWN)', () => {
  const camp = createStarterCampaign(1);
  camp.character.harmTier = 3;

  // Even with harm_tier_delta +2 or a tier-4 injury without is_dead:true, alive harm stays <= 3
  applyStateDeltas(camp, {
    harm_tier_delta: 2,
    injuries_add: [{ name: 'Shattered Rib', tier: 4, penaltyPct: -30 }],
  });
  assert.equal(camp.status, 'ALIVE');
  assert.equal(camp.character.harmTier, 3);

  // Explicit is_dead:true properly sets DEAD and harmTier 4
  const res = applyStateDeltas(camp, { is_dead: true, cause_of_death: 'Dragonfire' });
  assert.equal(camp.status, 'DEAD');
  assert.equal(camp.character.harmTier, 4);
  assert.equal(res.diedCause, 'Dragonfire');
});

test('applyStateDeltas ignores empty-name items_ammo_delta and handles exact/partial item removal cleanly', () => {
  const camp = createStarterCampaign(1);
  const torchBefore = camp.inventory.find((i) => i.name.includes('Torch'))!;
  const initialAmmo = torchBefore.ammo;

  // Adversarial empty string ammo delta must NOT mutate first item
  applyStateDeltas(camp, {
    items_ammo_delta: [{ name: '   ', delta: -3 }],
    items_add: [{ name: 'Crossbow', qty: 999, ammo: 50, maxAmmo: 6 }],
  });
  assert.equal(camp.inventory.find((i) => i.name.includes('Torch'))!.ammo, initialAmmo);
  const crossbow = camp.inventory.find((i) => i.name === 'Crossbow')!;
  assert.equal(crossbow.qty, 99);
  assert.equal(crossbow.ammo, 6);

  // Exact match preferred over partial match
  camp.inventory.push({
    id: 'it_dagger_iron',
    name: 'Iron Dagger',
    zoneIdx: 0,
    concealed: true,
    qty: 1,
    ammo: null,
    maxAmmo: null,
    condition: 'Good',
    hot: false,
    notes: '',
  });
  camp.inventory.push({
    id: 'it_dagger',
    name: 'Dagger',
    zoneIdx: 0,
    concealed: true,
    qty: 1,
    ammo: null,
    maxAmmo: null,
    condition: 'Good',
    hot: false,
    notes: '',
  });
  applyStateDeltas(camp, { items_remove: ['Dagger'] });
  assert.ok(camp.inventory.some((i) => i.name === 'Iron Dagger'), 'Exact removal must not delete Iron Dagger');
  assert.ok(!camp.inventory.some((i) => i.name === 'Dagger'));
});

test('applyStateDeltas blocks duplicate currency payouts within 2 turns', () => {
  const camp = createStarterCampaign(1);
  camp.turnCount = 3;
  const start = camp.character.currency1;

  applyStateDeltas(camp, { currency1_delta: 40, currency1_reason: 'Bounty for goblin ears' });
  assert.equal(camp.character.currency1, start + 40);

  camp.turnCount = 4;
  // Duplicate payout with same amount & overlapping reason word ("bounty") should be blocked
  applyStateDeltas(camp, { currency1_delta: 40, currency1_reason: 'Goblin bounty payout' });
  assert.equal(camp.character.currency1, start + 40);
});

/* --------------------------------------------------------------------------
   3. CORRUPTED SAVE SANITIZATION (ensureCampaignFields)
   -------------------------------------------------------------------------- */
test('ensureCampaignFields repairs corrupted stats, NaN values, dangling connections, and missing locations', () => {
  const broken = createStarterCampaign(1) as unknown as Record<string, unknown>;
  const c = broken.character as Record<string, unknown>;
  c.currency1 = -500;
  c.currency2 = Number.NaN;
  c.localThreat = 99;
  c.majorThreat = -4;
  c.harmTier = 4; // ALIVE char must not stay at 4
  c.locationId = 'deleted_loc';
  c.transportLocationId = 'nonexistent';
  c.skills = [
    { name: 'Bladework', value: 250 },
    { name: 'Stealth', value: Number.NaN },
  ];
  (broken.locations as Array<Record<string, unknown>>)[0].connections = [
    'brindleford', // self-loop
    'ghost_zone', // dangling ref
    'whisperwood', // valid
  ];
  (broken.clock as Record<string, unknown>).day = -3;
  (broken.clock as Record<string, unknown>).minutes = 9999;

  const repaired = ensureCampaignFields(broken as unknown as Campaign);
  assert.equal(repaired.character.currency1, 0);
  assert.equal(repaired.character.currency2, 0);
  assert.equal(repaired.character.localThreat, 5);
  assert.equal(repaired.character.majorThreat, 0);
  assert.equal(repaired.character.harmTier, 3);
  assert.equal(repaired.character.locationId, repaired.locations[0].id);
  assert.equal(repaired.character.transportLocationId, repaired.locations[0].id);
  assert.equal(repaired.character.skills[0].value, 95);
  assert.equal(repaired.character.skills[1].value, 25);
  // Self-loop ('brindleford') and dangling ref ('ghost_zone') stripped; reciprocal link from 'stonebridge' restored
  assert.deepEqual(repaired.locations[0].connections, ['whisperwood', 'stonebridge']);
  assert.equal(repaired.clock.day, 1);
  assert.equal(repaired.clock.minutes, ((9999 % 1440) + 1440) % 1440);
});

/* --------------------------------------------------------------------------
   4. REACTIVE MOOD LIGHTING: 12-STEP TRANSITION SEQUENCE (NO STICKING!)
   -------------------------------------------------------------------------- */
test('inferSceneMood transitions cleanly across 12 gameplay states and never gets stuck', () => {
  const camp = createStarterCampaign(1);

  // 1. Morning in safe town hub -> Calm (not stuck)
  camp.clock.minutes = 540; // 09:00
  camp.character.locationId = 'brindleford';
  assert.equal(inferSceneMood(camp, DEFAULT_WORLD_MD, 'auto').key, 'calm');

  // 2. Stale stealth objective in safe town hub (threat 0) -> STILL Calm (never trapped!)
  camp.sceneState.objective = 'Sneak past the shadow patrol in silence';
  assert.equal(inferSceneMood(camp, DEFAULT_WORLD_MD, 'auto').key, 'calm');

  // 3. Nightfall in safe town hub -> Firelight (hearth & night shadows)
  camp.clock.minutes = 1320; // 22:00
  assert.equal(inferSceneMood(camp, DEFAULT_WORLD_MD, 'auto').key, 'firelight');

  // 4. Enter combat -> Combat
  camp.combat.active = true;
  assert.equal(inferSceneMood(camp, DEFAULT_WORLD_MD, 'auto').key, 'combat');

  // 5. Combat ends in morning in safe hub -> immediately clears back to Calm!
  camp.combat.active = false;
  camp.clock.minutes = 600; // 10:00
  camp.chat.push({
    id: 'gm_after_fight',
    role: 'gm',
    time: 'D1 10:00',
    text: 'The courtyard falls quiet as you catch your breath in the morning sun.',
  });
  assert.equal(inferSceneMood(camp, DEFAULT_WORLD_MD, 'auto').key, 'calm');

  // 6. Active Stealth pending roll -> Stealth
  camp.pendingRoll = {
    skill: 'Stealth',
    base_pct: 40,
    modifiers: [],
    target_pct: 40,
    stakes: 'Slip past the watchman',
  };
  assert.equal(inferSceneMood(camp, DEFAULT_WORLD_MD, 'auto').key, 'stealth');

  // 7. Pending roll resolved -> returns to Calm
  camp.pendingRoll = null;
  assert.equal(inferSceneMood(camp, DEFAULT_WORLD_MD, 'auto').key, 'calm');

  // 8. Travel to volcanic Ember Vault -> Firelight
  camp.character.locationId = 'ember_depths';
  camp.sceneState.objective = 'Inspect the Runeforge Chamber';
  assert.equal(inferSceneMood(camp, DEFAULT_WORLD_MD, 'auto').key, 'firelight');

  // 9. Travel to high-threat Flooded Crypts (threat 3) -> Tense
  camp.character.locationId = 'flooded_crypts';
  camp.sceneState.objective = 'Explore the Flooded Crypts';
  assert.equal(inferSceneMood(camp, DEFAULT_WORLD_MD, 'auto').key, 'tense');

  // 10. Cyberpunk world at night -> Neon
  const cyberMd = `# WORLD GUIDE: Neon Chrome\nCurrency: Eurodollars (¥)\n## Regions\n1. Sprawl Core (Safe Hub, Threat 0/5): Neon bazaar and rain-slicked alleys.`;
  const parsedCyber = parseWorldGuideLocations(cyberMd, DEFAULT_RULES_MD);
  camp.worldName = parsedCyber.worldName;
  camp.worldMd = cyberMd;
  camp.locations = parsedCyber.locations;
  camp.character.locationId = parsedCyber.locations[0].id;
  camp.clock.minutes = 1350;
  assert.equal(inferSceneMood(camp, cyberMd, 'auto').key, 'neon');

  // 11. Manual pin overrides Auto
  const pinned = inferSceneMood(camp, cyberMd, 'starlight');
  assert.equal(pinned.key, 'starlight');
  assert.equal(pinned.isAuto, false);

  // 12. Off disables mood lighting
  assert.equal(inferSceneMood(camp, cyberMd, 'off').key, 'off');
});

/* --------------------------------------------------------------------------
   5. DICE FUZZING & SHEET ROLL RESOLUTION
   -------------------------------------------------------------------------- */
test('rollDiceExpr handles adversarial & malformed inputs safely without throwing or hanging', () => {
  assert.equal(rollDiceExpr(''), null);
  assert.equal(rollDiceExpr('abc'), null);
  assert.equal(rollDiceExpr('0d6'), null);
  assert.equal(rollDiceExpr('-2d6'), null);
  assert.equal(rollDiceExpr('2d1'), null);
  assert.equal(rollDiceExpr('2d6++3'), null);

  // Extreme counts & sides clamp cleanly
  const huge = rollDiceExpr('999d9999');
  assert.ok(huge !== null);
  assert.equal(huge.parsed.count, 20);
  assert.equal(huge.parsed.sides, 1000);
  assert.equal(huge.rolls.length, 20);

  // Standard expressions
  const std = rollDiceExpr('3d6+2');
  assert.ok(std !== null);
  assert.equal(std.rolls.length, 3);
  assert.ok(std.total >= 5 && std.total <= 20);

  // d100 verdict boundaries (+15 band; combat vs non-combat)
  assert.equal(resolveD100Roll('Stealth', 50, 1).outcome, 'CRITICAL SUCCESS');
  assert.equal(resolveD100Roll('Stealth', 50, 50).outcome, 'CLEAN SUCCESS');
  assert.equal(resolveD100Roll('Stealth', 50, 55).outcome, 'SUCCESS WITH A COST');
  assert.equal(resolveD100Roll('Stealth', 50, 65).outcome, 'SUCCESS WITH A COST');
  assert.equal(resolveD100Roll('Stealth', 50, 65).tone, 'warn');
  assert.equal(resolveD100Roll('Melee', 50, 65, { combatActive: true }).outcome, 'COSTLY HIT (TRADE BLOWS)');
  assert.equal(resolveD100Roll('Melee', 50, 65, { combatActive: true }).tone, 'warn');
  assert.equal(resolveD100Roll('Stealth', 50, 66).outcome, 'HARD FAILURE');
  assert.equal(resolveD100Roll('Stealth', 50, 96).outcome, 'CRITICAL FUMBLE');
  assert.equal(resolveD100Roll('Stealth', 85, 96).outcome, 'CRITICAL FUMBLE');
});

test('resolvePendingRollFromSheet enforces injury penalties and 5..95 clamping', () => {
  const camp = createStarterCampaign(1);
  camp.character.injuries.push({
    id: 'inj_1',
    name: 'Sprained Wrist',
    tier: 1,
    penaltyPct: -15,
  });

  const resolved = resolvePendingRollFromSheet(
    {
      skill: 'Melee & Brawn',
      base_pct: 99, // AI hallucinated base -> must be overridden by sheet (45)
      modifiers: [{ label: 'High Ground', value: 10 }],
      target_pct: 99,
      stakes: 'Disarm the brigand',
    },
    camp.character
  );
  // Sheet Melee & Brawn (45) + High Ground (+10) + Injury (-15) = 40%
  assert.equal(resolved.base_pct, 45);
  assert.equal(resolved.target_pct, 40);
});

/* --------------------------------------------------------------------------
   6. CUSTOM WORLD PARSING, CURRENCY FORMATTING & WCAG PALETTE SAFETY
   -------------------------------------------------------------------------- */
test('custom .md worlds parse diverse currencies, symbols, locations, and WCAG-safe palettes', () => {
  const cases: Array<{ md: string; expectedSymbol: string; sampleMoney: string }> = [
    {
      md: `# WORLD GUIDE: Rain City 1948\nCurrency: Dollars ($)\n## Districts\n1. Precinct Nine (Safe Hub, Threat 0/5): Rain-soaked desk.\n2. Harbor Pier (Threat 2/5): Foghorns.`,
      expectedSymbol: '$',
      sampleMoney: '$120',
    },
    {
      md: `# WORLD GUIDE: Eurozone Shadows\nCurrency: Euros (€)\n## Zones\n1. Central Station (Safe Hub, Threat 0/5): Marble concourse.\n2. Old Quarter (Threat 3/5): Narrow alleys.`,
      expectedSymbol: '€',
      sampleMoney: '€120',
    },
    {
      md: `# WORLD GUIDE: Dustbowl 2199\nCurrency: Bottle Caps (caps)\n## Settlements\n1. Rust Basin (Safe Hub, Threat 0/5): Scrap stalls.\n2. Rad Flats (Threat 4/5): Glowing dunes.`,
      expectedSymbol: 'caps',
      sampleMoney: '120 caps',
    },
    {
      md: `# WORLD GUIDE: Helix Station\nCurrency: Credits (CR)\n## Decks\n1. Promenade Deck (Safe Hub, Threat 0/5): Viewing dome.\n2. Reactor Spine (Threat 3/5): Shielded airlocks.`,
      expectedSymbol: 'CR',
      sampleMoney: '120 CR',
    },
  ];

  for (const tc of cases) {
    const parsed = parseWorldGuideLocations(tc.md, DEFAULT_RULES_MD);
    assert.equal(parsed.hudConfig.currency1Symbol, tc.expectedSymbol);
    assert.equal(formatMoney(120, parsed.hudConfig.currency1Symbol), tc.sampleMoney);
    assert.ok(parsed.locations.length >= 2);
    const adapted = adaptRulesIfAutoManaged(
      DEFAULT_RULES_MD,
      parsed.worldName,
      parsed.genre,
      parsed.hudConfig
    );
    assert.ok(adapted.rulesMd.includes(parsed.worldName));
  }

  // WCAG contrast enforcement rejects unreadable low-contrast AI palette
  const badPalette = ensureWcagThemePalette({
    name: 'Unreadable Theme',
    bg: '#111111',
    surface: '#161616',
    text: '#1c1c1c', // nearly invisible on #111111!
    accent: '#222222', // nearly invisible!
    danger: '#2a0000',
    fontStyle: 'sans',
  });
  assert.notEqual(badPalette.text, '#1c1c1c');
  assert.notEqual(badPalette.accent, '#222222');
});

test('parseGameplayOutput cleanly strips malformed or partial state blocks', () => {
  const output = parseGameplayOutput(
    `Rain lashes your coat as you step through the alley.\n<<<STATE>>>{"state_deltas":{"currency1_delta":15},"choices":["Inspect door","Keep walking"]}<<<END>>>`
  );
  assert.equal(output.narrative, 'Rain lashes your coat as you step through the alley.');
  assert.equal(output.state_deltas?.currency1_delta, 15);
  assert.deepEqual(output.choices, ['Inspect door', 'Keep walking']);

  // Malformed JSON fallback does not crash and preserves clean prose
  const broken = parseGameplayOutput(`You duck behind the crate.\n<<<STATE>>>{not valid json`);
  assert.equal(broken.narrative, 'You duck behind the crate.');
  assert.equal(broken.state_deltas, null);
});

/* --------------------------------------------------------------------------
   7. COHESIVE MAP BUILDING & GRAPH INTEGRITY
   -------------------------------------------------------------------------- */
test('normalizeLocationGraph enforces bidirectional routes, bridges islands, and prevents node stacking', () => {
  const messy: LocationNode[] = [
    {
      id: 'hub',
      name: 'Central Hub',
      subtitle: 'Safe zone',
      x: 50,
      y: 31,
      faction: 'Neutral',
      threat: 0,
      surveillance: 'Safe',
      connections: ['alley'], // one-way only
      pois: [],
    },
    {
      id: 'alley',
      name: 'Back Alley',
      subtitle: 'Narrow lane',
      x: 50, // stacked right on top of hub!
      y: 31,
      faction: 'Gang',
      threat: 2,
      surveillance: 'Low',
      connections: [],
      pois: [],
    },
    {
      id: 'island_a',
      name: 'Forgotten Pier',
      subtitle: 'Isolated pair A',
      x: 80,
      y: 45,
      faction: 'Smugglers',
      threat: 3,
      surveillance: 'High',
      connections: ['island_b'],
      pois: [],
    },
    {
      id: 'island_b',
      name: 'Lighthouse Point',
      subtitle: 'Isolated pair B',
      x: 82, // too close to island_a
      y: 45,
      faction: 'Smugglers',
      threat: 4,
      surveillance: 'High',
      connections: ['island_a'],
      pois: [],
    },
  ];

  const normalized = normalizeLocationGraph(messy, 'hub');
  assert.equal(normalized.length, 4);

  // Bidirectional symmetry for every edge
  const byId = new Map(normalized.map((n) => [n.id, n]));
  for (const node of normalized) {
    for (const cid of node.connections) {
      assert.ok(byId.get(cid)?.connections.includes(node.id), `Missing reverse link ${cid} -> ${node.id}`);
    }
  }

  // Single connected graph: every node reachable from hub
  for (const node of normalized) {
    const hops = computeShortestHops(normalized, 'hub', node.id);
    assert.ok(hops !== null, `Node ${node.id} is disconnected from hub`);
  }

  // Zero stacked/overlapping nodes
  for (let i = 0; i < normalized.length; i++) {
    for (let j = i + 1; j < normalized.length; j++) {
      const dist = Math.hypot(normalized[i].x - normalized[j].x, normalized[i].y - normalized[j].y);
      assert.ok(dist >= 13, `Nodes ${normalized[i].id} and ${normalized[j].id} overlap (dist=${dist.toFixed(1)})`);
    }
  }
});

test('applyStateDeltas creates & moves to new AI location in same turn without stacking or breaking links', () => {
  const camp = createStarterCampaign(1);
  camp.character.locationId = 'whisperwood';

  applyStateDeltas(camp, {
    locations_upsert: [
      {
        id: 'hidden_hollow',
        name: 'Smuggler Hollow',
        subtitle: 'Dry side tunnel beneath mossy roots.',
        faction: 'Rust-Tooth Goblins',
        threat: 2,
        // No x/y and no explicit connections -> should auto-place clear of all nodes and connect to whisperwood
      },
    ],
    location_id: 'hidden_hollow',
  });

  assert.equal(camp.character.locationId, 'hidden_hollow');
  const hollow = camp.locations.find((l) => l.id === 'hidden_hollow');
  const whisperwood = camp.locations.find((l) => l.id === 'whisperwood');
  assert.ok(hollow);
  assert.ok(hollow.connections.includes('whisperwood'));
  assert.ok(whisperwood?.connections.includes('hidden_hollow'));

  // Verify no overlap with existing locations
  for (const other of camp.locations) {
    if (other.id === hollow.id) continue;
    const dist = Math.hypot(hollow.x - other.x, hollow.y - other.y);
    assert.ok(dist >= 13, `New location ${hollow.id} collided with ${other.id} (dist=${dist.toFixed(1)})`);
  }
});

test('parseWorldGuideLocations handles 11+ regions and named connections without stacking or orphans', () => {
  const bigWorld = `# WORLD GUIDE: Eleven Isles
Currency: Pearls (prl)
## Regions
1. Port Dawn (Safe Hub, Threat 0/5): Harbor Market. Connects: Coral Spit, Windward Rock.
2. Coral Spit (Threat 1/5): Reef Shallows. Connects: Port Dawn.
3. Windward Rock (Threat 1/5): Signal Cairn. Connects: Port Dawn.
4. Sunken Atoll (Threat 2/5): Barnacle Arch. Connects: Mist Shoals.
5. Mist Shoals (Threat 2/5): Driftwood Pier. Connects: Sunken Atoll.
6. Iron Kelp Bay (Threat 3/5): Wreck Hull.
7. Siren Crag (Threat 3/5): Echo Cave.
8. Ash Caldera (Threat 4/5): Lava Vent.
9. Storm Spire (Threat 4/5): Brass Beacon.
10. Deep Trench (Threat 5/5): Leviathan Bones.
11. Quiet Cove (Safe Hub, Threat 0/5): Salt Cistern.`;

  const parsed = parseWorldGuideLocations(bigWorld, DEFAULT_RULES_MD);
  assert.equal(parsed.locations.length, 11);
  // Every island must be reachable from the first island
  for (const loc of parsed.locations) {
    assert.ok(
      computeShortestHops(parsed.locations, parsed.locations[0].id, loc.id) !== null,
      `Location ${loc.id} is unreachable`
    );
  }
  // Named connection "Coral Spit" resolved cleanly to Port Dawn
  const portDawn = parsed.locations[0];
  const coralSpit = parsed.locations.find((l) => l.name === 'Coral Spit')!;
  assert.ok(portDawn.connections.includes(coralSpit.id));

  // Verify manifestToLocations and buildTopoAtlas run cleanly on 11 nodes
  const fromManifest = manifestToLocations(parsed.manifest.map, parsed.genre);
  assert.equal(fromManifest.length, 11);
  const atlas = buildTopoAtlas(parsed.worldName, fromManifest, fromManifest[0].id, bigWorld);
  assert.ok(atlas.routes.length >= 10);

  // Verify placeNewLocationCoords returns deterministic bounds
  const pt = placeNewLocationCoords(fromManifest, [fromManifest[0].id], fromManifest[0].id, 'extra_isle');
  assert.ok(pt.x >= 12 && pt.x <= 88 && pt.y >= 10 && pt.y <= 52);
});

/* --------------------------------------------------------------------------
   8. STORY DRIFT PREVENTION & AUTO ACTION TRAY PREFERENCE
   -------------------------------------------------------------------------- */
test('applyStateDeltas preserves ongoing scene facts and clears stale NPCs on location change', () => {
  const camp = createStarterCampaign(1);
  const initialFactCount = camp.sceneState.facts.length;
  assert.ok(initialFactCount >= 3);

  // 1. Staying in the same location & emitting 1 new incremental fact merges instead of wiping old facts
  applyStateDeltas(camp, {
    scene: {
      facts: ['The bruised scout slid a charcoal map half-way across the table.'],
    },
  });
  assert.ok(
    camp.sceneState.facts.some((f) => f.includes('12 gp slate')),
    'Prior canon fact should be preserved when adding 1 incremental fact'
  );
  assert.ok(
    camp.sceneState.facts.some((f) => f.includes('charcoal map half-way')),
    'New incremental fact should be appended'
  );

  // 2. Empty facts array in same room does NOT wipe canon facts
  const beforeEmpty = [...camp.sceneState.facts];
  applyStateDeltas(camp, { scene: { facts: [] } });
  assert.deepEqual(camp.sceneState.facts, beforeEmpty);

  // 3. Moving to a new location without explicit present_npcs clears stale old-room NPCs
  applyStateDeltas(camp, {
    location_id: 'whisperwood',
    scene: {
      objective: 'Track goblin bootprints down Whisperwood Trail',
      facts: ['Cold drizzle drips from the pine canopy.'],
    },
  });
  assert.equal(camp.character.locationId, 'whisperwood');
  assert.deepEqual(camp.sceneState.presentNpcs, []);
  assert.deepEqual(camp.sceneState.facts, ['Cold drizzle drips from the pine canopy.']);
});

test('buildCompactStateSnapshot anchors exits, NPC debts, dead NPCs, and last narrative beat', () => {
  const camp = createStarterCampaign(1);
  camp.npcs.push({
    id: 'npc_fallen',
    name: 'Vorn the Guide',
    role: 'Scout',
    faction: 'Brindleford',
    trust: 20,
    status: 'DEAD',
    location: 'Whisperwood Trail',
    debt: '',
    notes: 'Ambushed near the watchtower.',
  });

  const snap = buildCompactStateSnapshot(camp, true);
  assert.ok(snap.loc && Array.isArray(snap.loc.exits) && snap.loc.exits.length >= 2);
  assert.ok(snap.loc.exits.some((e) => e.startsWith('whisperwood:')));
  assert.ok(snap.npcs.some((n) => n.name === 'Marta Greaves' && n.debt?.includes('12 gp')));
  assert.ok(Array.isArray(snap.dead_npcs) && snap.dead_npcs.includes('Vorn the Guide'));
  assert.ok(typeof snap.last_beat === 'string' && snap.last_beat.length > 20);
});

test('showActionTray defaults to true while GM keeps generating choices for instant show/hide toggling', () => {
  const settings = defaultSettings();
  assert.equal(settings.showActionTray, true);

  const camp = createStarterCampaign(1);
  const promptShown = buildStaticSystemPrompt(camp, { ...settings, showActionTray: true });
  const promptHidden = buildStaticSystemPrompt(camp, { ...settings, showActionTray: false });

  assert.ok(promptShown.includes('ALWAYS GIVE 3 DISTINCT CHOICES'));
  assert.ok(promptHidden.includes('ALWAYS GIVE 3 DISTINCT CHOICES'));
});

test('GM_STYLES and buildStaticSystemPrompt enforce strict player agency and zero puppeteering', () => {
  for (const style of Object.values(GM_STYLES)) {
    assert.ok(!/push the scene forward/i.test(style.prompt));
    assert.ok(style.prompt.includes('1-2'));
    assert.ok(style.prompt.includes('2-3'));
  }

  const camp = createStarterCampaign(1);
  const sysPrompt = buildStaticSystemPrompt(camp, defaultSettings());
  assert.ok(sysPrompt.includes('STRICT PLAYER AGENCY & PACING (NEVER VIOLATE):'));
  assert.ok(sysPrompt.includes('ZERO PUPPETEERING:'));
  assert.ok(sysPrompt.includes('REACT ONLY TO THE STATED INPUT, THEN STOP:'));
  assert.ok(sysPrompt.includes('NO AUTO-TRAVEL OR TIME SKIPS:'));
  assert.ok(sysPrompt.includes('NO TACTICAL DECISIONS FOR THE PLAYER:'));
  assert.ok(sysPrompt.includes('FILL SPACE WITH THE WORLD, NOT THE PLAYER:'));
  assert.ok(sysPrompt.includes('EXAMPLE OF WHAT NOT TO DO:'));
  assert.ok(sysPrompt.includes('EXAMPLE OF CORRECT RESPONSE:'));
  assert.ok(sysPrompt.includes('3. MANDATORY ROLL LOCK (FREEZE BEFORE IMPACT)'));
  assert.ok(sysPrompt.includes('FREEZE BEFORE OUTCOME:'));
  assert.ok(sysPrompt.includes('ONE CHECK AT A TIME:'));
  assert.ok(sysPrompt.includes('COMBAT STATE:'));
  assert.ok(sysPrompt.includes('[D100 ROLL RESOLVED]'));
});

test('per-slot rulesMd and worldMd stay isolated across slots and backfill cleanly', () => {
  const settings = defaultSettings();
  const slot1 = buildEmptyCampaign(1, { rulesMd: settings.rulesMd, worldMd: settings.worldMd });
  assert.equal(slot1.rulesMd, DEFAULT_RULES_MD);
  assert.equal(slot1.worldMd, DEFAULT_WORLD_MD);

  // Legacy campaign missing rulesMd/worldMd backfills from fallback settings
  const legacyNoFiles = { ...buildEmptyCampaign(2), rulesMd: '', worldMd: '' };
  ensureCampaignFields(legacyNoFiles, {
    rulesMd: '# GASLAMP RULES\nCustom Crowns rules.',
    worldMd: '# WORLD GUIDE: IRONSMOKE 1924\nFoggy gaslamp canals.',
  });
  assert.ok(legacyNoFiles.rulesMd.includes('GASLAMP RULES'));
  assert.ok(legacyNoFiles.worldMd.includes('IRONSMOKE 1924'));

  // System prompt reads each slot's own rules/world instead of clobbering with global settings
  const slot3 = buildEmptyCampaign(3, {
    rulesMd: '# SALVAGE STATION RULES\nCurrency 1: Credits (cr) | Currency 2: Oxygen (O2)',
    worldMd: '# WORLD GUIDE: HULK-9 SALVAGE RING\nDerelict orbital scrapyard.',
  });
  const prompt2 = buildStaticSystemPrompt(legacyNoFiles, settings);
  const prompt3 = buildStaticSystemPrompt(slot3, settings);
  assert.ok(prompt2.includes('IRONSMOKE 1924'));
  assert.ok(!prompt2.includes('HULK-9 SALVAGE RING'));
  assert.ok(prompt3.includes('HULK-9 SALVAGE RING'));
  assert.ok(prompt3.includes('SALVAGE STATION RULES'));
  assert.ok(!prompt3.includes('BRINDLEFORD'));
});

test('AI World & Rules Forge prompt builder and JSON parser validate structure cleanly', () => {
  assert.deepEqual([...WORLD_FORGE_TONES], [
    'Gritty & Grounded',
    'Heroic & Pulpy',
    'Dark & Tactical',
    'Weird & Mysterious',
  ]);

  const { systemInstruction, userPrompt } = buildWorldForgePrompt(
    'Gritty 1920s gaslamp crime city with Crowns & Heat',
    'Gritty & Grounded'
  );
  assert.ok(systemInstruction.includes('{"rulesMd": "...", "worldMd": "..."}'));
  assert.ok(systemInstruction.includes('Do NOT include generic POV instructions'));
  assert.ok(systemInstruction.includes('## 1. HUD Config'));
  assert.ok(systemInstruction.includes('Abilities Tab:'));
  assert.ok(systemInstruction.includes('## 2. 6 Core Skills'));
  assert.ok(systemInstruction.includes('starting at 40%, distribute 100 points (max 80%)'));
  assert.ok(systemInstruction.includes('## 3. World-Specific Magic, Tech, or Abilities System'));
  assert.ok(systemInstruction.includes('3 concrete Starting Abilities'));
  assert.ok(systemInstruction.includes('## 4. Starting Kit'));
  assert.ok(systemInstruction.includes('## 5. Custom Progression Rules'));
  assert.ok(systemInstruction.includes('[id: <snake_case_id>]'));
  assert.ok(systemInstruction.includes('Connects:'));
  assert.ok(systemInstruction.includes('## Notable NPCs'));
  assert.ok(systemInstruction.includes('## Day 1 Starting Hooks'));
  assert.ok(userPrompt.includes('Gritty 1920s gaslamp crime city'));
  assert.ok(userPrompt.includes('Gritty & Grounded'));

  const sampleRules = `# GASLAMP SYNDICATE RULES\n## 1. HUD Config\n- Currency 1: Crowns (Cr) — bribes and blades.\n- Currency 2: Renown (RN) — syndicate standing.\n- Local Threat (0-5): Heat — patrol vigilance.\n- Major Threat (0-5): Crackdown — marshal sweep.\n- Comms Tab: Wire — telegrams & tips.\n- Abilities Tab: Schemes & Gadgets — street tricks and clockwork toys.\n- 3 Storage Zones: Coat | Satchel | Safehouse.`;
  const sampleWorld = `# WORLD GUIDE: BLACKWELL CANAL 1924\nGaslamp fog coils over brick wharves and syndicate counting houses.\nPalette: Amber gaslamp glow, wet slate, tarnished brass.\n## Six Locations\n1. Soot Wharf [id: soot_wharf] (Safe Hub, Threat 0/5, Dockers): Lantern Pub, Pawn Cage. Connects: canal_locks, brass_ward.\n2. Canal Locks [id: canal_locks] (Transit, Threat 1/5, Bargemen): Lockhouse, Smuggler Pier. Connects: soot_wharf, brass_ward.`;

  const parsed = parseWorldForgeOutput(
    `\`\`\`json\n${JSON.stringify({ rulesMd: sampleRules, worldMd: sampleWorld })}\n\`\`\``
  );
  assert.equal(parsed.worldTitle, 'BLACKWELL CANAL 1924');
  assert.ok(parsed.rulesMd.includes('Crowns (Cr)'));
  assert.ok(parsed.worldMd.includes('[id: soot_wharf]'));

  // Parsed output feeds cleanly into parseWorldGuideLocations for map/currency/abilitiesLabel adaptation
  const guide = parseWorldGuideLocations(parsed.worldMd, parsed.rulesMd);
  assert.equal(guide.hudConfig.currency1Symbol, 'Cr');
  assert.equal(guide.hudConfig.abilitiesLabel, 'Schemes & Gadgets');
  assert.ok(guide.locations.length >= 2);

  assert.throws(() => parseWorldForgeOutput('{"rulesMd":"too short","worldMd":""}'));
});

test('resolvePendingRollFromSheet enforces exact/partial skill lookup and appends ALL active injuries cleanly', () => {
  const camp = createStarterCampaign(1);
  camp.character.injuries = [
    { id: 'i1', name: 'Cracked Ribs', tier: 2, penaltyPct: -15, notes: '' },
    { id: 'i2', name: 'Sprained Wrist', tier: 1, penaltyPct: -10, notes: '' },
  ];

  // AI hallucinates base_pct 85 for partial skill name "stealth" and omits both injuries
  const resolved = resolvePendingRollFromSheet(
    {
      skill: 'stealth',
      base_pct: 85,
      modifiers: [{ label: 'Torchlight Glare', value: -5 }],
      target_pct: 80,
      stakes: 'Slip past the sentry',
    },
    camp.character
  );
  assert.equal(resolved.skill, 'Stealth & Traps');
  assert.equal(resolved.base_pct, 55);
  assert.equal(resolved.modifiers.length, 3);
  assert.ok(resolved.modifiers.some((m) => m.label === 'Cracked Ribs' && m.value === -15));
  assert.ok(resolved.modifiers.some((m) => m.label === 'Sprained Wrist' && m.value === -10));
  // 55 - 5 - 15 - 10 = 25
  assert.equal(resolved.target_pct, 25);
});

test('buildStaticSystemPrompt includes /fix_state and combat/progression bookkeeping rules', () => {
  const camp = createStarterCampaign(1);
  const sys = buildStaticSystemPrompt(camp, defaultSettings());
  assert.ok(sys.includes('/fix_state'));
  assert.ok(sys.includes('COMBAT & PROGRESSION BOOKKEEPING'));
  assert.ok(sys.includes('Fresh, Wounded, Staggered, Down'));
  assert.ok(sys.includes('combat.active: false'));
});

test('BOOTSTRAP_JSON_CONTRACT includes openingScene and normalizeOpeningScene populates Turn-0 sceneState', () => {
  assert.ok(BOOTSTRAP_JSON_CONTRACT.includes('"openingScene":{"present_npcs":[""],"objective":"","facts":[""]}'));

  const camp = createStarterCampaign(1);
  const fromAi = normalizeOpeningScene(
    {
      present_npcs: ['Marta Greaves', 'Bruised Scout'],
      objective: 'Negotiate for the side-tunnel map',
      facts: ['Rain lashes the tavern shutters', 'The scout clutches a charcoal map tube'],
    },
    camp
  );
  assert.deepEqual(fromAi.presentNpcs, ['Marta Greaves', 'Bruised Scout']);
  assert.equal(fromAi.objective, 'Negotiate for the side-tunnel map');
  assert.equal(fromAi.facts.length, 2);

  // Graceful fallback if AI omits openingScene
  const fallback = normalizeOpeningScene(null, camp);
  assert.ok(fallback.objective.length > 0);
  assert.ok(fallback.facts.length > 0);
});

test('parseGameplayOutput strips stray <<<END>>>, orphaned <<<STATE>>>, and unclosed code fences', () => {
  const strayEnd = parseGameplayOutput(
    'You duck behind the barrel as arrows thud into the oak. <<<END>>>\n```json'
  );
  assert.equal(strayEnd.narrative, 'You duck behind the barrel as arrows thud into the oak.');
  assert.ok(!strayEnd.narrative.includes('<<<'));
  assert.ok(!strayEnd.narrative.includes('```'));

  const orphanedState = parseGameplayOutput(
    'Steel rings against stone in the narrow corridor.\n```json\n<<<STATE>>>{"choices":["Strike","Retreat","Parley"],"pending_roll":null}<<<END>>>'
  );
  assert.equal(orphanedState.narrative, 'Steel rings against stone in the narrow corridor.');
  assert.equal(orphanedState.choices.length, 3);

  const jsonWrappedStray = parseGameplayOutput(
    JSON.stringify({
      narrative: 'The gate slams shut behind you. <<<END>>>\n```',
      choices: ['Inspect lock', 'Listen at door', 'Light torch'],
      pending_roll: null,
    })
  );
  assert.equal(jsonWrappedStray.narrative, 'The gate slams shut behind you.');
  assert.equal(sanitizeNarrativeProse('Clean text <<<STATE>>>{"broken":1'), 'Clean text');
});

test('Decision-First PROSE_STATE_CONTRACT and extractStreamingProse prevent tag flashing and surface calculating odds', () => {
  assert.ok(PROSE_STATE_CONTRACT.includes('<<<ROLL>>>'));
  assert.ok(PROSE_STATE_CONTRACT.includes('<<<PROSE>>>'));
  assert.ok(PROSE_STATE_CONTRACT.includes('<<<NARRATE>>>'));
  assert.ok(PROSE_STATE_CONTRACT.includes('NEVER deduct ammo, spend ability uses, inflict harm'));

  // Partial opening tags (< 13 chars starting with <) must never flash
  for (const partial of ['<', '<<<', '<<<ROL', '<<<NARRA', '<<<NARRATE>>']) {
    const res = extractStreamingProse(partial);
    assert.equal(res.prose, '');
    assert.equal(res.isCheckingRoll, false);
  }

  // <<<ROLL>>> before <<<PROSE>>> triggers isCheckingRoll without showing JSON
  const midRoll = extractStreamingProse('<<<ROLL>>>{"skill":"Ranged & Reflex","base_pct":45');
  assert.equal(midRoll.prose, '');
  assert.equal(midRoll.isCheckingRoll, true);

  // <<<ROLL>>>...<<<PROSE>>> streams only the prose after <<<PROSE>>> and stops at <<<STATE
  const afterProse = extractStreamingProse(
    '<<<ROLL>>>{"skill":"Ranged & Reflex","base_pct":45}<<<PROSE>>>\nYou raise the bow as the guard turns.<<<STATE>>>{"choices":[]}'
  );
  assert.equal(afterProse.prose, 'You raise the bow as the guard turns.');
  assert.equal(afterProse.inStateBlock, true);
  assert.equal(afterProse.isCheckingRoll, false);

  // <<<NARRATE>>> strips the leading decision tag cleanly
  const narrate = extractStreamingProse('<<<NARRATE>>>\n\nMarta slides the mug across the oak bar.');
  assert.equal(narrate.prose, 'Marta slides the mug across the oak bar.');
  assert.equal(narrate.isCheckingRoll, false);
});

test('parseGameplayOutput handles front-loaded <<<ROLL>>>, forces empty choices, and strips pre-roll ammo/harm deltas', () => {
  const rawRollTurn = `<<<ROLL>>>{"skill":"Ranged & Reflex","base_pct":99,"modifiers":[{"label":"Dim hall","value":-10}],"target_pct":89,"stakes":"Drop the sentry before he yells"}<<<PROSE>>>
You snap the rifle up as the corridor guard pivots toward your bootsteps. Your finger tightens on the trigger right as his hand reaches for his alarm horn.
<<<STATE>>>{"choices":["Should be stripped","Option 2","Option 3"],"state_deltas":{"items_ammo_delta":[{"name":"Rifle","delta":-1}],"harm_tier":2,"harm_tier_delta":1,"is_dead":true,"combat":{"active":true,"range":"Close","cover":"Corridor wall","environment":"Flickering hall","enemies":[{"name":"Guard 1","status":"Alert","distance":"Close"}]}}}<<<END>>>`;

  const parsed = parseGameplayOutput(rawRollTurn);
  assert.ok(parsed.pending_roll);
  assert.equal(parsed.pending_roll.skill, 'Ranged & Reflex');
  assert.deepEqual(parsed.choices, []);
  assert.ok(!parsed.narrative.includes('<<<'));
  assert.ok(parsed.narrative.startsWith('You snap the rifle up'));
  // Pre-roll ammo & harm deltas are suppressed while combat state is preserved!
  assert.equal(parsed.state_deltas?.items_ammo_delta, undefined);
  assert.equal(parsed.state_deltas?.harm_tier, undefined);
  assert.equal(parsed.state_deltas?.harm_tier_delta, undefined);
  assert.equal(parsed.state_deltas?.is_dead, undefined);
  assert.equal(parsed.state_deltas?.combat?.active, true);

  // Verify honest sheet lookup + injury math still works with front-loaded pending_roll
  const camp = createStarterCampaign(1);
  camp.character.injuries = [{ id: 'inj1', name: 'Bruised Shoulder', tier: 2, penaltyPct: -15, notes: '' }];
  const verified = resolvePendingRollFromSheet(parsed.pending_roll, camp.character);
  assert.equal(verified.skill, 'Ranged & Reflex');
  assert.equal(verified.base_pct, 45);
  assert.equal(verified.target_pct, 20); // 45 - 10 - 15 = 20

  // Backward compatibility: <<<NARRATE>>> + <<<STATE>>> works cleanly
  const narrateTurn = `<<<NARRATE>>>\nThe merchant laughs and sets the ledger down.\n<<<STATE>>>{"choices":["Ask price","Leave shop","Inspect lockbox"],"pending_roll":null,"state_deltas":{"time_minutes_elapsed":5}}<<<END>>>`;
  const parsedNarrate = parseGameplayOutput(narrateTurn);
  assert.equal(parsedNarrate.pending_roll, null);
  assert.equal(parsedNarrate.choices.length, 3);
  assert.equal(parsedNarrate.narrative, 'The merchant laughs and sets the ledger down.');
});

test('client-side risky-action detector flags risky verbs, respects safe negations, and drives buildTurnRollReminder', () => {
  assert.equal(detectRiskyPlayerAction('I shoot the guard before he sounds the horn', false), true);
  assert.equal(detectRiskyPlayerAction('I try to pick the lock on the iron chest', false), true);
  assert.equal(detectRiskyPlayerAction('I bend the water from the trough toward his feet', false), true);
  assert.equal(detectRiskyPlayerAction('I try to bluff my way past the checkpoint', false), true);

  // Safe negations & non-risky actions must NOT force a roll
  assert.equal(detectRiskyPlayerAction("I don't shoot, I holster my pistol and raise my hands", false), false);
  assert.equal(detectRiskyPlayerAction('I lower my sword and step back', false), false);
  assert.equal(detectRiskyPlayerAction('I ask Marta about the missing crates', false), false);
  assert.equal(detectRiskyPlayerAction('I shoot the guard', true), false); // already resolved roll
  assert.equal(detectRiskyPlayerAction('/fix_state refund 1 arrow from my failed attack', false), false);

  const riskyPrompt = buildTurnRollReminder({
    isRoll: false,
    isFixState: false,
    combatActive: false,
    looksRisky: true,
  });
  assert.ok(riskyPrompt.includes('MANDATORY ROLL LOCK'));
  assert.ok(riskyPrompt.includes('<<<ROLL>>>{...}<<<PROSE>>>'));

  const resolvedPrompt = buildTurnRollReminder({
    isRoll: true,
    isFixState: false,
    combatActive: true,
    looksRisky: false,
  });
  assert.ok(resolvedPrompt.includes('<<<NARRATE>>>'));
  assert.ok(resolvedPrompt.includes('D100 ROLL ALREADY RESOLVED ABOVE'));

  const safePrompt = buildTurnRollReminder({
    isRoll: false,
    isFixState: false,
    combatActive: false,
    looksRisky: false,
  });
  assert.ok(safePrompt.includes('<<<ROLL>>>{...}<<<PROSE>>>'));
  assert.ok(safePrompt.includes('<<<NARRATE>>>'));
});

test('legacy world continuity keeps new hero chronicle clean, creates single third-person lore entry, and guards buildStaticSystemPrompt', () => {
  const deadCamp = createStarterCampaign(1);
  deadCamp.worldName = 'Oakhaven';
  deadCamp.character.name = 'Kael Thorne';
  deadCamp.clock = { day: 4, minutes: 1200 };
  deadCamp.status = 'DEAD';
  deadCamp.chronicle = [
    { turnRange: 'T1-4', summary: 'Kael brokered a truce with Marta.' },
    { turnRange: 'T5-8', summary: 'Kael infiltrated the Sunken Keep cellar.' },
    { turnRange: 'T9-12', summary: 'Kael tripped the iron portcullis ambush.' },
  ];
  deadCamp.obituary = {
    name: 'Kael Thorne',
    alias: 'Red',
    worldName: 'Oakhaven',
    tier: 'Tier 1',
    daysSurvived: 4,
    turnsPlayed: 12,
    finalCash: '35 gp',
    cause: 'felled by skeletal halberdiers in the Sunken Keep',
    highlights: ['Tripped the iron portcullis ambush.'],
    diedAt: '2026-12-10T00:00:00.000Z',
  };
  deadCamp.combat = {
    active: true,
    range: 'Close',
    cover: 'Broken pillar',
    environment: 'Flooded crypt',
    enemies: [{ name: 'Skeletal Halberdier', status: 'Fresh', distance: 'Close' }],
  };

  // Bootstrap note is empty for normal launches and strict for legacy launches
  assert.equal(buildLegacyBootstrapNote('Sera Lind', null), '');
  const legacyNote = buildLegacyBootstrapNote('Sera Lind', deadCamp);
  assert.ok(legacyNote.includes('LEGACY WORLD CONTINUITY: A BRAND-NEW protagonist (Sera Lind)'));
  assert.ok(legacyNote.includes('previous operative (Kael Thorne) died (felled by skeletal halberdiers in the Sunken Keep)'));
  assert.ok(legacyNote.includes('Start at the safe hub on a fresh morning'));
  assert.ok(legacyNote.includes("NEVER resume the dead character's active combat, conversation, or unfinished scene"));

  // Hydrate new campaign with polluted transient fields to prove reset works
  const newCamp = buildEmptyCampaign(1);
  newCamp.worldName = 'Oakhaven';
  newCamp.character.name = 'Sera Lind';
  newCamp.chronicle = [{ turnRange: 'T1', summary: 'Should be wiped' }];
  newCamp.lastCompressedTurn = 9;
  newCamp.combat = { ...deadCamp.combat };
  newCamp.pendingRoll = {
    skill: 'Melee & Grit',
    base_pct: 45,
    modifiers: [],
    target_pct: 45,
    stakes: 'Old roll',
  };
  newCamp.recentTransactions = [
    { turn: 12, kind: 'c1', amount: 15, reason: 'Old loot', before: 20, after: 35 },
  ];

  applyLegacyWorldToCampaign(newCamp, deadCamp);

  // Personal chronicle & transient state must be completely clean
  assert.deepEqual(newCamp.chronicle, []);
  assert.equal(newCamp.lastCompressedTurn, 0);
  assert.deepEqual(newCamp.combat, {
    active: false,
    range: '',
    cover: '',
    playerCover: 'Exposed',
    environment: '',
    enemies: [],
  });
  assert.equal(newCamp.activeShop, null);
  assert.equal(newCamp.pendingRoll, null);
  assert.deepEqual(newCamp.recentTransactions, []);

  // Graveyard preserves predecessor obituary
  assert.equal(newCamp.graveyard.length, 1);
  assert.equal(newCamp.graveyard[0].name, 'Kael Thorne');

  // Exactly ONE concise third-person lore entry summarizing the last 2 chronicle entries
  assert.equal(newCamp.lorebook.length, 1);
  const lore = newCamp.lorebook[0];
  assert.equal(lore.title, 'Fallen Predecessor: Kael Thorne');
  assert.deepEqual(lore.keywords, ['Kael Thorne', 'Oakhaven', 'predecessor', 'rumor']);
  assert.ok(lore.summary.includes('Kael Thorne died on Day 4 (felled by skeletal halberdiers in the Sunken Keep).'));
  assert.ok(lore.summary.includes('Kael infiltrated the Sunken Keep cellar.'));
  assert.ok(lore.summary.includes('Kael tripped the iron portcullis ambush.'));
  assert.ok(!lore.summary.includes('brokered a truce')); // only last 2 entries

  // selectRelevantLore finds the predecessor when asking about rumors
  const matchedLore = selectRelevantLore(newCamp, 'I ask Marta about any rumor from the keep');
  assert.equal(matchedLore.length, 1);
  assert.equal(matchedLore[0].title, 'Fallen Predecessor: Kael Thorne');

  // buildStaticSystemPrompt reinforces protagonist separation for legacy campaigns only
  const legacySys = buildStaticSystemPrompt(newCamp, defaultSettings());
  assert.ok(legacySys.includes('LEGACY PROTAGONIST SEPARATION'));
  assert.ok(legacySys.includes('living protagonist "Sera Lind"'));
  assert.ok(legacySys.includes('Kael Thorne'));

  const freshCamp = createStarterCampaign(2);
  resetTransientCampaignState(freshCamp);
  assert.deepEqual(freshCamp.combat, {
    active: false,
    range: '',
    cover: '',
    playerCover: 'Exposed',
    environment: '',
    enemies: [],
  });
  assert.equal(freshCamp.activeShop, null);
  assert.equal(freshCamp.pendingRoll, null);
  assert.deepEqual(freshCamp.recentTransactions, []);
  const freshSys = buildStaticSystemPrompt(freshCamp, defaultSettings());
  assert.ok(!freshSys.includes('LEGACY PROTAGONIST SEPARATION'));
});

test('fair tabletop roll tuning: SUCCESS WITH A COST prompt, unmatched skill base 45, and tightened RISKY_VERB_RE', () => {
  // 1. Roll prompt explicitly instructs GM not to make SUCCESS WITH A COST whiff
  const swc = resolveD100Roll('Lockpicking', 50, 65);
  assert.equal(swc.outcome, 'SUCCESS WITH A COST');
  assert.equal(swc.tone, 'warn');
  const rollPrompt = buildResolvedRollPrompt(swc, 'Open the vault before patrol arrives');
  assert.ok(rollPrompt.includes('Result: SUCCESS WITH A COST'));
  assert.ok(
    rollPrompt.includes(
      "If Result is SUCCESS WITH A COST, the player's action SUCCEEDS and achieves their main goal, but introduces a sharp complication, cost, or twist—do NOT make them whiff."
    )
  );

  // 2. Unmatched skill in resolvePendingRollFromSheet defaults base to 45
  const camp = createStarterCampaign(1);
  camp.character.injuries = [];
  const unmatched = resolvePendingRollFromSheet(
    {
      skill: 'Deep-Sea Navigation',
      base_pct: 25,
      modifiers: [{ label: 'Rough Chop', value: -10 }],
      target_pct: 15,
      stakes: 'Steer clear of the reef',
    },
    camp.character
  );
  assert.equal(unmatched.skill, 'Deep-Sea Navigation');
  assert.equal(unmatched.base_pct, 45);
  assert.equal(unmatched.target_pct, 35);

  // 3. Tightened RISKY_VERB_RE omits everyday conversational/movement verbs but keeps combat/sabotage/stealth/deception
  for (const routine of [
    'I jump across the puddle on the lane',
    'I climb the inn stairs to my room',
    'I grab a mug of ale from the counter',
    'I convince the barkeep to share local news',
    'I persuade Marta to give us directions',
  ]) {
    assert.equal(detectRiskyPlayerAction(routine, false), false, `Routine action should not force roll: ${routine}`);
  }

  for (const risky of [
    'I shoot the watchman from the balcony',
    'I sneak past the cellar sentinel',
    'I hack the security terminal',
    'I bluff the gate captain with forged papers',
    'I steal the key ring from his belt',
  ]) {
    assert.equal(detectRiskyPlayerAction(risky, false), true, `Risky action must trigger detector: ${risky}`);
  }
});

test('Storefront anti-auto-buy guardrail strips negative currency/offered items and purchaseShopItem handles item/ammo/heal/service', () => {
  const aiTurnWithAutoBuy = `<<<NARRATE>>>
Hector wipes grease off his hands and lays out his bench stock under the bare bulb.
<<<STATE>>>{"choices":["Browse gear","Ask about rifles","Leave garage"],"pending_roll":null,"shop_offer":{"vendor":"Hector 'Sparks' Bell","subtitle":"Tinker's Alley Garage","items":[{"name":"Hush-Baffle Suppressor","price":120,"type":"item","zoneIdx":1,"qty":1,"ammo":null,"maxAmmo":null,"notes":"Silences .38 revolver (+15% stealth shots)"},{"name":".38 Ammo Box","price":40,"type":"ammo","qty":1,"notes":"Refills .38 revolver"},{"name":"Stitch-Up & Tonic","price":180,"type":"heal","notes":"Clears Wounded and active injuries"},{"name":"Dockyard Passcode","price":50,"type":"service","notes":"Bypasses harbor sentry gate"}]},"state_deltas":{"currency1_delta":-120,"currency1_reason":"Bought suppressor","items_add":[{"name":"Hush-Baffle Suppressor","zoneIdx":1,"qty":1},{"name":"Free Grease Rag","zoneIdx":1,"qty":1}]}}<<<END>>>`;

  const parsed = parseGameplayOutput(aiTurnWithAutoBuy);
  assert.ok(parsed.shop_offer);
  assert.equal(parsed.shop_offer.vendor, "Hector 'Sparks' Bell");
  assert.equal(parsed.shop_offer.items.length, 4);

  // Anti-auto-buy lock stripped -120 currency1_delta and the offered suppressor, while keeping unrelated Free Grease Rag!
  assert.equal(parsed.state_deltas?.currency1_delta, undefined);
  assert.equal(parsed.state_deltas?.items_add?.length, 1);
  assert.equal(parsed.state_deltas?.items_add?.[0].name, 'Free Grease Rag');

  // Defense-in-depth stripShopAutoBuyDeltas direct check
  const directStripped = stripShopAutoBuyDeltas(
    { currency1_delta: -80, items_add: [{ name: 'Hush-Baffle Suppressor' }] },
    parsed.shop_offer
  );
  assert.equal(directStripped?.currency1_delta, undefined);
  assert.equal(directStripped?.items_add, undefined);

  // Instant JS purchases via purchaseShopItem
  const camp = createStarterCampaign(1);
  camp.hudConfig.currency1Label = 'Dollars';
  camp.hudConfig.currency1Symbol = '$';
  camp.hudConfig.zones = ['Coat & Holster', 'Tool Satchel', 'Workshop Stash'];
  camp.character.currency1 = 360;
  camp.character.harmTier = 2;
  camp.character.injuries = [{ id: 'inj1', name: 'Graze Wound', tier: 2, penaltyPct: -15 }];
  camp.inventory = [
    {
      id: 'w1',
      name: '.38 Revolver',
      zoneIdx: 0,
      concealed: false,
      qty: 1,
      ammo: 2,
      maxAmmo: 6,
      condition: 'Good',
      hot: false,
      notes: '',
    },
  ];
  camp.activeShop = parsed.shop_offer;

  // 1) Buy non-repeatable item into chosen zone 0 (Coat & Holster)
  const r1 = purchaseShopItem(camp, 0, 0);
  assert.equal(r1.ok, true);
  assert.equal(camp.character.currency1, 240);
  assert.equal(camp.activeShop.items[0].purchased, true);
  assert.equal(isShopItemRepeatable(camp.activeShop.items[0]), false);
  assert.ok(camp.inventory.some((i) => i.name === 'Hush-Baffle Suppressor' && i.zoneIdx === 0));
  assert.ok(camp.chat[camp.chat.length - 1].role === 'system');
  assert.ok(camp.chat[camp.chat.length - 1].text.includes("Bought Hush-Baffle Suppressor from Hector 'Sparks' Bell (-$120)"));

  // Double-buying a non-repeatable item is rejected
  const r1Dup = purchaseShopItem(camp, 0, 0);
  assert.equal(r1Dup.ok, false);
  assert.equal(camp.character.currency1, 240);

  // 2) Buy ammo -> refills matching .38 Revolver to 6/6 and stays repeatable
  const r2 = purchaseShopItem(camp, 1, 1);
  assert.equal(r2.ok, true);
  assert.equal(camp.character.currency1, 200);
  assert.equal(camp.inventory[0].ammo, 6);
  assert.equal(camp.activeShop.items[1].purchased, false);

  // 3) Buy heal -> clears harmTier=0 & injuries=[]
  const r3 = purchaseShopItem(camp, 2, 1);
  assert.equal(r3.ok, true);
  assert.equal(camp.character.currency1, 20);
  assert.equal(camp.character.harmTier, 0);
  assert.deepEqual(camp.character.injuries, []);

  // 4) Unaffordable service ($50 > $20) is rejected cleanly
  const r4Fail = purchaseShopItem(camp, 3, 1);
  assert.equal(r4Fail.ok, false);
  assert.equal(camp.character.currency1, 20);

  // 5) LIVE_STATE exposes recent_purchases so GM knows what was bought
  const snap = buildCompactStateSnapshot(camp, false) as { recent_purchases?: string[] };
  assert.ok(Array.isArray(snap.recent_purchases));
  assert.ok(snap.recent_purchases!.some((p) => p.includes('Hush-Baffle Suppressor')));
});

test('Tactical combat overhaul tracks enemy HP, playerCover, intents, combat roll bands, and system directives', () => {
  const camp = createStarterCampaign(1);
  applyStateDeltas(camp, {
    combat: {
      active: true,
      range: 'Medium',
      playerCover: 'Light Cover',
      environment: 'Rain-slicked warehouse floor',
      enemies: [
        {
          name: 'Syndicate Enforcer',
          hp: 3,
          maxHp: 3,
          status: 'Fresh',
          distance: 'Medium',
          intent: 'Aiming shotgun at doorway',
        },
        {
          name: 'Lookout Thug',
          hp: 2,
          maxHp: 2,
          status: 'Fresh',
          distance: 'Close',
          intent: 'Rushing with knife',
        },
      ],
    },
  });

  assert.equal(camp.combat.active, true);
  assert.equal(camp.combat.playerCover, 'Light Cover');
  assert.equal(camp.combat.enemies[0].hp, 3);
  assert.equal(camp.combat.enemies[0].maxHp, 3);
  assert.equal(camp.combat.enemies[0].intent, 'Aiming shotgun at doorway');

  // Partial update preserves maxHp and updates damaged HP + Down status
  applyStateDeltas(camp, {
    combat: {
      active: true,
      range: 'Close',
      playerCover: 'Hard Cover',
      enemies: [
        {
          name: 'Syndicate Enforcer',
          hp: 1,
          status: 'Wounded',
          distance: 'Medium',
          intent: 'Reloading behind crate',
        },
        {
          name: 'Lookout Thug',
          status: 'Down',
          distance: 'Close',
        },
      ],
    },
  });
  assert.equal(camp.combat.playerCover, 'Hard Cover');
  assert.equal(camp.combat.enemies[0].hp, 1);
  assert.equal(camp.combat.enemies[0].maxHp, 3);
  assert.equal(camp.combat.enemies[0].intent, 'Reloading behind crate');
  assert.equal(camp.combat.enemies[1].hp, 0);
  assert.equal(camp.combat.enemies[1].status, 'Down');

  // Combat roll prompt includes explicit COSTLY HIT retaliation instruction
  const tradeBlows = resolveD100Roll('Ranged & Reflex', 55, 68, { combatActive: true });
  assert.equal(tradeBlows.outcome, 'COSTLY HIT (TRADE BLOWS)');
  assert.equal(tradeBlows.tone, 'warn');
  const combatPrompt = buildResolvedRollPrompt(tradeBlows, 'Drop the enforcer before he fires', {
    combatActive: true,
  });
  assert.ok(combatPrompt.includes('COSTLY HIT (TRADE BLOWS)'));
  assert.ok(combatPrompt.includes('Do NOT protect the player from consequences'));

  // System prompt enforces NO AUTO-BUYING and TACTICAL COMBAT DOCTRINE
  const sys = buildStaticSystemPrompt(camp, defaultSettings());
  assert.ok(sys.includes('NO AUTO-BUYING'));
  assert.ok(sys.includes('shop_offer'));
  assert.ok(sys.includes('NO PLOT ARMOR, MORTAL ENEMIES'));
  assert.ok(sys.includes('TELEGRAPH EVERY THREAT'));
  assert.ok(sys.includes('TACTICS WIN FIGHTS'));
  assert.ok(sys.includes('CLEAN COMBAT END'));
});

test('dynamic abilities deltas (upsert, uses_delta clamp, remove, reset) and story_arc progression update campaign state and snapshot', () => {
  const camp: Campaign = buildEmptyCampaign(1);
  assert.equal(camp.hudConfig.abilitiesLabel, 'Abilities & Spells');
  assert.equal(camp.abilities.length, 0);
  assert.equal(camp.storyArc.mode, 'sandbox');

  // 1. Learn new passive and limited-use abilities
  const r1 = applyStateDeltas(camp, {
    abilities_upsert: [
      {
        name: 'Iron Ward Rune',
        category: 'Rune',
        cost: '1 Charge',
        effect: 'Absorbs one incoming hit or grants +20% to brace.',
        uses: 2,
        maxUses: 2,
        notes: 'Etched into iron gauntlet',
      },
      {
        name: 'Keen Ear',
        category: 'Talent',
        cost: 'Passive',
        effect: '+10% spotting ambushes through walls.',
        uses: null,
        maxUses: null,
      },
    ],
  });
  assert.equal(camp.abilities.length, 2);
  assert.ok(r1.pills.some((p) => p.text === '+Learned: Iron Ward Rune' && p.tone === 'pos'));
  assert.ok(r1.pills.some((p) => p.text === '+Learned: Keen Ear' && p.tone === 'pos'));

  // 2. Spend charges via uses_delta and clamp cleanly at 0
  const r2 = applyStateDeltas(camp, {
    abilities_upsert: [{ name: 'iron ward rune', uses_delta: -1 }],
  });
  assert.equal(camp.abilities[0].uses, 1);
  assert.equal(camp.abilities[0].maxUses, 2);
  assert.ok(r2.pills.some((p) => p.text === 'Iron Ward Rune (1/2)'));

  applyStateDeltas(camp, {
    abilities_upsert: [{ name: 'Iron Ward Rune', uses_delta: -5 }],
  });
  assert.equal(camp.abilities[0].uses, 0);

  // 3. Recharge all limited-use abilities
  const r3 = applyStateDeltas(camp, { abilities_reset_uses: true });
  assert.equal(camp.abilities[0].uses, 2);
  assert.equal(camp.abilities[1].uses, null);
  assert.ok(r3.pills.some((p) => p.text === 'Abilities Recharged' && p.tone === 'pos'));

  // 4. Remove an ability
  const r4 = applyStateDeltas(camp, { abilities_remove: ['keen ear'] });
  assert.equal(camp.abilities.length, 1);
  assert.ok(r4.pills.some((p) => p.text === '-Removed: Keen Ear' && p.tone === 'neg'));

  // 5. Advance linear story arc chapter
  const r5 = applyStateDeltas(camp, {
    story_arc: {
      mode: 'linear',
      currentChapter: 2,
      totalChapters: 6,
      chapterTitle: 'The Drowned Vault',
      chapterGoal: 'Recover the brass astrolabe before the tide locks the gate.',
    },
  });
  assert.equal(camp.storyArc.mode, 'linear');
  assert.equal(camp.storyArc.currentChapter, 2);
  assert.equal(camp.storyArc.chapterTitle, 'The Drowned Vault');
  assert.ok(r5.pills.some((p) => p.text === 'Chapter 2: The Drowned Vault' && p.tone === 'pos'));

  // 6. Compact state snapshot formats abilities and linear arc cleanly
  const snap = buildCompactStateSnapshot(camp, true);
  assert.ok(Array.isArray(snap.abilities) && snap.abilities.length === 1);
  assert.ok(snap.abilities[0].includes('Iron Ward Rune[Rune,1 Charge,2/2]: Absorbs one incoming hit'));
  assert.ok(snap.arc && snap.arc.mode === 'linear' && snap.arc.currentChapter === 2);
});

test('hardcoded engine laws enforce dynamic 3rd/2nd POV switching, multi-dice oracle rules, 4-tier harm, storefront, and abilities', () => {
  const settings = defaultSettings();
  assert.equal(settings.narrationPov, 'third');

  const camp = createStarterCampaign(1);
  const lawsThird = buildHardcodedEngineLaws(camp, { ...settings, narrationPov: 'third' });
  assert.ok(lawsThird.includes('STRICT POV LAW — 3RD PERSON ONLY'));
  assert.ok(lawsThird.includes('Rowan Vale'));
  assert.ok(lawsThird.includes('NEVER use "you" or "your" in narration outside direct spoken NPC dialogue'));
  assert.ok(lawsThird.includes('[ORACLE ROLL RESOLVED]'));
  assert.ok(lawsThird.includes('"mode":"oracle"'));
  assert.ok(lawsThird.includes('2 Wounded (-10%), 3 Critical (-25%), 4 Down (Permadeath)'));
  assert.ok(lawsThird.includes('INTERACTIVE STOREFRONT LAW'));
  assert.ok(lawsThird.includes('DYNAMIC ABILITIES & LINEAR PROGRESSION'));
  assert.ok(lawsThird.includes('LIVE_STATE.abilities'));

  const lawsSecond = buildHardcodedEngineLaws(camp, { ...settings, narrationPov: 'second' });
  assert.ok(lawsSecond.includes('STRICT POV LAW — SECOND PERSON ONLY ("you", "your")'));
  assert.ok(!lawsSecond.includes('STRICT POV LAW — 3RD PERSON ONLY'));

  // Per-turn roll reminder also honors narrationPov
  const remThird = buildTurnRollReminder({
    isRoll: true,
    isFixState: false,
    combatActive: false,
    looksRisky: false,
    narrationPov: 'third',
  });
  const remSecond = buildTurnRollReminder({
    isRoll: true,
    isFixState: false,
    combatActive: false,
    looksRisky: false,
    narrationPov: 'second',
  });
  assert.ok(remThird.includes('STRICT 3RD PERSON'));
  assert.ok(remSecond.includes('SECOND PERSON'));

  // Custom HUD config parses Abilities Tab from custom rules/world files & adapts per genre
  const customHud = extractCustomHudConfig(
    '# WORLD GUIDE: IRONVALE\n- Abilities Tab: Runes & Schematics — clockwork runes',
    ''
  );
  assert.equal(customHud.abilitiesLabel, 'Runes & Schematics');
  const cyberHud = extractCustomHudConfig('# WORLD GUIDE: NEON GRID 2099\nCyberpunk megacorp sprawl', '');
  assert.equal(cyberHud.abilitiesLabel, 'Cyberware & Perks');

  // Bootstrap & prose contracts expose abilities, storyArc, and abilitiesLabel
  assert.ok(BOOTSTRAP_JSON_CONTRACT.includes('"abilitiesLabel":"Abilities & Spells"'));
  assert.ok(BOOTSTRAP_JSON_CONTRACT.includes('"abilities":['));
  assert.ok(BOOTSTRAP_JSON_CONTRACT.includes('"storyArc":{'));
  assert.ok(PROSE_STATE_CONTRACT.includes('abilities_upsert'));
  assert.ok(PROSE_STATE_CONTRACT.includes('abilities_reset_uses'));
  assert.ok(PROSE_STATE_CONTRACT.includes('story_arc'));
});

test('4-mode Campaign Scope system (oneshot, mission, linear, sandbox), legacy migration, forge prompt, and completion banner deltas', () => {
  // 1. Verify exact CAMPAIGN_SCOPES definitions
  assert.equal(CAMPAIGN_SCOPES.oneshot.badge, 'ONE-SHOT');
  assert.equal(CAMPAIGN_SCOPES.oneshot.stages, 3);
  assert.equal(CAMPAIGN_SCOPES.mission.badge, 'MISSION');
  assert.equal(CAMPAIGN_SCOPES.mission.stages, 3);
  assert.equal(CAMPAIGN_SCOPES.linear.badge, 'STORY ARC');
  assert.equal(CAMPAIGN_SCOPES.linear.stages, 6);
  assert.equal(CAMPAIGN_SCOPES.sandbox.badge, 'OPEN WORLD');
  assert.equal(CAMPAIGN_SCOPES.sandbox.stages, 0);

  // 2. Legacy 'open' migrates cleanly to 'sandbox' via normalizeStoryArc and ensureCampaignFields
  const migrated = normalizeStoryArc({ mode: 'open', currentChapter: 1, totalChapters: 6 } as never);
  assert.equal(migrated.mode, 'sandbox');
  assert.equal(migrated.completed, false);

  const legacyCamp = buildEmptyCampaign(2);
  (legacyCamp as unknown as { storyArc: { mode: string } }).storyArc = { mode: 'open' };
  const normalizedCamp = ensureCampaignFields(legacyCamp);
  assert.equal(normalizedCamp.storyArc.mode, 'sandbox');
  assert.equal(normalizedCamp.storyArc.completed, false);

  // 3. detectDefaultScopeFromWorldMd parses Story Mode markers accurately
  assert.equal(detectDefaultScopeFromWorldMd('# WORLD\n- Story Mode: LINEAR — 6 chapters'), 'linear');
  assert.equal(detectDefaultScopeFromWorldMd('# WORLD\nStory Mode: ONE-SHOT (tight heist)'), 'oneshot');
  assert.equal(detectDefaultScopeFromWorldMd('# WORLD\nStory Mode: MISSION — extraction op'), 'mission');
  assert.equal(detectDefaultScopeFromWorldMd('# WORLD\nOpen sandbox without header'), 'sandbox');

  // 4. Scope pacing directives are tailored and injected into hardcoded engine laws
  const settings = defaultSettings();
  const oneshotCamp = buildEmptyCampaign(1);
  oneshotCamp.storyArc = normalizeStoryArc({ mode: 'oneshot', currentChapter: 1, totalChapters: 3 });
  assert.ok(buildScopePacingDirective('oneshot').includes('SCOPE — QUICK SESSION'));
  assert.ok(buildHardcodedEngineLaws(oneshotCamp, settings).includes('SCOPE — QUICK SESSION'));

  const missionCamp = buildEmptyCampaign(1);
  missionCamp.storyArc = normalizeStoryArc({ mode: 'mission', currentChapter: 1, totalChapters: 3 });
  assert.ok(buildHardcodedEngineLaws(missionCamp, settings).includes('SCOPE — MEDIUM MISSION'));

  const linearCamp = buildEmptyCampaign(1);
  linearCamp.storyArc = normalizeStoryArc({ mode: 'linear', currentChapter: 1, totalChapters: 6 });
  assert.ok(buildHardcodedEngineLaws(linearCamp, settings).includes('SCOPE — LINEAR STORY'));

  const sandboxCamp = buildEmptyCampaign(1);
  assert.ok(buildHardcodedEngineLaws(sandboxCamp, settings).includes('SCOPE — PERSISTENT OPEN WORLD'));

  // 5. buildWorldForgePrompt adapts cleanly to all 4 scopes
  const forgeOneshot = buildWorldForgePrompt('Prison break in a blizzard', 'gritty', 'oneshot');
  assert.ok(forgeOneshot.systemInstruction.includes('Story Mode: ONE-SHOT'));
  assert.ok(forgeOneshot.systemInstruction.includes('Three Micro-Zones'));
  assert.ok(forgeOneshot.userPrompt.includes('Quick Session'));

  const forgeMission = buildWorldForgePrompt('Train heist over canyon', 'pulpy', 'mission');
  assert.ok(forgeMission.systemInstruction.includes('Story Mode: MISSION'));
  assert.ok(forgeMission.systemInstruction.includes('Mission Zones (4-5 Locations)'));
  assert.ok(forgeMission.systemInstruction.includes('Three Approaches'));

  const forgeLinear = buildWorldForgePrompt('Shattered crown quest', 'classic', 'linear');
  assert.ok(forgeLinear.systemInstruction.includes('Story Mode: LINEAR'));
  assert.ok(forgeLinear.systemInstruction.includes('Six Chapter Locations'));

  const forgeSandbox = buildWorldForgePrompt('Sunken archipelago trade', 'noir', 'sandbox');
  assert.ok(forgeSandbox.systemInstruction.includes('Story Mode: SANDBOX'));
  assert.ok(forgeSandbox.systemInstruction.includes('Six Locations'));

  // 6. applyStateDeltas updates mission stage labels and emits completion pill once
  const rStage = applyStateDeltas(missionCamp, {
    story_arc: {
      mode: 'mission',
      currentChapter: 2,
      totalChapters: 3,
      chapterTitle: 'Vault Breach',
      chapterGoal: 'Crack the ledger safe before the patrol returns.',
    },
  });
  assert.equal(missionCamp.storyArc.currentChapter, 2);
  assert.ok(rStage.pills.some((p) => p.text === 'Stage 2: Vault Breach' && p.tone === 'pos'));

  const rDone = applyStateDeltas(missionCamp, {
    story_arc: {
      currentChapter: 3,
      completed: true,
    },
  });
  assert.equal(missionCamp.storyArc.completed, true);
  assert.ok(rDone.pills.some((p) => p.text === 'Mission Complete!' && p.tone === 'pos'));

  // Compact state snapshot exposes non-sandbox arc even without chapterTitle
  const snapOneshot = buildCompactStateSnapshot(oneshotCamp, true);
  assert.ok(snapOneshot.arc && snapOneshot.arc.mode === 'oneshot');
  const snapDone = buildCompactStateSnapshot(missionCamp, true);
  assert.ok(snapDone.arc && snapDone.arc.completed === true);
});

test('Quick Create point-buy skill parser, archetype preset allocator, bounds enforcement, and launch hard-override', () => {
  // 1. Parse DEFAULT_RULES_MD inline comma-separated skills
  const defCfg = parseRulesSkillConfig(DEFAULT_RULES_MD);
  assert.equal(defCfg.base, 25);
  assert.equal(defCfg.budget, 100);
  assert.equal(defCfg.max, 65);
  assert.deepEqual(defCfg.skillNames, [
    'Melee & Brawn',
    'Ranged & Reflex',
    'Arcana & Magic',
    'Stealth & Traps',
    'Survival & Perception',
    'Persuasion & Guile',
  ]);

  // 2. Parse World Forge bulleted 6 Core Skills format with custom base/budget/max
  const forgedRules = `# CYBER HEIST RULES
## 2. 6 Core Skills
6 Core Skills starting at 40%, distribute 100 points (max 80%):
- **Chrome & Firearms**: Close quarters gunplay and blades.
- **Netrunning & ICE**: Breaking corp subnets.
- **Stealth & Locks**: Slipping cameras and security doors.
- **Streetwise & Fixer**: Dealing with brokers and gangs.
- **Hardware & Drones**: Repairing rigs and bots.
- **Recon & Optics**: Spotting ambushes and tells.`;
  const forgedCfg = parseRulesSkillConfig(forgedRules);
  assert.equal(forgedCfg.base, 40);
  assert.equal(forgedCfg.budget, 100);
  assert.equal(forgedCfg.max, 80);
  assert.deepEqual(forgedCfg.skillNames, [
    'Chrome & Firearms',
    'Netrunning & ICE',
    'Stealth & Locks',
    'Streetwise & Fixer',
    'Hardware & Drones',
    'Recon & Optics',
  ]);

  // 3. Graceful fallback on unstructured custom rules
  const fallbackCfg = parseRulesSkillConfig('# Freeform Narrative Rules\nJust roll vibes.');
  assert.equal(fallbackCfg.base, 40);
  assert.equal(fallbackCfg.budget, 100);
  assert.equal(fallbackCfg.max, 80);
  assert.deepEqual(fallbackCfg.skillNames, DEFAULT_FALLBACK_SKILL_NAMES);

  // 4. Point-buy increment/decrement clamps [base, max], enforces remaining budget, and auto-enables
  let state = buildInitialCustomSkills(DEFAULT_RULES_MD);
  assert.equal(state.enabled, false);
  assert.equal(getCustomSkillsRemaining(state), 100);

  state = adjustCustomSkill(state, 3, 5); // Stealth & Traps 25 -> 30
  assert.equal(state.enabled, true);
  assert.equal(state.skills[3].value, 30);
  assert.equal(getCustomSkillsRemaining(state), 95);

  // Cannot drop below base
  state = adjustCustomSkill(state, 0, -5);
  assert.equal(state.skills[0].value, 25);

  // Cannot exceed max (65)
  for (let i = 0; i < 12; i++) {
    state = adjustCustomSkill(state, 3, 5);
  }
  assert.equal(state.skills[3].value, 65);
  assert.equal(getCustomSkillsRemaining(state), 60);

  // 5. Preset from Archetype spends exact budget and biases Rogue toward Stealth/Reflex
  const rogue = allocateSkillsFromArchetype(buildInitialCustomSkills(DEFAULT_RULES_MD), 'rogue');
  assert.equal(rogue.enabled, true);
  assert.equal(getCustomSkillsRemaining(rogue), 0);
  const stealth = rogue.skills.find((s) => s.name === 'Stealth & Traps')!.value;
  const melee = rogue.skills.find((s) => s.name === 'Melee & Brawn')!.value;
  assert.ok(stealth > melee, `Rogue Stealth (${stealth}) should exceed Melee (${melee})`);
  for (const sk of rogue.skills) {
    assert.ok(sk.value >= rogue.base && sk.value <= rogue.max);
  }

  // Wildcard distributes balanced exact budget
  const wildcard = allocateSkillsFromArchetype(buildInitialCustomSkills(DEFAULT_RULES_MD), 'wildcard');
  assert.equal(getCustomSkillsRemaining(wildcard), 0);

  // Reset restores base and clears enabled flag
  const reset = resetCustomSkills(rogue);
  assert.equal(reset.enabled, false);
  assert.equal(getCustomSkillsRemaining(reset), 100);
  assert.ok(reset.skills.every((s) => s.value === 25));

  // 6. Launch prompt block + hard-override guarantee AI can never alter player's chosen skills
  const promptBlock = buildCustomSkillsBootstrapBlock(rogue.skills);
  assert.ok(promptBlock.includes('PLAYER-CHOSEN STARTING SKILLS'));
  assert.ok(promptBlock.includes(`Stealth & Traps: ${stealth}%`));

  const camp = buildEmptyCampaign(1);
  camp.character.skills = [{ name: 'AI Hallucinated Skill', value: 99 }];
  const overridden = applyCustomSkillsOverride(camp.character, rogue.skills);
  assert.deepEqual(overridden.skills, rogue.skills);
});








