import {
  WORLD_SIZE, SNAP_NODE_DIST, SNAP_SEG_DIST, ROUNDABOUT_RADIUS,
  ROAD_SPECS, BUILDING_SPECS
} from '../core/config.js';
import {
  Game, genId, clamp, rnd, inWorldBounds, isWaterAt,
  distPointToSegment, getNodeById, getConnectedSegments
} from '../core/state.js';

export function evalQuadBezier(p0, ctrl, p1, t) {
  const mt = 1 - t;
  const x = mt * mt * p0.x + 2 * mt * t * ctrl.x + t * t * p1.x;
  const y = mt * mt * p0.y + 2 * mt * t * ctrl.y + t * t * p1.y;
  const dx = 2 * mt * (ctrl.x - p0.x) + 2 * t * (p1.x - ctrl.x);
  const dy = 2 * mt * (ctrl.y - p0.y) + 2 * t * (p1.y - ctrl.y);
  return { x, y, angle: Math.atan2(dy, dx) };
}

export function sampleSegment(seg) {
  const n0 = getNodeById(seg.startId);
  const n1 = getNodeById(seg.endId);
  if (!n0 || !n1) {
    seg.samples = [];
    seg.length = 0;
    return;
  }

  const ctrl = { x: seg.ctrlX, y: seg.ctrlY };
  const chord = Math.hypot(n1.x - n0.x, n1.y - n0.y);
  const steps = Math.max(8, Math.ceil(chord / 10));
  const rawPts = [];
  let totalLen = 0;

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const pt = evalQuadBezier(n0, ctrl, n1, t);
    if (i > 0) {
      totalLen += Math.hypot(pt.x - rawPts[i - 1].x, pt.y - rawPts[i - 1].y);
    }
    rawPts.push({ x: pt.x, y: pt.y, angle: pt.angle, dist: totalLen });
  }

  // Trim ends if connected to a roundabout
  const trimStart = n0.isRoundabout ? ROUNDABOUT_RADIUS * 0.85 : 0;
  const trimEnd = n1.isRoundabout ? ROUNDABOUT_RADIUS * 0.85 : 0;

  let trimmed = rawPts;
  if (trimStart > 0 || trimEnd > 0) {
    trimmed = rawPts.filter(p => p.dist >= trimStart && p.dist <= totalLen - trimEnd);
    if (trimmed.length < 2) trimmed = rawPts;
  }

  // Recompute clean cumulative distance
  let cleanLen = 0;
  let waterHits = 0;
  for (let i = 0; i < trimmed.length; i++) {
    if (i > 0) cleanLen += Math.hypot(trimmed[i].x - trimmed[i - 1].x, trimmed[i].y - trimmed[i - 1].y);
    trimmed[i].dist = cleanLen;
    if (isWaterAt(trimmed[i].x, trimmed[i].y)) waterHits++;
  }

  seg.samples = trimmed;
  seg.length = Math.max(1, cleanLen);
  seg.isBridge = waterHits >= 2;
}

export function getPointAlongSamples(samples, dist) {
  if (!samples || samples.length === 0) return { x: 0, y: 0, angle: 0 };
  if (dist <= 0) return samples[0];
  const last = samples[samples.length - 1];
  if (dist >= last.dist) return last;

  for (let i = 0; i < samples.length - 1; i++) {
    const a = samples[i];
    const b = samples[i + 1];
    if (dist >= a.dist && dist <= b.dist) {
      const span = Math.max(0.0001, b.dist - a.dist);
      const t = (dist - a.dist) / span;
      return {
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t,
        angle: a.angle
      };
    }
  }
  return last;
}

