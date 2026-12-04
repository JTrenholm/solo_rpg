import type { LocationBiome, LocationNode, WorldGenre } from './types';
import { inferWorldGenre } from './worldAtmosphere';

export const MAP_WORLD_W = 120;
export const MAP_WORLD_H = 80;

export interface MapPoint {
  x: number;
  y: number;
}

export interface MapGenreMeta {
  genre: WorldGenre;
  hudTitle: string;
  distanceUnit: string;
  elevationUnit: string;
  elevationLabel: string;
  terrainLabel: string;
  waterwayLegend: string;
  contourLegend: string;
  gridKind: 'survey' | 'metro' | 'polar' | 'blocks';
  reliefFills: string[];
  contourIndexStroke: string;
  contourMinorStroke: string;
  contourLabelFill: string;
  waterwayGlow: string;
  waterwayStroke: string;
  waterwayDash: string;
}

export interface LocationTopoInfo {
  biome: LocationBiome;
  biomeLabel: string;
  elevationFt: number;
  elevationDisplay: string;
  wx: number;
  wy: number;
}

export interface ContourBand {
  level: number;
  elevationFt: number;
  elevationLabel: string;
  isIndex: boolean;
  paths: string[];
  labelPoint: MapPoint | null;
}

export interface TerrainGlyph {
  id: string;
  kind:
    | 'pine'
    | 'peak'
    | 'marsh'
    | 'ruin'
    | 'ember'
    | 'hill'
    | 'tower'
    | 'antenna'
    | 'block'
    | 'star'
    | 'planet'
    | 'asteroid'
    | 'station'
    | 'lamp'
    | 'mesa'
    | 'scrap'
    | 'wave'
    | 'lighthouse';
  x: number;
  y: number;
  scale: number;
}

export interface MapRoute {
  key: string;
  fromId: string;
  toId: string;
  pathD: string;
  mid: MapPoint;
  miles: number;
  travelLabel: string;
  active: boolean;
}

export interface PoiSatellite {
  id: string;
  locId: string;
  name: string;
  x: number;
  y: number;
}

export interface ElevationCell {
  x: number;
  y: number;
  w: number;
  h: number;
  band: number; // 0..5
}

export interface TopoAtlasData {
  worldW: number;
  worldH: number;
  genre: WorldGenre;
  genreMeta: MapGenreMeta;
  locations: Record<string, LocationTopoInfo>;
  contours: ContourBand[];
  reliefCells: ElevationCell[];
  rivers: string[];
  glyphs: TerrainGlyph[];
  routes: MapRoute[];
  pois: PoiSatellite[];
  peakLabels: Array<{ x: number; y: number; elevationFt: number; label: string }>;
}

