import { WORLD_SIZE, MILESTONES, ROAD_SPECS, ROUNDABOUT_RADIUS } from '../core/config.js';
import {
  Game, clamp, rndi, getNodeById, getConnectedSegments,
  findNearestRoadNode, getPollutionAt, saveGame
} from '../core/state.js';
import { getPointAlongSamples } from '../world/roads.js';
import { updateUtilities } from './utilities.js';
import { findPathAStar } from './pathfinding.js';

export function simulate() {
  if (Game.speed === 0) return;
  Game.tick++;

  // Advance 24-hour clock (~0.25h per tick -> 1 full day = 96 ticks)
  Game.timeOfDay += 0.25;
  if (Game.timeOfDay >= 24) {
    Game.timeOfDay -= 24;
    Game.dayCount++;
  }

  updateUtilities();
  updateZones();
  updateDemographics();
  checkMilestones();
  updateEconomy();
  updateTrafficDecayAndSpawns();

  if (Game.tick % 30 === 0) saveGame(true);
}

function checkMilestones() {
  for (let i = MILESTONES.length - 1; i > Game.milestoneIdx; i--) {
    if (Game.population >= MILESTONES[i].pop) {
      Game.milestoneIdx = i;
      const ms = MILESTONES[i];
      Game.money += ms.reward;
      Game.hooks.playSfx('milestone');
      Game.hooks.renderToolGrid();
      Game.hooks.showToast(`🏆 Yeni Mərhələ: ${ms.name}! (+$${ms.reward.toLocaleString()})`);
      break;
    }
  }
}

export function updateZones() {
  for (const l of Game.lots) {
    if (!l.zone) continue;
    const hasAllUtils = l.powered && l.watered && l.sewaged;
    const demandVal = l.zone === 'R' ? Game.demand.R : (l.zone === 'C' ? Game.demand.C : Game.demand.I);

    if (hasAllUtils) {
      l.shortageTicks = 0;
      const buildRate = l.level === 0 ? 0.28 : 0.085;
      if (l.level < 3 && demandVal > 30 && Math.random() < buildRate * (demandVal / 100)) {
        l.level++;
      }
    } else {
      l.shortageTicks = (l.shortageTicks || 0) + 1;
      if (l.shortageTicks >= 14 && l.level > 0 && Math.random() < 0.08) {
        l.level--;
        l.shortageTicks = 6;
      }
    }
  }
}

export function updateDemographics() {
  let pop = 0, jobsC = 0, jobsI = 0, schools = 0, civicBonus = 0;
  const popPerLevel = [0, 10, 28, 65];
  const jobsCPerLevel = [0, 5, 14, 32];
  const jobsIPerLevel = [0, 8, 22, 50];

  for (const l of Game.lots) {
    if (!l.zone || l.level === 0) continue;
    if (l.zone === 'R') pop += popPerLevel[l.level] || 0;
    else if (l.zone === 'C') jobsC += jobsCPerLevel[l.level] || 0;
    else if (l.zone === 'I') jobsI += jobsIPerLevel[l.level] || 0;
  }

  for (const b of Game.buildings) {
    if (b.type === 'school') schools++;
    else if (b.type === 'hospital' || b.type === 'fire_station' || b.type === 'police_station') civicBonus += 6;
    else if (b.type === 'park') civicBonus += 2;
  }

  Game.population = pop;
  const totalJobs = jobsC + jobsI;
  Game.jobs = totalJobs;
  Game.unemployment = pop > 0 ? clamp(100 - (totalJobs / Math.max(1, pop * 0.7)) * 100, 0, 100) : 0;
  Game.education = clamp(schools * 18, 0, 100);

  const jobsPerPop = pop > 0 ? totalJobs / pop : 1;
  Game.demand.R = clamp(55 + (jobsPerPop - 0.7) * 80, 10, 100);
  Game.demand.C = clamp(35 + pop * 0.06 - jobsC * 0.3, 10, 100);
  const workersAvail = Math.max(0, pop * 0.7 - jobsC);
  Game.demand.I = clamp(35 + workersAvail * 0.12 - jobsI * 0.2, 10, 100);

  let happy = 55;
  happy -= Game.unemployment * 0.25;
  happy -= Game.taxRate > 12 ? (Game.taxRate - 12) * 3 : 0;
  happy += Game.education * 0.1 + Math.min(22, civicBonus);

  let totalPoll = 0, pollCount = 0;
  for (const l of Game.lots) {
    if (l.zone === 'R' && l.level > 0) {
      totalPoll += getPollutionAt(l.x, l.y);
      pollCount++;
    }
  }
  if (pollCount > 0) happy -= (totalPoll / pollCount) * 0.3;
  Game.happiness = clamp(happy, 0, 100);
}

