import { ROAD_SPECS, ROUNDABOUT_RADIUS } from '../core/config.js';
import {
  Game, clamp, rndi, getNodeById, getConnectedSegments,
  getPollutionAt, saveGame
} from '../core/state.js';
import { getPointAlongSamples } from '../world/roads.js';
import { updateUtilities } from './utilities.js';

export function simulate() {
  if (Game.speed === 0) return;
  Game.tick++;

  updateUtilities();
  updateZones();
  updateDemographics();
  updateEconomy();
  updateTrafficDecayAndSpawns();

  if (Game.tick % 30 === 0) saveGame(true);
}

export function updateZones() {
  for (const l of Game.lots) {
    if (!l.zone) continue;
    const hasAllUtils = l.powered && l.watered && l.sewaged;
    const demandVal = l.zone === 'R' ? Game.demand.R : (l.zone === 'C' ? Game.demand.C : Game.demand.I);

    if (hasAllUtils && l.level < 3 && demandVal > 35 && Math.random() < 0.09 * (demandVal / 100)) {
      l.level++;
    } else if ((!hasAllUtils || demandVal < 12) && l.level > 0 && Math.random() < 0.03) {
      l.level--;
    }
  }
}

export function updateDemographics() {
  let pop = 0, jobsC = 0, jobsI = 0, schools = 0;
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
  happy += Game.education * 0.1;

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
    else if (b.type === 'water_pump') maintenance += 15;
    else if (b.type === 'sewage_plant') maintenance += 18;
    else if (b.type === 'bus_stop') maintenance += 8;
    else if (b.type === 'school') maintenance += 30;
    else if (b.type === 'park') maintenance += 5;
  }

  for (const s of Game.segments) {
    if (s.type !== 'highway') maintenance += Math.max(1, (s.length / 40) * 1.1);
  }
  maintenance += Game.utilEdges.length * 0.4;

  Game.income = Math.floor(taxIncome);
  Game.expense = Math.floor(maintenance);
  Game.money += Game.income - Game.expense;
}

export function updateTrafficDecayAndSpawns() {
  const validSegs = Game.segments.filter(s => s.samples && s.samples.length >= 2);
  for (const s of validSegs) s.traffic *= 0.88;

  const target = validSegs.length > 0 ? Math.min(48, Math.floor(Game.population / 16) + 5) : 0;
  while (Game.vehicles.length < target && validSegs.length > 0) {
    const seg = validSegs[rndi(0, validSegs.length - 1)];
    const pt = seg.samples[0];
    Game.vehicles.push({
      segId: seg.id,
      dist: 0,
      dir: 1, // 1 = start->end, -1 = end->start
      x: pt.x,
      y: pt.y,
      angle: pt.angle,
      orbitNodeId: null,
      orbitAngle: 0,
      orbitTimer: 0,
      color: ['#ef4444', '#38bdf8', '#facc15', '#c084fc', '#4ade80'][rndi(0, 4)],
      speed: 48 + Math.random() * 26
    });
  }
  while (Game.vehicles.length > target) Game.vehicles.pop();
}

export function updateVehiclesSmooth(dt) {
  if (Game.speed === 0) return;

  let busStops = 0;
  for (const b of Game.buildings) {
    if (b.type === 'bus_stop') busStops++;
  }
  const trafficFactor = 1 - Math.min(0.5, busStops * 0.05);

  for (const v of Game.vehicles) {
    // Orbiting inside a roundabout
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
          v.orbitTimer = 0.5;
        }
      }
      continue;
    }

    const seg = Game.segments.find(s => s.id === v.segId);
    if (!seg || !seg.samples || seg.samples.length < 2) {
      const fallback = Game.segments[0];
      if (fallback) { v.segId = fallback.id; v.dist = 0; v.dir = 1; }
      continue;
    }

    v.dist += v.dir * v.speed * Game.speed * dt;
    const pt = getPointAlongSamples(seg.samples, clamp(v.dist, 0, seg.length));
    v.x = pt.x;
    v.y = pt.y;
    v.angle = v.dir === 1 ? pt.angle : pt.angle + Math.PI;

    // Reached either end of segment
    if (v.dist >= seg.length || v.dist <= 0) {
      const arrivedNodeId = v.dist >= seg.length ? seg.endId : seg.startId;
      const node = getNodeById(arrivedNodeId);

      if (node && node.isRoundabout) {
        v.orbitNodeId = node.id;
        v.orbitAngle = Math.atan2(v.y - node.y, v.x - node.x);
        v.orbitTimer = 0.55 + Math.random() * 0.45;
        continue;
      }

      const outgoing = getConnectedSegments(arrivedNodeId).filter(s => {
        const spec = ROAD_SPECS[s.type] || ROAD_SPECS.road_local;
        if (spec.oneWay && s.endId === arrivedNodeId) return false;
        return true;
      });

      const nonUTurn = outgoing.filter(s => s.id !== seg.id);
      const pool = nonUTurn.length > 0 ? nonUTurn : outgoing;

      if (pool.length > 0) {
        const nextSeg = pool[rndi(0, pool.length - 1)];
        const spec = ROAD_SPECS[nextSeg.type] || ROAD_SPECS.road_local;
        nextSeg.traffic = Math.min(1, nextSeg.traffic + spec.cap * trafficFactor);
        v.segId = nextSeg.id;
        v.dir = nextSeg.startId === arrivedNodeId ? 1 : -1;
        v.dist = v.dir === 1 ? 0 : nextSeg.length;
      } else {
        // Dead end turnaround (unless one-way)
        const spec = ROAD_SPECS[seg.type] || ROAD_SPECS.road_local;
        if (!spec.oneWay) {
          v.dir *= -1;
          v.dist = clamp(v.dist, 0, seg.length);
        } else {
          v.dist = 0;
        }
      }
    }
  }
}