import { MIN_ZOOM, MAX_ZOOM, MIN_PITCH, MAX_PITCH } from '../core/config.js';
import { Game, clamp, inBounds } from '../core/state.js';
import { screenToGrid, zoomAtPoint, updateCameraHUD } from '../render/camera.js';
import { placeTool } from '../world/map.js';

export function applyDeviceMode(mode, notify = false) {
  Game.deviceMode = mode === 'mobile' ? 'mobile' : 'pc';
  try { localStorage.setItem('cityOnHorizon_deviceMode', Game.deviceMode); } catch (_) {}

  const isPc = Game.deviceMode === 'pc';
  document.getElementById('hudModeBadge').textContent = isPc ? '💻 PC' : '📱 Mobil';
  document.getElementById('modePcBtn').classList.toggle('active', isPc);
  document.getElementById('modeMobileBtn').classList.toggle('active', !isPc);
  document.getElementById('activeDeviceDesc').textContent = isPc
    ? 'Kompüter idarəetməsi (Klaviatura + Siçan)'
    : 'Mobil sensor idarəetməsi (Multi-Touch)';

  document.getElementById('pcHintBar').classList.toggle('show', isPc);
  document.getElementById('mobileCamControls').classList.toggle('show', !isPc);

  const guide = document.getElementById('controlGuideList');
  if (isPc) {
    guide.innerHTML = `
      <li><span>Xəritədə irəli / geri / sol / sağ</span><span class="kbd">W A S D / Oxlar</span></li>
      <li><span>Sürətli hərəkət</span><span class="kbd">Shift + WASD</span></li>
      <li><span>Baxış bucağını döndər və əy</span><span class="kbd">Sağ Klik + Sürüşdür</span></li>
      <li><span>Klaviatura ilə döndər / əy</span><span class="kbd">Q / E · R / F</span></li>
      <li><span>Yaxınlaşdır / Uzaqlaşdır</span><span class="kbd">Siçan Təkəri</span></li>
      <li><span>Yeraltı boru və kabel görünüşü</span><span class="kbd">U</span></li>
      <li><span>Aləti ləğv et (Hərəkət rejimi)</span><span class="kbd">Esc</span></li>
    `;
  } else {
    guide.innerHTML = `
      <li><span>Xəritəni sürüşdür (Hərəkət rejimi)</span><span class="kbd">1 Barmaq Sürüşdür</span></li>
      <li><span>Ardıcıl yol və ya boru çək</span><span class="kbd">Alət + 1 Barmaq</span></li>
      <li><span>Yaxınlaşdır / Uzaqlaşdır</span><span class="kbd">2 Barmaq Pinch</span></li>
      <li><span>360° döndər və baxış bucağını əy</span><span class="kbd">2 Barmaq Çevir / Əy</span></li>
      <li><span>Sürətli 45° döndər və əymə</span><span class="kbd">↻ və 📐 düymələri</span></li>
    `;
  }

  if (notify) {
    Game.hooks.showToast(isPc ? '💻 PC idarəetmə modu aktivləşdirildi' : '📱 Mobil toxunma modu aktivləşdirildi');
  }
}

export function updateKeyboardCamera(dt) {
  if (Game.deviceMode !== 'pc' || Game.keysPressed.size === 0) return;

  let moveX = 0, moveY = 0;
  if (Game.keysPressed.has('KeyW') || Game.keysPressed.has('ArrowUp')) moveY += 1;
  if (Game.keysPressed.has('KeyS') || Game.keysPressed.has('ArrowDown')) moveY -= 1;
  if (Game.keysPressed.has('KeyA') || Game.keysPressed.has('ArrowLeft')) moveX += 1;
  if (Game.keysPressed.has('KeyD') || Game.keysPressed.has('ArrowRight')) moveX -= 1;

  if (moveX !== 0 || moveY !== 0) {
    const len = Math.hypot(moveX, moveY);
    const boost = (Game.keysPressed.has('ShiftLeft') || Game.keysPressed.has('ShiftRight')) ? 2.0 : 1.0;
    const speed = 520 * boost * dt;
    Game.camera.x += (moveX / len) * speed;
    Game.camera.y += (moveY / len) * speed;
  }

  let rotDelta = 0;
  if (Game.keysPressed.has('KeyQ')) rotDelta -= 1.6 * dt;
  if (Game.keysPressed.has('KeyE')) rotDelta += 1.6 * dt;
  if (rotDelta !== 0) {
    Game.camera.angle += rotDelta;
    updateCameraHUD();
  }

  let pitchDelta = 0;
  if (Game.keysPressed.has('KeyR')) pitchDelta += 0.55 * dt;
  if (Game.keysPressed.has('KeyF')) pitchDelta -= 0.55 * dt;
  if (pitchDelta !== 0) {
    Game.camera.pitch = clamp(Game.camera.pitch + pitchDelta, MIN_PITCH, MAX_PITCH);
    updateCameraHUD();
  }
}