export function regenerateLotsForSegment(seg, preservedZones = []) {
  // Remove old lots belonging to this segment
  Game.lots = Game.lots.filter(l => l.segId !== seg.id);

  if (seg.type === 'highway' || seg.isBridge || seg.length < 36) return;
  const spec = ROAD_SPECS[seg.type] || ROAD_SPECS.road_local;
  const lotW = 28;
  const lotD = 28;
  const offset = spec.width * 0.5 + lotD * 0.5 + 3;
  const margin = 24;

  let idx = 0;
  for (let d = margin; d <= seg.length - margin; d += lotW + 3) {
    const pt = getPointAlongSamples(seg.samples, d);
    const nx = -Math.sin(pt.angle);
    const ny = Math.cos(pt.angle);

    for (const side of [-1, 1]) {
      const lx = pt.x + nx * offset * side;
      const ly = pt.y + ny * offset * side;

      if (!inWorldBounds(lx, ly, 25) || isWaterAt(lx, ly)) continue;

      // Avoid overlapping any road segment
      let tooCloseToRoad = false;
      for (const other of Game.segments) {
        if (!other.samples) continue;
        const oSpec = ROAD_SPECS[other.type] || ROAD_SPECS.road_local;
        const minClear = oSpec.width * 0.5 + lotD * 0.45;
        for (let k = 0; k < other.samples.length; k += 2) {
          const sp = other.samples[k];
          if (Math.hypot(lx - sp.x, ly - sp.y) < minClear) {
            tooCloseToRoad = true;
            break;
          }
        }
        if (tooCloseToRoad) break;
      }
      if (tooCloseToRoad) continue;

      // Avoid overlapping existing lots or civic buildings
      let overlaps = false;
      for (const el of Game.lots) {
        if (Math.hypot(lx - el.x, ly - el.y) < 25) { overlaps = true; break; }
      }
      if (!overlaps) {
        for (const b of Game.buildings) {
          if (Math.hypot(lx - b.x, ly - b.y) < Math.max(b.w, b.d) * 0.6 + 14) { overlaps = true; break; }
        }
      }
      if (overlaps) continue;

      const saved = preservedZones.find(p => p.segId === seg.id && p.side === side && p.idx === idx);
      Game.lots.push({
        id: genId(),
        segId: seg.id,
        side,
        idx,
        x: lx,
        y: ly,
        angle: pt.angle,
        w: lotW,
        d: lotD,
        zone: saved ? saved.zone : null,
        level: saved ? saved.level : 0,
        powered: false,
        watered: false,
        sewaged: false,
        variant: ((seg.id * 17 + idx * 31 + (side > 0 ? 7 : 3)) % 100) / 100
      });
    }
    idx++;
  }
}

export function rebuildAllSamplesAndLots(preservedZones = []) {
  Game.lots = [];
  for (const seg of Game.segments) {
    sampleSegment(seg);
  }
  for (const seg of Game.segments) {
    regenerateLotsForSegment(seg, preservedZones);
  }
}

export function initWorld() {
  Game.nodes = [];
  Game.segments = [];
  Game.lots = [];
  Game.buildings = [];
  Game.trees = [];
  Game.utilNodes = [];
  Game.utilEdges = [];

  // Scatter natural forest clusters across non-river land
  for (let i = 0; i < 140; i++) {
    const tx = rnd(40, WORLD_SIZE - 40);
    const ty = rnd(40, WORLD_SIZE - 40);
    if (!isWaterAt(tx, ty) && Math.abs(tx - (WORLD_SIZE * 0.34 + Math.sin(ty * 0.008) * 110)) > 88) {
      Game.trees.push({ x: tx, y: ty, r: rnd(5, 8.5), variant: Math.random() });
    }
  }

  // Starter External Highway Entry from south
  const hx = WORLD_SIZE * 0.68;
  const n0 = { id: genId(), x: hx, y: WORLD_SIZE - 10, isRoundabout: false };
  const n1 = { id: genId(), x: hx, y: WORLD_SIZE - 150, isRoundabout: false };
  const n2 = { id: genId(), x: hx, y: WORLD_SIZE - 260, isRoundabout: false };
  Game.nodes.push(n0, n1, n2);

  const s0 = { id: genId(), startId: n0.id, endId: n1.id, ctrlX: hx, ctrlY: WORLD_SIZE - 80, type: 'highway', traffic: 0, samples: [], length: 0, isBridge: false };
  const s1 = { id: genId(), startId: n1.id, endId: n2.id, ctrlX: hx, ctrlY: WORLD_SIZE - 205, type: 'road_avenue', traffic: 0, samples: [], length: 0, isBridge: false };
  Game.segments.push(s0, s1);

  rebuildAllSamplesAndLots();
}

