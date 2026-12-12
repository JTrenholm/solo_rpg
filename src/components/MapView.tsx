import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Compass,
  Expand,
  Flame,
  Layers,
  LocateFixed,
  MapPin,
  Minimize2,
  Minus,
  Mountain,
  Navigation,
  Plus,
  RotateCcw,
  Users,
} from 'lucide-react';
import { resolveLocationRef } from '../engine/mapGraph';
import {
  clamp,
  clampNpcAttitude,
  getNpcAttitudeLabel,
  getNpcMonogram,
  isMapNodeHot,
  isNpcAlive,
} from '../engine/rpgEngine';
import {
  buildTopoAtlas,
  computeShortestHops,
  formatTravelEstimate,
  MAP_WORLD_H,
  MAP_WORLD_W,
  type TerrainGlyph,
} from '../engine/topoMap';
import type { Campaign, NpcRecord } from '../engine/types';

interface Props {
  campaign: Campaign | null;
  worldMd?: string;
  onTravel: (locId: string) => void;
  onReturnPlay: () => void;
}

interface CameraState {
  cx: number;
  cy: number;
  zoom: number;
}

const THREAT_COLORS = ['#22c55e', '#84cc16', '#f59e0b', '#f97316', '#ef4444', '#dc2626'];
const MIN_ZOOM = 0.85;
const MAX_ZOOM = 3.5;

function clampCamera(cam: CameraState): CameraState {
  const zoom = clamp(cam.zoom, MIN_ZOOM, MAX_ZOOM);
  const halfW = (MAP_WORLD_W / zoom) * 0.5;
  const halfH = (MAP_WORLD_H / zoom) * 0.5;
  // Allow slight breathing margin around world edges
  const marginX = 8;
  const marginY = 6;
  const minCx = Math.min(MAP_WORLD_W * 0.5, Math.max(0, halfW - marginX));
  const maxCx = Math.max(MAP_WORLD_W * 0.5, Math.min(MAP_WORLD_W, MAP_WORLD_W - halfW + marginX));
  const minCy = Math.min(MAP_WORLD_H * 0.5, Math.max(0, halfH - marginY));
  const maxCy = Math.max(MAP_WORLD_H * 0.5, Math.min(MAP_WORLD_H, MAP_WORLD_H - halfH + marginY));
  return {
    zoom,
    cx: clamp(cam.cx, minCx, maxCx),
    cy: clamp(cam.cy, minCy, maxCy),
  };
}

function renderTerrainGlyph(g: TerrainGlyph) {
  const t = `translate(${g.x} ${g.y}) scale(${g.scale})`;
  switch (g.kind) {
    case 'pine':
      return (
        <g key={g.id} transform={t} opacity="0.48" stroke="#6ee7b7" fill="#064e3b" strokeWidth="0.28">
          <polygon points="0,-2.1 -1.1,0.3 1.1,0.3" />
          <polygon points="0,-1.0 -1.35,1.2 1.35,1.2" />
          <line x1="0" y1="1.2" x2="0" y2="1.8" strokeWidth="0.32" />
        </g>
      );
    case 'peak':
      return (
        <g key={g.id} transform={t} opacity="0.52" fill="none" stroke="var(--muted)" strokeWidth="0.34">
          <path d="M -2.6 1.5 L 0 -1.9 L 2.6 1.5" strokeLinejoin="round" />
          <path d="M -0.85 -0.8 L 0 -0.25 L 0.9 -0.7" stroke="var(--text)" strokeWidth="0.24" opacity="0.7" />
        </g>
      );
    case 'marsh':
      return (
        <g key={g.id} transform={t} opacity="0.45" fill="none" stroke="var(--accent-2)" strokeWidth="0.26">
          <line x1="-1.6" y1="0.4" x2="1.6" y2="0.4" />
          <line x1="-1.0" y1="1.0" x2="1.2" y2="1.0" />
          <path d="M -0.7 0.4 L -0.9 -0.6 M 0.1 0.4 L 0.1 -0.8 M 0.8 0.4 L 1.0 -0.5" />
        </g>
      );
    case 'ruin':
      return (
        <g key={g.id} transform={t} opacity="0.5" fill="none" stroke="var(--accent)" strokeWidth="0.3">
          <path d="M -1.5 1.1 L -1.5 -0.9 L -0.6 -0.9 L -0.6 -0.2 L 0.3 -0.2 L 0.3 -1.1 L 1.4 -1.1 L 1.4 1.1" />
          <line x1="-1.9" y1="1.1" x2="1.9" y2="1.1" />
        </g>
      );
    case 'ember':
      return (
        <g key={g.id} transform={t} opacity="0.52" fill="none" stroke="var(--danger)" strokeWidth="0.32">
          <path d="M -2.2 1.2 L -0.7 -1.2 L 0.7 -1.2 L 2.2 1.2" />
          <ellipse cx="0" cy="-1.2" rx="0.8" ry="0.28" fill="rgba(239,68,68,0.28)" />
        </g>
      );
    case 'tower':
      return (
        <g key={g.id} transform={t} opacity="0.54" fill="var(--surface-elev)" stroke="var(--accent)" strokeWidth="0.28">
          <rect x="-1.2" y="-1.8" width="2.4" height="3.2" />
          <line x1="-0.5" y1="-1.1" x2="0.5" y2="-1.1" stroke="var(--accent-2)" strokeWidth="0.25" />
          <line x1="-0.5" y1="-0.3" x2="0.5" y2="-0.3" stroke="var(--accent-2)" strokeWidth="0.25" />
          <line x1="0" y1="-1.8" x2="0" y2="-2.6" stroke="var(--accent-2)" strokeWidth="0.25" />
        </g>
      );
    case 'antenna':
      return (
        <g key={g.id} transform={t} opacity="0.52" fill="none" stroke="var(--accent-2)" strokeWidth="0.28">
          <line x1="0" y1="1.5" x2="0" y2="-1.8" />
          <line x1="-1.2" y1="1.5" x2="1.2" y2="1.5" />
          <circle cx="0" cy="-1.9" r="0.45" fill="var(--accent)" />
          <path d="M -1.1 -1.2 A 1.4 1.4 0 0 1 1.1 -1.2" strokeWidth="0.22" opacity="0.7" />
        </g>
      );
    case 'block':
      return (
        <g key={g.id} transform={t} opacity="0.38" fill="var(--surface-elev)" stroke="var(--muted)" strokeWidth="0.24">
          <rect x="-1.6" y="-1.0" width="1.5" height="2.0" />
          <rect x="0.2" y="-0.4" width="1.4" height="1.4" />
        </g>
      );
    case 'star':
      return (
        <g key={g.id} transform={t} opacity="0.65" fill="var(--text)">
          <circle cx="0" cy="0" r="0.42" />
          <line x1="-1.0" y1="0" x2="1.0" y2="0" stroke="var(--accent-2)" strokeWidth="0.16" />
          <line x1="0" y1="-1.0" x2="0" y2="1.0" stroke="var(--accent-2)" strokeWidth="0.16" />
        </g>
      );
    case 'planet':
      return (
        <g key={g.id} transform={t} opacity="0.52" fill="none" stroke="var(--accent-2)" strokeWidth="0.26">
          <circle cx="0" cy="0" r="1.1" fill="var(--surface-elev)" />
          <ellipse cx="0" cy="0" rx="2.1" ry="0.55" transform="rotate(-18)" stroke="var(--accent)" />
        </g>
      );
    case 'asteroid':
      return (
        <g key={g.id} transform={t} opacity="0.48" fill="var(--surface-elev)" stroke="var(--muted)" strokeWidth="0.26">
          <polygon points="-1.2,-0.5 -0.2,-1.2 1.1,-0.6 1.3,0.6 0.1,1.1 -1.1,0.7" />
        </g>
      );
    case 'station':
      return (
        <g key={g.id} transform={t} opacity="0.55" fill="none" stroke="var(--accent)" strokeWidth="0.28">
          <circle cx="0" cy="0" r="1.25" />
          <line x1="-2.1" y1="0" x2="2.1" y2="0" />
          <circle cx="0" cy="0" r="0.38" fill="var(--accent-2)" />
        </g>
      );
    case 'lamp':
      return (
        <g key={g.id} transform={t} opacity="0.5" fill="none" stroke="var(--muted)" strokeWidth="0.28">
          <line x1="0" y1="1.4" x2="0" y2="-1.2" />
          <circle cx="0" cy="-1.4" r="0.55" fill="var(--accent)" stroke="none" opacity="0.7" />
        </g>
      );
    case 'mesa':
      return (
        <g key={g.id} transform={t} opacity="0.5" fill="none" stroke="var(--accent)" strokeWidth="0.32">
          <path d="M -2.4 1.2 L -1.3 -1.0 L 1.3 -1.0 L 2.4 1.2" />
          <line x1="-1.1" y1="-0.3" x2="1.1" y2="-0.3" strokeWidth="0.2" opacity="0.65" />
        </g>
      );
    case 'scrap':
      return (
        <g key={g.id} transform={t} opacity="0.46" fill="none" stroke="var(--muted)" strokeWidth="0.28">
          <path d="M -1.5 1.0 L -0.4 -0.9 L 0.6 0.4 L 1.5 -0.5" />
          <line x1="-1.8" y1="1.1" x2="1.8" y2="1.1" />
        </g>
      );
    case 'wave':
      return (
        <g key={g.id} transform={t} opacity="0.44" fill="none" stroke="var(--accent-2)" strokeWidth="0.28">
          <path d="M -1.9 0.2 Q -0.95 -0.7, 0 0.2 T 1.9 0.2" />
          <path d="M -1.4 0.95 Q -0.7 0.2, 0 0.95 T 1.4 0.95" opacity="0.7" />
        </g>
      );
    case 'lighthouse':
      return (
        <g key={g.id} transform={t} opacity="0.58" fill="none" stroke="var(--accent)" strokeWidth="0.28">
          <path d="M -0.9 1.4 L -0.4 -1.4 L 0.4 -1.4 L 0.9 1.4 Z" fill="var(--surface-elev)" />
          <circle cx="0" cy="-1.7" r="0.45" fill="var(--accent)" />
        </g>
      );
    default:
      return (
        <g key={g.id} transform={t} opacity="0.36" fill="none" stroke="var(--muted)" strokeWidth="0.28">
          <path d="M -2.1 0.7 Q 0 -1.1, 2.1 0.7" />
        </g>
      );
  }
}

