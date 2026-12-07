import { GRID_W, GRID_H, T, DIRS } from '../core/config.js';
import { Game, clamp, rndi, inBounds, tileAt, isRoad, hasAdjacentRoad, saveGame } from '../core/state.js';
import { updateUtilities } from './utilities.js';

export function simulate() {
  if (Game.speed === 0) return;
  Game.tick++;

  updateUtilities();
  updateZones();
  updateDemographics();
  updateEconomy();
  updateTrafficDecayAndSpawns();
  updateEnvironment();

  if (Game.tick % 30 === 0) saveGame(true);
}

export function updateZones() {
  for (let y = 0; y < GRID_H; y++) {
    for (let x = 0; x < GRID_W; x++) {
      const tile = Game.map[y][x];
      const isR = tile.type === T.ZONE_R || tile.type === T.BUILDING_R;
      const isC = tile.type === T.ZONE_C || tile.type === T.BUILDING_C;
      const isI = tile.type === T.ZONE_I || tile.type === T.BUILDING_I;
      if (!isR && !isC && !isI) continue;

      const hasRoad = hasAdjacentRoad(x, y);
      const hasAllUtils = hasRoad && Game.powered[y][x] && Game.watered[y][x] && Game.sewaged[y][x];
      const demandVal = isR ? Game.demand.R : (isC ? Game.demand.C : Game.demand.I);

      if (hasAllUtils && tile.level < 3 && demandVal > 35 && Math.random() < 0.08 * (demandVal / 100)) {
        tile.level++;
        tile.type = isR ? T.BUILDING_R : (isC ? T.BUILDING_C : T.BUILDING_I);
      } else if ((!hasAllUtils || demandVal < 12) && tile.level > 0 && Math.random() < 0.03) {
        tile.level--;
        if (tile.level === 0) {
          tile.type = isR ? T.ZONE_R : (isC ? T.ZONE_C : T.ZONE_I);
        }
      }
    }
  }
}