export function updateEconomy() {
  let taxIncome = 0, maintenance = 0;

  for (const l of Game.lots) {
    if (!l.zone || l.level === 0) continue;
    if (l.zone === 'R') taxIncome += l.level * 10 * (Game.taxRate / 10);
    else if (l.zone === 'C') taxIncome += l.level * 18 * (Game.taxRate / 10);
    else if (l.zone === 'I') taxIncome += l.level * 15 * (Game.taxRate / 10);
  }

  for (const b of Game.buildings) {
    if (b.type === 'power_wind') maintenance += 18;
    else if (b.type === 'power_coal') maintenance += 42;
    else if (b.type === 'solar_plant') maintenance += 35;
    else if (b.type === 'water_pump') maintenance += 15;
    else if (b.type === 'sewage_plant') maintenance += 18;
    else if (b.type === 'bus_stop') maintenance += 8;
    else if (b.type === 'school') maintenance += 30;
    else if (b.type === 'hospital') maintenance += 45;
    else if (b.type === 'fire_station' || b.type === 'police_station') maintenance += 35;
    else if (b.type === 'park') maintenance += 5;
  }

  for (const s of Game.segments) {
    if (s.type !== 'highway') maintenance += Math.max(1, (s.length / 40) * (s.isBridge ? 2.2 : 1.1));
  }
  maintenance += Game.utilEdges.length * 0.4;

  Game.income = Math.floor(taxIncome);
  Game.expense = Math.floor(maintenance);
  Game.money += Game.income - Game.expense;
}

function spawnCommuterVehicle(validSegs) {
  const resLots = Game.lots.filter(l => l.zone === 'R' && l.level > 0);
  const workLots = Game.lots.filter(l => (l.zone === 'C' || l.zone === 'I') && l.level > 0);
  const extNode = Game.nodes.find(n => n.isExternal || n.y > WORLD_SIZE - 25);

  let nStart = null;
  let nGoal = null;

  if (resLots.length > 0 && workLots.length > 0) {
    const toWork = Math.random() < 0.5;
    const rLot = resLots[rndi(0, resLots.length - 1)];
    const wLot = workLots[rndi(0, workLots.length - 1)];
    nStart = findNearestRoadNode(toWork ? rLot.x : wLot.x, toWork ? rLot.y : wLot.y, 130);
    nGoal = findNearestRoadNode(toWork ? wLot.x : rLot.x, toWork ? wLot.y : rLot.y, 130);
  } else if (resLots.length > 0 && extNode) {
    const rLot = resLots[rndi(0, resLots.length - 1)];
    nStart = extNode;
    nGoal = findNearestRoadNode(rLot.x, rLot.y, 130);
  }

  if (nStart && nGoal && nStart.id !== nGoal.id) {
    const path = findPathAStar(nStart.id, nGoal.id);
    if (path && path.length > 0) {
      const firstStep = path[0];
      const seg = Game.segments.find(s => s.id === firstStep.segId);
      if (seg && seg.samples && seg.samples.length >= 2) {
        const dir = seg.startId === firstStep.fromNodeId ? 1 : -1;
        const pt = dir === 1 ? seg.samples[0] : seg.samples[seg.samples.length - 1];
        return {
          kind: 'car', lane: rndi(0, 1), segId: seg.id,
          dist: dir === 1 ? 0 : seg.length, dir, path, pathIdx: 0,
          x: pt.x, y: pt.y, elev: pt.elev || 0,
          angle: dir === 1 ? pt.angle : pt.angle + Math.PI,
          orbitNodeId: null, orbitAngle: 0, orbitTimer: 0,
          color: ['#ef4444', '#38bdf8', '#facc15', '#c084fc', '#4ade80', '#f97316'][rndi(0, 5)],
          speed: 50 + Math.random() * 24
        };
      }
    }
  }

  const entrySeg = validSegs.find(s => s.type === 'highway') || validSegs[rndi(0, validSegs.length - 1)];
  const pt = entrySeg.samples[0];
  return {
    kind: 'car', lane: rndi(0, 1), segId: entrySeg.id,
    dist: 0, dir: 1, path: null, pathIdx: 0,
    x: pt.x, y: pt.y, elev: pt.elev || 0, angle: pt.angle,
    orbitNodeId: null, orbitAngle: 0, orbitTimer: 0,
    color: ['#ef4444', '#38bdf8', '#facc15', '#c084fc', '#4ade80'][rndi(0, 4)],
    speed: 48 + Math.random() * 22
  };
}

