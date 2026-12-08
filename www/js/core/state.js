import { WORLD_SIZE, WORLD_MARGIN, DEFAULT_PITCH, ROAD_SPECS } from './config.js';

export const Game = {
  canvas: null,
  ctx: null,
  width: 0,
  height: 0,
  dpr: 1,
  camera: {
    x: 0,
    y: 0,
    zoom: 0.92,
    angle: 0,
    pitch: DEFAULT_PITCH
  },

  deviceMode: 'pc',
  lightingMode: 'auto',
  soundEnabled: true,
  keysPressed: new Set(),

  nextId: 1,
  nodes: [],
  segments: [],
  lots: [],
  buildings: [],
  trees: [],
  utilNodes: [],
  utilEdges: [],
  busStops: [],
  vehicles: [],

  tick: 0,
  animTime: 0,
  timeOfDay: 9.5,
  dayCount: 1,
  milestoneIdx: 0,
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

  selectedTool: null,
  selectedCategory: 'roads',
  roadDrawMode: 'straight',
  overlay: null,
  undergroundMode: false,

  // General Draft states for deferred building and relocation
  draftRoad: null, // { points, hover, readyToConfirm, dragHandle, validation }
  draftUtil: null, // { start, end, validation, readyToConfirm }
  draftBuilding: null, // { type, x, y, validation, readyToConfirm }
  relocatingBuildingId: null, // id of building being moved
  
  isPanning: false,
  isRotating: false,
  isBuilding: false,
  lastPointer: null,
  lastWorldPointer: null,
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

  saveKey: 'cityOnHorizon_v2_7_release',

  hooks: {
    updateHUD: () => {},
    updateUtilities: () => {},
    updateDemographics: () => {},
    rebuildTransitNetwork: () => {},
    initWorld: () => {},
    rebuildAllSamplesAndLots: () => {},
    showToast: () => {},
    showQueryInfo: () => {},
    activatePanMode: () => {},
    toggleUndergroundMode: () => {},
    setGameSpeed: () => {},
    updateGeneralConfirmUI: () => {},
    renderToolGrid: () => {},
    playSfx: () => {},
    haptic: () => {}
  }
};

export function genId() { return Game.nextId++; }
export function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
export function lerp(a, b, t) { return a + (b - a) * t; }
export function rnd(a, b) { return a + Math.random() * (b - a); }
export function rndi(a, b) { return Math.floor(rnd(a, b + 1)); }
function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function fmtMoney(n) {
  const abs = Math.abs(n);
  const s = abs >= 1e6 ? (abs / 1e6).toFixed(1) + 'M' : abs >= 1e3 ? (abs / 1e3).toFixed(1) + 'K' : abs.toFixed(0);
  return (n < 0 ? '-' : '') + '$' + s;
}

export function getNightFactor() {
  if (Game.lightingMode === 'day') return 0;
  if (Game.lightingMode === 'night') return 1;
  const t = Game.timeOfDay;
  if (t >= 20.5 || t < 5.0) return 1;
  if (t >= 18.0 && t < 20.5) return (t - 18.0) / 2.5;
  if (t >= 5.0 && t < 7.5) return 1 - (t - 5.0) / 2.5;
  return 0;
}

export function inWorldBounds(x, y, margin = WORLD_MARGIN) {
  return x >= margin && y >= margin && x <= WORLD_SIZE - margin && y <= WORLD_SIZE - margin;
}

export function riverCenterX(y) {
  return WORLD_SIZE * 0.34 + Math.sin(y * 0.008) * 110 + Math.cos(y * 0.0035) * 75;
}

export function getRiverHalfWidthAt(y) {
  const t = clamp(y / WORLD_SIZE, 0, 1);
  return lerp(38, 64, t) + Math.sin(y * 0.015) * 6;
}

export function getRiverWaterLevelAt(y) {
  const t = clamp(y / WORLD_SIZE, -0.5, 1.5);
  return 13.5 * (1 - t) + 1.5;
}

export function getRiverFlowSpeedAt(y) {
  const hw = getRiverHalfWidthAt(y);
  const slopeFactor = 1.25 - 0.45 * clamp(y / WORLD_SIZE, 0, 1);
  return +(slopeFactor * (52 / hw) * 2.4).toFixed(1);
}

export function getRiverDist(x, y) {
  return Math.abs(x - riverCenterX(y));
}

export function isWaterAt(x, y) {
  return getRiverDist(x, y) < getRiverHalfWidthAt(y);
}

