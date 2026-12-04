import assert from 'node:assert/strict';
import test from 'node:test';
import { createStarterCampaign, DEFAULT_RULES_MD, DEFAULT_WORLD_MD } from './defaults';
import {
  applyStateDeltas,
  buildEmptyCampaign,
  ensureCampaignFields,
  formatMoney,
  parseGameplayOutput,
  resolveD100Roll,
  resolvePendingRollFromSheet,
  rollDiceExpr,
  sanitizeBootstrappedCharacter,
} from './rpgEngine';
import type { Campaign } from './types';
import {
  adaptRulesIfAutoManaged,
  ensureWcagThemePalette,
  inferSceneMood,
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
  assert.deepEqual(repaired.locations[0].connections, ['whisperwood']);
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

  // d100 verdict boundaries
  assert.equal(resolveD100Roll('Stealth', 50, 1).outcome, 'CRITICAL SUCCESS');
  assert.equal(resolveD100Roll('Stealth', 50, 50).outcome, 'CLEAN SUCCESS');
  assert.equal(resolveD100Roll('Stealth', 50, 55).outcome, 'MARGINAL FAILURE');
  assert.equal(resolveD100Roll('Stealth', 50, 75).outcome, 'HARD FAILURE');
  assert.equal(resolveD100Roll('Stealth', 50, 99).outcome, 'CRITICAL FUMBLE');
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
