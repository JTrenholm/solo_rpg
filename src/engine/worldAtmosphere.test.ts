import test from 'node:test';
import assert from 'node:assert/strict';
import { createStarterCampaign, defaultSettings, THEME_PRESETS, WORLD_TEMPLATES } from './defaults';
import { resolveActivePalette } from './storage';
import {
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