export function snapRoadPoint(wx, wy, anchorPt = null) {
  let x = clamp(wx, 20, WORLD_SIZE - 20);
  let y = clamp(wy, 20, WORLD_SIZE - 20);
  if (!Game.snapEnabled) return { x, y, snapType: null, nodeId: null, splitSeg: null };

  // 1. Snap to existing road node
  let bestNode = null;
  let bestNodeDist = SNAP_NODE_DIST;
  for (const n of Game.nodes) {
    const d = Math.hypot(x - n.x, y - n.y);
    if (d < bestNodeDist) {
      bestNodeDist = d;
      bestNode = n;
    }
  }
  if (bestNode) {
    return { x: bestNode.x, y: bestNode.y, snapType: 'node', nodeId: bestNode.id, splitSeg: null };
  }

  // 2. Snap to existing road segment (creates T/X intersection)
  let bestHit = null;
  let bestSeg = null;
  let bestSegDist = SNAP_SEG_DIST;
  for (const seg of Game.segments) {
    if (!seg.samples || seg.samples.length < 2) continue;
    for (let i = 0; i < seg.samples.length - 1; i++) {
      const a = seg.samples[i];
      const b = seg.samples[i + 1];
      const hit = distPointToSegment(x, y, a.x, a.y, b.x, b.y);
      if (hit.dist < bestSegDist) {
        bestSegDist = hit.dist;
        bestHit = hit;
        bestSeg = seg;
      }
    }
  }
  if (bestSeg && bestHit) {
    return { x: bestHit.x, y: bestHit.y, snapType: 'segment', nodeId: null, splitSeg: bestSeg };
  }

  // 3. Angle snap (45-degree increments relative to anchorPt)
  if (anchorPt) {
    const dx = x - anchorPt.x;
    const dy = y - anchorPt.y;
    const len = Math.hypot(dx, dy);
    if (len > 25) {
      const rawAng = Math.atan2(dy, dx);
      const step = Math.PI / 4;
      const snappedAng = Math.round(rawAng / step) * step;
      if (Math.abs(rawAng - snappedAng) < 0.08) {
        x = clamp(anchorPt.x + Math.cos(snappedAng) * len, 20, WORLD_SIZE - 20);
        y = clamp(anchorPt.y + Math.sin(snappedAng) * len, 20, WORLD_SIZE - 20);
        return { x, y, snapType: 'angle', nodeId: null, splitSeg: null };
      }
    }
  }

  return { x, y, snapType: null, nodeId: null, splitSeg: null };
}

function resolveOrCreateNode(snapInfo) {
  if (snapInfo.nodeId) {
    return getNodeById(snapInfo.nodeId);
  }
  const newNode = { id: genId(), x: snapInfo.x, y: snapInfo.y, isRoundabout: false };
  Game.nodes.push(newNode);

  if (snapInfo.splitSeg) {
    splitSegmentAtNode(snapInfo.splitSeg, newNode);
  }
  return newNode;
}