export function updateDemographics() {
  let pop = 0, jobsC = 0, jobsI = 0, schools = 0;
  const popPerLevel = [0, 10, 28, 65];
  const jobsCPerLevel = [0, 5, 14, 32];
  const jobsIPerLevel = [0, 8, 22, 50];

  for (let y = 0; y < GRID_H; y++) {
    for (let x = 0; x < GRID_W; x++) {
      const t = Game.map[y][x];
      if (t.type === T.BUILDING_R) pop += popPerLevel[t.level] || 0;
      else if (t.type === T.BUILDING_C) jobsC += jobsCPerLevel[t.level] || 0;
      else if (t.type === T.BUILDING_I) jobsI += jobsIPerLevel[t.level] || 0;
      else if (t.type === T.SCHOOL) schools++;
    }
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
  for (let y = 0; y < GRID_H; y++) {
    for (let x = 0; x < GRID_W; x++) {
      if (Game.map[y][x].type === T.BUILDING_R) {
        totalPoll += Game.pollution[y][x];
        pollCount++;
      }
    }
  }
  if (pollCount > 0) happy -= (totalPoll / pollCount) * 0.3;
  Game.happiness = clamp(happy, 0, 100);
}

export function updateEconomy() {
  let taxIncome = 0, maintenance = 0;
  for (let y = 0; y < GRID_H; y++) {
    for (let x = 0; x < GRID_W; x++) {
      const t = Game.map[y][x];
      if (t.type === T.BUILDING_R) taxIncome += t.level * 10 * (Game.taxRate / 10);
      else if (t.type === T.BUILDING_C) taxIncome += t.level * 18 * (Game.taxRate / 10);
      else if (t.type === T.BUILDING_I) taxIncome += t.level * 15 * (Game.taxRate / 10);
      else if (t.type === T.POWER_WIND) maintenance += 18;
      else if (t.type === T.POWER_COAL) maintenance += 42;
      else if (t.type === T.WATER_PUMP) maintenance += 15;
      else if (t.type === T.SEWAGE_PLANT) maintenance += 18;
      else if (t.type === T.BUS_STOP) maintenance += 8;
      else if (t.type === T.SCHOOL) maintenance += 30;
      else if (t.type === T.PARK) maintenance += 5;
      else if (isRoad(t.type)) maintenance += 1;

      if (t.hasPipe) maintenance += 0.3;
      if (t.hasCable) maintenance += 0.2;
    }
  }
  Game.income = Math.floor(taxIncome);
  Game.expense = Math.floor(maintenance);
  Game.money += Game.income - Game.expense;
}

export function updateTrafficDecayAndSpawns() {
  const roads = [];
  for (let y = 0; y < GRID_H; y++) {
    for (let x = 0; x < GRID_W; x++) {
      const t = Game.map[y][x];
      if (isRoad(t.type)) {
        t.traffic *= 0.88;
        roads.push({ x, y });
      }
    }
  }

  const target = roads.length > 0 ? Math.min(45, Math.floor(Game.population / 18) + 4) : 0;
  while (Game.vehicles.length < target && roads.length > 0) {
    const s = roads[rndi(0, roads.length - 1)];
    Game.vehicles.push({
      x: s.x,
      y: s.y,
      px: s.x,
      py: s.y,
      progress: 0,
      inRoundabout: false,
      orbitStart: 0,
      color: ['#ef4444', '#38bdf8', '#facc15', '#c084fc', '#4ade80'][rndi(0, 4)],
      speed: 1.4 + Math.random() * 0.8
    });
  }
  while (Game.vehicles.length > target) {
    Game.vehicles.pop();
  }
}

export function updateVehiclesSmooth(dt) {
  if (Game.speed === 0) return;

  let busStops = 0;
  for (let y = 0; y < GRID_H; y++) {
    for (let x = 0; x < GRID_W; x++) {
      if (Game.map[y][x].type === T.BUS_STOP) busStops++;
    }
  }
  const trafficFactor = 1 - Math.min(0.5, busStops * 0.05);

  for (const v of Game.vehicles) {
    const curTile = tileAt(v.x, v.y);
    const speedMult = curTile && curTile.type === T.ROUNDABOUT ? 0.85 : 1.0;
    v.progress += v.speed * speedMult * Game.speed * dt;

    if (v.progress >= 1) {
      v.progress -= 1;
      const prevX = v.px, prevY = v.py;
      v.px = v.x;
      v.py = v.y;
      v.inRoundabout = false;

      const opts = [];
      for (let i = 0; i < DIRS.length; i++) {
        const d = DIRS[i];
        if (curTile && curTile.type === T.ROAD_ONEWAY && i !== ((curTile.roadDir || 0) % 8)) {
          continue;
        }
        const nx = v.x + d.dx, ny = v.y + d.dy;
        const nextTile = tileAt(nx, ny);
        if (!nextTile || !isRoad(nextTile.type)) continue;

        if (nextTile.type === T.ROAD_ONEWAY) {
          const forbiddenEntryDir = ((nextTile.roadDir || 0) + 4) % 8;
          if (i === forbiddenEntryDir) continue;
        }
        opts.push({ x: nx, y: ny, dirIdx: i, tile: nextTile });
      }

      if (opts.length > 0) {
        const forward = opts.filter(o => !(o.x === prevX && o.y === prevY));
        const pool = forward.length > 0 ? forward : opts;
        const next = pool[rndi(0, pool.length - 1)];
        v.x = next.x;
        v.y = next.y;

        if (next.tile.type === T.ROUNDABOUT) {
          v.inRoundabout = true;
          v.orbitStart = Math.atan2(v.py - v.y, v.px - v.x);
          next.tile.traffic = Math.min(1, next.tile.traffic + 0.03 * trafficFactor);
        } else {
          const capDiv = (next.tile.type === T.ROAD_AVENUE || next.tile.type === T.ROAD_TREE_AVENUE) ? 0.045 :
                         (next.tile.type === T.ROAD_ONEWAY ? 0.055 : 0.08);
          next.tile.traffic = Math.min(1, next.tile.traffic + capDiv * trafficFactor);
        }
      } else {
        v.progress = 0;
      }
    }
  }
}

export function updateEnvironment() {
  for (let y = 0; y < GRID_H; y++) {
    for (let x = 0; x < GRID_W; x++) {
      Game.pollution[y][x] *= 0.85;
    }
  }

  for (let y = 0; y < GRID_H; y++) {
    for (let x = 0; x < GRID_W; x++) {
      const t = Game.map[y][x].type;
      let source = 0;
      if (t === T.POWER_COAL) source = 80;
      else if (t === T.SEWAGE_PLANT) source = 35;
      else if (t === T.BUILDING_I) source = 16 * (Game.map[y][x].level || 1);

      if (source > 0) {
        const r = 5;
        for (let dy = -r; dy <= r; dy++) {
          for (let dx = -r; dx <= r; dx++) {
            const nx = x + dx, ny = y + dy;
            if (inBounds(nx, ny)) {
              const d = Math.hypot(dx, dy);
              if (d <= r) Game.pollution[ny][nx] += source * (1 - d / r) * 0.12;
            }
          }
        }
      } else if (t === T.PARK || t === T.ROAD_TREE_LOCAL || t === T.ROAD_TREE_AVENUE) {
        const r = t === T.PARK ? 4 : 2;
        const cleanStr = t === T.PARK ? 22 : (t === T.ROAD_TREE_AVENUE ? 12 : 8);
        for (let dy = -r; dy <= r; dy++) {
          for (let dx = -r; dx <= r; dx++) {
            const nx = x + dx, ny = y + dy;
            if (inBounds(nx, ny)) {
              const d = Math.hypot(dx, dy);
              if (d <= r) Game.pollution[ny][nx] = Math.max(0, Game.pollution[ny][nx] - cleanStr * (1 - d / r) * 0.12);
            }
          }
        }
      }
    }
  }

  for (let y = 0; y < GRID_H; y++) {
    for (let x = 0; x < GRID_W; x++) {
      let v = 50;
      for (let dy = -4; dy <= 4; dy++) {
        for (let dx = -4; dx <= 4; dx++) {
          const nx = x + dx, ny = y + dy;
          if (!inBounds(nx, ny)) continue;
          const nt = Game.map[ny][nx].type;
          if (nt === T.PARK) {
            const d = Math.hypot(dx, dy);
            if (d <= 4) v += 16 * (1 - d / 4);
          } else if (nt === T.ROAD_TREE_LOCAL || nt === T.ROAD_TREE_AVENUE) {
            const d = Math.hypot(dx, dy);
            if (d <= 2) v += (nt === T.ROAD_TREE_AVENUE ? 10 : 7) * (1 - d / 2);
          }
        }
      }
      v -= Game.pollution[y][x] * 0.45;
      if (hasAdjacentRoad(x, y)) v += 10;
      Game.landValue[y][x] = clamp(v, 0, 100);
    }
  }
}