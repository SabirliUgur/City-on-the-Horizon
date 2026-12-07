import { PIPE_COVERAGE_RADIUS } from '../core/config.js';
import { Game, distPointToSegment } from '../core/state.js';

function getLotPowerReq(lot) {
  if (!lot.zone) return 0;
  if (lot.level === 0) return 1;
  if (lot.zone === 'R') return 2 * lot.level;
  if (lot.zone === 'C') return 3 * lot.level;
  return 5 * lot.level;
}

function getLotWaterReq(lot) {
  if (!lot.zone) return 0;
  if (lot.level === 0) return 1;
  if (lot.zone === 'R') return 3 * lot.level;
  if (lot.zone === 'C') return 4 * lot.level;
  return 6 * lot.level;
}

export function updateUtilities() {
  let powerCap = 0, waterCap = 0, sewageCap = 0;
  const powerSources = [];
  const waterSources = [];
  const sewageSources = [];

  for (const b of Game.buildings) {
    b.powered = false;
    b.watered = false;
    b.sewaged = false;
    if (b.type === 'power_wind') { powerCap += 25; powerSources.push(b); }
    else if (b.type === 'power_coal') { powerCap += 80; powerSources.push(b); }
    else if (b.type === 'water_pump') { waterCap += 120; waterSources.push(b); }
    else if (b.type === 'sewage_plant') { sewageCap += 120; sewageSources.push(b); }
  }

  for (const l of Game.lots) {
    l.powered = false;
    l.watered = false;
    l.sewaged = false;
  }
  for (const e of Game.utilEdges) e.active = false;

  // Build adjacency for utilNodes
  const nodeMap = new Map(Game.utilNodes.map(n => [n.id, n]));
  const propagateNetwork = (sources, kind, maxDist) => {
    const activeNodes = new Set();
    const activeEdges = new Set();
    const queue = [];

    for (const src of sources) {
      for (const un of Game.utilNodes) {
        if (Math.hypot(src.x - un.x, src.y - un.y) <= 85 && !activeNodes.has(un.id)) {
          activeNodes.add(un.id);
          queue.push(un.id);
        }
      }
      for (const e of Game.utilEdges) {
        if (e.kind !== kind) continue;
        const a = nodeMap.get(e.aId), b = nodeMap.get(e.bId);
        if (a && b && distPointToSegment(src.x, src.y, a.x, a.y, b.x, b.y).dist <= 75) {
          activeEdges.add(e.id);
          e.active = true;
          if (!activeNodes.has(a.id)) { activeNodes.add(a.id); queue.push(a.id); }
          if (!activeNodes.has(b.id)) { activeNodes.add(b.id); queue.push(b.id); }
        }
      }
    }

    while (queue.length > 0) {
      const curId = queue.shift();
      for (const e of Game.utilEdges) {
        if (e.kind !== kind) continue;
        if (e.aId === curId || e.bId === curId) {
          activeEdges.add(e.id);
          e.active = true;
          const otherId = e.aId === curId ? e.bId : e.aId;
          if (!activeNodes.has(otherId)) {
            activeNodes.add(otherId);
            queue.push(otherId);
          }
        }
      }
    }

    return (x, y) => {
      for (const src of sources) {
        if (Math.hypot(x - src.x, y - src.y) <= maxDist) return true;
      }
      for (const eId of activeEdges) {
        const e = Game.utilEdges.find(ed => ed.id === eId);
        if (!e) continue;
        const a = nodeMap.get(e.aId), b = nodeMap.get(e.bId);
        if (a && b && distPointToSegment(x, y, a.x, a.y, b.x, b.y).dist <= maxDist) return true;
      }
      return false;
    };
  };

  // Power also jumps between adjacent zoned lots (up to 70m) so a neighborhood block shares power naturally
  const hasPowerReach = propagateNetwork(powerSources, 'cable', 130);
  const hasWaterReach = propagateNetwork(waterSources, 'pipe', PIPE_COVERAGE_RADIUS);
  const hasSewageReach = propagateNetwork(sewageSources, 'pipe', PIPE_COVERAGE_RADIUS);

  let powerUsed = 0, waterUsed = 0, sewageUsed = 0;

  // First pass: direct reach
  const poweredLots = [];
  for (const l of Game.lots) {
    if (!l.zone) continue;
    const reqP = getLotPowerReq(l);
    if (hasPowerReach(l.x, l.y) && powerUsed + reqP <= powerCap) {
      powerUsed += reqP;
      l.powered = true;
      poweredLots.push(l);
    }
  }
  // Second pass: chain power across adjacent lots
  let idx = 0;
  while (idx < poweredLots.length) {
    const cur = poweredLots[idx++];
    for (const other of Game.lots) {
      if (!other.zone || other.powered) continue;
      if (Math.hypot(cur.x - other.x, cur.y - other.y) <= 68) {
        const reqP = getLotPowerReq(other);
        if (powerUsed + reqP <= powerCap) {
          powerUsed += reqP;
          other.powered = true;
          poweredLots.push(other);
        }
      }
    }
  }

  for (const l of Game.lots) {
    if (!l.zone) continue;
    const reqW = getLotWaterReq(l);
    if (hasWaterReach(l.x, l.y) && waterUsed + reqW <= waterCap) {
      waterUsed += reqW;
      l.watered = true;
    }
    if (hasSewageReach(l.x, l.y) && sewageUsed + reqW <= sewageCap) {
      sewageUsed += reqW;
      l.sewaged = true;
    }
  }

  for (const b of Game.buildings) {
    if (b.type === 'school') {
      if (hasPowerReach(b.x, b.y) && powerUsed + 4 <= powerCap) { powerUsed += 4; b.powered = true; }
      if (hasWaterReach(b.x, b.y) && waterUsed + 5 <= waterCap) { waterUsed += 5; b.watered = true; }
      if (hasSewageReach(b.x, b.y) && sewageUsed + 5 <= sewageCap) { sewageUsed += 5; b.sewaged = true; }
    } else {
      b.powered = true;
      b.watered = true;
      b.sewaged = true;
    }
  }

  Game.powerCap = powerCap;
  Game.powerUsed = powerUsed;
  Game.waterCap = waterCap;
  Game.waterUsed = waterUsed;
  Game.sewageCap = sewageCap;
  Game.sewageUsed = sewageUsed;
}