function splitSegmentAtNode(seg, splitNode) {
  const n0 = getNodeById(seg.startId);
  const n1 = getNodeById(seg.endId);
  if (!n0 || !n1) return;

  // Estimate t parameter along segment
  let bestT = 0.5;
  let bestD = Infinity;
  for (let i = 0; i <= 20; i++) {
    const t = i / 20;
    const pt = evalQuadBezier(n0, { x: seg.ctrlX, y: seg.ctrlY }, n1, t);
    const d = Math.hypot(pt.x - splitNode.x, pt.y - splitNode.y);
    if (d < bestD) { bestD = d; bestT = t; }
  }

  // De Casteljau subdivision of Quadratic Bezier at bestT
  const c0x = n0.x + (seg.ctrlX - n0.x) * bestT;
  const c0y = n0.y + (seg.ctrlY - n0.y) * bestT;
  const c1x = seg.ctrlX + (n1.x - seg.ctrlX) * bestT;
  const c1y = seg.ctrlY + (n1.y - seg.ctrlY) * bestT;

  const segA = {
    id: genId(), startId: n0.id, endId: splitNode.id,
    ctrlX: c0x, ctrlY: c0y, type: seg.type, traffic: seg.traffic,
    samples: [], length: 0, isBridge: false
  };
  const segB = {
    id: genId(), startId: splitNode.id, endId: n1.id,
    ctrlX: c1x, ctrlY: c1y, type: seg.type, traffic: seg.traffic,
    samples: [], length: 0, isBridge: false
  };

  Game.lots = Game.lots.filter(l => l.segId !== seg.id);
  Game.segments = Game.segments.filter(s => s.id !== seg.id);
  Game.segments.push(segA, segB);

  sampleSegment(segA);
  sampleSegment(segB);
  regenerateLotsForSegment(segA);
  regenerateLotsForSegment(segB);
}

export function buildRoadSegment(pStart, pCtrl, pEnd, roadType) {
  const lengthEst = Math.hypot(pEnd.x - pStart.x, pEnd.y - pStart.y);
  if (lengthEst < 22) return false;

  const spec = ROAD_SPECS[roadType] || ROAD_SPECS.road_local;
  const cost = Math.max(25, Math.round((lengthEst / 40) * spec.costPerUnit * 40));

  if (Game.money < cost) {
    Game.hooks.showToast(`Kifayət qədər büdcə yoxdur ($${cost} lazımdır)`);
    return false;
  }

  const snap0 = snapRoadPoint(pStart.x, pStart.y);
  const snap1 = snapRoadPoint(pEnd.x, pEnd.y, snap0);

  const node0 = resolveOrCreateNode(snap0);
  const node1 = resolveOrCreateNode(snap1);
  if (!node0 || !node1 || node0.id === node1.id) return false;

  Game.money -= cost;
  Game.hooks.haptic(8);

  const seg = {
    id: genId(),
    startId: node0.id,
    endId: node1.id,
    ctrlX: pCtrl ? pCtrl.x : (node0.x + node1.x) * 0.5,
    ctrlY: pCtrl ? pCtrl.y : (node0.y + node1.y) * 0.5,
    type: roadType,
    traffic: 0,
    samples: [],
    length: 0,
    isBridge: false
  };

  Game.segments.push(seg);
  sampleSegment(seg);
  regenerateLotsForSegment(seg);

  // Clear overlapping trees
  Game.trees = Game.trees.filter(tr => {
    for (const sp of seg.samples) {
      if (Math.hypot(tr.x - sp.x, tr.y - sp.y) < spec.width * 0.65 + tr.r) return false;
    }
    return true;
  });

  // Refresh neighbor segments if roundabout was touched
  if (node0.isRoundabout || node1.isRoundabout) {
    for (const s of Game.segments) sampleSegment(s);
  }

  Game.hooks.updateUtilities();
  Game.hooks.updateHUD();
  return true;
}

export function tryUpgradeToRoundabout(wx, wy) {
  let target = null;
  let bestDist = 32;
  for (const n of Game.nodes) {
    const d = Math.hypot(wx - n.x, wy - n.y);
    if (d < bestDist && getConnectedSegments(n.id).length >= 2) {
      bestDist = d;
      target = n;
    }
  }
  if (!target) {
    Game.hooks.showToast('⭕ Dairə yaratmaq üçün iki yolun kəsişməsinə klikləyin!');
    return false;
  }
  if (target.isRoundabout) {
    Game.hooks.showToast('Bu kəsişmə artıq dairədir');
    return false;
  }
  if (Game.money < 400) {
    Game.hooks.showToast('Dairə üçün $400 lazımdır!');
    return false;
  }

  Game.money -= 400;
  target.isRoundabout = true;
  Game.hooks.haptic(10);

  for (const seg of getConnectedSegments(target.id)) {
    sampleSegment(seg);
    regenerateLotsForSegment(seg);
  }
  Game.hooks.updateHUD();
  Game.hooks.showToast('⭕ Təkistiqamətli dairəvi kəsişmə yaradıldı!');
  return true;
}

