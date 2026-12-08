import { Game, loadGame } from './core/state.js';
import { initWorld, rebuildAllSamplesAndLots } from './world/roads.js';
import { updateUtilities } from './sim/utilities.js';
import { simulate, updateDemographics, updateVehiclesSmooth } from './sim/simulation.js';
import { rebuildTransitNetwork } from './sim/pathfinding.js';
import { render } from './render/renderer.js';
import { setupInput, updateKeyboardCamera, lockLandscapeOrientation } from './input/controls.js';
import {
  setupUI, updateHUD, showToast, showQueryInfo,
  activatePanMode, toggleUndergroundMode, setGameSpeed
} from './ui/hud.js';
import { initUpdater, triggerSubtleHaptic } from './ui/updater.js';

function registerHooks() {
  Game.hooks.updateHUD = updateHUD;
  Game.hooks.updateUtilities = updateUtilities;
  Game.hooks.updateDemographics = updateDemographics;
  Game.hooks.rebuildTransitNetwork = rebuildTransitNetwork;
  Game.hooks.initWorld = initWorld;
  Game.hooks.rebuildAllSamplesAndLots = rebuildAllSamplesAndLots;
  Game.hooks.showToast = showToast;
  Game.hooks.showQueryInfo = showQueryInfo;
  Game.hooks.activatePanMode = activatePanMode;
  Game.hooks.toggleUndergroundMode = toggleUndergroundMode;
  Game.hooks.setGameSpeed = setGameSpeed;
  Game.hooks.haptic = triggerSubtleHaptic;
}

function setBootProgress(pct, label) {
  const fill = document.getElementById('loaderBarFill');
  const stage = document.getElementById('loaderStageText');
  const num = document.getElementById('loaderPercentText');
  if (fill) fill.style.width = pct + '%';
  if (stage) stage.textContent = label;
  if (num) num.textContent = pct + '%';
}

const nextFrame = () => new Promise(r => requestAnimationFrame(r));

function resize() {
  const dpr = window.devicePixelRatio || 1;
  Game.dpr = dpr;
  Game.width = window.innerWidth;
  Game.height = window.innerHeight;
  Game.canvas.width = Game.width * dpr;
  Game.canvas.height = Game.height * dpr;
  Game.canvas.style.width = Game.width + 'px';
  Game.canvas.style.height = Game.height + 'px';
  Game.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function loop(now) {
  const dt = Math.min(0.1, (now - (Game.lastFrameTime || now)) / 1000);
  Game.lastFrameTime = now;
  Game.animTime += dt;

  updateKeyboardCamera(dt);

  if (Game.speed > 0) {
    const interval = Game.tickInterval / Game.speed;
    if (now - Game.lastTickTime >= interval) {
      simulate();
      Game.lastTickTime = now;
      updateHUD();
    }
    updateVehiclesSmooth(dt);
  }

  render();
  requestAnimationFrame(loop);
}

async function init() {
  setBootProgress(10, 'Giriş yüklənir... Qrafik mühərrik hazırlanır');
  await nextFrame();

  registerHooks();
  Game.canvas = document.getElementById('gameCanvas');
  Game.ctx = Game.canvas.getContext('2d');

  resize();
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 180));

  setBootProgress(32, 'Giriş yüklənir... Relyef və çay yatağı qurulur');
  await nextFrame();
  initWorld();

  setBootProgress(55, 'Giriş yüklənir... Şəhər yaddaşı və yol qrafı yoxlanılır');
  await nextFrame();
  const loaded = loadGame();

  Game.camera.x = 0;
  Game.camera.y = 20;
  Game.camera.zoom = 0.92;

  setBootProgress(78, 'Giriş yüklənir... Kommunikasiya və ictimai nəqliyyat');
  await nextFrame();
  rebuildTransitNetwork();
  updateUtilities();
  updateDemographics();

  setBootProgress(94, 'Giriş yüklənir... İnterfeys və sensor idarəetmə');
  await nextFrame();
  setupInput();
  setupUI();
  initUpdater();
  if (Game.deviceMode === 'mobile') lockLandscapeOrientation();

  Game.lastTickTime = performance.now();
  Game.lastFrameTime = performance.now();
  render();

  setBootProgress(100, 'Hazırdır!');
  await new Promise(r => setTimeout(r, 220));

  const splash = document.getElementById('loadingScreen');
  if (splash) splash.classList.add('hidden');
  if (loaded) showToast('Saxlanılmış şəhər yükləndi');

  requestAnimationFrame(loop);
}

window.addEventListener('DOMContentLoaded', init);