const GENRE_META: Record<WorldGenre, MapGenreMeta> = {
  fantasy: {
    genre: 'fantasy',
    hudTitle: 'N · Topo Atlas',
    distanceUnit: 'mi',
    elevationUnit: 'ft',
    elevationLabel: 'Elevation',
    terrainLabel: 'Terrain',
    waterwayLegend: 'River',
    contourLegend: 'Contours',
    gridKind: 'survey',
    reliefFills: [
      'transparent',
      'rgba(56, 189, 248, 0.05)',
      'rgba(101, 163, 13, 0.08)',
      'rgba(180, 138, 68, 0.11)',
      'rgba(194, 120, 56, 0.14)',
      'rgba(217, 119, 6, 0.18)',
    ],
    contourIndexStroke: 'rgba(217, 179, 124, 0.28)',
    contourMinorStroke: 'rgba(148, 163, 184, 0.14)',
    contourLabelFill: 'rgba(217, 179, 124, 0.56)',
    waterwayGlow: 'rgba(56, 189, 248, 0.22)',
    waterwayStroke: 'rgba(56, 189, 248, 0.58)',
    waterwayDash: 'rgba(186, 230, 253, 0.42)',
  },
  cyberpunk: {
    genre: 'cyberpunk',
    hudTitle: 'N · Metro Grid',
    distanceUnit: 'km',
    elevationUnit: 'FL',
    elevationLabel: 'Tier / Deck',
    terrainLabel: 'District',
    waterwayLegend: 'Mag-Rail',
    contourLegend: 'Zones',
    gridKind: 'metro',
    reliefFills: [
      'transparent',
      'rgba(6, 182, 212, 0.06)',
      'rgba(99, 102, 241, 0.08)',
      'rgba(168, 85, 247, 0.11)',
      'rgba(217, 70, 239, 0.13)',
      'rgba(236, 72, 153, 0.16)',
    ],
    contourIndexStroke: 'rgba(6, 182, 212, 0.34)',
    contourMinorStroke: 'rgba(217, 70, 239, 0.14)',
    contourLabelFill: 'rgba(34, 211, 238, 0.65)',
    waterwayGlow: 'rgba(217, 70, 239, 0.28)',
    waterwayStroke: 'rgba(34, 211, 238, 0.72)',
    waterwayDash: 'rgba(240, 171, 252, 0.6)',
  },
  scifi: {
    genre: 'scifi',
    hudTitle: 'N · Starmap',
    distanceUnit: 'LY',
    elevationUnit: 'AU',
    elevationLabel: 'Orbit',
    terrainLabel: 'Sector',
    waterwayLegend: 'Drift Lane',
    contourLegend: 'Gravity',
    gridKind: 'polar',
    reliefFills: [
      'transparent',
      'rgba(56, 189, 248, 0.06)',
      'rgba(99, 102, 241, 0.09)',
      'rgba(139, 92, 246, 0.12)',
      'rgba(167, 139, 250, 0.14)',
      'rgba(56, 189, 248, 0.18)',
    ],
    contourIndexStroke: 'rgba(125, 211, 252, 0.28)',
    contourMinorStroke: 'rgba(167, 139, 250, 0.14)',
    contourLabelFill: 'rgba(167, 139, 250, 0.62)',
    waterwayGlow: 'rgba(139, 92, 246, 0.26)',
    waterwayStroke: 'rgba(125, 211, 252, 0.56)',
    waterwayDash: 'rgba(224, 242, 254, 0.5)',
  },
  noir: {
    genre: 'noir',
    hudTitle: 'N · City Survey',
    distanceUnit: 'mi',
    elevationUnit: 'ft',
    elevationLabel: 'Grade',
    terrainLabel: 'Precinct',
    waterwayLegend: 'Canal',
    contourLegend: 'Wards',
    gridKind: 'blocks',
    reliefFills: [
      'transparent',
      'rgba(148, 163, 184, 0.05)',
      'rgba(100, 116, 139, 0.08)',
      'rgba(225, 29, 72, 0.08)',
      'rgba(244, 63, 94, 0.11)',
      'rgba(251, 113, 133, 0.14)',
    ],
    contourIndexStroke: 'rgba(203, 213, 225, 0.26)',
    contourMinorStroke: 'rgba(148, 163, 184, 0.13)',
    contourLabelFill: 'rgba(203, 213, 225, 0.54)',
    waterwayGlow: 'rgba(34, 211, 238, 0.18)',
    waterwayStroke: 'rgba(100, 116, 139, 0.64)',
    waterwayDash: 'rgba(226, 232, 240, 0.35)',
  },
  wasteland: {
    genre: 'wasteland',
    hudTitle: 'N · Wasteland Chart',
    distanceUnit: 'mi',
    elevationUnit: 'ft',
    elevationLabel: 'Elevation',
    terrainLabel: 'Zone',
    waterwayLegend: 'Dry Wash',
    contourLegend: 'Contours',
    gridKind: 'survey',
    reliefFills: [
      'transparent',
      'rgba(217, 119, 6, 0.06)',
      'rgba(234, 88, 12, 0.09)',
      'rgba(180, 83, 9, 0.12)',
      'rgba(154, 52, 18, 0.15)',
      'rgba(239, 68, 68, 0.18)',
    ],
    contourIndexStroke: 'rgba(251, 146, 60, 0.30)',
    contourMinorStroke: 'rgba(168, 162, 158, 0.15)',
    contourLabelFill: 'rgba(251, 146, 60, 0.6)',
    waterwayGlow: 'rgba(234, 88, 12, 0.2)',
    waterwayStroke: 'rgba(217, 119, 6, 0.55)',
    waterwayDash: 'rgba(254, 215, 170, 0.38)',
  },
  maritime: {
    genre: 'maritime',
    hudTitle: 'N · Nautical Chart',
    distanceUnit: 'nm',
    elevationUnit: 'fm',
    elevationLabel: 'Sounding',
    terrainLabel: 'Waters',
    waterwayLegend: 'Current',
    contourLegend: 'Depths',
    gridKind: 'polar',
    reliefFills: [
      'transparent',
      'rgba(20, 184, 166, 0.06)',
      'rgba(13, 148, 136, 0.09)',
      'rgba(45, 212, 191, 0.11)',
      'rgba(245, 158, 11, 0.12)',
      'rgba(217, 119, 6, 0.16)',
    ],
    contourIndexStroke: 'rgba(45, 212, 191, 0.30)',
    contourMinorStroke: 'rgba(148, 163, 184, 0.14)',
    contourLabelFill: 'rgba(94, 234, 212, 0.6)',
    waterwayGlow: 'rgba(45, 212, 191, 0.24)',
    waterwayStroke: 'rgba(45, 212, 191, 0.62)',
    waterwayDash: 'rgba(204, 251, 241, 0.45)',
  },
};

export function getMapGenreMeta(genre: WorldGenre): MapGenreMeta {
  return GENRE_META[genre] || GENRE_META.fantasy;
}