export function paintZoneBrush(wx, wy, zoneType) {
  let zonedCount = 0;
  const brushR = 32;
  for (const lot of Game.lots) {
    if (Math.hypot(wx - lot.x, wy - lot.y) <= brushR && lot.zone !== zoneType) {
      if (Game.money < 15) {
        Game.hooks.showToast('Kifayət qədər büdcə yoxdur!');
        break;
      }
      Game.money -= 15;
      lot.zone = zoneType;
      lot.level = 0;
      zonedCount++;
    }
  }
  if (zonedCount > 0) {
    Game.hooks.haptic(6);
    Game.hooks.updateUtilities();
    Game.hooks.updateHUD();
    return true;
  }
  return false;
}

export function placeCivicBuilding(wx, wy, buildingType) {
  const spec = BUILDING_SPECS[buildingType];
  if (!spec) return false;
  if (!inWorldBounds(wx, wy, 30)) return false;

  if (buildingType !== 'water_pump' && isWaterAt(wx, wy)) {
    Game.hooks.showToast('Su hövzəsinin üzərində bina tikmək olmaz!');
    return false;
  }

  if (Game.money < spec.cost) {
    Game.hooks.showToast(`Kifayət qədər büdcə yoxdur ($${spec.cost})`);
    return false;
  }

  // Align building angle with nearest road segment tangent if nearby
  let angle = 0;
  let nearestRoadDist = Infinity;
  for (const seg of Game.segments) {
    if (!seg.samples) continue;
    const rSpec = ROAD_SPECS[seg.type] || ROAD_SPECS.road_local;
    for (const sp of seg.samples) {
      const d = Math.hypot(wx - sp.x, wy - sp.y);
      if (d < rSpec.width * 0.5 + Math.min(spec.w, spec.d) * 0.42 && buildingType !== 'bus_stop') {
        Game.hooks.showToast('Yolun üzərində tikmək olmaz!');
        return false;
      }
      if (d < nearestRoadDist) {
        nearestRoadDist = d;
        angle = sp.angle;
      }
    }
  }

  if (nearestRoadDist > 120) angle = 0;

  // Prevent overlap with other buildings
  for (const b of Game.buildings) {
    if (Math.hypot(wx - b.x, wy - b.y) < (Math.max(spec.w, spec.d) + Math.max(b.w, b.d)) * 0.48) {
      Game.hooks.showToast('Başqa tikiliyə çox yaxındır!');
      return false;
    }
  }

  Game.money -= spec.cost;
  Game.hooks.haptic(8);

  // Remove lots under this building footprint
  Game.lots = Game.lots.filter(l => Math.hypot(wx - l.x, wy - l.y) > Math.max(spec.w, spec.d) * 0.55);
  Game.trees = Game.trees.filter(tr => Math.hypot(wx - tr.x, wy - tr.y) > Math.max(spec.w, spec.d) * 0.6);

  Game.buildings.push({
    id: genId(),
    type: buildingType,
    x: wx,
    y: wy,
    angle,
    w: spec.w,
    d: spec.d,
    h: spec.h,
    powered: false,
    watered: false,
    sewaged: false
  });

  Game.hooks.updateUtilities();
  Game.hooks.updateHUD();
  return true;
}