function spawnTransitBus() {
  if (Game.busStops.length < 2) return null;
  const sA = Game.busStops[rndi(0, Game.busStops.length - 1)];
  const sB = Game.busStops[rndi(0, Game.busStops.length - 1)];
  if (sA.nodeId === sB.nodeId) return null;

  const path = findPathAStar(sA.nodeId, sB.nodeId);
  if (!path || path.length === 0) return null;

  const firstStep = path[0];
  const seg = Game.segments.find(s => s.id === firstStep.segId);
  if (!seg || !seg.samples || seg.samples.length < 2) return null;

  const dir = seg.startId === firstStep.fromNodeId ? 1 : -1;
  const pt = dir === 1 ? seg.samples[0] : seg.samples[seg.samples.length - 1];
  return {
    kind: 'bus', lane: 0, segId: seg.id,
    dist: dir === 1 ? 0 : seg.length, dir, path, pathIdx: 0,
    x: pt.x, y: pt.y, elev: pt.elev || 0,
    angle: dir === 1 ? pt.angle : pt.angle + Math.PI,
    orbitNodeId: null, orbitAngle: 0, orbitTimer: 0,
    color: '#38bdf8', speed: 44
  };
}

export function updateTrafficDecayAndSpawns() {
  const validSegs = Game.segments.filter(s => s.samples && s.samples.length >= 2);
  for (const s of validSegs) s.traffic *= 0.88;

  const busCount = Game.vehicles.filter(v => v.kind === 'bus').length;
  const targetBuses = Game.busStops.length >= 2 ? Math.min(8, Math.floor(Game.busStops.length * 0.8)) : 0;
  if (busCount < targetBuses) {
    const bus = spawnTransitBus();
    if (bus) Game.vehicles.push(bus);
  }

  const busReduction = Math.min(0.45, Game.busStops.length * 0.05);
  const baseCars = validSegs.length > 0 ? Math.min(45, Math.floor((Game.population / 14) * (1 - busReduction)) + 4) : 0;
  const carCount = Game.vehicles.filter(v => v.kind !== 'bus').length;

  if (carCount < baseCars && validSegs.length > 0) {
    Game.vehicles.push(spawnCommuterVehicle(validSegs));
  }
  while (Game.vehicles.length > baseCars + targetBuses) {
    const idx = Game.vehicles.findIndex(v => v.kind !== 'bus');
    if (idx !== -1) Game.vehicles.splice(idx, 1);
    else break;
  }
}

