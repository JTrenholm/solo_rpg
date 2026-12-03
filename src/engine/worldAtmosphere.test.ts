import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createStarterCampaign,
  DEFAULT_RULES_MD,
  defaultSettings,
  THEME_PRESETS,
  WORLD_TEMPLATES,
} from './defaults';
import { classifyApiError } from './gmClient';
import { resolveActivePalette, validateBackupPayload } from './storage';
import {
  adaptRulesIfAutoManaged,
  contrastRatio,
  ensureWcagThemePalette,
  inferHudConfigForGenre,
  inferSceneMood,
  inferWorldGenre,
  inferWorldTheme,
  parseWorldGuideLocations,
} from './worldAtmosphere';

const getTemplate = (id: string) => {
  const tpl = WORLD_TEMPLATES.find((t) => t.id === id);
  assert.ok(tpl, `Expected world template ${id} to exist`);
  return tpl;
};

test('inferWorldGenre detects fantasy, cyberpunk, scifi, noir, wasteland, and maritime settings', () => {
  assert.equal(inferWorldGenre(getTemplate('brindleford').worldMd), 'fantasy');
  assert.equal(inferWorldGenre(getTemplate('neoveridia').worldMd), 'cyberpunk');
  assert.equal(inferWorldGenre(getTemplate('heliosrift').worldMd), 'scifi');
  assert.equal(inferWorldGenre(getTemplate('blackharbor').worldMd), 'noir');
  assert.equal(
    inferWorldGenre('# Rust Wastes\nPost-apocalyptic mutant raiders roam the fallout badlands for scrap.'),
    'wasteland'
  );
  assert.equal(
    inferWorldGenre('# Coral Archipelago\nPirate galleons and privateers sail the high seas past reefs and lighthouses.'),
    'maritime'
  );
});

test('inferWorldTheme and resolveActivePalette respect manual presets and world auto-matching', () => {
  const cyberMd = getTemplate('neoveridia').worldMd;
  const scifiMd = getTemplate('heliosrift').worldMd;

  const cyberTheme = inferWorldTheme(cyberMd, 'Neo-Veridia');
  assert.equal(cyberTheme.accent, THEME_PRESETS.cyber.accent);

  const scifiTheme = inferWorldTheme(scifiMd, 'Helios Rift');
  assert.equal(scifiTheme.accent, THEME_PRESETS.starlight.accent);

  // Manual preset override (allowSessionTheme: false) must always win over worldMd & sessionTheme
  const manualSettings = {
    ...defaultSettings(),
    allowSessionTheme: false,
    fallbackTheme: 'noir',
  };
  const resolvedManual = resolveActivePalette(
    THEME_PRESETS.cyber,
    manualSettings,
    cyberMd,
    'Neo-Veridia'
  );
  assert.equal(resolvedManual.accent, THEME_PRESETS.noir.accent);

  // Auto-match (allowSessionTheme: true, no explicit sessionTheme) follows active World Guide
  const autoSettings = {
    ...defaultSettings(),
    allowSessionTheme: true,
    fallbackTheme: 'universal',
  };
  const resolvedAuto = resolveActivePalette(null, autoSettings, cyberMd, 'Neo-Veridia');
  assert.equal(resolvedAuto.accent, THEME_PRESETS.cyber.accent);
});

test('parseWorldGuideLocations parses all built-in templates and custom Markdown guides', () => {
  const cyber = parseWorldGuideLocations(getTemplate('neoveridia').worldMd);
  assert.equal(cyber.genre, 'cyberpunk');
  assert.equal(cyber.hudConfig.currency1Label, 'Credits');
  assert.ok(cyber.locations.length >= 4);
  assert.ok(cyber.locations.some((l) => l.name.toLowerCase().includes('neon')));
  assert.ok(cyber.locations.every((l) => l.connections.length >= 1));

  const scifi = parseWorldGuideLocations(getTemplate('heliosrift').worldMd);
  assert.equal(scifi.genre, 'scifi');
  assert.equal(scifi.hudConfig.localThreatLabel, 'Alert');
  assert.ok(scifi.locations.length >= 4);

  const custom = parseWorldGuideLocations(`# WORLD GUIDE: Glass Harbor
## Regions
1. Lantern Pier (Dockside Hub, Threat 0/5, Harbor Watch): Old Lighthouse, Fish Market.
2. Sunken Reef (Shipwreck Shoals, Threat 3/5, Corsairs): Barnacle Hulk, Sea Cave.
`);
  assert.equal(custom.worldName, 'Glass Harbor');
  assert.equal(custom.locations.length, 2);
  assert.deepEqual(custom.locations[0].connections, ['sunken_reef']);
  assert.deepEqual(custom.locations[1].connections, ['lantern_pier']);
});