export function getElevationAt(x, y) {
  const waterLvl = getRiverWaterLevelAt(y);
  const d = getRiverDist(x, y);
  const hw = getRiverHalfWidthAt(y);
  if (d <= hw) return waterLvl;

  const valleyRise = smoothstep(hw, hw + 280, d) * 12;
  const northHighland = smoothstep(520, -250, y) * 14;
  const eastRidge = smoothstep(880, 1450, x) * 11;
  const westHills = smoothstep(320, -250, x) * 9;
  const undulation = (Math.sin(x * 0.0065) * Math.cos(y * 0.0065) + 1) * 3.2
                   + (Math.sin((x + y) * 0.012) + 1) * 1.4;

  const bankBlend = smoothstep(hw, hw + 55, d);
  return waterLvl + bankBlend * (valleyRise + northHighland + eastRidge + westHills + undulation);
}

export function distPointToSegment(px, py, ax, ay, bx, by) {
  const vx = bx - ax, vy = by - ay;
  const wx = px - ax, wy = py - ay;
  const lenSq = vx * vx + vy * vy;
  const t = lenSq > 0.0001 ? clamp((wx * vx + wy * vy) / lenSq, 0, 1) : 0;
  const cx = ax + t * vx, cy = ay + t * vy;
  return { dist: Math.hypot(px - cx, py - cy), x: cx, y: cy, t };
}

export function lineLineIntersection(ax, ay, bx, by, cx, cy, dx, dy) {
  const denom = (ax - bx) * (cy - dy) - (ay - by) * (cx - dx);
  if (Math.abs(denom) < 1e-6) return null;
  const t = ((ax - cx) * (cy - dy) - (ay - cy) * (cx - dx)) / denom;
  const u = -((ax - bx) * (ay - cy) - (ay - by) * (ax - cx)) / denom;
  if (t >= 0.01 && t <= 0.99 && u >= 0.01 && u <= 0.99) {
    return { x: ax + t * (bx - ax), y: ay + t * (by - ay), t, u };
  }
  return null;
}

export function getNodeById(id) {
  return Game.nodes.find(n => n.id === id) || null;
}

export function getConnectedSegments(nodeId) {
  return Game.segments.filter(s => s.startId === nodeId || s.endId === nodeId);
}

export function findNearestRoadNode(wx, wy, maxDist = 140) {
  let best = null;
  let bestD = maxDist;
  for (const n of Game.nodes) {
    if (isWaterAt(n.x, n.y)) continue;
    const d = Math.hypot(wx - n.x, wy - n.y);
    if (d < bestD) { bestD = d; best = n; }
  }
  return best;
}

export function getPollutionAt(x, y) {
  let p = 0;
  for (const b of Game.buildings) {
    if (b.type === 'power_coal') {
      const d = Math.hypot(x - b.x, y - b.y);
      if (d < 220) p += 85 * (1 - d / 220);
    } else if (b.type === 'sewage_plant') {
      const d = Math.hypot(x - b.x, y - b.y);
      if (d < 170) p += 40 * (1 - d / 170);
    } else if (b.type === 'park') {
      const d = Math.hypot(x - b.x, y - b.y);
      if (d < 160) p -= 28 * (1 - d / 160);
    }
  }
  for (const l of Game.lots) {
    if (l.zone === 'I' && l.level > 0) {
      const d = Math.hypot(x - l.x, y - l.y);
      if (d < 150) p += 18 * l.level * (1 - d / 150);
    }
  }
  for (const s of Game.segments) {
    const spec = ROAD_SPECS[s.type];
    if (spec && spec.trees && s.samples && s.samples.length > 0) {
      const mid = s.samples[Math.floor(s.samples.length * 0.5)];
      const d = Math.hypot(x - mid.x, y - mid.y);
      if (d < 110) p -= 12 * (1 - d / 110);
    }
  }
  return clamp(p, 0, 100);
}