export function setupInput() {
  const canvas = Game.canvas;

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);
  canvas.addEventListener('contextmenu', e => e.preventDefault());

  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    zoomAtPoint(Game.camera.zoom * factor, e.clientX, e.clientY);
  }, { passive: false });

  window.addEventListener('keydown', e => {
    if (document.activeElement && ['TEXTAREA', 'INPUT'].includes(document.activeElement.tagName)) return;

    Game.keysPressed.add(e.code);

    if (e.code === 'Escape') {
      Game.hooks.activatePanMode();
    } else if (e.code === 'KeyU') {
      Game.hooks.toggleUndergroundMode();
    } else if (e.code === 'Digit1') {
      Game.hooks.setGameSpeed(1);
    } else if (e.code === 'Digit2') {
      Game.hooks.setGameSpeed(2);
    } else if (e.code === 'Digit3') {
      Game.hooks.setGameSpeed(3);
    } else if (e.code === 'Digit0' || e.code === 'Space') {
      e.preventDefault();
      Game.hooks.setGameSpeed(Game.speed === 0 ? 1 : 0);
    }
  });

  window.addEventListener('keyup', e => {
    Game.keysPressed.delete(e.code);
  });

  window.addEventListener('blur', () => Game.keysPressed.clear());
  document.addEventListener('gesturestart', e => e.preventDefault());
  document.addEventListener('touchmove', e => {
    if (e.touches.length > 1) e.preventDefault();
  }, { passive: false });
}

function onPointerDown(e) {
  e.preventDefault();
  Game.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  Game.lastPointer = { x: e.clientX, y: e.clientY };

  if (Game.deviceMode === 'pc' && (e.button === 2 || (e.button === 0 && e.ctrlKey))) {
    Game.isRotating = true;
    Game.rotateStartMouse = { x: e.clientX, y: e.clientY };
    Game.rotateStartAngle = Game.camera.angle;
    Game.rotateStartPitch = Game.camera.pitch;
    return;
  }

  if (Game.deviceMode === 'pc' && e.button === 1) {
    Game.isPanning = true;
    Game.pointerStart = { x: e.clientX, y: e.clientY };
    Game.dragStartCam = { x: Game.camera.x, y: Game.camera.y };
    return;
  }

  if (Game.pointers.size === 1) {
    Game.isPanning = false;
    Game.isBuilding = false;
    Game.pointerStart = { x: e.clientX, y: e.clientY };
    Game.dragStartCam = { x: Game.camera.x, y: Game.camera.y };

    if (!Game.selectedTool) {
      Game.isPanning = true;
    } else if (Game.selectedTool.id === 'query') {
      const g = screenToGrid(e.clientX, e.clientY);
      if (inBounds(g.gx, g.gy)) Game.hooks.showQueryInfo(g.gx, g.gy);
      Game.isPanning = true;
    } else {
      const g = screenToGrid(e.clientX, e.clientY);
      if (inBounds(g.gx, g.gy)) {
        if (placeTool(g.gx, g.gy, Game.selectedTool, null)) {
          Game.isBuilding = true;
          Game.lastBuildTile = { x: g.gx, y: g.gy };
        }
      }
    }
  } else if (Game.pointers.size === 2) {
    const pts = Array.from(Game.pointers.values());
    Game.pinchStartDist = Math.max(10, Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y));
    Game.pinchStartZoom = Game.camera.zoom;
    Game.pinchStartAngle = Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x);
    Game.pinchCamStartAngle = Game.camera.angle;
    const midX = (pts[0].x + pts[1].x) * 0.5;
    const midY = (pts[0].y + pts[1].y) * 0.5;
    Game.pinchStartMidY = midY;
    Game.pinchCamStartPitch = Game.camera.pitch;
    Game.pinchMidWorld = {
      x: (midX - Game.width * 0.5 - Game.camera.x) / Game.camera.zoom,
      y: (midY - Game.height * 0.5 - Game.camera.y) / Game.camera.zoom
    };
    Game.isBuilding = false;
    Game.isPanning = false;
  }
}