export function updateVehiclesSmooth(dt) {
  if (Game.speed === 0) return;
  const trafficFactor = 1 - Math.min(0.5, Game.busStops.length * 0.05);

  for (let vi = Game.vehicles.length - 1; vi >= 0; vi--) {
    const v = Game.vehicles[vi];

    if (v.orbitNodeId) {
      const rb = getNodeById(v.orbitNodeId);
      if (!rb) { v.orbitNodeId = null; continue; }
      v.orbitTimer -= dt * Game.speed;
      v.orbitAngle -= 2.2 * dt * Game.speed;
      const r = ROUNDABOUT_RADIUS * 0.68;
      v.x = rb.x + Math.cos(v.orbitAngle) * r;
      v.y = rb.y + Math.sin(v.orbitAngle) * r;
      v.angle = v.orbitAngle - Math.PI * 0.5;

      if (v.orbitTimer <= 0) {
        if (v.path && v.pathIdx + 1 < v.path.length) {
          v.pathIdx++;
          const step = v.path[v.pathIdx];
          const nextSeg = Game.segments.find(s => s.id === step.segId);
          if (nextSeg) {
            v.orbitNodeId = null;
            v.segId = nextSeg.id;
            v.dir = nextSeg.startId === step.fromNodeId ? 1 : -1;
            v.dist = v.dir === 1 ? 0 : nextSeg.length;
            continue;
          }
        }
        const candidates = getConnectedSegments(rb.id).filter(s => {
          const spec = ROAD_SPECS[s.type] || ROAD_SPECS.road_local;
          if (spec.oneWay && s.endId === rb.id) return false;
          return true;
        });
        if (candidates.length > 0) {
          const nextSeg = candidates[rndi(0, candidates.length - 1)];
          v.orbitNodeId = null;
          v.segId = nextSeg.id;
          v.dir = nextSeg.startId === rb.id ? 1 : -1;
          v.dist = v.dir === 1 ? 0 : nextSeg.length;
        } else {
          v.orbitTimer = 0.4;
        }
      }
      continue;
    }

    const seg = Game.segments.find(s => s.id === v.segId);
    if (!seg || !seg.samples || seg.samples.length < 2) {
      Game.vehicles.splice(vi, 1);
      continue;
    }

    const spec = ROAD_SPECS[seg.type] || ROAD_SPECS.road_local;
    const laneSpeedBonus = (spec.lanes === 4 && v.lane === 1) ? 1.14 : 1.0;
    const speedScale = ((spec.speedLimit || 55) / 55) * laneSpeedBonus;
    v.dist += v.dir * v.speed * speedScale * Game.speed * dt;
    const pt = getPointAlongSamples(seg.samples, clamp(v.dist, 0, seg.length));
    v.x = pt.x;
    v.y = pt.y;
    v.elev = pt.elev || 0;
    v.angle = v.dir === 1 ? pt.angle : pt.angle + Math.PI;

    if (v.dist >= seg.length || v.dist <= 0) {
      const arrivedNodeId = v.dist >= seg.length ? seg.endId : seg.startId;
      const node = getNodeById(arrivedNodeId);

      if (node && (node.isExternal || node.y > WORLD_SIZE - 22)) {
        Game.vehicles.splice(vi, 1);
        continue;
      }

      if (v.path) {
        if (v.pathIdx + 1 < v.path.length) {
          if (node && node.isRoundabout) {
            v.orbitNodeId = node.id;
            v.orbitAngle = Math.atan2(v.y - node.y, v.x - node.x);
            v.orbitTimer = 0.5;
            continue;
          }
          v.pathIdx++;
          const step = v.path[v.pathIdx];
          const nextSeg = Game.segments.find(s => s.id === step.segId);
          if (nextSeg) {
            const nSpec = ROAD_SPECS[nextSeg.type] || ROAD_SPECS.road_local;
            if (v.kind === 'bus') nextSeg.traffic = Math.max(0, nextSeg.traffic - 0.04);
            else nextSeg.traffic = Math.min(1, nextSeg.traffic + nSpec.cap * trafficFactor);
            v.segId = nextSeg.id;
            v.dir = nextSeg.startId === step.fromNodeId ? 1 : -1;
            v.dist = v.dir === 1 ? 0 : nextSeg.length;
            continue;
          }
        } else {
          Game.vehicles.splice(vi, 1);
          continue;
        }
      }

      if (node && node.isRoundabout) {
        v.orbitNodeId = node.id;
        v.orbitAngle = Math.atan2(v.y - node.y, v.x - node.x);
        v.orbitTimer = 0.55;
        continue;
      }

      const outgoing = getConnectedSegments(arrivedNodeId).filter(s => {
        const sSpec = ROAD_SPECS[s.type] || ROAD_SPECS.road_local;
        if (sSpec.oneWay && s.endId === arrivedNodeId) return false;
        return true;
      });
      const nonUTurn = outgoing.filter(s => s.id !== seg.id);

      if (nonUTurn.length > 0) {
        const nextSeg = nonUTurn[rndi(0, nonUTurn.length - 1)];
        const nSpec = ROAD_SPECS[nextSeg.type] || ROAD_SPECS.road_local;
        nextSeg.traffic = Math.min(1, nextSeg.traffic + nSpec.cap * trafficFactor);
        v.segId = nextSeg.id;
        v.dir = nextSeg.startId === arrivedNodeId ? 1 : -1;
        v.dist = v.dir === 1 ? 0 : nextSeg.length;
      } else {
        Game.vehicles.splice(vi, 1);
      }
    }
  }
}