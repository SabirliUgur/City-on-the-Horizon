import { GRID_W, GRID_H, T, DIRS } from '../core/config.js';
import {
  Game, inBounds, tileAt, isRoad, isStandardRoad,
  isRoadIntersection, isZone, isEmptyBuildable, hasAdjacentRoad
} from '../core/state.js';

export function generateMap() {
  Game.map = [];
  Game.pollution = [];
  Game.landValue = [];
  Game.powered = [];
  Game.watered = [];
  Game.sewaged = [];
  Game.pipeActive = [];
  Game.cableActive = [];

  const riverCenterX = GRID_W * 0.34;
  const riverWidth = 3;

  for (let y = 0; y < GRID_H; y++) {
    Game.map[y] = [];
    Game.pollution[y] = new Array(GRID_W).fill(0);
    Game.landValue[y] = new Array(GRID_W).fill(50);
    Game.powered[y] = new Array(GRID_W).fill(false);
    Game.watered[y] = new Array(GRID_W).fill(false);
    Game.sewaged[y] = new Array(GRID_W).fill(false);
    Game.pipeActive[y] = new Array(GRID_W).fill(false);
    Game.cableActive[y] = new Array(GRID_W).fill(false);

    const riverX = riverCenterX + Math.sin(y * 0.32) * 3 + Math.cos(y * 0.14) * 2;

    for (let x = 0; x < GRID_W; x++) {
      const dist = Math.abs(x - riverX);
      let type = T.GRASS;
      const variant = Math.random();

      if (dist < riverWidth * 0.5) type = T.WATER;
      else if (dist < riverWidth * 0.5 + 1) type = T.SAND;
      else if (Math.random() < 0.08 && dist > 4) type = T.TREE;

      Game.map[y][x] = {
        type,
        level: 0,
        variant,
        roadConn: 0,
        roadDir: 2,
        traffic: 0,
        hasPipe: false,
        hasCable: false
      };
    }
  }

  const exitX = Math.floor(GRID_W * 0.68);
  for (let y = GRID_H - 4; y < GRID_H; y++) {
    if (Game.map[y][exitX].type !== T.WATER) {
      Game.map[y][exitX].type = T.HIGHWAY_EXIT;
    }
  }
  if (inBounds(exitX, GRID_H - 5) && Game.map[GRID_H - 5][exitX].type !== T.WATER) {
    Game.map[GRID_H - 5][exitX].type = T.ROAD_LOCAL;
  }
  updateRoadConnections();
}

export function updateRoadConnections() {
  for (let y = 0; y < GRID_H; y++) {
    for (let x = 0; x < GRID_W; x++) {
      const t = Game.map[y][x];
      if (!isRoad(t.type)) continue;
      let conn = 0;
      for (const d of DIRS) {
        const n = tileAt(x + d.dx, y + d.dy);
        if (n && isRoad(n.type)) {
          conn |= d.bit;
        }
      }
      t.roadConn = conn;
    }
  }
}

export function canPlaceTool(x, y, tool) {
  const tile = tileAt(x, y);
  if (!tile || !tool) return false;

  if (tool.underground === 'pipe') {
    return tile.type !== T.WATER && !tile.hasPipe;
  }
  if (tool.underground === 'cable') {
    return tile.type !== T.WATER && !tile.hasCable;
  }

  if (tool.id === 'bulldoze') {
    if (Game.undergroundMode) {
      return tile.hasPipe || tile.hasCable;
    }
    const hasSurfaceObj = tile.type !== T.GRASS && tile.type !== T.SAND && tile.type !== T.WATER && tile.type !== T.HIGHWAY_EXIT && tile.type !== T.EMPTY;
    return hasSurfaceObj || tile.hasPipe || tile.hasCable;
  }

  if (tool.tile === T.ROUNDABOUT) {
    return isRoadIntersection(x, y);
  }

  if (tool.tile === T.ROAD_ONEWAY && tile.type === T.ROAD_ONEWAY) {
    return true;
  }

  if (isStandardRoad(tool.tile)) {
    return isEmptyBuildable(tile.type) || (isStandardRoad(tile.type) && tile.type !== tool.tile);
  }

  if (isZone(tool.tile)) {
    return isEmptyBuildable(tile.type) && hasAdjacentRoad(x, y);
  }
  if (tool.tile === T.BUS_STOP) {
    return isStandardRoad(tile.type);
  }
  if ([T.PARK, T.SCHOOL, T.POWER_WIND, T.POWER_COAL, T.WATER_PUMP, T.SEWAGE_PLANT].includes(tool.tile)) {
    return isEmptyBuildable(tile.type);
  }
  return false;
}

