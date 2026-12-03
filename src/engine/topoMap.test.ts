import assert from 'node:assert/strict';
import test from 'node:test';
import { createStarterCampaign } from './defaults.ts';
import {
  buildTopoAtlas,
  computeShortestHops,
  formatTravelEstimate,
  inferLocationTopo,
  MAP_WORLD_H,
  MAP_WORLD_W,
} from './topoMap.ts';

test('buildTopoAtlas generates deterministic contours, rivers, glyphs, routes, and POIs', () => {
  const camp = createStarterCampaign(1);
  const atlasA = buildTopoAtlas(camp.worldName, camp.locations, camp.character.locationId);
  const atlasB = buildTopoAtlas(camp.worldName, camp.locations, camp.character.locationId);

  assert.equal(atlasA.worldW, MAP_WORLD_W);
  assert.equal(atlasA.worldH, MAP_WORLD_H);
  assert.ok(atlasA.contours.some((c) => c.paths.length > 0), 'should produce contour paths');
  assert.ok(atlasA.rivers.length >= 1, 'should generate at least one winding river');
  assert.ok(atlasA.glyphs.length >= 10, 'should generate procedural terrain glyphs');
  assert.equal(atlasA.routes.length, 6, 'starter map has 6 unique undirected connections');
  assert.ok(atlasA.pois.length >= 10, 'should place satellite POI pins');
  assert.deepEqual(atlasA.contours, atlasB.contours, 'contours must be deterministic for same world');
});

test('inferLocationTopo derives sensible biome and elevation for unannotated locations', () => {
  const inferred = inferLocationTopo({
    id: 'ash_crag',
    name: 'Volcanic Forge Spire',
    subtitle: 'Molten caldera above the ash ridge',
    x: 70,
    y: 45,
    faction: 'Ash Clan',
    threat: 4,
    surveillance: 'High',
    connections: [],
    pois: [],
  });
  assert.equal(inferred.biome, 'volcanic');
  assert.ok(inferred.elevationFt > 1000);
  assert.ok(inferred.wx > 10 && inferred.wx < MAP_WORLD_W);
  assert.ok(inferred.wy > 7 && inferred.wy < MAP_WORLD_H);
});

test('computeShortestHops calculates exact BFS hop counts across starter world', () => {
  const camp = createStarterCampaign(1);
  assert.equal(computeShortestHops(camp.locations, 'brindleford', 'brindleford'), 0);
  assert.equal(computeShortestHops(camp.locations, 'brindleford', 'whisperwood'), 1);
  assert.equal(computeShortestHops(camp.locations, 'brindleford', 'sunken_gate'), 2);
  assert.equal(computeShortestHops(camp.locations, 'brindleford', 'ember_depths'), 4);
});

test('formatTravelEstimate produces readable mileage and duration', () => {
  const est = formatTravelEstimate({ x: 20, y: 30 }, { x: 50, y: 30 });
  assert.equal(est.miles, 4.2);
  assert.match(est.label, /4\.2 mi · ~/);
});

test('buildTopoAtlas adapts grid, HUD title, units, and glyphs to cyberpunk, scifi, and noir worlds', () => {
  const cyberLocs = [
    {
      id: 'neon_arcade',
      name: 'Neon Arcade',
      subtitle: 'Wet-street sprawl market',
      x: 20,
      y: 32,
      faction: 'Street Fixers',
      threat: 1,
      surveillance: 'Patrolled',
      connections: ['apex_arcology'],
      pois: ['Noodle Bar 99', 'Ripperdoc Clinic'],
    },
    {
      id: 'apex_arcology',
      name: 'Apex Arcology',
      subtitle: 'Megacorp spire tower',
      x: 74,
      y: 38,
      faction: 'Apex Corp',
      threat: 4,
      surveillance: 'High Alert',
      connections: ['neon_arcade'],
      pois: ['Sky Lobby', 'Server Core'],
    },
  ];
  const cyberAtlas = buildTopoAtlas(
    'Neo-Veridia Sprawl',
    cyberLocs,
    'neon_arcade',
    '# WORLD GUIDE: Neo-Veridia Sprawl\nCyberpunk megacorp netrunner neon sprawl.'
  );
  assert.equal(cyberAtlas.genre, 'cyberpunk');
  assert.equal(cyberAtlas.genreMeta.hudTitle, 'N · Metro Grid');
  assert.equal(cyberAtlas.genreMeta.distanceUnit, 'km');
  assert.equal(cyberAtlas.genreMeta.elevationUnit, 'FL');
  assert.equal(cyberAtlas.genreMeta.gridKind, 'metro');
  assert.ok(
    cyberAtlas.glyphs.some((g) => g.kind === 'tower' || g.kind === 'antenna' || g.kind === 'block'),
    'cyberpunk map should render urban/neon glyphs'
  );

  const scifiAtlas = buildTopoAtlas(
    'Helios Rift Sector',
    [
      {
        id: 'station_alpha',
        name: 'Station Alpha',
        subtitle: 'Orbital dock & jump-gate',
        x: 25,
        y: 30,
        faction: 'Free Pilots',
        threat: 1,
        surveillance: 'Low',
        connections: ['nebula_belt'],
        pois: ['Airlock 7'],
      },
      {
        id: 'nebula_belt',
        name: 'Cinder Asteroid Belt',
        subtitle: 'Derelict starship wreck',
        x: 75,
        y: 45,
        faction: 'Raiders',
        threat: 3,
        surveillance: 'None',
        connections: ['station_alpha'],
        pois: ['Signal Beacon'],
      },
    ],
    'station_alpha',
    '# WORLD GUIDE: Helios Rift Sector\nStarship orbital sector with jump-gate and nebula.'
  );
  assert.equal(scifiAtlas.genre, 'scifi');
  assert.equal(scifiAtlas.genreMeta.hudTitle, 'N · Starmap');
  assert.equal(scifiAtlas.genreMeta.distanceUnit, 'LY');
  assert.equal(scifiAtlas.genreMeta.gridKind, 'polar');
  assert.ok(
    scifiAtlas.glyphs.some((g) => g.kind === 'star' || g.kind === 'planet' || g.kind === 'station'),
    'scifi map should render starfield/orbital glyphs'
  );

  const noirAtlas = buildTopoAtlas(
    'Blackharbor 1947',
    [
      {
        id: 'precinct_four',
        name: 'Precinct Four',
        subtitle: 'Detective bureau downtown',
        x: 30,
        y: 35,
        faction: 'Police',
        threat: 1,
        surveillance: 'Patrolled',
        connections: [],
        pois: ['Evidence Room'],
      },
    ],
    'precinct_four',
    '# WORLD GUIDE: Blackharbor 1947\nNoir detective speakeasy jazz 1947.'
  );
  assert.equal(noirAtlas.genre, 'noir');
  assert.equal(noirAtlas.genreMeta.hudTitle, 'N · City Survey');
  assert.equal(noirAtlas.genreMeta.gridKind, 'blocks');
});

