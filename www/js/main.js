import { Game, loadGame } from './core/state.js';
import { initWorld, rebuildAllSamplesAndLots } from './world/roads.js';
import { updateUtilities } from './sim/utilities.js';
import { simulate, updateDemographics, updateVehiclesSmooth } from './sim/simulation.js';
import { render } from './render/renderer.js';
import { setupInput, updateKeyboardCamera } from './input/controls.js';
import {
  setupUI, updateHUD, showToast, showQueryInfo,
  activatePanMode, toggleUndergroundMode, setGameSpeed
} from './ui/hud.js';
import { initUpdater, triggerSubtleHaptic } from './ui/updater.js';

function registerHooks() {
  Game.hooks.updateHUD = updateHUD;
  Game.hooks.updateUtilities = updateUtilities;
  Game.hooks.updateDemographics = updateDemographics;
  Game.hooks.initWorld = initWorld;
  Game.hooks.rebuildAllSamplesAndLots = rebuildAllSamplesAndLots;
  Game.hooks.showToast = showToast;
  Game.hooks.showQueryInfo = showQueryInfo;
  Game.hooks.activatePanMode = activatePanMode;
  Game.hooks.toggleUndergroundMode = toggleUndergroundMode;
  Game.hooks.setGameSpeed = setGameSpeed;
  Game.hooks.haptic = triggerSubtleHaptic;
}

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

function init() {
  registerHooks();

  Game.canvas = document.getElementById('gameCanvas');
  Game.ctx = Game.canvas.getContext('2d');

  resize();
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 200));

  initWorld();
  const loaded = loadGame();
  if (loaded) showToast('Saxlanılmış vektor şəhər yükləndi');

  Game.camera.x = 0;
  Game.camera.y = 20;
  Game.camera.zoom = 0.92;

  updateUtilities();
  updateDemographics();
  setupInput();
  setupUI();
  initUpdater();

  Game.lastTickTime = performance.now();
  Game.lastFrameTime = performance.now();
  requestAnimationFrame(loop);
}

window.addEventListener('DOMContentLoaded', init);