function onPointerMove(e) {
  Game.lastPointer = { x: e.clientX, y: e.clientY };
  if (!Game.pointers.has(e.pointerId)) return;
  Game.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

  if (Game.isRotating && Game.rotateStartMouse) {
    const dx = e.clientX - Game.rotateStartMouse.x;
    const dy = e.clientY - Game.rotateStartMouse.y;
    Game.camera.angle = Game.rotateStartAngle + dx * 0.0075;
    Game.camera.pitch = clamp(Game.rotateStartPitch + dy * 0.0025, MIN_PITCH, MAX_PITCH);
    updateCameraHUD();
    return;
  }

  if (Game.pointers.size === 1) {
    if (Game.isPanning && Game.dragStartCam && Game.pointerStart) {
      Game.camera.x = Game.dragStartCam.x + (e.clientX - Game.pointerStart.x);
      Game.camera.y = Game.dragStartCam.y + (e.clientY - Game.pointerStart.y);
    } else if (Game.selectedTool && Game.selectedTool.id !== 'query' && Game.selectedTool.id !== 'roundabout') {
      const g = screenToGrid(e.clientX, e.clientY);
      if (inBounds(g.gx, g.gy)) {
        if (!Game.lastBuildTile || Game.lastBuildTile.x !== g.gx || Game.lastBuildTile.y !== g.gy) {
          if (placeTool(g.gx, g.gy, Game.selectedTool, Game.lastBuildTile)) {
            Game.lastBuildTile = { x: g.gx, y: g.gy };
          }
        }
      }
    }
  } else if (Game.pointers.size === 2 && Game.pinchMidWorld) {
    const pts = Array.from(Game.pointers.values());
    const dist = Math.max(10, Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y));
    const midX = (pts[0].x + pts[1].x) * 0.5;
    const midY = (pts[0].y + pts[1].y) * 0.5;

    const newZoom = clamp(Game.pinchStartZoom * (dist / Game.pinchStartDist), MIN_ZOOM, MAX_ZOOM);
    Game.camera.zoom = newZoom;
    Game.camera.x = midX - Game.width * 0.5 - Game.pinchMidWorld.x * newZoom;
    Game.camera.y = midY - Game.height * 0.5 - Game.pinchMidWorld.y * newZoom;

    const curAngle = Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x);
    Game.camera.angle = Game.pinchCamStartAngle + (curAngle - Game.pinchStartAngle);

    const dyTilt = midY - Game.pinchStartMidY;
    Game.camera.pitch = clamp(Game.pinchCamStartPitch + dyTilt * 0.0022, MIN_PITCH, MAX_PITCH);
    updateCameraHUD();
  }
}

function onPointerUp(e) {
  Game.pointers.delete(e.pointerId);
  if (Game.pointers.size === 0) {
    if (Game.isPanning && Game.pointerStart && !Game.selectedTool) {
      const moved = Math.hypot(e.clientX - Game.pointerStart.x, e.clientY - Game.pointerStart.y);
      if (moved < 8) {
        const g = screenToGrid(e.clientX, e.clientY);
        if (inBounds(g.gx, g.gy)) Game.hooks.showQueryInfo(g.gx, g.gy);
      }
    }
    Game.isPanning = false;
    Game.isRotating = false;
    Game.isBuilding = false;
    Game.dragStartCam = null;
    Game.rotateStartMouse = null;
    Game.lastBuildTile = null;
    Game.pinchMidWorld = null;
  }
}