import {
  WORLD_SIZE, WORLD_MARGIN, SNAP_NODE_DIST, SNAP_SEG_DIST,
  ROUNDABOUT_RADIUS, ROAD_SPECS, BUILDING_SPECS
} from '../core/config.js';
import {
  Game, genId, clamp, rnd, inWorldBounds, isWaterAt, getElevationAt,
  distPointToSegment, lineLineIntersection, getNodeById, getConnectedSegments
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
    rawPts.push({ x: pt.x, y: pt.y, angle: pt.angle, dist: totalLen, elev: getElevationAt(pt.x, pt.y) });
  }

  const trimStart = n0.isRoundabout ? ROUNDABOUT_RADIUS * 0.85 : 0;
  const trimEnd = n1.isRoundabout ? ROUNDABOUT_RADIUS * 0.85 : 0;

  let trimmed = rawPts;
  if (trimStart > 0 || trimEnd > 0) {
    trimmed = rawPts.filter(p => p.dist >= trimStart && p.dist <= totalLen - trimEnd);
    if (trimmed.length < 2) trimmed = rawPts;
  }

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

  if (seg.isBridge) {
    const bankStart = getElevationAt(trimmed[0].x, trimmed[0].y);
    const bankEnd = getElevationAt(trimmed[trimmed.length - 1].x, trimmed[trimmed.length - 1].y);
    const deckBase = Math.max(bankStart, bankEnd) + 2;
    for (let i = 0; i < seg.samples.length; i++) {
      const ratio = seg.samples[i].dist / seg.length;
      seg.samples[i].elev = deckBase + Math.sin(ratio * Math.PI) * 5.5;
    }
  }
}

export function getPointAlongSamples(samples, dist) {
  if (!samples || samples.length === 0) return { x: 0, y: 0, angle: 0, elev: 0 };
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
        angle: a.angle,
        elev: (a.elev || 0) + ((b.elev || 0) - (a.elev || 0)) * t
      };
    }
  }
  return last;
}