const BIOME_LABELS_BY_GENRE: Record<WorldGenre, Partial<Record<LocationBiome, string>>> = {
  fantasy: {
    village: 'Frontier Valley',
    river: 'River Crossing',
    forest: 'Woodland Ridge',
    hills: 'Highland Foothills',
    mountain: 'Alpine Crag',
    ruins: 'Sunken Fortress',
    crypt: 'Subterranean Gorge',
    volcanic: 'Volcanic Caldera',
    coast: 'Coastal Reach',
    desert: 'Arid Wastes',
    urban: 'Walled District',
  },
  cyberpunk: {
    urban: 'Neon Megablock',
    mountain: 'Corp Arcology',
    crypt: 'Undergrid Tunnel',
    coast: 'Smuggler Dockyard',
    ruins: 'Dead-Zone Sector',
    village: 'Street Arcade',
    hills: 'Transit Concourse',
  },
  scifi: {
    urban: 'Orbital Habitat',
    mountain: 'Asteroid Belt',
    ruins: 'Derelict Sector',
    crypt: 'Sub-Ice Lab',
    volcanic: 'Anomaly Rim',
    hills: 'Deep Space Reach',
    coast: 'Jump-Gate Corridor',
  },
  noir: {
    urban: 'City Precinct',
    coast: 'Foggy Waterfront',
    crypt: 'Speakeasy Underbelly',
    mountain: 'Hilltop Estate',
    village: 'Midtown Strip',
    hills: 'Rail Yard Ward',
  },
  wasteland: {
    desert: 'Irradiated Flats',
    ruins: 'Collapsed Highway',
    mountain: 'Red Mesa',
    village: 'Scrap Settlement',
    crypt: 'Fallout Bunker',
    volcanic: 'Scorch Crater',
  },
  maritime: {
    coast: 'Harbor Cove',
    river: 'Tidal Strait',
    mountain: 'Volcanic Atoll',
    ruins: 'Sunken Reef',
    village: 'Freeport Isle',
    hills: 'Open Shoals',
  },
};

export function toWorldCoords(x: number, y: number): MapPoint {
  const clampedX = Math.max(2, Math.min(98, Number.isFinite(x) ? x : 50));
  const clampedY = Math.max(2, Math.min(64, Number.isFinite(y) ? y : 33));
  return {
    x: Number((10 + clampedX * 1.0).toFixed(2)),
    y: Number((7 + clampedY * 1.0).toFixed(2)),
  };
}