export const MapView: React.FC<Props> = ({ campaign, worldMd = '', onTravel, onReturnPlay }) => {
  const [selectedId, setSelectedId] = useState<string>('');
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [selectedPoi, setSelectedPoi] = useState<string | null>(null);
  const [camera, setCamera] = useState<CameraState>({
    cx: MAP_WORLD_W * 0.5,
    cy: MAP_WORLD_H * 0.5,
    zoom: 1,
  });
  const [expanded, setExpanded] = useState(false);
  const [showContours, setShowContours] = useState(true);
  const [showPois, setShowPois] = useState(true);
  const [isDragging, setIsDragging] = useState(false);

  const viewportRef = useRef<HTMLDivElement>(null);
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const dragStateRef = useRef<{
    active: boolean;
    moved: boolean;
    startX: number;
    startY: number;
    startCx: number;
    startCy: number;
    pinchDist: number | null;
    pinchZoom: number;
  }>({
    active: false,
    moved: false,
    startX: 0,
    startY: 0,
    startCx: MAP_WORLD_W * 0.5,
    startCy: MAP_WORLD_H * 0.5,
    pinchDist: null,
    pinchZoom: 1,
  });

  useEffect(() => {
    setCamera({ cx: MAP_WORLD_W * 0.5, cy: MAP_WORLD_H * 0.5, zoom: 1 });
    setHoveredId(null);
    setSelectedPoi(null);
    if (campaign?.locations.length) {
      setSelectedId(campaign.character.locationId || campaign.locations[0].id);
    } else {
      setSelectedId('');
    }
  }, [campaign?.slotId, campaign?.worldName]);

  useEffect(() => {
    if (!campaign || !campaign.locations.length) return;
    if (!selectedId || !campaign.locations.some((l) => l.id === selectedId)) {
      setSelectedId(campaign.character.locationId || campaign.locations[0].id);
    }
    if (hoveredId && !campaign.locations.some((l) => l.id === hoveredId)) {
      setHoveredId(null);
    }
  }, [campaign, selectedId, hoveredId]);

  const atlas = useMemo(() => {
    if (!campaign || !campaign.locations.length) return null;
    return buildTopoAtlas(
      campaign.worldName,
      campaign.locations,
      campaign.character.locationId,
      campaign.worldMd || worldMd
    );
  }, [campaign, worldMd]);

  const focusPoint = useCallback((wx: number, wy: number, targetZoom?: number) => {
    setCamera((prev) =>
      clampCamera({
        cx: wx,
        cy: wy,
        zoom: targetZoom ?? Math.max(prev.zoom, 1.55),
      })
    );
  }, []);

  const handleResetView = useCallback(() => {
    setCamera({ cx: MAP_WORLD_W * 0.5, cy: MAP_WORLD_H * 0.5, zoom: 1 });
  }, []);

  const handleCenterPlayer = useCallback(() => {
    if (!campaign || !atlas) return;
    const cur = atlas.locations[campaign.character.locationId];
    if (cur) {
      setSelectedId(campaign.character.locationId);
      setSelectedPoi(null);
      focusPoint(cur.wx, cur.wy, 1.8);
    }
  }, [campaign, atlas, focusPoint]);

  const handleStepZoom = useCallback((factor: number) => {
    setCamera((prev) => clampCamera({ ...prev, zoom: prev.zoom * factor }));
  }, []);

  // Non-passive wheel zoom centered on cursor
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const nx = (e.clientX - rect.left) / rect.width;
      const ny = (e.clientY - rect.top) / rect.height;
      const zoomFactor = e.deltaY < 0 ? 1.18 : 1 / 1.18;

      setCamera((prev) => {
        const nextZoom = clamp(prev.zoom * zoomFactor, MIN_ZOOM, MAX_ZOOM);
        if (Math.abs(nextZoom - prev.zoom) < 0.001) return prev;
        const oldW = MAP_WORLD_W / prev.zoom;
        const oldH = MAP_WORLD_H / prev.zoom;
        const worldX = prev.cx - oldW * 0.5 + nx * oldW;
        const worldY = prev.cy - oldH * 0.5 + ny * oldH;

        const newW = MAP_WORLD_W / nextZoom;
        const newH = MAP_WORLD_H / nextZoom;
        const nextCx = worldX - (nx - 0.5) * newW;
        const nextCy = worldY - (ny - 0.5) * newH;
        return clampCamera({ cx: nextCx, cy: nextCy, zoom: nextZoom });
      });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  if (!campaign || !campaign.locations.length || !atlas) {
    return (
      <div className="p-4 text-sm text-[var(--muted)]">
        No locations mapped yet. Add locations in Edit or create a new campaign.
      </div>
    );
  }

  const locById = Object.fromEntries(campaign.locations.map((l) => [l.id, l]));
  const selected = locById[selectedId] || locById[campaign.character.locationId] || campaign.locations[0];
  const selectedTopo = atlas.locations[selected.id];
  const curLoc = locById[campaign.character.locationId];
  const curTopo = curLoc ? atlas.locations[curLoc.id] : null;
  const isHere = selected.id === campaign.character.locationId;
  const isAdjacent = Boolean(curLoc && (curLoc.connections || []).includes(selected.id));
  const hopsFromPlayer = computeShortestHops(campaign.locations, campaign.character.locationId, selected.id);
  const directDistEst =
    curTopo && selectedTopo && !isHere
      ? formatTravelEstimate(
          { x: curTopo.wx, y: curTopo.wy },
          { x: selectedTopo.wx, y: selectedTopo.wy },
          atlas.genre
        )
      : null;

  const activeQuestLocs = new Set(
    campaign.jobs.filter((j) => j.status === 'ACTIVE' && j.locationId).map((j) => j.locationId)
  );
  const hasVault = campaign.inventory.some((i) => i.zoneIdx === 2);

  const npcsByLocId = new Map<string, NpcRecord[]>();
  for (const npc of campaign.npcs || []) {
    if (!isNpcAlive(npc)) continue;
    const resolvedId =
      (npc.locationId && locById[npc.locationId] ? npc.locationId : null) ||
      (npc.location ? resolveLocationRef(npc.location, campaign.locations) : null);
    if (!resolvedId) continue;
    const list = npcsByLocId.get(resolvedId) || [];
    list.push(npc);
    npcsByLocId.set(resolvedId, list);
  }

  const localNpcs = npcsByLocId.get(selected.id) || [];
  const localLooseEnds = (campaign.looseEnds || []).filter(
    (le) => le.status !== 'PAID_OFF' && le.locationId === selected.id
  );
  const selectedHot = isMapNodeHot(selected, campaign.looseEnds || [], campaign.clocks || []);
  const localJobs = campaign.jobs.filter((j) => j.status === 'ACTIVE' && j.locationId === selected.id);

  // Derived SVG viewBox from camera
  const vbW = MAP_WORLD_W / camera.zoom;
  const vbH = MAP_WORLD_H / camera.zoom;
  const vbX = camera.cx - vbW * 0.5;
  const vbY = camera.cy - vbH * 0.5;

  // Dynamic scale bar math (1 world unit ≈ 0.14 mi)
  const rawScaleMiles = (vbW * 0.18) * 0.14;
  const niceScaleMiles =
    rawScaleMiles >= 4 ? 5 : rawScaleMiles >= 2 ? 2 : rawScaleMiles >= 1 ? 1 : 0.5;
  const scaleBarPct = Math.max(10, Math.min(28, (niceScaleMiles / (vbW * 0.14)) * 100));

  // Inverse scale factor so labels stay legible without bloating when zoomed in
  const invScale = 1 / Math.pow(camera.zoom, 0.58);

  const hoveredLoc = hoveredId ? locById[hoveredId] || null : null;
  const hoveredTopo = hoveredLoc ? atlas.locations[hoveredLoc.id] || null : null;
  const hoveredScreenPos =
    hoveredTopo && !isDragging
      ? {
          leftPct: clamp(((hoveredTopo.wx - vbX) / vbW) * 100, 14, 86),
          topPct: clamp(((hoveredTopo.wy - vbY) / vbH) * 100, 18, 82),
        }
      : null;

  const transportLegend =
    atlas.genre === 'cyberpunk' || atlas.genre === 'noir'
      ? 'Ride'
      : atlas.genre === 'scifi'
        ? 'Ship'
        : atlas.genre === 'maritime'
          ? 'Vessel'
          : atlas.genre === 'wasteland'
            ? 'Rig'
            : 'Camp';
  const questLegend =
    atlas.genre === 'cyberpunk' || atlas.genre === 'scifi'
      ? 'Contract'
      : atlas.genre === 'noir'
        ? 'Lead'
        : 'Quest';
  const stashLegend = campaign.hudConfig.zones?.[2] || 'Stash';

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as Element).closest('button')) return;
    const el = viewportRef.current;
    if (!el) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 1) {
      dragStateRef.current = {
        active: true,
        moved: false,
        startX: e.clientX,
        startY: e.clientY,
        startCx: camera.cx,
        startCy: camera.cy,
        pinchDist: null,
        pinchZoom: camera.zoom,
      };
    } else if (pointersRef.current.size === 2) {
      el.setPointerCapture?.(e.pointerId);
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      dragStateRef.current.pinchDist = dist || 1;
      dragStateRef.current.pinchZoom = camera.zoom;
      dragStateRef.current.moved = true;
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointersRef.current.has(e.pointerId)) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const el = viewportRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    if (pointersRef.current.size === 2 && dragStateRef.current.pinchDist) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const ratio = dist / dragStateRef.current.pinchDist;
      const nextZoom = clamp(dragStateRef.current.pinchZoom * ratio, MIN_ZOOM, MAX_ZOOM);
      setCamera((prev) => clampCamera({ ...prev, zoom: nextZoom }));
      return;
    }

    if (!dragStateRef.current.active) return;
    const dxPx = e.clientX - dragStateRef.current.startX;
    const dyPx = e.clientY - dragStateRef.current.startY;
    if (!dragStateRef.current.moved && Math.hypot(dxPx, dyPx) > 6) {
      dragStateRef.current.moved = true;
      setIsDragging(true);
      try {
        el.setPointerCapture?.(e.pointerId);
      } catch {
        // ignore if pointer is no longer active
      }
    }
    if (dragStateRef.current.moved) {
      const worldPerPxX = (MAP_WORLD_W / camera.zoom) / rect.width;
      const worldPerPxY = (MAP_WORLD_H / camera.zoom) / rect.height;
      setCamera(
        clampCamera({
          zoom: camera.zoom,
          cx: dragStateRef.current.startCx - dxPx * worldPerPxX,
          cy: dragStateRef.current.startCy - dyPx * worldPerPxY,
        })
      );
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size === 0) {
      dragStateRef.current.active = false;
      dragStateRef.current.pinchDist = null;
      setIsDragging(false);
    } else if (pointersRef.current.size === 1) {
      const remaining = Array.from(pointersRef.current.values())[0];
      dragStateRef.current = {
        active: true,
        moved: true,
        startX: remaining.x,
        startY: remaining.y,
        startCx: camera.cx,
        startCy: camera.cy,
        pinchDist: null,
        pinchZoom: camera.zoom,
      };
    }
  };

  const handleDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    const el = viewportRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;
    const worldX = vbX + nx * vbW;
    const worldY = vbY + ny * vbH;
    const nextZoom = camera.zoom >= 2.6 ? 1 : clamp(camera.zoom * 1.55, MIN_ZOOM, MAX_ZOOM);
    setCamera(clampCamera({ cx: worldX, cy: worldY, zoom: nextZoom }));
  };

  const handleKeyDownViewport = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const panStep = 10 / camera.zoom;
    if (e.key === '+' || e.key === '=') {
      e.preventDefault();
      handleStepZoom(1.25);
    } else if (e.key === '-' || e.key === '_') {
      e.preventDefault();
      handleStepZoom(1 / 1.25);
    } else if (e.key === '0') {
      e.preventDefault();
      handleResetView();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setCamera((prev) => clampCamera({ ...prev, cx: prev.cx - panStep }));
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      setCamera((prev) => clampCamera({ ...prev, cx: prev.cx + panStep }));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setCamera((prev) => clampCamera({ ...prev, cy: prev.cy - panStep }));
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setCamera((prev) => clampCamera({ ...prev, cy: prev.cy + panStep }));
    }
  };

  const selectRegion = (locId: string, shouldFocus = false) => {
    setSelectedId(locId);
    setSelectedPoi(null);
    if (shouldFocus && atlas.locations[locId]) {
      const t = atlas.locations[locId];
      focusPoint(t.wx, t.wy, Math.max(camera.zoom, 1.65));
    }
  };

  return (
    <div className="flex flex-col flex-1 min-h-0 min-w-0 w-full">
      {/* Interactive Topographic Atlas Viewport */}
      <div
        ref={viewportRef}
        data-testid="topo-map-viewport"
        tabIndex={0}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onDoubleClick={handleDoubleClick}
        onKeyDown={handleKeyDownViewport}
        aria-label={`Interactive topographic map of ${campaign.worldName}. Drag to pan, scroll or use controls to zoom.`}
        className={`relative w-full bg-[var(--bg)] shrink-0 overflow-hidden select-none touch-none focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent)] transition-[height,max-height] duration-200 ${
          expanded
            ? 'h-[58vh] sm:h-[62vh] lg:h-[58vh]'
            : 'aspect-[16/10] max-h-[42vh]'
        } ${isDragging ? 'cursor-grabbing' : 'cursor-grab'}`}
      >
        <svg
          data-testid="topo-map-svg"
          viewBox={`${vbX.toFixed(2)} ${vbY.toFixed(2)} ${vbW.toFixed(2)} ${vbH.toFixed(2)}`}
          preserveAspectRatio="xMidYMid slice"
          className="w-full h-full block"
          role="img"
          aria-label={`Topographic world map of ${campaign.worldName}`}
        >
          <defs>
            <radialGradient id="atlasVignette" cx="50%" cy="50%" r="68%">
              <stop offset="0%" stopColor="rgba(255,255,255,0.03)" />
              <stop offset="100%" stopColor="rgba(0,0,0,0.42)" />
            </radialGradient>
            <pattern id="surveyGrid" width="15" height="15" patternUnits="userSpaceOnUse">
              <path
                d="M 15 0 L 0 0 0 15"
                fill="none"
                stroke="rgba(255,255,255,0.045)"
                strokeWidth="0.22"
              />
            </pattern>
            <pattern id="metroGrid" width="10" height="10" patternUnits="userSpaceOnUse">
              <path
                d="M 10 0 L 0 0 0 10"
                fill="none"
                stroke="rgba(34,211,238,0.08)"
                strokeWidth="0.22"
              />
              <rect x="2" y="2" width="3" height="2" fill="rgba(217,70,239,0.05)" />
            </pattern>
            <pattern id="blocksGrid" width="12" height="8" patternUnits="userSpaceOnUse">
              <path
                d="M 12 0 L 0 0 0 8"
                fill="none"
                stroke="rgba(203,213,225,0.065)"
                strokeWidth="0.24"
              />
            </pattern>
            <filter id="topoReliefBlur" x="-10%" y="-10%" width="120%" height="120%">
              <feGaussianBlur stdDeviation="2.4" />
            </filter>
            <filter id="riverGlow" x="-15%" y="-15%" width="130%" height="130%">
              <feGaussianBlur stdDeviation="0.65" />
            </filter>
          </defs>

          {/* Base Genre Grid */}
          <rect x="0" y="0" width={MAP_WORLD_W} height={MAP_WORLD_H} fill="var(--bg)" />
          <rect
            x="0"
            y="0"
            width={MAP_WORLD_W}
            height={MAP_WORLD_H}
            fill={
              atlas.genreMeta.gridKind === 'metro'
                ? 'url(#metroGrid)'
                : atlas.genreMeta.gridKind === 'blocks'
                  ? 'url(#blocksGrid)'
                  : 'url(#surveyGrid)'
            }
          />
          {atlas.genreMeta.gridKind === 'polar' && (
            <g fill="none" stroke="rgba(125,211,252,0.09)" strokeWidth={0.28 * invScale} pointerEvents="none">
              <circle cx={MAP_WORLD_W * 0.5} cy={MAP_WORLD_H * 0.5} r="14" />
              <circle cx={MAP_WORLD_W * 0.5} cy={MAP_WORLD_H * 0.5} r="28" />
              <circle cx={MAP_WORLD_W * 0.5} cy={MAP_WORLD_H * 0.5} r="44" />
              <line x1={MAP_WORLD_W * 0.5} y1="0" x2={MAP_WORLD_W * 0.5} y2={MAP_WORLD_H} />
              <line x1="0" y1={MAP_WORLD_H * 0.5} x2={MAP_WORLD_W} y2={MAP_WORLD_H * 0.5} />
            </g>
          )}

          {/* Shaded Relief / Sector Heat / Nebula Field */}
          {showContours && (
            <g filter="url(#topoReliefBlur)" opacity="0.9">
              {atlas.reliefCells.map((cell, idx) => (
                <rect
                  key={idx}
                  x={cell.x}
                  y={cell.y}
                  width={cell.w}
                  height={cell.h}
                  fill={atlas.genreMeta.reliefFills[cell.band] || 'transparent'}
                />
              ))}
            </g>
          )}

          {/* Contour / Gravity / Zone Lines */}
          {showContours && (
            <g data-testid="topo-contours" fill="none" strokeLinecap="round" strokeLinejoin="round">
              {atlas.contours.map((band) => (
                <g key={band.level}>
                  {band.paths.map((d, idx) => (
                    <path
                      key={idx}
                      d={d}
                      stroke={
                        band.isIndex
                          ? atlas.genreMeta.contourIndexStroke
                          : atlas.genreMeta.contourMinorStroke
                      }
                      strokeWidth={(band.isIndex ? 0.42 : 0.22) * invScale}
                    />
                  ))}
                  {band.isIndex && band.labelPoint && (
                    <text
                      x={band.labelPoint.x}
                      y={band.labelPoint.y}
                      textAnchor="middle"
                      fontSize={1.85 * invScale}
                      fontFamily="var(--font-mono)"
                      fill={atlas.genreMeta.contourLabelFill}
                      stroke="var(--bg)"
                      strokeWidth={0.7 * invScale}
                      paintOrder="stroke"
                    >
                      {band.elevationLabel}
                    </text>
                  )}
                </g>
              ))}
            </g>
          )}

          {/* Rivers / Mag-Rail Spines / Drift Lanes */}
          <g data-testid="topo-rivers" fill="none" strokeLinecap="round" strokeLinejoin="round">
            {atlas.rivers.map((d, idx) => (
              <g key={idx}>
                <path
                  d={d}
                  stroke={atlas.genreMeta.waterwayGlow}
                  strokeWidth={(idx === 0 ? 2.4 : 1.35) * invScale}
                  filter="url(#riverGlow)"
                />
                <path
                  d={d}
                  stroke={atlas.genreMeta.waterwayStroke}
                  strokeWidth={(idx === 0 ? 0.85 : 0.48) * invScale}
                />
                <path
                  d={d}
                  stroke={atlas.genreMeta.waterwayDash}
                  strokeWidth={(idx === 0 ? 0.24 : 0.15) * invScale}
                  strokeDasharray="1.8 2.4"
                />
              </g>
            ))}
          </g>

          {/* Procedural Genre-Native Glyphs */}
          <g data-testid="topo-glyphs" pointerEvents="none">
            {atlas.glyphs.map(renderTerrainGlyph)}
          </g>

          {/* Procedural Spot Elevations / Tiers */}
          {showContours && (
            <g pointerEvents="none" opacity="0.68">
              {atlas.peakLabels.map((pk, idx) => (
                <g key={idx} transform={`translate(${pk.x} ${pk.y})`}>
                  <polygon
                    points={`0,${-1.0 * invScale} ${-0.85 * invScale},${0.65 * invScale} ${0.85 * invScale},${0.65 * invScale}`}
                    fill="var(--muted)"
                  />
                  <text
                    x={0}
                    y={2.4 * invScale}
                    textAnchor="middle"
                    fontSize={1.75 * invScale}
                    fontFamily="var(--font-mono)"
                    fill="var(--muted)"
                    stroke="var(--bg)"
                    strokeWidth={0.65 * invScale}
                    paintOrder="stroke"
                  >
                    {pk.label}
                  </text>
                </g>
              ))}
            </g>
          )}

          {/* Curved Cartographic Travel Trails */}
          <g fill="none" strokeLinecap="round">
            {atlas.routes.map((rt) => (
              <g key={rt.key}>
                <path
                  d={rt.pathD}
                  stroke="rgba(0,0,0,0.45)"
                  strokeWidth={(rt.active ? 1.5 : 0.95) * invScale}
                />
                <path
                  d={rt.pathD}
                  stroke={rt.active ? 'var(--accent)' : 'rgba(148, 163, 184, 0.55)'}
                  strokeWidth={(rt.active ? 0.82 : 0.48) * invScale}
                  strokeDasharray={rt.active ? '2.2 1.1' : '1.4 1.4'}
                  opacity={rt.active ? 0.95 : 0.72}
                />
                {camera.zoom >= 1.35 && (
                  <text
                    x={rt.mid.x}
                    y={rt.mid.y - 1.2 * invScale}
                    textAnchor="middle"
                    fontSize={1.75 * invScale}
                    fontFamily="var(--font-mono)"
                    fill={rt.active ? 'var(--accent)' : 'var(--muted)'}
                    stroke="var(--bg)"
                    strokeWidth={0.85 * invScale}
                    paintOrder="stroke"
                  >
                    {rt.travelLabel}
                  </text>
                )}
              </g>
            ))}
          </g>

          {/* Satellite POI Landmark Pins (revealed when zoomed in so 100% overview stays crisp) */}
          {showPois && camera.zoom >= 1.3 && (
            <g data-testid="topo-pois">
              {atlas.pois.map((poi) => {
                const visible = camera.zoom >= 1.75 || poi.locId === selected.id;
                if (!visible) return null;
                const parent = atlas.locations[poi.locId];
                if (!parent) return null;
                const isSelPoi = selectedPoi === poi.name && selected.id === poi.locId;
                const shortPoi = poi.name.length > 20 ? `${poi.name.slice(0, 19)}…` : poi.name;

                return (
                  <g
                    key={poi.id}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (dragStateRef.current.moved) return;
                      setSelectedId(poi.locId);
                      setSelectedPoi(poi.name);
                    }}
                    className="cursor-pointer"
                  >
                    <line
                      x1={parent.wx}
                      y1={parent.wy}
                      x2={poi.x}
                      y2={poi.y}
                      stroke={isSelPoi ? 'var(--accent)' : 'rgba(148, 163, 184, 0.42)'}
                      strokeWidth={0.28 * invScale}
                      strokeDasharray="0.7 0.7"
                    />
                    <circle
                      cx={poi.x}
                      cy={poi.y}
                      r={1.1 * invScale}
                      fill={isSelPoi ? 'var(--accent)' : 'var(--surface-elev)'}
                      stroke={isSelPoi ? 'var(--text)' : 'var(--accent-2)'}
                      strokeWidth={0.35 * invScale}
                    />
                    <text
                      x={poi.x}
                      y={poi.y - 2.0 * invScale}
                      textAnchor="middle"
                      fontSize={1.7 * invScale}
                      fontWeight={isSelPoi ? '700' : '500'}
                      fill={isSelPoi ? 'var(--accent)' : 'var(--text)'}
                      opacity={isSelPoi ? 1 : 0.9}
                      stroke="var(--bg)"
                      strokeWidth={0.85 * invScale}
                      paintOrder="stroke"
                    >
                      {shortPoi}
                    </text>
                  </g>
                );
              })}
            </g>
          )}

          {/* Region Nodes */}
          {campaign.locations.map((loc) => {
            const topo = atlas.locations[loc.id];
            if (!topo) return null;
            const locHere = loc.id === campaign.character.locationId;
            const locSel = loc.id === selected.id;
            const isTransport = loc.id === campaign.character.transportLocationId;
            const hasQuest = activeQuestLocs.has(loc.id);
            const ringCol = THREAT_COLORS[clamp(loc.threat || 0, 0, 5)];
            const shortName = loc.name.length > 22 ? `${loc.name.slice(0, 21)}…` : loc.name;
            const nodeNpcs = (npcsByLocId.get(loc.id) || []).slice(0, 3);
            const hotInfo = isMapNodeHot(loc, campaign.looseEnds || [], campaign.clocks || []);
            const npcAngles =
              nodeNpcs.length === 1
                ? [-90]
                : nodeNpcs.length === 2
                  ? [-125, -55]
                  : [-138, -90, -42];

            const tooltipSummary = `${loc.name} · ${loc.status || loc.faction || 'Neutral'} · ${campaign.hudConfig.localThreatLabel} ${loc.threat || 0}/5${
              hotInfo.hot && hotInfo.reason ? ` · Hot: ${hotInfo.reason}` : ''
            }${loc.description || loc.subtitle ? ` — ${loc.description || loc.subtitle}` : ''}`;

            return (
              <g
                key={loc.id}
                data-testid={`map-node-${loc.id}`}
                onClick={(e) => {
                  e.stopPropagation();
                  if (dragStateRef.current.moved) return;
                  selectRegion(loc.id, false);
                }}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  selectRegion(loc.id, true);
                }}
                onMouseEnter={() => setHoveredId(loc.id)}
                onMouseLeave={() => setHoveredId((cur) => (cur === loc.id ? null : cur))}
                onFocus={() => setHoveredId(loc.id)}
                onBlur={() => setHoveredId((cur) => (cur === loc.id ? null : cur))}
                className="cursor-pointer focus:outline-none"
                role="button"
                tabIndex={0}
                aria-label={`Select location ${loc.name}`}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    selectRegion(loc.id, true);
                  }
                }}
              >
                <title>{tooltipSummary}</title>
                {hotInfo.hot && (
                  <circle
                    data-testid={`map-hot-halo-${loc.id}`}
                    className="map-hot-halo"
                    cx={topo.wx}
                    cy={topo.wy}
                    r={6.3 * invScale}
                    fill="none"
                    stroke={hotInfo.tone === 'crimson' ? '#ef4444' : '#f59e0b'}
                    strokeWidth={0.55 * invScale}
                    strokeDasharray="1.8 1.2"
                  />
                )}
                {locHere && (
                  <circle
                    cx={topo.wx}
                    cy={topo.wy}
                    r={5.4 * invScale}
                    fill="rgba(56, 189, 248, 0.14)"
                    stroke="var(--accent-2)"
                    strokeWidth={0.35 * invScale}
                    opacity="0.7"
                  />
                )}
                {locSel && (
                  <circle
                    cx={topo.wx}
                    cy={topo.wy}
                    r={4.8 * invScale}
                    fill="none"
                    stroke="var(--accent)"
                    strokeWidth={0.55 * invScale}
                    strokeDasharray="1.3 0.9"
                  />
                )}
                <circle
                  cx={topo.wx}
                  cy={topo.wy}
                  r={3.0 * invScale}
                  fill="var(--surface-elev)"
                  stroke={locHere ? 'var(--accent-2)' : ringCol}
                  strokeWidth={(locHere ? 1.15 : 0.8) * invScale}
                />
                {locHere && (
                  <circle cx={topo.wx} cy={topo.wy} r={1.25 * invScale} fill="var(--accent-2)" />
                )}
                {/* Living NPC Monogram Tokens tucked around upper arc */}
                {nodeNpcs.map((npc, idx) => {
                  const rad = (npcAngles[idx] * Math.PI) / 180;
                  const dist = 4.65 * invScale;
                  const nx = topo.wx + Math.cos(rad) * dist;
                  const ny = topo.wy + Math.sin(rad) * dist;
                  const att = clampNpcAttitude(npc.attitude, 0);
                  const strokeCol =
                    att < 0
                      ? '#ef4444'
                      : att >= 2
                        ? '#eab308'
                        : att > 0
                          ? '#22c55e'
                          : '#94a3b8';
                  const mono = getNpcMonogram(npc.name);
                  return (
                    <g key={npc.id} data-testid={`map-npc-token-${loc.id}-${idx}`}>
                      <title>{`${npc.name} (${npc.role} · ${getNpcAttitudeLabel(att)})`}</title>
                      <circle
                        cx={nx}
                        cy={ny}
                        r={1.65 * invScale}
                        fill="var(--bg)"
                        stroke={strokeCol}
                        strokeWidth={0.48 * invScale}
                      />
                      <text
                        x={nx}
                        y={ny + 0.48 * invScale}
                        textAnchor="middle"
                        fontSize={1.32 * invScale}
                        fontWeight="700"
                        fontFamily="var(--font-mono)"
                        fill={strokeCol}
                      >
                        {mono}
                      </text>
                    </g>
                  );
                })}
                {isTransport && (
                  <text
                    x={topo.wx + 3.2 * invScale}
                    y={topo.wy - 1.9 * invScale}
                    fontSize={2.8 * invScale}
                    fill="var(--success)"
                    stroke="var(--bg)"
                    strokeWidth={0.5 * invScale}
                    paintOrder="stroke"
                  >
                    ▲
                  </text>
                )}
                {hasQuest && (
                  <text
                    x={topo.wx - 4.7 * invScale}
                    y={topo.wy - 1.9 * invScale}
                    fontSize={3.0 * invScale}
                    fill="var(--accent)"
                    stroke="var(--bg)"
                    strokeWidth={0.5 * invScale}
                    paintOrder="stroke"
                  >
                    ★
                  </text>
                )}
                {hasVault && loc.id === campaign.locations[0].id && (
                  <text
                    x={topo.wx + 3.2 * invScale}
                    y={topo.wy + 3.8 * invScale}
                    fontSize={2.6 * invScale}
                    fill="#c084fc"
                    stroke="var(--bg)"
                    strokeWidth={0.5 * invScale}
                    paintOrder="stroke"
                  >
                    ◆
                  </text>
                )}
                <text
                  x={topo.wx}
                  y={topo.wy + 5.7 * invScale}
                  textAnchor="middle"
                  fontSize={2.65 * invScale}
                  fontWeight={locHere || locSel ? '700' : '600'}
                  fill={locHere || locSel ? 'var(--text)' : '#cbd5e1'}
                  stroke="var(--bg)"
                  strokeWidth={1.0 * invScale}
                  paintOrder="stroke"
                >
                  {shortName}
                </text>
                <text
                  x={topo.wx}
                  y={topo.wy + 8.0 * invScale}
                  textAnchor="middle"
                  fontSize={1.8 * invScale}
                  fontFamily="var(--font-mono)"
                  fill="var(--muted)"
                  stroke="var(--bg)"
                  strokeWidth={0.75 * invScale}
                  paintOrder="stroke"
                >
                  {topo.elevationDisplay}
                </text>
              </g>
            );
          })}

          {/* Subtle Vignette Frame */}
          <rect
            x="0"
            y="0"
            width={MAP_WORLD_W}
            height={MAP_WORLD_H}
            fill="url(#atlasVignette)"
            pointerEvents="none"
          />
        </svg>

        {/* Interactive Hover / Focus SVG Map Tooltip */}
        {hoveredLoc && hoveredTopo && hoveredScreenPos && (
          <div
            data-testid="map-hover-tooltip"
            role="tooltip"
            style={{
              left: `${hoveredScreenPos.leftPct}%`,
              top: `${hoveredScreenPos.topPct}%`,
            }}
            className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-[calc(100%+14px)] w-56 max-w-[78%] rounded-xl bg-[var(--surface-elev)]/95 backdrop-blur-md border border-[var(--accent)]/60 px-3 py-2 shadow-2xl space-y-1"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--text)] truncate">
                {hoveredLoc.name}
              </span>
              <span
                className={`font-mono-tab text-[10px] font-bold shrink-0 ${
                  hoveredLoc.threat >= 3
                    ? 'text-[var(--danger)]'
                    : hoveredLoc.threat >= 2
                      ? 'text-[var(--accent)]'
                      : 'text-[var(--success)]'
                }`}
              >
                {campaign.hudConfig.localThreatLabel} {hoveredLoc.threat || 0}/5
              </span>
            </div>
            <div className="text-[10px] text-[var(--muted)] flex items-center justify-between gap-2">
              <span className="truncate">
                {hoveredLoc.id === campaign.character.locationId
                  ? 'Current Location'
                  : hoveredLoc.status || hoveredLoc.faction || 'Explorable'}
              </span>
              <span className="font-mono-tab shrink-0">{hoveredTopo.elevationDisplay}</span>
            </div>
            {(hoveredLoc.description || hoveredLoc.subtitle) && (
              <p className="m-0 text-[11px] text-[var(--text)]/85 leading-snug line-clamp-2">
                {hoveredLoc.description || hoveredLoc.subtitle}
              </p>
            )}
          </div>
        )}

        {/* Cartographic Compass Rose Overlay (Top-Left) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-2.5 left-2.5 flex items-center gap-2 px-2 py-1 rounded-lg bg-[var(--bg)]/80 backdrop-blur-sm border border-[var(--border)]/80"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" className="shrink-0">
            <circle cx="12" cy="12" r="9.5" fill="none" stroke="var(--border)" strokeWidth="1.2" />
            <polygon points="12,2.5 14.2,11.8 12,10.2 9.8,11.8" fill="var(--accent)" />
            <polygon points="12,21.5 14.2,12.2 12,13.8 9.8,12.2" fill="var(--muted)" opacity="0.7" />
            <circle cx="12" cy="12" r="1.4" fill="var(--text)" />
          </svg>
          <div className="leading-none">
            <div
              data-testid="map-hud-title"
              className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text)]"
            >
              {atlas.genreMeta.hudTitle}
            </div>
            <div className="text-[9px] font-mono-tab text-[var(--muted)] mt-0.5">
              Drag · Pinch · Scroll
            </div>
          </div>
        </div>

        {/* Dynamic Scale Bar Overlay (Bottom-Left) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-2.5 left-2.5 px-2 py-1 rounded-lg bg-[var(--bg)]/80 backdrop-blur-sm border border-[var(--border)]/80 flex items-center gap-2"
        >
          <div className="flex flex-col items-start gap-0.5">
            <div
              className="h-1.5 border-x border-b border-[var(--text)]/80"
              style={{ width: `${Math.round(scaleBarPct * 2.2)}px` }}
            />
            <span className="font-mono-tab text-[9px] text-[var(--muted)] leading-none">
              {niceScaleMiles} {atlas.genreMeta.distanceUnit}
            </span>
          </div>
          <span
            data-testid="map-zoom-level"
            className="font-mono-tab text-[10px] font-semibold text-[var(--accent)] pl-1.5 border-l border-[var(--border)]"
          >
            {Math.round(camera.zoom * 100)}%
          </span>
        </div>

        {/* Floating Tactile Zoom & Camera Controls (Top-Right) */}
        <div className="absolute top-2.5 right-2.5 flex flex-col gap-1.5">
          <div className="flex flex-col rounded-xl bg-[var(--surface)]/92 backdrop-blur-sm border border-[var(--border)] overflow-hidden shadow-lg">
            <button
              type="button"
              onClick={() => handleStepZoom(1.3)}
              disabled={camera.zoom >= MAX_ZOOM - 0.01}
              aria-label="Zoom in map"
              title="Zoom in (+)"
              className="w-9 h-9 flex items-center justify-center text-[var(--text)] hover:bg-[var(--surface-elev)] hover:text-[var(--accent)] disabled:opacity-35 cursor-pointer border-b border-[var(--border)]"
            >
              <Plus className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => handleStepZoom(1 / 1.3)}
              disabled={camera.zoom <= MIN_ZOOM + 0.01}
              aria-label="Zoom out map"
              title="Zoom out (-)"
              className="w-9 h-9 flex items-center justify-center text-[var(--text)] hover:bg-[var(--surface-elev)] hover:text-[var(--accent)] disabled:opacity-35 cursor-pointer"
            >
              <Minus className="w-4 h-4" />
            </button>
          </div>

          <div className="flex flex-col rounded-xl bg-[var(--surface)]/92 backdrop-blur-sm border border-[var(--border)] overflow-hidden shadow-lg">
            <button
              type="button"
              onClick={handleCenterPlayer}
              aria-label="Center map on your location"
              title="Center on player"
              className="w-9 h-9 flex items-center justify-center text-[var(--accent-2)] hover:bg-[var(--surface-elev)] cursor-pointer border-b border-[var(--border)]"
            >
              <LocateFixed className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleResetView}
              aria-label="Reset map zoom and pan"
              title="Fit full world (0)"
              className="w-9 h-9 flex items-center justify-center text-[var(--muted)] hover:bg-[var(--surface-elev)] hover:text-[var(--text)] cursor-pointer border-b border-[var(--border)]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setExpanded((prev) => !prev)}
              aria-label={expanded ? 'Collapse map height' : 'Expand map height'}
              aria-pressed={expanded}
              title={expanded ? 'Collapse map' : 'Expand map'}
              className="w-9 h-9 flex items-center justify-center text-[var(--muted)] hover:bg-[var(--surface-elev)] hover:text-[var(--accent)] cursor-pointer"
            >
              {expanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Expand className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Dedicated Unboxed Legend & Layer Controls Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 text-[11px] text-[var(--muted)] bg-[var(--surface)] border-y border-[var(--border)] shrink-0">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
          <span>
            <strong className="text-[var(--accent-2)]">●</strong> You
          </span>
          <span>
            <strong className="text-[var(--success)]">▲</strong> {transportLegend}
          </span>
          <span>
            <strong className="text-[var(--accent)]">★</strong> {questLegend}
          </span>
          <span>
            <strong className="text-[#c084fc]">◆</strong> {stashLegend}
          </span>
          <span>
            <strong className="text-[var(--accent-2)]">~</strong> {atlas.genreMeta.waterwayLegend}
          </span>
          <span>
            <strong className="text-[#ef4444]">◌</strong> Hot Zone
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowContours((p) => !p)}
            aria-pressed={showContours}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-medium transition-colors cursor-pointer ${
              showContours
                ? 'bg-[var(--surface-elev)] border-[var(--accent)]/60 text-[var(--text)]'
                : 'bg-transparent border-[var(--border)] text-[var(--muted)]'
            }`}
          >
            <Layers className="w-3 h-3" aria-hidden="true" />
            <span>{atlas.genreMeta.contourLegend}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowPois((p) => !p)}
            aria-pressed={showPois}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-medium transition-colors cursor-pointer ${
              showPois
                ? 'bg-[var(--surface-elev)] border-[var(--accent-2)]/60 text-[var(--text)]'
                : 'bg-transparent border-[var(--border)] text-[var(--muted)]'
            }`}
          >
            <MapPin className="w-3 h-3" aria-hidden="true" />
            <span>POIs</span>
          </button>
        </div>
      </div>

      {/* Scrollable Location Inspector & Quick Jump List */}
      <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4">
        <div className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-4 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="font-display text-lg font-semibold text-[var(--text)] m-0">
                {selected.name}
              </h3>
              <div className="text-xs text-[var(--muted)] mt-0.5 flex flex-wrap items-center gap-x-2">
                <span>{selected.faction || 'Neutral'}</span>
                <span aria-hidden="true">·</span>
                <span>Watch: {selected.surveillance || 'Low'}</span>
              </div>
            </div>
            <div className="font-mono-tab text-xs font-semibold shrink-0">
              <span
                className={
                  selected.threat >= 3
                    ? 'text-[var(--danger)]'
                    : selected.threat >= 2
                      ? 'text-[var(--accent)]'
                      : 'text-[var(--success)]'
                }
              >
                {campaign.hudConfig.localThreatLabel} {selected.threat || 0}/5
              </span>
            </div>
          </div>

          {/* Topographic Telemetry Strip */}
          {selectedTopo && (
            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[var(--border)] text-xs">
              <div>
                <div className="text-[10px] text-[var(--muted)]">{atlas.genreMeta.terrainLabel}</div>
                <div className="font-medium text-[var(--text)] mt-0.5 inline-flex items-center gap-1">
                  <Mountain className="w-3 h-3 text-[var(--accent)] shrink-0" aria-hidden="true" />
                  <span className="truncate">{selectedTopo.biomeLabel}</span>
                </div>
              </div>
              <div>
                <div className="text-[10px] text-[var(--muted)]">{atlas.genreMeta.elevationLabel}</div>
                <div className="font-mono-tab font-semibold text-[var(--text)] mt-0.5">
                  {selectedTopo.elevationDisplay}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-[var(--muted)]">Distance</div>
                <div className="font-mono-tab font-medium text-[var(--text)] mt-0.5 truncate">
                  {isHere
                    ? 'Here'
                    : directDistEst
                      ? `${directDistEst.miles} ${atlas.genreMeta.distanceUnit}${hopsFromPlayer ? ` · ${hopsFromPlayer}h` : ''}`
                      : 'Mapped'}
                </div>
              </div>
            </div>
          )}

          {selected.subtitle && (
            <p className="m-0 text-sm text-[var(--muted)] leading-relaxed">{selected.subtitle}</p>
          )}

          {selected.pois.length > 0 && (
            <div className="pt-2 border-t border-[var(--border)]">
              <div className="text-xs font-semibold text-[var(--muted)] mb-1.5">Points of Interest</div>
              <div className="flex flex-wrap gap-1.5">
                {selected.pois.map((poi) => {
                  const active = selectedPoi === poi;
                  return (
                    <button
                      key={poi}
                      type="button"
                      onClick={() => {
                        setSelectedPoi(active ? null : poi);
                        if (selectedTopo) focusPoint(selectedTopo.wx, selectedTopo.wy, 1.9);
                      }}
                      className={`px-2.5 py-1 rounded-lg border text-xs transition-colors cursor-pointer ${
                        active
                          ? 'bg-[var(--accent)]/15 border-[var(--accent)] text-[var(--accent)] font-semibold'
                          : 'bg-[var(--bg)] border-[var(--border)] text-[var(--text)] hover:border-[var(--accent-2)]'
                      }`}
                    >
                      {poi}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {selectedHot.hot && selectedHot.reason && (
            <div className="pt-2 border-t border-[var(--border)] flex items-center gap-1.5 text-xs">
              <Flame
                className={`w-3.5 h-3.5 shrink-0 ${
                  selectedHot.tone === 'crimson' ? 'text-[#ef4444]' : 'text-[#f59e0b]'
                }`}
                aria-hidden="true"
              />
              <span className="font-semibold text-[var(--text)]">Hot District:</span>
              <span className="text-[var(--muted)] truncate">{selectedHot.reason}</span>
            </div>
          )}

          {localNpcs.length > 0 && (
            <div data-testid="map-inspector-npcs" className="pt-2 border-t border-[var(--border)] space-y-1.5">
              <div className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--muted)]">
                <Users className="w-3.5 h-3.5 text-[var(--accent-2)]" aria-hidden="true" />
                <span>NPCs Spotted Here</span>
              </div>
              <div className="space-y-1.5">
                {localNpcs.map((n) => {
                  const att = clampNpcAttitude(n.attitude, 0);
                  const attLabel = getNpcAttitudeLabel(att);
                  const badgeCol =
                    att < 0
                      ? 'border-[#ef4444] text-[#fca5a5]'
                      : att >= 2
                        ? 'border-[#eab308] text-[#fef08a]'
                        : att > 0
                          ? 'border-[#22c55e] text-[#bbf7d0]'
                          : 'border-[#94a3b8]/70 text-[var(--muted)]';
                  return (
                    <div
                      key={n.id}
                      className="rounded-lg bg-[var(--bg)]/80 border border-[var(--border)]/80 px-2.5 py-1.5 flex items-start gap-2"
                    >
                      <span
                        className={`w-6 h-6 mt-0.5 rounded-full bg-[var(--surface-elev)] border flex items-center justify-center font-mono-tab text-[10px] font-bold shrink-0 ${badgeCol}`}
                      >
                        {getNpcMonogram(n.name)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[var(--text)] truncate">
                            {n.name}{' '}
                            <span className="font-normal text-[var(--muted)]">· {n.role}</span>
                          </span>
                          <span className={`font-mono-tab text-[10px] font-semibold shrink-0 ${badgeCol.split(' ')[1]}`}>
                            {attLabel}
                          </span>
                        </div>
                        {n.wants && (
                          <div className="text-[11px] text-[var(--muted)] truncate mt-0.5">
                            Wants: {n.wants}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {localLooseEnds.length > 0 && (
            <div data-testid="map-inspector-loose-ends" className="pt-2 border-t border-[var(--border)] space-y-1.5">
              <div className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--muted)]">
                <Flame className="w-3.5 h-3.5 text-[#f59e0b]" aria-hidden="true" />
                <span>Active Loose Ends Here</span>
              </div>
              <div className="space-y-1.5">
                {localLooseEnds.map((le) => (
                  <div
                    key={le.id}
                    className={`rounded-r-lg rounded-l-sm bg-[var(--bg)]/80 border border-[var(--border)]/80 border-l-[3px] px-2.5 py-1.5 ${
                      le.status === 'HOT' ? 'border-l-[#ef4444]' : 'border-l-[#f59e0b]'
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`font-mono-tab text-[10px] font-bold uppercase ${
                          le.status === 'HOT' ? 'text-[#f87171]' : 'text-[#fbbf24]'
                        }`}
                      >
                        {le.status}
                      </span>
                      <span className="text-xs font-semibold text-[var(--text)] truncate">
                        {le.title}
                      </span>
                    </div>
                    {le.detail && (
                      <div className="text-[11px] text-[var(--muted)] leading-snug mt-0.5">
                        {le.detail}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {localJobs.length > 0 && (
            <div className="pt-2 border-t border-[var(--border)] space-y-1">
              <div className="text-xs font-semibold text-[var(--muted)]">Active Quests Here</div>
              {localJobs.map((j) => (
                <div key={j.id} className="text-sm text-[var(--text)]">
                  <strong className="text-[var(--accent)]">★</strong> {j.title}{' '}
                  <span className="text-xs text-[var(--muted)]">— {j.pay || 'Reward TBD'}</span>
                </div>
              ))}
            </div>
          )}

          <div className="pt-2 flex flex-wrap items-center gap-2">
            {isHere ? (
              <button
                type="button"
                onClick={onReturnPlay}
                className="min-h-[44px] px-4 rounded-xl bg-[var(--surface-alt)] border border-[var(--border)] text-sm font-semibold text-[var(--text)] hover:border-[var(--accent)] inline-flex items-center gap-2 cursor-pointer"
              >
                <Compass className="w-4 h-4 text-[var(--accent-2)]" aria-hidden="true" />
                <span>Current Location — Return to Play</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  data-testid="map-travel-btn"
                  disabled={campaign.status === 'DEAD' || Boolean(campaign.combat?.active)}
                  onClick={() => onTravel(selected.id)}
                  className="min-h-[44px] px-4 rounded-xl bg-[var(--accent)] text-[#0b0d11] text-sm font-semibold hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center gap-2 cursor-pointer"
                >
                  <Navigation className="w-4 h-4" aria-hidden="true" />
                  <span>
                    {isAdjacent ? `Travel to ${selected.name}` : `Head to ${selected.name}`}
                  </span>
                </button>
                {campaign.combat?.active && (
                  <span
                    data-testid="map-combat-lock-pill"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#ef4444]/14 border border-[#ef4444]/45 text-xs font-semibold text-[#fca5a5]"
                  >
                    ⚔ In Combat — Disengage First
                  </span>
                )}
              </>
            )}
          </div>
        </div>

        {/* Accessible Location Selector List */}
        <div className="space-y-1.5">
          <div className="text-xs font-semibold text-[var(--muted)] px-1">All Mapped Regions</div>
          <div className="divide-y divide-[var(--border)] rounded-2xl bg-[var(--surface)] border border-[var(--border)] overflow-hidden">
            {campaign.locations.map((loc) => {
              const active = loc.id === selected.id;
              const current = loc.id === campaign.character.locationId;
              const t = atlas.locations[loc.id];
              return (
                <button
                  key={loc.id}
                  type="button"
                  onClick={() => selectRegion(loc.id, true)}
                  className={`w-full min-h-[48px] px-4 py-2.5 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                    active ? 'bg-[var(--surface-elev)]' : 'hover:bg-[var(--surface-alt)]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[var(--text)] truncate">
                      {loc.name}
                      {current && <span className="ml-2 text-xs text-[var(--accent-2)]">Current</span>}
                    </div>
                    <div className="text-xs text-[var(--muted)] truncate">
                      {t ? `${t.biomeLabel} · ${t.elevationDisplay}` : loc.faction}
                    </div>
                  </div>
                  <span className="font-mono-tab text-xs text-[var(--muted)] shrink-0">
                    {loc.threat}/5
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
