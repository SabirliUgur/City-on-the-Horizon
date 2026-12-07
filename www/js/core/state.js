import { GRID_W, GRID_H, DEFAULT_PITCH, T, DIRS } from './config.js';

export const Game = {
  canvas: null,
  ctx: null,
  width: 0,
  height: 0,
  dpr: 1,
  camera: {
    x: 0,
    y: 0,
    zoom: 0.95,
    angle: 0,
    pitch: DEFAULT_PITCH
  },

  deviceMode: 'pc',
  keysPressed: new Set(),

  map: [],
  tick: 0,
  animTime: 0,
  lastFrameTime: 0,
  lastTickTime: 0,
  speed: 1,
  tickInterval: 1200,

  money: 50000,
  income: 0,
  expense: 0,
  population: 0,
  jobs: 0,
  happiness: 55,
  unemployment: 0,
  education: 0,
  taxRate: 10,

  powerCap: 0,
  powerUsed: 0,
  waterCap: 0,
  waterUsed: 0,
  sewageCap: 0,
  sewageUsed: 0,

  demand: { R: 55, C: 50, I: 50 },

  pollution: [],
  landValue: [],
  powered: [],
  watered: [],
  sewaged: [],
  pipeActive: [],
  cableActive: [],

  vehicles: [],

  selectedTool: null,
  selectedCategory: 'roads',
  overlay: null,
  undergroundMode: false,

  isPanning: false,
  isRotating: false,
  isBuilding: false,
  lastPointer: null,
  pointerStart: null,
  dragStartCam: null,
  rotateStartMouse: null,
  rotateStartAngle: 0,
  rotateStartPitch: DEFAULT_PITCH,
  pointers: new Map(),
  pinchStartDist: 0,
  pinchStartZoom: 1,
  pinchStartAngle: 0,
  pinchCamStartAngle: 0,
  pinchStartMidY: 0,
  pinchCamStartPitch: DEFAULT_PITCH,
  pinchMidWorld: null,
  lastBuildTile: null,

  saveKey: 'cityOnHorizon_v1_4',

  hooks: {
    updateHUD: () => {},
    updateUtilities: () => {},
    updateRoadConnections: () => {},
    updateDemographics: () => {},
    generateMap: () => {},
    showToast: () => {},
    showQueryInfo: () => {},
    activatePanMode: () => {},
    toggleUndergroundMode: () => {},
    setGameSpeed: () => {},
    haptic: () => {}
  }
};

export function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
export function lerp(a, b, t) { return a + (b - a) * t; }
export function rnd(a, b) { return a + Math.random() * (b - a); }
export function rndi(a, b) { return Math.floor(rnd(a, b + 1)); }

export function fmtMoney(n) {
  const abs = Math.abs(n);
  const s = abs >= 1e6 ? (abs / 1e6).toFixed(1) + 'M' : abs >= 1e3 ? (abs / 1e3).toFixed(1) + 'K' : abs.toFixed(0);
  return (n < 0 ? '-' : '') + '$' + s;
}

export function inBounds(x, y) { return x >= 0 && y >= 0 && x < GRID_W && y < GRID_H; }
export function tileAt(x, y) { return inBounds(x, y) ? Game.map[y][x] : null; }

export function isRoad(t) {
  return t === T.ROAD_LOCAL || t === T.ROAD_AVENUE || t === T.ROAD_ONEWAY ||
         t === T.ROAD_TREE_LOCAL || t === T.ROAD_TREE_AVENUE ||
         t === T.ROUNDABOUT || t === T.HIGHWAY_EXIT || t === T.BUS_STOP;
}

export function isStandardRoad(t) {
  return t === T.ROAD_LOCAL || t === T.ROAD_AVENUE || t === T.ROAD_ONEWAY ||
         t === T.ROAD_TREE_LOCAL || t === T.ROAD_TREE_AVENUE;
}