export function getLandValueAt(x, y) {
  let v = 50;
  const rDist = getRiverDist(x, y);
  const hw = getRiverHalfWidthAt(y);
  if (rDist >= hw + 10 && rDist < hw + 130) v += 14 * (1 - (rDist - hw - 10) / 120);

  const elev = getElevationAt(x, y);
  if (elev > 16) v += Math.min(12, (elev - 16) * 0.7);

  for (const b of Game.buildings) {
    if (b.type === 'park') {
      const d = Math.hypot(x - b.x, y - b.y);
      if (d < 160) v += 24 * (1 - d / 160);
    } else if (b.type === 'school' || b.type === 'hospital' || b.type === 'fire_station' || b.type === 'police_station') {
      const d = Math.hypot(x - b.x, y - b.y);
      if (d < 250) v += 16 * (1 - d / 250);
    }
  }
  for (const s of Game.segments) {
    const spec = ROAD_SPECS[s.type];
    if (spec && spec.trees && s.samples && s.samples.length > 0) {
      const mid = s.samples[Math.floor(s.samples.length * 0.5)];
      const d = Math.hypot(x - mid.x, y - mid.y);
      if (d < 120) v += 12 * (1 - d / 120);
    }
  }
  v -= getPollutionAt(x, y) * 0.45;
  return clamp(v, 0, 100);
}

export function serializeCity() {
  return JSON.stringify({
    v: 7,
    nextId: Game.nextId,
    tick: Game.tick,
    timeOfDay: Game.timeOfDay,
    dayCount: Game.dayCount,
    milestoneIdx: Game.milestoneIdx,
    money: Game.money,
    taxRate: Game.taxRate,
    nodes: Game.nodes,
    segments: Game.segments.map(s => ({
      id: s.id, startId: s.startId, endId: s.endId,
      ctrlX: s.ctrlX, ctrlY: s.ctrlY, type: s.type
    })),
    zonedLots: Game.lots.filter(l => l.zone).map(l => ({
      segId: l.segId, side: l.side, idx: l.idx, zone: l.zone, level: l.level
    })),
    buildings: Game.buildings,
    utilNodes: Game.utilNodes,
    utilEdges: Game.utilEdges
  });
}

export function deserializeCity(raw) {
  const data = JSON.parse(raw);
  if (!data || ![4, 5, 6, 7].includes(data.v) || !Array.isArray(data.nodes)) {
    throw new Error('Yanlış vektor yaddaş formatı');
  }
  Game.nextId = data.nextId || 100;
  Game.tick = data.tick || 0;
  Game.timeOfDay = typeof data.timeOfDay === 'number' ? data.timeOfDay : 9.5;
  Game.dayCount = data.dayCount || 1;
  Game.milestoneIdx = data.milestoneIdx || 0;
  Game.money = typeof data.money === 'number' ? data.money : 50000;
  Game.taxRate = data.taxRate || 10;

  const slider = document.getElementById('taxSlider');
  const taxVal = document.getElementById('taxVal');
  if (slider) slider.value = Game.taxRate;
  if (taxVal) taxVal.textContent = Game.taxRate + '%';

  Game.nodes = data.nodes || [];
  Game.segments = (data.segments || []).map(s => ({
    ...s, traffic: 0, samples: [], length: 0, isBridge: false
  }));
  Game.buildings = data.buildings || [];
  Game.utilNodes = data.utilNodes || [];
  Game.utilEdges = data.utilEdges || [];
  Game.vehicles = [];

  Game.hooks.rebuildAllSamplesAndLots(data.zonedLots || []);
  Game.hooks.rebuildTransitNetwork();
  Game.hooks.updateUtilities();
  Game.hooks.updateDemographics();
  Game.hooks.renderToolGrid();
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
    const raw = localStorage.getItem(Game.saveKey) ||
                localStorage.getItem('cityOnHorizon_v2_6_release') ||
                localStorage.getItem('cityOnHorizon_v2_4_topo');
    if (!raw) return false;
    deserializeCity(raw);
    return true;
  } catch (e) {
    return false;
  }
}

export function resetGame() {
  localStorage.removeItem(Game.saveKey);
  Game.nextId = 1;
  Game.money = 50000;
  Game.tick = 0;
  Game.timeOfDay = 9.5;
  Game.dayCount = 1;
  Game.milestoneIdx = 0;
  Game.taxRate = 10;
  Game.vehicles = [];
  Game.draftRoad = null;
  Game.draftUtil = null;
  Game.draftBuilding = null;
  Game.relocatingBuildingId = null;
  Game.hooks.updateGeneralConfirmUI();
  const slider = document.getElementById('taxSlider');
  const taxVal = document.getElementById('taxVal');
  if (slider) slider.value = 10;
  if (taxVal) taxVal.textContent = '10%';
  Game.hooks.initWorld();
  Game.hooks.rebuildTransitNetwork();
  Game.hooks.updateUtilities();
  Game.hooks.updateDemographics();
  Game.hooks.renderToolGrid();
  Game.hooks.updateHUD();
  Game.hooks.showToast('Yeni şəhər başlatıldı');
}