export function placeTool(x, y, tool, dragFrom = null) {
  const tile = tileAt(x, y);
  if (!tile) return false;

  if (tool.tile === T.ROUNDABOUT && !isRoadIntersection(x, y)) {
    Game.hooks.showToast('⭕ Dairə yaratmaq üçün iki yolun kəsişməsinə klikləyin!');
    return false;
  }

  if (tool.tile === T.ROAD_ONEWAY && tile.type === T.ROAD_ONEWAY && !dragFrom) {
    tile.roadDir = ((tile.roadDir || 0) + 1) % 8;
    Game.hooks.haptic(8);
    Game.hooks.showToast(`➡️ İstiqamət dəyişdi: ${DIRS[tile.roadDir].name}`);
    return true;
  }

  if (!canPlaceTool(x, y, tool)) return false;

  if (Game.money < tool.cost) {
    Game.hooks.showToast('Kifayət qədər büdcə yoxdur!');
    return false;
  }

  Game.money -= tool.cost;
  Game.hooks.haptic(8);

  if (tool.underground === 'pipe') {
    tile.hasPipe = true;
    Game.hooks.updateUtilities();
    Game.hooks.updateHUD();
    return true;
  }
  if (tool.underground === 'cable') {
    tile.hasCable = true;
    Game.hooks.updateUtilities();
    Game.hooks.updateHUD();
    return true;
  }

  if (tool.id === 'bulldoze') {
    if (Game.undergroundMode) {
      tile.hasPipe = false;
      tile.hasCable = false;
    } else {
      const hasSurfaceObj = tile.type !== T.GRASS && tile.type !== T.SAND && tile.type !== T.WATER && tile.type !== T.HIGHWAY_EXIT;
      if (hasSurfaceObj) {
        tile.type = T.GRASS;
        tile.level = 0;
        tile.roadConn = 0;
        tile.traffic = 0;
        updateRoadConnections();
      } else {
        tile.hasPipe = false;
        tile.hasCable = false;
      }
    }
    Game.hooks.updateUtilities();
    Game.hooks.updateHUD();
    return true;
  }

  tile.type = tool.tile;
  tile.level = 0;

  if (tool.tile === T.ROAD_ONEWAY) {
    if (dragFrom) {
      const dx = x - dragFrom.x;
      const dy = y - dragFrom.y;
      const dirIdx = DIRS.findIndex(d => d.dx === Math.sign(dx) && d.dy === Math.sign(dy));
      if (dirIdx !== -1) {
        tile.roadDir = dirIdx;
        const prevTile = tileAt(dragFrom.x, dragFrom.y);
        if (prevTile && prevTile.type === T.ROAD_ONEWAY) {
          prevTile.roadDir = dirIdx;
        }
      }
    } else {
      tile.roadDir = tile.roadDir ?? 2;
    }
  }

  if (tool.tile === T.ROUNDABOUT) {
    Game.hooks.showToast('⭕ Təkistiqamətli dairəvi kəsişmə yaradıldı!');
  }

  if (isRoad(tool.tile)) {
    updateRoadConnections();
  }
  Game.hooks.updateUtilities();
  Game.hooks.updateHUD();
  return true;
}