import { Game, loadGame } from './core/state.js';
import { initWorld, rebuildAllSamplesAndLots } from './world/roads.js';
import { updateUtilities } from './sim/utilities.js';
import { simulate, updateDemographics, updateVehiclesSmooth } from './sim/simulation.js';
import { rebuildTransitNetwork } from './sim/pathfinding.js';
import { render } from './render/renderer.js';
import { setupInput, updateKeyboardCamera, lockLandscapeOrientation } from './input/controls.js';
import {
  setupUI, updateHUD, showToast, showQueryInfo,
  activatePanMode, toggleUndergroundMode, setGameSpeed,
  updateGeneralConfirmUI, renderToolGrid
} from './ui/hud.js';
import { initUpdater, triggerSubtleHaptic } from './ui/updater.js';
import { updateSpatialAudio, playSfx } from './audio/soundEngine.js';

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
  Game.hooks.updateGeneralConfirmUI = updateGeneralConfirmUI;
  Game.hooks.renderToolGrid = renderToolGrid;
  Game.hooks.playSfx = playSfx;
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
  if (!Game.canvas) return;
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
  updateSpatialAudio(dt);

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
  try {
    setBootProgress(12, 'Giriş yüklənir... Qrafik və səs mühərriki');
    await nextFrame();

    registerHooks();
    Game.canvas = document.getElementById('gameCanvas');
    Game.ctx = Game.canvas.getContext('2d');

    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', () => setTimeout(resize, 180));

    setBootProgress(35, 'Giriş yüklənir... Relyef və çay yatağı qurulur');
    await nextFrame();
    initWorld();

    setBootProgress(58, 'Giriş yüklənir... Yol qrafı və piyada keçidləri');
    await nextFrame();
    const loaded = loadGame();

    Game.camera.x = 0;
    Game.camera.y = 20;
    Game.camera.zoom = 0.92;

    setBootProgress(80, 'Giriş yüklənir... İqtisadiyyat və mərhələlər');
    await nextFrame();
    rebuildTransitNetwork();
    updateUtilities();
    updateDemographics();

    setBootProgress(95, 'Giriş yüklənir... İnterfeys hazırlanır');
    await nextFrame();
    setupInput();
    setupUI();
    initUpdater();
    if (Game.deviceMode === 'mobile') lockLandscapeOrientation();

    Game.lastTickTime = performance.now();
    Game.lastFrameTime = performance.now();
    
    // First render pass test
    render();

    setBootProgress(100, 'Hazırdır!');
    await new Promise(r => setTimeout(r, 220));

    const splash = document.getElementById('loadingScreen');
    if (splash) splash.classList.add('hidden');
    if (loaded) showToast('Saxlanılmış şəhər yükləndi');

    requestAnimationFrame(loop);
  } catch (err) {
    const stage = document.getElementById('loaderStageText');
    if (stage) {
      stage.innerHTML = `<span style="color:#ef4444; font-size:10px;">KRİTİK XƏTA: ${err.message}<br>${err.stack}</span>`;
    }
    console.error("Boot Error:", err);
  }
}

window.addEventListener('DOMContentLoaded', init);