test('inferSceneMood reacts to combat, stealth, night firelight, cyberpunk neon, and manual overrides', () => {
  const camp = createStarterCampaign(1);
  const fantasyMd = getTemplate('brindleford').worldMd;
  const cyberMd = getTemplate('neoveridia').worldMd;

  // Manual override takes immediate priority
  assert.equal(inferSceneMood(camp, fantasyMd, 'off').key, 'off');
  assert.equal(inferSceneMood(camp, fantasyMd, 'firelight').key, 'firelight');

  // Nighttime near firelight / tavern
  camp.clock = { day: 1, minutes: 22 * 60 }; // 22:00
  camp.chat = [{ id: '1', role: 'gm', text: 'You sit beside the crackling campfire under dark pines.', time: 'D1 22:00' }];
  const fireMood = inferSceneMood(camp, fantasyMd, 'auto');
  assert.equal(fireMood.key, 'firelight');
  assert.equal(fireMood.isNight, true);

  // Stealth cues override ambient lighting
  camp.chat = [{ id: '2', role: 'gm', text: 'You crouch in the shadows and sneak quietly past the guard.', time: 'D1 22:10' }];
  assert.equal(inferSceneMood(camp, fantasyMd, 'auto').key, 'stealth');

  // Combat overrides everything in auto mode
  camp.combat.active = true;
  assert.equal(inferSceneMood(camp, fantasyMd, 'auto').key, 'combat');

  // Cyberpunk neon environment when out of combat/stealth/firelight
  camp.combat.active = false;
  const parsedCyber = parseWorldGuideLocations(cyberMd);
  camp.worldName = parsedCyber.worldName;
  camp.locations = parsedCyber.locations;
  camp.character.locationId = parsedCyber.locations[0].id;
  camp.sceneState = { presentNpcs: [], objective: 'Meet fixer at Neon Arcade', facts: ['Rain-slicked neon street'] };
  camp.chat = [{ id: '3', role: 'gm', text: 'Rain slicks the chrome walkway outside the arcade.', time: 'D1 22:20' }];
  assert.equal(inferSceneMood(camp, cyberMd, 'auto').key, 'neon');
});

test('inferHudConfigForGenre returns distinct genre-appropriate labels', () => {
  assert.equal(inferHudConfigForGenre('cyberpunk').localThreatLabel, 'Heat');
  assert.equal(inferHudConfigForGenre('noir').currency1Symbol, '$');
  assert.equal(inferHudConfigForGenre('fantasy').currency1Label, 'Gold');
});

test('ensureWcagThemePalette sanitizes low-contrast AI palettes to WCAG AA/AAA ratios', () => {
  const lowContrast = {
    ...THEME_PRESETS.universal,
    bg: '#101218',
    surface: '#141821',
    text: '#222630',
    accent: '#1e2230',
  };
  const safe = ensureWcagThemePalette(lowContrast, THEME_PRESETS.universal);
  assert.ok(
    contrastRatio(safe.text, safe.surface) >= 7.0,
    `Expected text contrast >= 7.0, got ${contrastRatio(safe.text, safe.surface)}`
  );
  assert.ok(
    contrastRatio(safe.accent, safe.surface) >= 4.5,
    `Expected accent contrast >= 4.5, got ${contrastRatio(safe.accent, safe.surface)}`
  );
});

test('validateBackupPayload rejects malformed objects and migrates valid single & full backups', () => {
  const invalid = validateBackupPayload({ foo: 'bar' });
  assert.equal(invalid.ok, false);
  assert.ok(invalid.error);

  const starter = createStarterCampaign(1);
  const singleRes = validateBackupPayload({ ...starter, schemaVersion: 1 });
  assert.equal(singleRes.ok, true);
  assert.equal(singleRes.kind, 'single');
  assert.equal(singleRes.singleCampaign?.schemaVersion, 2);

  const fullRes = validateBackupPayload({
    schemaVersion: 1,
    type: 'solo_rpg_full_backup',
    exportedAt: new Date().toISOString(),
    settings: { fallbackTheme: 'cyber' },
    slots: [starter],
  });
  assert.equal(fullRes.ok, true);
  assert.equal(fullRes.kind, 'full');
  assert.equal(fullRes.slots?.length, 1);
  assert.equal(fullRes.slots?.[0].schemaVersion, 2);
});

