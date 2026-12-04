import type { LocationNode } from './types';

function hashStr(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function clampCoord(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

export function normalizeLocationSlug(raw: string, fallbackIdx = 0): string {
  const s = String(raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);
  return s || `loc_${fallbackIdx + 1}`;
}

/**
 * Resolves a location reference (id, slug, or human-readable name) to a canonical node id.
 */
export function resolveLocationRef(ref: string, nodes: LocationNode[]): string | null {
  const trimmed = String(ref || '').trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();
  const slug = normalizeLocationSlug(trimmed);
  const compact = lower.replace(/[^a-z0-9]/g, '');

  // 1. Exact id match
  for (const n of nodes) {
    if (
      n.id === trimmed ||
      n.id.toLowerCase() === lower ||
      n.id.toLowerCase() === slug ||
      (compact.length >= 3 && n.id.toLowerCase().replace(/[^a-z0-9]/g, '') === compact)
    ) {
      return n.id;
    }
  }
  // 2. Exact name or name-slug match
  for (const n of nodes) {
    const nLower = n.name.trim().toLowerCase();
    if (
      nLower === lower ||
      normalizeLocationSlug(n.name) === slug ||
      (compact.length >= 3 && nLower.replace(/[^a-z0-9]/g, '') === compact)
    ) {
      return n.id;
    }
  }
  // 3. Unambiguous substring match (for custom markdown "Connects: Sunken Keep")
  if (lower.length >= 4) {
    const partial = nodes.filter(
      (n) => n.name.toLowerCase().includes(lower) || lower.includes(n.name.toLowerCase())
    );
    if (partial.length === 1) return partial[0].id;
  }
  return null;
}

/**
 * Picks deterministic, non-overlapping coordinates for a newly added location
 * near its connected parent(s) (or fallback anchor), avoiding node stacking.
 */
export function placeNewLocationCoords(
  existing: LocationNode[],
  parentIds: string[],
  fallbackAnchorId?: string,
  seedStr = 'new_loc'
): { x: number; y: number } {
  const byId = new Map(existing.map((l) => [l.id, l]));
  const parents = parentIds.map((id) => byId.get(id)).filter((l): l is LocationNode => Boolean(l));

  let anchorX = 50;
  let anchorY = 32;
  if (parents.length > 0) {
    anchorX = parents.reduce((acc, p) => acc + p.x, 0) / parents.length;
    anchorY = parents.reduce((acc, p) => acc + p.y, 0) / parents.length;
  } else if (fallbackAnchorId && byId.has(fallbackAnchorId)) {
    const a = byId.get(fallbackAnchorId)!;
    anchorX = a.x;
    anchorY = a.y;
  } else if (existing.length > 0) {
    anchorX = existing.reduce((acc, p) => acc + p.x, 0) / existing.length;
    anchorY = existing.reduce((acc, p) => acc + p.y, 0) / existing.length;
  }

  const baseAngle = ((hashStr(seedStr) % 360) * Math.PI) / 180;
  const radii = [19, 25, 31, 37];
  let best = { x: clampCoord(Math.round(anchorX + 18), 12, 88), y: clampCoord(Math.round(anchorY), 10, 52) };
  let bestScore = -Infinity;

  for (const r of radii) {
    for (let step = 0; step < 16; step++) {
      const angle = baseAngle + (step / 16) * Math.PI * 2;
      const cx = clampCoord(anchorX + Math.cos(angle) * r, 12, 88);
      const cy = clampCoord(anchorY + Math.sin(angle) * (r * 0.72), 10, 52);

      let minDist = 999;
      for (const other of existing) {
        const d = Math.hypot(cx - other.x, cy - other.y);
        if (d < minDist) minDist = d;
      }

      const distToAnchor = Math.hypot(cx - anchorX, cy - anchorY);
      const edgePenalty =
        (cx < 15 || cx > 85 ? 8 : 0) + (cy < 13 || cy > 49 ? 8 : 0);
      const overlapPenalty = minDist < 15 ? (15 - minDist) * 12 : 0;
      const idealAnchorPenalty = Math.abs(distToAnchor - 21) * 0.45;
      const score = Math.min(minDist, 28) * 2.2 - overlapPenalty - idealAnchorPenalty - edgePenalty;

      if (score > bestScore) {
        bestScore = score;
        best = { x: Math.round(cx), y: Math.round(cy) };
      }
    }
  }

  return best;
}

/**
 * Enforces cohesive cartography across all map-building paths:
 * 1. Deduplicates IDs & normalizes metadata bounds.
 * 2. Resolves connection references (by id or name) and strips self-loops.
 * 3. Enforces bidirectional route symmetry (A <-> B).
 * 4. Separates stacked or overlapping nodes deterministically while preserving well-spaced layouts.
 * 5. Guarantees a single connected graph (auto-bridges isolated orphan islands to nearest node).
 */
export function normalizeLocationGraph(
  rawLocations: LocationNode[],
  anchorLocationId?: string
): LocationNode[] {
  if (!Array.isArray(rawLocations) || rawLocations.length === 0) return [];

  const deduped: LocationNode[] = [];
  const byId = new Map<string, LocationNode>();

  rawLocations.forEach((raw, idx) => {
    if (!raw || typeof raw !== 'object') return;
    const id = normalizeLocationSlug(raw.id || raw.name, idx);
    const existing = byId.get(id);
    if (existing) {
      // Merge connections & POIs into existing node instead of creating a duplicate
      const extraConns = Array.isArray(raw.connections) ? raw.connections : [];
      existing.connections = Array.from(new Set([...(existing.connections || []), ...extraConns]));
      const extraPois = Array.isArray(raw.pois) ? raw.pois : [];
      existing.pois = Array.from(new Set([...(existing.pois || []), ...extraPois])).slice(0, 6);
      if (!existing.subtitle && raw.subtitle) existing.subtitle = raw.subtitle;
      if (!existing.description && raw.description) existing.description = raw.description;
      return;
    }

    const node: LocationNode = {
      ...raw,
      id,
      name: String(raw.name || id).trim().slice(0, 48),
      subtitle: String(raw.subtitle || raw.description || '').trim(),
      x: clampCoord(Number.isFinite(raw.x) ? Number(raw.x) : 50, 10, 90),
      y: clampCoord(Number.isFinite(raw.y) ? Number(raw.y) : 32, 8, 56),
      faction: String(raw.faction || 'Independent').trim().slice(0, 40),
      threat: Math.max(0, Math.min(5, Math.round(Number.isFinite(raw.threat) ? Number(raw.threat) : 0))),
      surveillance: String(raw.surveillance || raw.status || 'Low').trim().slice(0, 36),
      connections: Array.isArray(raw.connections)
        ? raw.connections.map((c) => String(c || '').trim()).filter(Boolean)
        : [],
      pois: Array.isArray(raw.pois)
        ? Array.from(new Set(raw.pois.map((p) => String(p || '').trim()).filter(Boolean))).slice(0, 6)
        : [],
    };
    byId.set(id, node);
    deduped.push(node);
  });

  if (deduped.length <= 1) {
    if (deduped[0]) deduped[0].connections = [];
    return deduped;
  }

  // Resolve references and strip self/invalid links
  for (const node of deduped) {
    const resolved = new Set<string>();
    for (const rawRef of node.connections) {
      const targetId = resolveLocationRef(rawRef, deduped);
      if (targetId && targetId !== node.id) {
        resolved.add(targetId);
      }
    }
    node.connections = Array.from(resolved);
  }

  // Enforce bidirectional connection symmetry
  for (const node of deduped) {
    for (const cid of node.connections) {
      const target = byId.get(cid);
      if (target && !target.connections.includes(node.id)) {
        target.connections.push(node.id);
      }
    }
  }

  // Deterministic anti-overlap repulsion (preserves well-spaced layouts >= 14 units apart)
  const MIN_SEP = 14.2;
  for (let iter = 0; iter < 18; iter++) {
    let movedAny = false;
    for (let i = 0; i < deduped.length; i++) {
      for (let j = i + 1; j < deduped.length; j++) {
        const a = deduped[i];
        const b = deduped[j];
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        let dist = Math.hypot(dx, dy);

        if (dist >= MIN_SEP) continue;
        movedAny = true;

        if (dist < 0.05) {
          const ang = ((hashStr(`${a.id}:${b.id}:${iter}`) % 360) * Math.PI) / 180;
          dx = Math.cos(ang);
          dy = Math.sin(ang);
          dist = 1;
        }

        const push = (MIN_SEP - dist) * 0.55 + 0.25;
        const ux = dx / dist;
        const uy = dy / dist;
        a.x = clampCoord(a.x - ux * push, 11, 89);
        a.y = clampCoord(a.y - uy * push, 9, 55);
        b.x = clampCoord(b.x + ux * push, 11, 89);
        b.y = clampCoord(b.y + uy * push, 9, 55);
      }
    }
    if (!movedAny) break;
  }

  // Round cleanly to 1 decimal or int after relaxation
  for (const node of deduped) {
    node.x = Math.round(node.x);
    node.y = Math.round(node.y);
  }

  // Guarantee single connected graph: bridge any disconnected component to the main component
  const rootId =
    (anchorLocationId && byId.has(anchorLocationId) ? anchorLocationId : null) || deduped[0].id;

  const collectComponent = (startId: string): Set<string> => {
    const visited = new Set<string>([startId]);
    const queue = [startId];
    while (queue.length > 0) {
      const curId = queue.shift()!;
      const cur = byId.get(curId);
      if (!cur) continue;
      for (const nextId of cur.connections) {
        if (!visited.has(nextId) && byId.has(nextId)) {
          visited.add(nextId);
          queue.push(nextId);
        }
      }
    }
    return visited;
  };

  let mainComp = collectComponent(rootId);
  while (mainComp.size < deduped.length) {
    // Pick the spatially closest bridge pair between mainComp and any outside node
    let bestMain: LocationNode | null = null;
    let bestOut: LocationNode | null = null;
    let bestCost = Infinity;

    for (const outNode of deduped) {
      if (mainComp.has(outNode.id)) continue;
      for (const mainId of mainComp) {
        const mainNode = byId.get(mainId)!;
        const dist = Math.hypot(outNode.x - mainNode.x, outNode.y - mainNode.y);
        // Gentle degree penalty so we avoid piling 5 edges onto one node when a closer/lighter bridge exists
        const degreePenalty = Math.max(0, mainNode.connections.length - 2) * 3.5;
        const cost = dist + degreePenalty;
        if (cost < bestCost) {
          bestCost = cost;
          bestMain = mainNode;
          bestOut = outNode;
        }
      }
    }

    if (!bestMain || !bestOut) break;
    if (!bestMain.connections.includes(bestOut.id)) bestMain.connections.push(bestOut.id);
    if (!bestOut.connections.includes(bestMain.id)) bestOut.connections.push(bestMain.id);
    mainComp = collectComponent(rootId);
  }

  return deduped;
}