export function countRoadNeighbors(x, y) {
  let count = 0;
  for (const d of DIRS) {
    const n = tileAt(x + d.dx, y + d.dy);
    if (n && isRoad(n.type)) count++;
  }
  return count;
}

export function isRoadIntersection(x, y) {
  const tile = tileAt(x, y);
  if (!tile || !isStandardRoad(tile.type)) return false;
  return countRoadNeighbors(x, y) >= 2;
}

export function isZone(t) { return t === T.ZONE_R || t === T.ZONE_C || t === T.ZONE_I; }
export function isBuilding(t) { return t === T.BUILDING_R || t === T.BUILDING_C || t === T.BUILDING_I; }
export function isEmptyBuildable(t) { return t === T.GRASS || t === T.TREE || t === T.SAND; }

export function hasAdjacentRoad(x, y) {
  for (const d of DIRS) {
    const t = tileAt(x + d.dx, y + d.dy);
    if (t && isRoad(t.type)) return true;
  }
  return false;
}

export function serializeCity() {
  const data = {
    v: 3,
    tick: Game.tick,
    money: Game.money,
    taxRate: Game.taxRate,
    map: []
  };
  for (let y = 0; y < GRID_H; y++) {
    const row = [];
    for (let x = 0; x < GRID_W; x++) {
      const t = Game.map[y][x];
      row.push([t.type, t.level, t.roadConn, t.hasPipe ? 1 : 0, t.hasCable ? 1 : 0, t.roadDir || 0]);
    }
    data.map.push(row);
  }
  return JSON.stringify(data);
}

export function deserializeCity(raw) {
  const data = JSON.parse(raw);
  if (!data || ![1, 2, 3].includes(data.v) || !Array.isArray(data.map)) {
    throw new Error('Yanlış yaddaş formatı');
  }
  Game.tick = data.tick || 0;
  Game.money = typeof data.money === 'number' ? data.money : 50000;
  Game.taxRate = data.taxRate || 10;
  const slider = document.getElementById('taxSlider');
  const taxVal = document.getElementById('taxVal');
  if (slider) slider.value = Game.taxRate;
  if (taxVal) taxVal.textContent = Game.taxRate + '%';

  for (let y = 0; y < GRID_H; y++) {
    for (let x = 0; x < GRID_W; x++) {
      const r = data.map[y][x];
      Game.map[y][x].type = r[0];
      Game.map[y][x].level = r[1];
      Game.map[y][x].roadConn = r[2];
      Game.map[y][x].hasPipe = Boolean(r[3]);
      Game.map[y][x].hasCable = Boolean(r[4]);
      Game.map[y][x].roadDir = r[5] || 0;
    }
  }
  Game.hooks.updateRoadConnections();
  Game.hooks.updateUtilities();
  Game.hooks.updateDemographics();
  Game.hooks.updateHUD();
}

export function saveGame(silent = false) {
  try {
    localStorage.setItem(Game.saveKey, serializeCity());
    if (!silent) Game.hooks.showToast('Oyun yadda saxlanıldı');
  } catch (e) {
    if (!silent) Game.hooks.showToast('Yadda saxlama xətası');
  }
}

export function loadGame() {
  try {
    const raw = localStorage.getItem(Game.saveKey);
    if (!raw) return false;
    deserializeCity(raw);
    return true;
  } catch (e) {
    return false;
  }
}

export function resetGame() {
  localStorage.removeItem(Game.saveKey);
  Game.hooks.generateMap();
  Game.money = 50000;
  Game.tick = 0;
  Game.taxRate = 10;
  Game.vehicles = [];
  const slider = document.getElementById('taxSlider');
  const taxVal = document.getElementById('taxVal');
  if (slider) slider.value = 10;
  if (taxVal) taxVal.textContent = '10%';
  Game.hooks.updateUtilities();
  Game.hooks.updateDemographics();
  Game.hooks.updateHUD();
  Game.hooks.showToast('Yeni şəhər başlatıldı');
}