test('inferSceneMood never gets stuck on stale firelight, stealth, or ended combat', () => {
  const fantasyMd = getTemplate('brindleford').worldMd;
  const starter = createStarterCampaign(1);

  // Morning at "The Rusty Lantern" (08:30 AM) should be calm Dawn Light, NOT stuck in firelight
  const morningMood = inferSceneMood(starter, fantasyMd, 'auto');
  assert.equal(morningMood.key, 'calm');
  assert.equal(morningMood.timeOfDay, 'dawn');
  assert.equal(morningMood.isAuto, true);

  // An older stealth turn followed by a calm sunlit market turn must clear stealth immediately
  starter.clock = { day: 1, minutes: 13 * 60 }; // 13:00
  starter.chat = [
    { id: '1', role: 'gm', text: 'You crouch in the shadows and sneak past the sentry.', time: 'D1 12:30' },
    { id: '2', role: 'player', text: 'I walk back out to the sunny village market.', time: 'D1 12:45' },
    { id: '3', role: 'gm', text: 'Bright afternoon sunlight warms the cobblestones as merchants call out.', time: 'D1 13:00' },
  ];
  const clearedStealth = inferSceneMood(starter, fantasyMd, 'auto');
  assert.equal(clearedStealth.key, 'calm');
  assert.equal(clearedStealth.timeOfDay, 'day');

  // Combat triggers only while active, and clears as soon as combat ends
  starter.combat.active = true;
  assert.equal(inferSceneMood(starter, fantasyMd, 'auto').key, 'combat');
  starter.combat.active = false;
  assert.equal(inferSceneMood(starter, fantasyMd, 'auto').key, 'calm');
});

test('parseWorldGuideLocations parses free-form typed worlds, ### headings, custom currency signs, and adapts auto-managed rules', () => {
  const modernTyped = `# REDLINE CHICAGO 1994
Currency: Dollars ($)
Secondary Currency: Favors (fav)
Local Threat: Heat

### Lower Wacker Tunnel
Smuggler underpass beneath the downtown loop.

### Union Station — Commuter hub, locker banks, transit police.
### Navy Pier — Foggy boardwalk and late-night freight ferries.
`;
  const parsed = parseWorldGuideLocations(modernTyped);
  assert.equal(parsed.worldName, 'REDLINE CHICAGO 1994');
  assert.equal(parsed.hudConfig.currency1Label, 'Dollars');
  assert.equal(parsed.hudConfig.currency1Symbol, '$');
  assert.equal(parsed.hudConfig.localThreatLabel, 'Heat');
  assert.equal(parsed.locations.length, 3);
  assert.ok(parsed.manifest.map.length === 3);

  // Default rules should auto-adapt currency to $ without touching custom user rules
  const adapted = adaptRulesIfAutoManaged(
    DEFAULT_RULES_MD,
    parsed.worldName,
    parsed.genre,
    parsed.hudConfig
  );
  assert.equal(adapted.adapted, true);
  assert.ok(adapted.rulesMd.includes('$'), 'Expected adapted default rules to include $ currency sign');
  assert.ok(!adapted.rulesMd.includes('(gp)'), 'Expected adapted default rules to replace gp');

  const customUserRules = `# MY CUSTOM HOUSE RULES\nRoll 3d6 under attribute. Currency is Bottlecaps.`;
  const untouched = adaptRulesIfAutoManaged(
    customUserRules,
    parsed.worldName,
    parsed.genre,
    parsed.hudConfig
  );
  assert.equal(untouched.adapted, false);
  assert.equal(untouched.rulesMd, customUserRules);
});

test('classifyApiError categorizes auth, rate_limit, network, and generic errors cleanly', () => {
  assert.equal(classifyApiError(new Error('401 API_KEY_INVALID')).kind, 'auth');
  assert.equal(classifyApiError(new Error('429 RESOURCE_EXHAUSTED quota exceeded')).kind, 'rate_limit');
  assert.equal(classifyApiError(new Error('503 Service Unavailable')).kind, 'network');
  assert.equal(classifyApiError(new Error('Something unusual happened')).kind, 'generic');
});