export function hashSeed(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function formatElevationDisplay(elevationFt: number, genre: WorldGenre): string {
  if (genre === 'cyberpunk') {
    const fl = Math.max(1, Math.round(elevationFt / 22));
    return `FL ${fl}`;
  }
  if (genre === 'scifi') {
    const au = Math.max(0.2, Number((elevationFt / 320).toFixed(1)));
    return `${au} AU`;
  }
  if (genre === 'maritime') {
    const fm = Math.max(2, Math.round(elevationFt / 18));
    return `${fm} fm`;
  }
  return `${elevationFt.toLocaleString()} ft`;
}

export function inferLocationTopo(loc: LocationNode, genre: WorldGenre = 'fantasy'): LocationTopoInfo {
  const blob = `${loc.name} ${loc.subtitle} ${loc.faction}`.toLowerCase();
  let biome: LocationBiome = loc.biome || 'hills';

  if (!loc.biome) {
    if (genre === 'cyberpunk') {
      if (/dock|harbor|port|bay/.test(blob)) biome = 'coast';
      else if (/under|slum|sub-level|server|tunnel|sewer/.test(blob)) biome = 'crypt';
      else if (/spire|tower|arcology|citadel|plaza|sky/.test(blob)) biome = 'mountain';
      else biome = 'urban';
    } else if (genre === 'scifi') {
      if (/asteroid|belt|moon|ice|cryo/.test(blob)) biome = 'mountain';
      else if (/wreck|hulk|derelict|gate|singularity|anomaly/.test(blob)) biome = 'ruins';
      else biome = 'urban';
    } else if (/ember|volcan|lava|forge|magma|cinder|ash|inferno/.test(blob)) biome = 'volcanic';
    else if (/crypt|tomb|flood|sewer|catacomb|cavern|under|sunken reliquary|depths/.test(blob)) biome = 'crypt';
    else if (/keep|gatehouse|ruin|fortress|citadel|castle|tower|temple/.test(blob)) biome = 'ruins';
    else if (/bridge|river|ford|creek|brook|marsh|swamp|bog|lake/.test(blob)) biome = 'river';
    else if (/wood|forest|pine|grove|glade|trail|thicket|jungle/.test(blob)) biome = 'forest';
    else if (/peak|mount|crag|summit|spire|cliff|pass/.test(blob)) biome = 'mountain';
    else if (/coast|harbor|port|bay|dock|sea|shore|island/.test(blob)) biome = 'coast';
    else if (/desert|dune|waste|badland|canyon|mesa/.test(blob)) biome = 'desert';
    else if (/village|town|haven|hamlet|outpost|camp|tavern/.test(blob)) biome = 'village';
    else if (/city|district|sector|metro|sprawl|neon|plaza|dockyard|precinct/.test(blob)) biome = 'urban';
    else biome = 'hills';
  }

  let elevationFt = loc.elevationFt;
  if (!Number.isFinite(elevationFt)) {
    const baseByBiome: Record<LocationBiome, number> = {
      coast: 80,
      river: 310,
      village: 440,
      urban: 360,
      crypt: 520,
      forest: 740,
      hills: 860,
      desert: 690,
      ruins: 1080,
      mountain: 1620,
      volcanic: 1460,
    };
    const jitter = ((hashSeed(loc.id || loc.name) % 9) - 4) * 25;
    elevationFt = Math.max(40, baseByBiome[biome] + jitter + (loc.threat || 0) * 40);
  }

  const roundedElev = Math.round(elevationFt!);
  const pt = toWorldCoords(loc.x, loc.y);
  const genreLabels = BIOME_LABELS_BY_GENRE[genre] || {};
  const fallbackLabels = BIOME_LABELS_BY_GENRE.fantasy;
  return {
    biome,
    biomeLabel: genreLabels[biome] || fallbackLabels[biome] || 'Mapped Region',
    elevationFt: roundedElev,
    elevationDisplay: formatElevationDisplay(roundedElev, genre),
    wx: pt.x,
    wy: pt.y,
  };
}

function sampleElevation(
  x: number,
  y: number,
  seed: number,
  anchors: Array<{ x: number; y: number; weight: number; radius: number }>
): number {
  const s1 = (seed % 997) * 0.01;
  const s2 = ((seed >>> 8) % 991) * 0.01;
  const nx = x / MAP_WORLD_W;
  const ny = y / MAP_WORLD_H;

  let h =
    0.26 +
    0.22 * nx +
    0.11 * Math.sin(nx * Math.PI * 2.4 + s1) * Math.cos(ny * Math.PI * 2.1 + s2) +
    0.07 * Math.sin((nx * 4.7 - ny * 3.8) * Math.PI + s2) +
    0.04 * Math.cos((nx * 7.2 + ny * 6.4) * Math.PI + s1);

  for (const a of anchors) {
    const dx = x - a.x;
    const dy = y - a.y;
    const d2 = dx * dx + dy * dy;
    const r2 = a.radius * a.radius;
    h += a.weight * Math.exp(-d2 / (2 * r2));
  }

  return Math.max(0.05, Math.min(0.98, h));
}

const MS_SEGMENTS: Record<number, Array<[number, number]>> = {
  1: [[3, 0]],
  2: [[0, 1]],
  3: [[3, 1]],
  4: [[1, 2]],
  5: [[3, 0], [1, 2]],
  6: [[0, 2]],
  7: [[3, 2]],
  8: [[2, 3]],
  9: [[0, 2]],
  10: [[0, 1], [2, 3]],
  11: [[1, 2]],
  12: [[1, 3]],
  13: [[0, 1]],
  14: [[3, 0]],
};

function interpEdge(
  edge: number,
  gx: number,
  gy: number,
  stepX: number,
  stepY: number,
  v0: number,
  v1: number,
  v2: number,
  v3: number,
  threshold: number
): MapPoint {
  const safeT = (a: number, b: number) => {
    const denom = b - a;
    if (Math.abs(denom) < 1e-6) return 0.5;
    return Math.max(0.02, Math.min(0.98, (threshold - a) / denom));
  };
  const x0 = gx * stepX;
  const y0 = gy * stepY;
  switch (edge) {
    case 0:
      return { x: x0 + safeT(v0, v1) * stepX, y: y0 };
    case 1:
      return { x: x0 + stepX, y: y0 + safeT(v1, v2) * stepY };
    case 2:
      return { x: x0 + safeT(v3, v2) * stepX, y: y0 + stepY };
    default:
      return { x: x0, y: y0 + safeT(v0, v3) * stepY };
  }
}

function stitchSegments(rawSegments: Array<[MapPoint, MapPoint]>): MapPoint[][] {
  if (!rawSegments.length) return [];
  const keyOf = (p: MapPoint) => `${Math.round(p.x * 20)},${Math.round(p.y * 20)}`;
  const adj = new Map<string, Array<{ idx: number; end: 0 | 1 }>>();

  rawSegments.forEach((seg, idx) => {
    const k0 = keyOf(seg[0]);
    const k1 = keyOf(seg[1]);
    if (!adj.has(k0)) adj.set(k0, []);
    if (!adj.has(k1)) adj.set(k1, []);
    adj.get(k0)!.push({ idx, end: 0 });
    adj.get(k1)!.push({ idx, end: 1 });
  });

  const used = new Uint8Array(rawSegments.length);
  const chains: MapPoint[][] = [];

  for (let i = 0; i < rawSegments.length; i++) {
    if (used[i]) continue;
    used[i] = 1;
    const chain: MapPoint[] = [rawSegments[i][0], rawSegments[i][1]];

    while (true) {
      const tip = chain[chain.length - 1];
      const nextList = adj.get(keyOf(tip)) || [];
      const next = nextList.find((e) => !used[e.idx]);
      if (!next) break;
      used[next.idx] = 1;
      const seg = rawSegments[next.idx];
      chain.push(next.end === 0 ? seg[1] : seg[0]);
    }

    while (true) {
      const head = chain[0];
      const prevList = adj.get(keyOf(head)) || [];
      const prev = prevList.find((e) => !used[e.idx]);
      if (!prev) break;
      used[prev.idx] = 1;
      const seg = rawSegments[prev.idx];
      chain.unshift(prev.end === 0 ? seg[1] : seg[0]);
    }

    if (chain.length >= 3) {
      chains.push(chain);
    }
  }
  return chains;
}

function pointsToSmoothPath(pts: MapPoint[]): string {
  if (pts.length < 2) return '';
  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  if (pts.length === 2) {
    return `${d} L ${pts[1].x.toFixed(1)} ${pts[1].y.toFixed(1)}`;
  }
  for (let i = 1; i < pts.length - 1; i++) {
    const midX = (pts[i].x + pts[i + 1].x) * 0.5;
    const midY = (pts[i].y + pts[i + 1].y) * 0.5;
    d += ` Q ${pts[i].x.toFixed(1)} ${pts[i].y.toFixed(1)}, ${midX.toFixed(1)} ${midY.toFixed(1)}`;
  }
  const last = pts[pts.length - 1];
  d += ` L ${last.x.toFixed(1)} ${last.y.toFixed(1)}`;
  return d;
}

export function computeShortestHops(
  locations: LocationNode[],
  fromId: string,
  toId: string
): number | null {
  if (!fromId || !toId) return null;
  if (fromId === toId) return 0;
  const byId = new Map(locations.map((l) => [l.id, l]));
  const visited = new Set<string>([fromId]);
  const queue: Array<{ id: string; dist: number }> = [{ id: fromId, dist: 0 }];

  while (queue.length > 0) {
    const cur = queue.shift()!;
    const node = byId.get(cur.id);
    if (!node) continue;
    for (const nextId of node.connections || []) {
      if (nextId === toId) return cur.dist + 1;
      if (!visited.has(nextId) && byId.has(nextId)) {
        visited.add(nextId);
        queue.push({ id: nextId, dist: cur.dist + 1 });
      }
    }
  }
  return null;
}

export function formatTravelEstimate(
  from: MapPoint,
  to: MapPoint,
  genre: WorldGenre = 'fantasy'
): { miles: number; label: string } {
  const dist = Math.hypot(to.x - from.x, to.y - from.y);
  const meta = getMapGenreMeta(genre);

  if (genre === 'cyberpunk') {
    const km = Math.max(0.6, Number((dist * 0.16).toFixed(1)));
    const mins = Math.max(6, Math.round(km * 3.5));
    return { miles: km, label: `${km} ${meta.distanceUnit} · ~${mins}m` };
  }
  if (genre === 'scifi') {
    const ly = Math.max(0.4, Number((dist * 0.18).toFixed(1)));
    const hrs = Math.max(1, Math.round(ly * 1.4));
    return { miles: ly, label: `${ly} ${meta.distanceUnit} · ~${hrs}h` };
  }
  if (genre === 'noir') {
    const mi = Math.max(0.5, Number((dist * 0.11).toFixed(1)));
    const mins = Math.max(8, Math.round(mi * 7));
    return { miles: mi, label: `${mi} ${meta.distanceUnit} · ~${mins}m` };
  }
  if (genre === 'maritime') {
    const nm = Math.max(1.2, Number((dist * 0.25).toFixed(1)));
    const hrs = Math.max(1, Math.round(nm / 5.5));
    return { miles: nm, label: `${nm} ${meta.distanceUnit} · ~${hrs}h` };
  }

  const miles = Math.max(0.8, Number((dist * 0.14).toFixed(1)));
  const totalMins = Math.max(20, Math.round((miles / 2.6) * 60));
  const hrs = Math.floor(totalMins / 60);
  const mins = Math.round((totalMins % 60) / 5) * 5;
  const timeStr = hrs > 0 ? (mins > 0 ? `${hrs}h ${mins}m` : `${hrs}h`) : `${Math.max(15, mins)}m`;
  return { miles, label: `${miles} ${meta.distanceUnit} · ~${timeStr}` };
}

function pickGlyphKindForGenre(
  genre: WorldGenre,
  biome: LocationBiome,
  elev: number
): TerrainGlyph['kind'] {
  if (genre === 'cyberpunk') {
    if (biome === 'mountain') return 'tower';
    if (biome === 'crypt' || biome === 'coast') return 'antenna';
    return elev > 0.6 ? 'tower' : 'block';
  }
  if (genre === 'scifi') {
    if (biome === 'mountain') return 'asteroid';
    if (biome === 'urban') return 'station';
    if (biome === 'ruins' || biome === 'volcanic') return 'planet';
    return elev > 0.65 ? 'planet' : 'star';
  }
  if (genre === 'noir') {
    if (biome === 'mountain') return 'tower';
    if (biome === 'coast') return 'lamp';
    return elev > 0.58 ? 'tower' : 'block';
  }
  if (genre === 'wasteland') {
    if (biome === 'mountain' || biome === 'volcanic') return 'mesa';
    if (biome === 'ruins' || biome === 'urban') return 'scrap';
    return elev > 0.62 ? 'mesa' : 'scrap';
  }
  if (genre === 'maritime') {
    if (biome === 'village' || biome === 'coast') return 'lighthouse';
    if (biome === 'mountain') return 'peak';
    return 'wave';
  }
  // Fantasy default
  if (biome === 'forest') return 'pine';
  if (biome === 'mountain') return 'peak';
  if (biome === 'volcanic') return 'ember';
  if (biome === 'river' || biome === 'crypt') return 'marsh';
  if (biome === 'ruins') return 'ruin';
  return elev > 0.68 ? 'peak' : elev > 0.42 ? 'pine' : 'hill';
}

export function buildTopoAtlas(
  worldName: string,
  locations: LocationNode[],
  currentLocationId: string,
  worldMd = ''
): TopoAtlasData {
  const genre = inferWorldGenre(worldMd, worldName, locations);
  const genreMeta = getMapGenreMeta(genre);
  const seed = hashSeed(`${worldName || 'SoloEngineWorld'}::${genre}`);
  const rand = mulberry32(seed);

  const locTopo: Record<string, LocationTopoInfo> = {};
  const anchors: Array<{ x: number; y: number; weight: number; radius: number }> = [];

  for (const loc of locations) {
    const info = inferLocationTopo(loc, genre);
    locTopo[loc.id] = info;
    const normElev = Math.max(0, Math.min(1, info.elevationFt / 1800));
    const weight = (normElev - 0.38) * 0.62;
    const radius = info.biome === 'mountain' || info.biome === 'volcanic' ? 18 : 14;
    anchors.push({ x: info.wx, y: info.wy, weight, radius });
  }

  anchors.push(
    { x: 102, y: 14, weight: 0.36, radius: 18 },
    { x: 108, y: 62, weight: 0.42, radius: 19 },
    { x: 14, y: 68, weight: -0.22, radius: 16 },
    { x: 56, y: 70, weight: -0.18, radius: 14 }
  );

  const cols = 48;
  const rows = 32;
  const stepX = MAP_WORLD_W / cols;
  const stepY = MAP_WORLD_H / rows;
  const grid: number[][] = [];

  for (let r = 0; r <= rows; r++) {
    const row: number[] = [];
    for (let c = 0; c <= cols; c++) {
      row.push(sampleElevation(c * stepX, r * stepY, seed, anchors));
    }
    grid.push(row);
  }

  const reliefCells: ElevationCell[] = [];
  const coarseStep = 2;
  for (let r = 0; r < rows; r += coarseStep) {
    for (let c = 0; c < cols; c += coarseStep) {
      const avg =
        (grid[r][c] +
          grid[r][Math.min(cols, c + coarseStep)] +
          grid[Math.min(rows, r + coarseStep)][c] +
          grid[Math.min(rows, r + coarseStep)][Math.min(cols, c + coarseStep)]) *
        0.25;
      const band = Math.max(0, Math.min(5, Math.floor(avg * 6)));
      if (band > 0) {
        reliefCells.push({
          x: Number((c * stepX).toFixed(2)),
          y: Number((r * stepY).toFixed(2)),
          w: Number((stepX * coarseStep + 0.15).toFixed(2)),
          h: Number((stepY * coarseStep + 0.15).toFixed(2)),
          band,
        });
      }
    }
  }

  const contourLevels = [0.22, 0.30, 0.38, 0.46, 0.54, 0.62, 0.70, 0.78, 0.86];
  const locPts = Object.values(locTopo);

  const contours: ContourBand[] = contourLevels.map((level, idx) => {
    const rawSegs: Array<[MapPoint, MapPoint]> = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const v0 = grid[r][c];
        const v1 = grid[r][c + 1];
        const v2 = grid[r + 1][c + 1];
        const v3 = grid[r + 1][c];
        const mask =
          (v0 >= level ? 1 : 0) |
          (v1 >= level ? 2 : 0) |
          (v2 >= level ? 4 : 0) |
          (v3 >= level ? 8 : 0);
        const defs = MS_SEGMENTS[mask];
        if (!defs) continue;
        for (const [eA, eB] of defs) {
          const pA = interpEdge(eA, c, r, stepX, stepY, v0, v1, v2, v3, level);
          const pB = interpEdge(eB, c, r, stepX, stepY, v0, v1, v2, v3, level);
          rawSegs.push([pA, pB]);
        }
      }
    }

    const chains = stitchSegments(rawSegs);
    const paths = chains.map(pointsToSmoothPath).filter(Boolean);
    const isIndex = idx % 2 === 1;
    const elevationFt = Math.round((level * 1800) / 100) * 100;
    const elevationLabel = formatElevationDisplay(elevationFt, genre);

    let labelPoint: MapPoint | null = null;
    if (isIndex && chains.length > 0) {
      const sorted = [...chains].sort((a, b) => b.length - a.length);
      for (const ch of sorted) {
        if (ch.length < 6) continue;
        const candidate = ch[Math.floor(ch.length * 0.5)];
        const insideMargins =
          candidate.x > 10 &&
          candidate.x < MAP_WORLD_W - 10 &&
          candidate.y > 8 &&
          candidate.y < MAP_WORLD_H - 8;
        const farFromNodes = locPts.every((lp) => Math.hypot(lp.wx - candidate.x, lp.wy - candidate.y) > 9);
        if (insideMargins && farFromNodes) {
          labelPoint = candidate;
          break;
        }
      }
    }

    return { level, elevationFt, elevationLabel, isIndex, paths, labelPoint };
  });

  // Waterways / Mag-Rail spines / Nebula drift lanes
  const rivers: string[] = [];
  if (genre === 'cyberpunk') {
    // Crisp urban mag-rail spine & cross-loop
    const sortedX = [...locPts].sort((a, b) => a.wx - b.wx);
    if (sortedX.length >= 2) {
      const spine: MapPoint[] = [
        { x: 0, y: sortedX[0].wy },
        ...sortedX.slice(0, 4).map((p) => ({ x: p.wx, y: p.wy })),
        { x: MAP_WORLD_W, y: sortedX[sortedX.length - 1].wy },
      ];
      rivers.push(pointsToSmoothPath(spine));
    }
    rivers.push(`M 0 64 L 38 64 L 54 48 L 96 48 L 120 34`);
  } else if (genre === 'scifi') {
    // Sweeping nebula drift currents across sector
    rivers.push(
      pointsToSmoothPath([
        { x: 0, y: 18 },
        { x: 32, y: 28 },
        { x: 64, y: 22 },
        { x: 96, y: 38 },
        { x: MAP_WORLD_W, y: 32 },
      ]),
      pointsToSmoothPath([
        { x: 10, y: 74 },
        { x: 46, y: 58 },
        { x: 82, y: 64 },
        { x: MAP_WORLD_W, y: 52 },
      ])
    );
  } else {
    const rawRiverTargets = locations
      .map((l) => locTopo[l.id])
      .filter((t) => t.biome === 'river' || t.biome === 'coast' || t.biome === 'crypt' || t.biome === 'village')
      .sort((a, b) => a.wx - b.wx);

    // Keep waterway stations spaced horizontally so river curves never fold back awkwardly
    const riverTargets: LocationTopoInfo[] = [];
    for (const rt of rawRiverTargets) {
      if (riverTargets.length === 0 || rt.wx - riverTargets[riverTargets.length - 1].wx >= 8) {
        riverTargets.push(rt);
      }
    }

    if (riverTargets.length >= 2) {
      const mainPts: MapPoint[] = [
        { x: 0, y: Math.max(10, Math.min(70, riverTargets[0].wy + 8)) },
        ...riverTargets.map((t, i) => ({
          x: t.wx + (i === 0 ? -4 : i === riverTargets.length - 1 ? 3 : 0),
          y: t.wy + (t.biome === 'river' ? 1.5 : 4.2),
        })),
        { x: MAP_WORLD_W, y: Math.max(12, Math.min(72, riverTargets[riverTargets.length - 1].wy + 9)) },
      ];
      rivers.push(pointsToSmoothPath(mainPts));

      const mid = riverTargets[Math.min(1, riverTargets.length - 1)];
      const tribPts: MapPoint[] = [
        { x: Math.max(12, mid.wx - 14), y: 2 },
        { x: mid.wx - 6, y: Math.max(12, mid.wy * 0.45) },
        { x: mid.wx - 2, y: Math.max(18, mid.wy * 0.78) },
        { x: mid.wx, y: mid.wy + 1.5 },
      ];
      rivers.push(pointsToSmoothPath(tribPts));
    } else {
      const yOff = 48 + (rand() - 0.5) * 14;
      rivers.push(
        pointsToSmoothPath([
          { x: 0, y: yOff + 6 },
          { x: 28, y: yOff - 4 },
          { x: 58, y: yOff + 8 },
          { x: 88, y: yOff - 5 },
          { x: MAP_WORLD_W, y: yOff + 4 },
        ])
      );
    }
  }

  // Genre-native terrain / architecture / cosmic glyphs
  const glyphs: TerrainGlyph[] = [];
  let glyphIdx = 0;

  const isClearOfNodes = (x: number, y: number, minDist = 7.5) =>
    locPts.every((lp) => Math.hypot(lp.wx - x, lp.wy - y) > minDist);

  for (const loc of locations) {
    const info = locTopo[loc.id];
    const clusterCount =
      genre === 'scifi'
        ? 5
        : info.biome === 'forest'
          ? 7
          : info.biome === 'mountain' || info.biome === 'volcanic'
            ? 4
            : 3;
    const kind = pickGlyphKindForGenre(genre, info.biome, info.elevationFt / 1800);

    for (let k = 0; k < clusterCount; k++) {
      const angle = (k / clusterCount) * Math.PI * 2 + rand() * 0.9;
      const dist = 7.8 + rand() * 7.2;
      const gx = info.wx + Math.cos(angle) * dist;
      const gy = info.wy + Math.sin(angle) * dist * 0.8;
      if (gx > 6 && gx < MAP_WORLD_W - 6 && gy > 6 && gy < MAP_WORLD_H - 6 && isClearOfNodes(gx, gy, 7.0)) {
        glyphs.push({
          id: `g_${glyphIdx++}`,
          kind,
          x: Number(gx.toFixed(1)),
          y: Number(gy.toFixed(1)),
          scale: Number((0.8 + rand() * 0.45).toFixed(2)),
        });
      }
    }
  }

  const bgCount = genre === 'scifi' ? 38 : 26;
  for (let i = 0; i < bgCount; i++) {
    const gx = 7 + rand() * (MAP_WORLD_W - 14);
    const gy = 7 + rand() * (MAP_WORLD_H - 14);
    if (!isClearOfNodes(gx, gy, 8.8)) continue;
    const elev = sampleElevation(gx, gy, seed, anchors);
    const kind =
      genre === 'scifi'
        ? rand() > 0.22
          ? 'star'
          : 'asteroid'
        : pickGlyphKindForGenre(genre, 'hills', elev);
    glyphs.push({
      id: `bg_${glyphIdx++}`,
      kind,
      x: Number(gx.toFixed(1)),
      y: Number(gy.toFixed(1)),
      scale: Number((0.72 + rand() * 0.48).toFixed(2)),
    });
  }

  // Spot elevation / tier markers
  const peakLabels: Array<{ x: number; y: number; elevationFt: number; label: string }> = [];
  for (let r = 3; r < rows - 3; r += 4) {
    for (let c = 4; c < cols - 4; c += 5) {
      const v = grid[r][c];
      if (
        v > 0.72 &&
        v >= grid[r - 1][c] &&
        v >= grid[r + 1][c] &&
        v >= grid[r][c - 1] &&
        v >= grid[r][c + 1]
      ) {
        const px = c * stepX;
        const py = r * stepY;
        if (
          isClearOfNodes(px, py, 9.5) &&
          peakLabels.every((p) => Math.hypot(p.x - px, p.y - py) > 18)
        ) {
          const elev = Math.round((v * 1800) / 10) * 10;
          peakLabels.push({
            x: Number(px.toFixed(1)),
            y: Number(py.toFixed(1)),
            elevationFt: elev,
            label: formatElevationDisplay(elev, genre),
          });
        }
      }
    }
  }

  // Curved cartographic routes / transit corridors / jump lanes
  const drawnEdges = new Set<string>();
  const routes: MapRoute[] = [];
  const locById = Object.fromEntries(locations.map((l) => [l.id, l]));

  for (const loc of locations) {
    const from = locTopo[loc.id];
    for (const cid of loc.connections || []) {
      const target = locById[cid];
      if (!target) continue;
      const key = [loc.id, target.id].sort().join('--');
      if (drawnEdges.has(key)) continue;
      drawnEdges.add(key);

      const to = locTopo[target.id];
      const dx = to.wx - from.wx;
      const dy = to.wy - from.wy;
      const len = Math.hypot(dx, dy) || 1;
      const bendScale = genre === 'cyberpunk' || genre === 'scifi' ? 0.06 : 0.14;
      const bendDir = (hashSeed(key) % 2 === 0 ? 1 : -1) * Math.min(5.5, len * bendScale);
      const cx = (from.wx + to.wx) * 0.5 + (-dy / len) * bendDir;
      const cy = (from.wy + to.wy) * 0.5 + (dx / len) * bendDir;
      const mid = {
        x: Number((0.25 * from.wx + 0.5 * cx + 0.25 * to.wx).toFixed(1)),
        y: Number((0.25 * from.wy + 0.5 * cy + 0.25 * to.wy).toFixed(1)),
      };
      const est = formatTravelEstimate({ x: from.wx, y: from.wy }, { x: to.wx, y: to.wy }, genre);

      routes.push({
        key,
        fromId: loc.id,
        toId: target.id,
        pathD: `M ${from.wx.toFixed(1)} ${from.wy.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)}, ${to.wx.toFixed(1)} ${to.wy.toFixed(1)}`,
        mid,
        miles: est.miles,
        travelLabel: est.label,
        active: loc.id === currentLocationId || target.id === currentLocationId,
      });
    }
  }

  const pois: PoiSatellite[] = [];
  for (const loc of locations) {
    const info = locTopo[loc.id];
    const otherNodes = locations
      .filter((other) => other.id !== loc.id)
      .map((other) => locTopo[other.id]);
    const list = (loc.pois || []).slice(0, 5);
    const count = list.length;
    list.forEach((poiName, idx) => {
      const t = count === 1 ? 0.5 : idx / (count - 1);
      const preferredAngle = -Math.PI * 0.92 + t * (Math.PI * 0.84);
      const r = 10.2 + (idx % 2) * 2.0;

      // Test preferred angle + small angular offsets to stay clear of neighboring nodes & POIs
      let bestX = Math.max(8, Math.min(MAP_WORLD_W - 8, info.wx + Math.cos(preferredAngle) * r));
      let bestY = Math.max(6, Math.min(MAP_WORLD_H - 6, info.wy + Math.sin(preferredAngle) * r * 0.85));
      let bestScore = -Infinity;

      const angleOffsets = [0, 0.35, -0.35, 0.75, -0.75, Math.PI * 0.5, -Math.PI * 0.5, Math.PI];
      for (const off of angleOffsets) {
        const ang = preferredAngle + off;
        const cx = Math.max(8, Math.min(MAP_WORLD_W - 8, info.wx + Math.cos(ang) * r));
        const cy = Math.max(6, Math.min(MAP_WORLD_H - 6, info.wy + Math.sin(ang) * r * 0.85));
        const minNodeDist = otherNodes.reduce(
          (acc, n) => Math.min(acc, Math.hypot(cx - n.wx, cy - n.wy)),
          99
        );
        const minPoiDist = pois.reduce(
          (acc, p) => Math.min(acc, Math.hypot(cx - p.x, cy - p.y)),
          99
        );
        const score =
          Math.min(minNodeDist, 14) * 2.0 +
          Math.min(minPoiDist, 9) * 1.6 -
          Math.abs(off) * 1.4;
        if (score > bestScore) {
          bestScore = score;
          bestX = cx;
          bestY = cy;
        }
      }

      pois.push({
        id: `${loc.id}_poi_${idx}`,
        locId: loc.id,
        name: poiName,
        x: Number(bestX.toFixed(1)),
        y: Number(bestY.toFixed(1)),
      });
    });
  }

  return {
    worldW: MAP_WORLD_W,
    worldH: MAP_WORLD_H,
    genre,
    genreMeta,
    locations: locTopo,
    contours,
    reliefCells,
    rivers,
    glyphs,
    routes,
    pois,
    peakLabels: peakLabels.slice(0, 4),
  };
}
