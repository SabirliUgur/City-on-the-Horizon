import { GRID_W, GRID_H, PIPE_COVERAGE_RADIUS, T, DIRS } from '../core/config.js';
import { Game, inBounds, isZone, isBuilding } from '../core/state.js';

export function getTilePowerDemand(tile) {
  if (isZone(tile.type)) return 1;
  if (tile.type === T.BUILDING_R) return 2 * tile.level;
  if (tile.type === T.BUILDING_C) return 3 * tile.level;
  if (tile.type === T.BUILDING_I) return 5 * tile.level;
  if (tile.type === T.SCHOOL) return 4;
  return 0;
}

export function getTileWaterDemand(tile) {
  if (isZone(tile.type)) return 1;
  if (tile.type === T.BUILDING_R) return 3 * tile.level;
  if (tile.type === T.BUILDING_C) return 4 * tile.level;
  if (tile.type === T.BUILDING_I) return 6 * tile.level;
  if (tile.type === T.SCHOOL) return 5;
  return 0;
}

export function updateUtilities() {
  let powerCap = 0, waterCap = 0, sewageCap = 0;
  const powerSources = [];
  const waterSources = [];
  const sewageSources = [];

  for (let y = 0; y < GRID_H; y++) {
    for (let x = 0; x < GRID_W; x++) {
      Game.powered[y][x] = false;
      Game.watered[y][x] = false;
      Game.sewaged[y][x] = false;
      Game.pipeActive[y][x] = false;
      Game.cableActive[y][x] = false;

      const t = Game.map[y][x].type;
      if (t === T.POWER_WIND) { powerCap += 25; powerSources.push({ x, y }); }
      else if (t === T.POWER_COAL) { powerCap += 80; powerSources.push({ x, y }); }
      else if (t === T.WATER_PUMP) { waterCap += 120; waterSources.push({ x, y }); }
      else if (t === T.SEWAGE_PLANT) { sewageCap += 120; sewageSources.push({ x, y }); }
    }
  }

  // 1. Power BFS
  const visitedPower = Array.from({ length: GRID_H }, () => new Array(GRID_W).fill(false));
  const pQueue = [];
  for (const s of powerSources) {
    visitedPower[s.y][s.x] = true;
    Game.cableActive[s.y][s.x] = true;
    pQueue.push(s);
  }

  let powerUsed = 0;
  while (pQueue.length > 0) {
    const cur = pQueue.shift();
    const curTile = Game.map[cur.y][cur.x];
    const req = getTilePowerDemand(curTile);
    if (req > 0) {
      if (powerUsed + req <= powerCap) {
        powerUsed += req;
        Game.powered[cur.y][cur.x] = true;
      } else {
        continue;
      }
    } else {
      Game.powered[cur.y][cur.x] = true;
    }

    for (const d of DIRS) {
      const nx = cur.x + d.dx, ny = cur.y + d.dy;
      if (!inBounds(nx, ny) || visitedPower[ny][nx]) continue;
      const nt = Game.map[ny][nx];
      const conducts = nt.hasCable || isZone(nt.type) || isBuilding(nt.type) ||
                       [T.POWER_WIND, T.POWER_COAL, T.WATER_PUMP, T.SEWAGE_PLANT, T.SCHOOL].includes(nt.type);
      if (conducts) {
        visitedPower[ny][nx] = true;
        if (nt.hasCable) Game.cableActive[ny][nx] = true;
        pQueue.push({ x: nx, y: ny });
      }
    }
  }

  // 2. Water BFS
  const visitedWater = Array.from({ length: GRID_H }, () => new Array(GRID_W).fill(false));
  const wQueue = [];
  for (const s of waterSources) {
    visitedWater[s.y][s.x] = true;
    Game.pipeActive[s.y][s.x] = true;
    wQueue.push(s);
  }
  const activeWaterPipes = [];
  while (wQueue.length > 0) {
    const cur = wQueue.shift();
    activeWaterPipes.push(cur);
    for (const d of DIRS) {
      const nx = cur.x + d.dx, ny = cur.y + d.dy;
      if (!inBounds(nx, ny) || visitedWater[ny][nx]) continue;
      const nt = Game.map[ny][nx];
      if (nt.hasPipe || nt.type === T.WATER_PUMP) {
        visitedWater[ny][nx] = true;
        Game.pipeActive[ny][nx] = true;
        wQueue.push({ x: nx, y: ny });
      }
    }
  }

  // 3. Sewage BFS
  const visitedSewage = Array.from({ length: GRID_H }, () => new Array(GRID_W).fill(false));
  const sQueue = [];
  for (const s of sewageSources) {
    visitedSewage[s.y][s.x] = true;
    Game.pipeActive[s.y][s.x] = true;
    sQueue.push(s);
  }
  const activeSewagePipes = [];
  while (sQueue.length > 0) {
    const cur = sQueue.shift();
    activeSewagePipes.push(cur);
    for (const d of DIRS) {
      const nx = cur.x + d.dx, ny = cur.y + d.dy;
      if (!inBounds(nx, ny) || visitedSewage[ny][nx]) continue;
      const nt = Game.map[ny][nx];
      if (nt.hasPipe || nt.type === T.SEWAGE_PLANT) {
        visitedSewage[ny][nx] = true;
        Game.pipeActive[ny][nx] = true;
        sQueue.push({ x: nx, y: ny });
      }
    }
  }

  const waterCoverage = Array.from({ length: GRID_H }, () => new Array(GRID_W).fill(false));
  for (const p of activeWaterPipes) {
    for (let dy = -PIPE_COVERAGE_RADIUS; dy <= PIPE_COVERAGE_RADIUS; dy++) {
      for (let dx = -PIPE_COVERAGE_RADIUS; dx <= PIPE_COVERAGE_RADIUS; dx++) {
        const nx = p.x + dx, ny = p.y + dy;
        if (inBounds(nx, ny) && Math.hypot(dx, dy) <= PIPE_COVERAGE_RADIUS) {
          waterCoverage[ny][nx] = true;
        }
      }
    }
  }

  const sewageCoverage = Array.from({ length: GRID_H }, () => new Array(GRID_W).fill(false));
  for (const p of activeSewagePipes) {
    for (let dy = -PIPE_COVERAGE_RADIUS; dy <= PIPE_COVERAGE_RADIUS; dy++) {
      for (let dx = -PIPE_COVERAGE_RADIUS; dx <= PIPE_COVERAGE_RADIUS; dx++) {
        const nx = p.x + dx, ny = p.y + dy;
        if (inBounds(nx, ny) && Math.hypot(dx, dy) <= PIPE_COVERAGE_RADIUS) {
          sewageCoverage[ny][nx] = true;
        }
      }
    }
  }

  let waterUsed = 0, sewageUsed = 0;
  for (let y = 0; y < GRID_H; y++) {
    for (let x = 0; x < GRID_W; x++) {
      const tile = Game.map[y][x];
      const wReq = getTileWaterDemand(tile);
      if (waterCoverage[y][x] && (wReq === 0 || waterUsed + wReq <= waterCap)) {
        waterUsed += wReq;
        Game.watered[y][x] = true;
      }
      if (sewageCoverage[y][x] && (wReq === 0 || sewageUsed + wReq <= sewageCap)) {
        sewageUsed += wReq;
        Game.sewaged[y][x] = true;
      }
    }
  }

  Game.powerCap = powerCap;
  Game.powerUsed = powerUsed;
  Game.waterCap = waterCap;
  Game.waterUsed = waterUsed;
  Game.sewageCap = sewageCap;
  Game.sewageUsed = sewageUsed;
}