export function buildUtilityLine(p0, p1, kind) {
  const len = Math.hypot(p1.x - p0.x, p1.y - p0.y);
  if (len < 16) return false;
  const cost = Math.max(15, Math.round((len / 40) * (kind === 'pipe' ? 25 : 20)));
  if (Game.money < cost) {
    Game.hooks.showToast('Kifayət qədər büdcə yoxdur!');
    return false;
  }

  const snapUtil = (pt) => {
    for (const un of Game.utilNodes) {
      if (Math.hypot(pt.x - un.x, pt.y - un.y) < 22) return un;
    }
    const nn = { id: genId(), x: pt.x, y: pt.y };
    Game.utilNodes.push(nn);
    return nn;
  };

  const a = snapUtil(p0);
  const b = snapUtil(p1);
  if (a.id === b.id) return false;

  Game.money -= cost;
  Game.hooks.haptic(7);
  Game.utilEdges.push({ id: genId(), aId: a.id, bId: b.id, kind, active: false });
  Game.hooks.updateUtilities();
  Game.hooks.updateHUD();
  return true;
}

export function bulldozeAt(wx, wy) {
  if (Game.money < 20) {
    Game.hooks.showToast('Söküntü üçün $20 lazımdır!');
    return false;
  }

  // In Underground Mode, prioritize pipes & cables
  if (Game.undergroundMode) {
    for (let i = Game.utilEdges.length - 1; i >= 0; i--) {
      const e = Game.utilEdges[i];
      const a = Game.utilNodes.find(n => n.id === e.aId);
      const b = Game.utilNodes.find(n => n.id === e.bId);
      if (a && b && distPointToSegment(wx, wy, a.x, a.y, b.x, b.y).dist < 18) {
        Game.money -= 20;
        Game.utilEdges.splice(i, 1);
        Game.hooks.updateUtilities();
        Game.hooks.updateHUD();
        Game.hooks.haptic(8);
        return true;
      }
    }
  }

  // 1. Civic / Utility Buildings
  for (let i = Game.buildings.length - 1; i >= 0; i--) {
    const b = Game.buildings[i];
    if (Math.hypot(wx - b.x, wy - b.y) < Math.max(b.w, b.d) * 0.6) {
      Game.money -= 20;
      Game.buildings.splice(i, 1);
      Game.hooks.updateUtilities();
      Game.hooks.updateHUD();
      Game.hooks.haptic(8);
      return true;
    }
  }

  // 2. Zoned Lots (clear zone back to empty lot)
  for (const l of Game.lots) {
    if (l.zone && Math.hypot(wx - l.x, wy - l.y) < 18) {
      Game.money -= 20;
      l.zone = null;
      l.level = 0;
      Game.hooks.updateUtilities();
      Game.hooks.updateHUD();
      Game.hooks.haptic(8);
      return true;
    }
  }

  // 3. Roundabout downgrade or Road Segment removal
  for (const n of Game.nodes) {
    if (n.isRoundabout && Math.hypot(wx - n.x, wy - n.y) < ROUNDABOUT_RADIUS) {
      Game.money -= 20;
      n.isRoundabout = false;
      for (const s of getConnectedSegments(n.id)) {
        sampleSegment(s);
        regenerateLotsForSegment(s);
      }
      Game.hooks.updateHUD();
      Game.hooks.haptic(8);
      return true;
    }
  }

  for (let i = Game.segments.length - 1; i >= 0; i--) {
    const seg = Game.segments[i];
    if (seg.type === 'highway' || !seg.samples) continue;
    let hit = false;
    for (let k = 0; k < seg.samples.length - 1; k++) {
      const a = seg.samples[k], b = seg.samples[k + 1];
      if (distPointToSegment(wx, wy, a.x, a.y, b.x, b.y).dist < 18) {
        hit = true;
        break;
      }
    }
    if (hit) {
      Game.money -= 20;
      Game.segments.splice(i, 1);
      Game.lots = Game.lots.filter(l => l.segId !== seg.id);
      // Clean orphan nodes
      Game.nodes = Game.nodes.filter(n => getConnectedSegments(n.id).length > 0);
      Game.hooks.updateUtilities();
      Game.hooks.updateHUD();
      Game.hooks.haptic(8);
      return true;
    }
  }

  return false;
}