export function regenerateLotsForSegment(seg, preservedZones = []) {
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

      if (!inWorldBounds(lx, ly, WORLD_MARGIN) || isWaterAt(lx, ly)) continue;

      let tooCloseToRoad = false;
      for (const other of Game.segments) {
        if (!other.samples) continue;
        const oSpec = ROAD_SPECS[other.type] || ROAD_SPECS.road_local;
        const minClear = oSpec.width * 0.5 + lotD * 0.46;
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
  for (const seg of Game.segments) sampleSegment(seg);
  for (const seg of Game.segments) regenerateLotsForSegment(seg, preservedZones);
}

export function initWorld() {
  Game.nodes = [];
  Game.segments = [];
  Game.lots = [];
  Game.buildings = [];
  Game.trees = [];
  Game.utilNodes = [];
  Game.utilEdges = [];
  Game.busStops = [];

  for (let i = 0; i < 150; i++) {
    const tx = rnd(45, WORLD_SIZE - 45);
    const ty = rnd(45, WORLD_SIZE - 45);
    if (!isWaterAt(tx, ty) && Math.abs(tx - (WORLD_SIZE * 0.34 + Math.sin(ty * 0.008) * 110)) > 88) {
      Game.trees.push({ x: tx, y: ty, r: rnd(5, 8.5), variant: Math.random() });
    }
  }

  const hx = WORLD_SIZE * 0.68;
  const n0 = { id: genId(), x: hx, y: WORLD_SIZE - 12, isRoundabout: false, isExternal: true };
  const n1 = { id: genId(), x: hx, y: WORLD_SIZE - 150, isRoundabout: false, isExternal: false };
  const n2 = { id: genId(), x: hx, y: WORLD_SIZE - 260, isRoundabout: false, isExternal: false };
  Game.nodes.push(n0, n1, n2);

  const s0 = { id: genId(), startId: n0.id, endId: n1.id, ctrlX: hx, ctrlY: WORLD_SIZE - 80, type: 'highway', traffic: 0, samples: [], length: 0, isBridge: false };
  const s1 = { id: genId(), startId: n1.id, endId: n2.id, ctrlX: hx, ctrlY: WORLD_SIZE - 205, type: 'road_avenue', traffic: 0, samples: [], length: 0, isBridge: false };
  Game.segments.push(s0, s1);

  rebuildAllSamplesAndLots();
}

export function snapRoadPoint(wx, wy, anchorPt = null) {
  let x = clamp(wx, WORLD_MARGIN, WORLD_SIZE - WORLD_MARGIN);
  let y = clamp(wy, WORLD_MARGIN, WORLD_SIZE - WORLD_MARGIN);
  if (!Game.snapEnabled) return { x, y, snapType: null, nodeId: null, splitSeg: null };

  // 1. Pinpoint snap to existing road nodes & roundabouts
  let bestNode = null;
  let bestNodeDist = Infinity;
  for (const n of Game.nodes) {
    if (isWaterAt(n.x, n.y)) continue;
    const d = Math.hypot(x - n.x, y - n.y);
    const maxSnap = n.isRoundabout ? (ROUNDABOUT_RADIUS + 12) : SNAP_NODE_DIST;
    if (d <= maxSnap && d < bestNodeDist) {
      bestNodeDist = d;
      bestNode = n;
    }
  }
  if (bestNode) {
    return { x: bestNode.x, y: bestNode.y, snapType: 'node', nodeId: bestNode.id, splitSeg: null };
  }

  // 2. Snap to existing non-bridge road segment (or its endpoints if close)
  let bestHit = null;
  let bestSeg = null;
  let bestSegDist = SNAP_SEG_DIST;
  for (const seg of Game.segments) {
    if (!seg.samples || seg.samples.length < 2 || seg.isBridge) continue;
    for (let i = 0; i < seg.samples.length - 1; i++) {
      const a = seg.samples[i];
      const b = seg.samples[i + 1];
      const hit = distPointToSegment(x, y, a.x, a.y, b.x, b.y);
      if (hit.dist < bestSegDist && !isWaterAt(hit.x, hit.y)) {
        bestSegDist = hit.dist;
        bestHit = hit;
        bestSeg = seg;
      }
    }
  }
  if (bestSeg && bestHit) {
    // Check if hit point is very close to segment's start or end node
    const nStart = getNodeById(bestSeg.startId);
    const nEnd = getNodeById(bestSeg.endId);
    if (nStart && Math.hypot(bestHit.x - nStart.x, bestHit.y - nStart.y) < 18) {
      return { x: nStart.x, y: nStart.y, snapType: 'node', nodeId: nStart.id, splitSeg: null };
    }
    if (nEnd && Math.hypot(bestHit.x - nEnd.x, bestHit.y - nEnd.y) < 18) {
      return { x: nEnd.x, y: nEnd.y, snapType: 'node', nodeId: nEnd.id, splitSeg: null };
    }
    return { x: bestHit.x, y: bestHit.y, snapType: 'segment', nodeId: null, splitSeg: bestSeg };
  }

  // 3. 45-degree angle snap
  if (anchorPt) {
    const dx = x - anchorPt.x;
    const dy = y - anchorPt.y;
    const len = Math.hypot(dx, dy);
    if (len > 25) {
      const rawAng = Math.atan2(dy, dx);
      const step = Math.PI / 4;
      const snappedAng = Math.round(rawAng / step) * step;
      if (Math.abs(rawAng - snappedAng) < 0.08) {
        x = clamp(anchorPt.x + Math.cos(snappedAng) * len, WORLD_MARGIN, WORLD_SIZE - WORLD_MARGIN);
        y = clamp(anchorPt.y + Math.sin(snappedAng) * len, WORLD_MARGIN, WORLD_SIZE - WORLD_MARGIN);
        return { x, y, snapType: 'angle', nodeId: null, splitSeg: null };
      }
    }
  }

  return { x, y, snapType: null, nodeId: null, splitSeg: null };
}

function splitSegmentAtNode(seg, splitNode) {
  const n0 = getNodeById(seg.startId);
  const n1 = getNodeById(seg.endId);
  if (!n0 || !n1) return;
  if (n0.id === splitNode.id || n1.id === splitNode.id) return;

  let bestT = 0.5;
  let bestD = Infinity;
  for (let i = 0; i <= 28; i++) {
    const t = i / 28;
    const pt = evalQuadBezier(n0, { x: seg.ctrlX, y: seg.ctrlY }, n1, t);
    const d = Math.hypot(pt.x - splitNode.x, pt.y - splitNode.y);
    if (d < bestD) { bestD = d; bestT = t; }
  }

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

function getOrCreateNodeAt(x, y, splitSeg = null) {
  for (const n of Game.nodes) {
    if (Math.hypot(n.x - x, n.y - y) < 16) return n;
  }
  const node = { id: genId(), x, y, isRoundabout: false, isExternal: false };
  Game.nodes.push(node);
  if (splitSeg) {
    splitSegmentAtNode(splitSeg, node);
  }
  return node;
}

export function validateRoadCurve(p0, ctrl, p1, roadType) {
  const spec = ROAD_SPECS[roadType] || ROAD_SPECS.road_local;
  const chord = Math.hypot(p1.x - p0.x, p1.y - p0.y);
  if (chord < 22) {
    return { ok: false, reason: 'Yol çox qısadır', cost: 0, length: chord, isBridge: false };
  }

  if (!inWorldBounds(p0.x, p0.y, WORLD_MARGIN) || !inWorldBounds(p1.x, p1.y, WORLD_MARGIN)) {
    return { ok: false, reason: 'Xəritə sərhədindən kənara yol çəkmək olmaz', cost: 0, length: chord, isBridge: false };
  }

  if (isWaterAt(p0.x, p0.y) || isWaterAt(p1.x, p1.y)) {
    return { ok: false, reason: 'Yol çayın içində başlaya və ya bitə bilməz', cost: 0, length: chord, isBridge: false };
  }

  const steps = Math.max(10, Math.ceil(chord / 10));
  const pts = [];
  let totalLen = 0;
  let waterCount = 0;

  for (let i = 0; i <= steps; i++) {
    const pt = evalQuadBezier(p0, ctrl, p1, i / steps);
    if (i > 0) totalLen += Math.hypot(pt.x - pts[i - 1].x, pt.y - pts[i - 1].y);
    pts.push(pt);
    if (!inWorldBounds(pt.x, pt.y, WORLD_MARGIN)) {
      return { ok: false, reason: 'Yol xəritə sərhədinə toxunur', cost: 0, length: totalLen, isBridge: false };
    }
    if (isWaterAt(pt.x, pt.y)) waterCount++;
  }

  const isBridge = waterCount >= 2;
  const halfW = spec.width * 0.5;

  for (let i = 1; i < pts.length - 1; i++) {
    const pt = pts[i];
    for (const b of Game.buildings) {
      if (Math.hypot(pt.x - b.x, pt.y - b.y) < Math.max(b.w, b.d) * 0.52 + halfW) {
        return { ok: false, reason: 'Tikilinin üzərindən yol çəkmək olmaz', cost: 0, length: totalLen, isBridge };
      }
    }
    for (const l of Game.lots) {
      if (l.zone && Math.hypot(pt.x - l.x, pt.y - l.y) < 14 + halfW) {
        return { ok: false, reason: 'Zonalanmış ərazinin üzərindən yol çəkmək olmaz', cost: 0, length: totalLen, isBridge };
      }
    }
  }

  for (const seg of Game.segments) {
    if (!seg.samples || seg.samples.length < 2) continue;
    const oSpec = ROAD_SPECS[seg.type] || ROAD_SPECS.road_local;
    const minSep = (halfW + oSpec.width * 0.5) * 0.72;

    let closeSamples = 0;
    for (let i = 1; i < pts.length - 1; i++) {
      const pt = pts[i];
      if (Math.hypot(pt.x - p0.x, pt.y - p0.y) < 36 || Math.hypot(pt.x - p1.x, pt.y - p1.y) < 36) continue;

      for (let k = 0; k < seg.samples.length - 1; k++) {
        const a = seg.samples[k], b = seg.samples[k + 1];
        const hit = distPointToSegment(pt.x, pt.y, a.x, a.y, b.x, b.y);
        if (hit.dist < minSep) {
          closeSamples++;
          break;
        }
      }
    }
    if (closeSamples >= 2) {
      return { ok: false, reason: 'Mövcud yolun üstünə yol çəkmək olmaz', cost: 0, length: totalLen, isBridge };
    }

    for (let i = 0; i < pts.length - 1; i++) {
      for (let k = 0; k < seg.samples.length - 1; k++) {
        const cross = lineLineIntersection(
          pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y,
          seg.samples[k].x, seg.samples[k].y, seg.samples[k + 1].x, seg.samples[k + 1].y
        );
        if (cross && (seg.isBridge || isWaterAt(cross.x, cross.y))) {
          return { ok: false, reason: 'Körpü və ya su üzərində kəsişmə yaratmaq olmaz', cost: 0, length: totalLen, isBridge };
        }
      }
    }
  }

  const mult = isBridge ? 2.2 : 1.0;
  const cost = Math.max(25, Math.round((totalLen / 40) * spec.costPerUnit * 40 * mult));
  if (Game.money < cost) {
    return { ok: false, reason: `Büdcə çatmır ($${cost})`, cost, length: totalLen, isBridge };
  }

  return { ok: true, reason: null, cost, length: totalLen, isBridge };
}

export function buildRoadSegment(pStart, pCtrl, pEnd, roadType) {
  const snap0 = snapRoadPoint(pStart.x, pStart.y);
  const snap1 = snapRoadPoint(pEnd.x, pEnd.y, snap0);
  const ctrl = pCtrl || { x: (snap0.x + snap1.x) * 0.5, y: (snap0.y + snap1.y) * 0.5 };

  const check = validateRoadCurve(snap0, ctrl, snap1, roadType);
  if (!check.ok) {
    Game.hooks.showToast(`⚠️ ${check.reason}`);
    return false;
  }

  Game.money -= check.cost;
  Game.hooks.haptic(8);

  const steps = Math.max(8, Math.ceil(check.length / 16));
  const poly = [];
  let accDist = 0;
  for (let i = 0; i <= steps; i++) {
    const pt = evalQuadBezier(snap0, ctrl, snap1, i / steps);
    if (i > 0) accDist += Math.hypot(pt.x - poly[i - 1].x, pt.y - poly[i - 1].y);
    poly.push({ x: pt.x, y: pt.y, dist: accDist });
  }

  const crossings = [];
  const snapshotSegs = [...Game.segments];
  for (let i = 0; i < poly.length - 1; i++) {
    const a = poly[i], b = poly[i + 1];
    for (const seg of snapshotSegs) {
      if (!seg.samples || seg.samples.length < 2) continue;
      for (let k = 0; k < seg.samples.length - 1; k++) {
        const c = seg.samples[k], d = seg.samples[k + 1];
        const hit = lineLineIntersection(a.x, a.y, b.x, b.y, c.x, c.y, d.x, d.y);
        if (hit) {
          if (Math.hypot(hit.x - snap0.x, hit.y - snap0.y) < 15) continue;
          if (Math.hypot(hit.x - snap1.x, hit.y - snap1.y) < 15) continue;
          const along = a.dist + hit.t * (b.dist - a.dist);
          if (!crossings.some(cr => Math.hypot(cr.x - hit.x, cr.y - hit.y) < 15)) {
            crossings.push({ x: hit.x, y: hit.y, along, segId: seg.id });
          }
        }
      }
    }
  }

  crossings.sort((a, b) => a.along - b.along);

  const startNode = snap0.nodeId ? getNodeById(snap0.nodeId) : getOrCreateNodeAt(snap0.x, snap0.y, snap0.splitSeg);
  const endNode = snap1.nodeId ? getNodeById(snap1.nodeId) : getOrCreateNodeAt(snap1.x, snap1.y, snap1.splitSeg);

  const chainNodes = [startNode];
  for (const cr of crossings) {
    let targetSeg = Game.segments.find(s => s.id === cr.segId);
    if (!targetSeg) {
      for (const s of Game.segments) {
        if (!s.samples) continue;
        for (let k = 0; k < s.samples.length - 1; k++) {
          if (distPointToSegment(cr.x, cr.y, s.samples[k].x, s.samples[k].y, s.samples[k + 1].x, s.samples[k + 1].y).dist < 10) {
            targetSeg = s; break;
          }
        }
        if (targetSeg) break;
      }
    }
    const crossNode = getOrCreateNodeAt(cr.x, cr.y, targetSeg);
    if (crossNode.id !== chainNodes[chainNodes.length - 1].id && crossNode.id !== endNode.id) {
      chainNodes.push(crossNode);
    }
  }
  if (endNode.id !== chainNodes[chainNodes.length - 1].id) {
    chainNodes.push(endNode);
  }

  const spec = ROAD_SPECS[roadType] || ROAD_SPECS.road_local;
  for (let i = 0; i < chainNodes.length - 1; i++) {
    const nA = chainNodes[i];
    const nB = chainNodes[i + 1];
    const segCtrlX = chainNodes.length === 2 ? ctrl.x : (nA.x + nB.x) * 0.5;
    const segCtrlY = chainNodes.length === 2 ? ctrl.y : (nA.y + nB.y) * 0.5;

    const newSeg = {
      id: genId(),
      startId: nA.id,
      endId: nB.id,
      ctrlX: segCtrlX,
      ctrlY: segCtrlY,
      type: roadType,
      traffic: 0,
      samples: [],
      length: 0,
      isBridge: false
    };
    Game.segments.push(newSeg);
    sampleSegment(newSeg);
    regenerateLotsForSegment(newSeg);

    Game.trees = Game.trees.filter(tr => {
      for (const sp of newSeg.samples) {
        if (Math.hypot(tr.x - sp.x, tr.y - sp.y) < spec.width * 0.65 + tr.r) return false;
      }
      return true;
    });
  }

  if (check.isBridge) {
    Game.hooks.showToast('🌉 Çay üzərindən körpü inşa edildi!');
  } else if (crossings.length > 0) {
    Game.hooks.showToast(`✚ ${crossings.length} yeni yol kəsişməsi yaradıldı`);
  }

  Game.hooks.rebuildTransitNetwork();
  Game.hooks.updateUtilities();
  Game.hooks.updateHUD();
  return true;
}

export function tryUpgradeToRoundabout(wx, wy) {
  let target = null;
  let bestDist = 36;
  for (const n of Game.nodes) {
    if (isWaterAt(n.x, n.y)) continue;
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

    const sampleLot = Game.lots.find(l => l.zone === zoneType);
    if (sampleLot && (!sampleLot.powered || !sampleLot.watered || !sampleLot.sewaged)) {
      const missing = [];
      if (!sampleLot.powered) missing.push('⚡ Elektrik');
      if (!sampleLot.watered) missing.push('💧 Su');
      if (!sampleLot.sewaged) missing.push('🚽 Kanalizasiya');
      Game.hooks.showToast(`Əhali gəlməsi üçün çatışmır: ${missing.join(', ')}`);
    }
    return true;
  }
  return false;
}

export function placeCivicBuilding(wx, wy, buildingType) {
  const spec = BUILDING_SPECS[buildingType];
  if (!spec) return false;
  if (!inWorldBounds(wx, wy, WORLD_MARGIN)) return false;

  if (buildingType !== 'water_pump' && isWaterAt(wx, wy)) {
    Game.hooks.showToast('Su hövzəsinin üzərində bina tikmək olmaz!');
    return false;
  }

  if (Game.money < spec.cost) {
    Game.hooks.showToast(`Kifayət qədər büdcə yoxdur ($${spec.cost})`);
    return false;
  }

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

  if (buildingType === 'bus_stop' && nearestRoadDist > 42) {
    Game.hooks.showToast('🚌 Avtobus dayanacağı yolun kənarında qurulmalıdır!');
    return false;
  }

  if (nearestRoadDist > 120) angle = 0;

  for (const b of Game.buildings) {
    if (Math.hypot(wx - b.x, wy - b.y) < (Math.max(spec.w, spec.d) + Math.max(b.w, b.d)) * 0.48) {
      Game.hooks.showToast('Başqa tikiliyə çox yaxındır!');
      return false;
    }
  }

  Game.money -= spec.cost;
  Game.hooks.haptic(8);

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

  if (buildingType === 'bus_stop') {
    Game.hooks.rebuildTransitNetwork();
    Game.hooks.showToast('🚌 Avtobus dayanacağı marşrut şəbəkəsinə qoşuldu!');
  }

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

  for (let i = Game.buildings.length - 1; i >= 0; i--) {
    const b = Game.buildings[i];
    if (Math.hypot(wx - b.x, wy - b.y) < Math.max(b.w, b.d) * 0.6) {
      const wasBus = b.type === 'bus_stop';
      Game.money -= 20;
      Game.buildings.splice(i, 1);
      if (wasBus) Game.hooks.rebuildTransitNetwork();
      Game.hooks.updateUtilities();
      Game.hooks.updateHUD();
      Game.hooks.haptic(8);
      return true;
    }
  }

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
      Game.nodes = Game.nodes.filter(n => getConnectedSegments(n.id).length > 0);
      Game.hooks.rebuildTransitNetwork();
      Game.hooks.updateUtilities();
      Game.hooks.updateHUD();
      Game.hooks.haptic(8);
      return true;
    }
  }

  return false;
}