import { MIN_ZOOM, MAX_ZOOM, MIN_PITCH, MAX_PITCH, BUILDING_SPECS } from '../core/config.js';
import { Game, clamp } from '../core/state.js';
import { screenToWorld, zoomAtPoint, updateCameraHUD } from '../render/camera.js';
import {
  snapRoadPoint, validateRoadCurve, buildRoadSegment, tryUpgradeToRoundabout,
  paintZoneBrush, validateBuildingPlacement, placeCivicBuilding,
  validateUtilityLine, buildUtilityLine, bulldozeAt
} from '../world/roads.js';
import { unlockAudio } from '../audio/soundEngine.js';

export function lockLandscapeOrientation() {
  try {
    if (screen.orientation && screen.orientation.lock) {
      screen.orientation.lock('landscape').catch(() => {});
    }
  } catch (_) {}
}

export function applyDeviceMode(mode, notify = false) {
  Game.deviceMode = mode === 'mobile' ? 'mobile' : 'pc';
  try { localStorage.setItem('cityOnHorizon_deviceMode', Game.deviceMode); } catch (_) {}

  const isPc = Game.deviceMode === 'pc';
  document.getElementById('hudModeBadge').textContent = isPc ? '💻 PC' : '📱 Mobil';
  document.getElementById('modePcBtn').classList.toggle('active', isPc);
  document.getElementById('modeMobileBtn').classList.toggle('active', !isPc);
  document.getElementById('activeDeviceDesc').textContent = isPc
    ? 'Kompüter idarəetməsi (Klaviatura + Siçan)'
    : 'Mobil sensor idarəetməsi (Üfüqi Multi-Touch)';

  document.getElementById('pcHintBar').classList.toggle('show', isPc);
  document.getElementById('mobileCamControls').classList.toggle('show', !isPc);

  if (!isPc) lockLandscapeOrientation();

  const guide = document.getElementById('controlGuideList');
  if (!guide) return;
  if (isPc) {
    guide.innerHTML = `
      <li><span>Xəritədə irəli / geri / sol / sağ</span><span class="kbd">W A S D / Oxlar</span></li>
      <li><span>Baxış bucağını döndər və əy</span><span class="kbd">Sağ Klik + Sürüşdür</span></li>
      <li><span>Klaviatura ilə döndər / əy</span><span class="kbd">Q / E · R / F</span></li>
      <li><span>Yolu/Binanı təsdiqlə və ya Ləğv et</span><span class="kbd">Enter / Esc</span></li>
      <li><span>Uzun basaraq köçür (Relocate)</span><span class="kbd">Siçanı binada saxla</span></li>
    `;
  } else {
    guide.innerHTML = `
      <li><span>Avtomatik üfüqi ekran və 180° dönüş</span><span class="kbd">Sensor Landscape</span></li>
      <li><span>Yol çək və binanı tənzimlə</span><span class="kbd">Sürüşdür → ✅ Tik</span></li>
      <li><span>Uzun basaraq mövcud binanı köçür</span><span class="kbd">Binaya basılı saxla</span></li>
      <li><span>360° döndər və baxış bucağını əy</span><span class="kbd">2 Barmaq Çevir / Əy</span></li>
    `;
  }

  if (notify) {
    Game.hooks.showToast(isPc ? '💻 PC idarəetmə modu aktivləşdirildi' : '📱 Mobil üfüqi rejim aktivləşdirildi');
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

export function confirmGeneralDraft() {
  if (Game.draftRoad?.readyToConfirm && Game.selectedTool?.roadType) {
    let built = false;
    const dr = Game.draftRoad;
    const tool = Game.selectedTool;
    if (Game.roadDrawMode === 'curved' && dr.points.length === 3) {
      built = buildRoadSegment(dr.points[0], dr.points[1], dr.points[2], tool.roadType);
    } else if (Game.roadDrawMode === 'freehand' && dr.points.length > 1) {
      const pts = dr.points;
      for (let i = 0; i < pts.length - 1; i++) {
        const ctrl = i + 2 < pts.length
          ? { x: (pts[i].x + pts[i + 1].x) * 0.5, y: (pts[i].y + pts[i + 1].y) * 0.5 }
          : null;
        if (buildRoadSegment(pts[i], ctrl, pts[i + 1], tool.roadType)) built = true;
      }
    } else if (dr.points.length >= 1 && dr.hover) {
      built = buildRoadSegment(dr.points[0], null, dr.hover, tool.roadType);
    }
    if (built) {
      Game.hooks.playSfx('confirm');
      Game.draftRoad = null;
    }
  } else if (Game.draftUtil?.readyToConfirm && Game.selectedTool?.underground) {
    if (buildUtilityLine(Game.draftUtil.start, Game.draftUtil.end, Game.selectedTool.underground)) {
      Game.hooks.playSfx('confirm');
      Game.draftUtil = null;
    }
  } else if (Game.draftBuilding?.readyToConfirm) {
    if (placeCivicBuilding(Game.draftBuilding.x, Game.draftBuilding.y, Game.draftBuilding.type, Game.relocatingBuildingId)) {
      Game.hooks.playSfx('confirm');
      Game.draftBuilding = null;
      Game.relocatingBuildingId = null;
      if (Game.selectedTool && !Game.selectedTool.buildingType) {
        Game.hooks.activatePanMode();
      }
    }
  }
  Game.hooks.updateGeneralConfirmUI();
}

export function cancelGeneralDraft() {
  if (Game.relocatingBuildingId) {
    Game.relocatingBuildingId = null;
    Game.draftBuilding = null;
    Game.hooks.activatePanMode();
  }
  Game.draftRoad = null;
  Game.draftUtil = null;
  Game.draftBuilding = null;
  Game.hooks.updateGeneralConfirmUI();
  Game.hooks.playSfx('click');
}

function updateDraftValidation() {
  if (Game.draftRoad && Game.selectedTool?.roadType) {
    const dr = Game.draftRoad;
    const pts = dr.points;
    const hov = dr.hover || pts[pts.length - 1];
    if (Game.roadDrawMode === 'freehand' && pts.length > 1) {
      let totalLen = 0;
      for (let i = 1; i < pts.length; i++) totalLen += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
      const v = validateRoadCurve(pts[0], { x: (pts[0].x + pts[pts.length - 1].x) * 0.5, y: (pts[0].y + pts[pts.length - 1].y) * 0.5 }, pts[pts.length - 1], Game.selectedTool.roadType);
      dr.validation = { ...v, length: totalLen };
    } else {
      const p0 = pts[0];
      const p1 = (Game.roadDrawMode === 'curved' && pts.length === 3) ? pts[2] : hov;
      const ctrl = (Game.roadDrawMode === 'curved' && pts.length >= 2)
        ? pts[1] : { x: (p0.x + p1.x) * 0.5, y: (p0.y + p1.y) * 0.5 };
      dr.validation = validateRoadCurve(p0, ctrl, p1, Game.selectedTool.roadType);
    }
  } else if (Game.draftUtil && Game.draftUtil.start && Game.draftUtil.end && Game.selectedTool?.underground) {
    Game.draftUtil.validation = validateUtilityLine(Game.draftUtil.start, Game.draftUtil.end, Game.selectedTool.underground);
  } else if (Game.draftBuilding) {
    Game.draftBuilding.validation = validateBuildingPlacement(Game.draftBuilding.x, Game.draftBuilding.y, Game.draftBuilding.type, Game.relocatingBuildingId);
  }
  Game.hooks.updateGeneralConfirmUI();
}

let longPressTimer = null;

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
    unlockAudio();
    if (document.activeElement && ['TEXTAREA', 'INPUT'].includes(document.activeElement.tagName)) return;
    Game.keysPressed.add(e.code);
    if (e.code === 'Enter') {
      e.preventDefault();
      confirmGeneralDraft();
    } else if (e.code === 'Escape') {
      if (Game.draftRoad || Game.draftUtil || Game.draftBuilding) cancelGeneralDraft();
      else Game.hooks.activatePanMode();
    } else if (e.code === 'KeyU') {
      Game.hooks.toggleUndergroundMode();
    } else if (e.code === 'Digit1') { Game.hooks.setGameSpeed(1); }
    else if (e.code === 'Digit2') { Game.hooks.setGameSpeed(2); }
    else if (e.code === 'Digit3') { Game.hooks.setGameSpeed(3); }
    else if (e.code === 'Digit0' || e.code === 'Space') {
      e.preventDefault();
      Game.hooks.setGameSpeed(Game.speed === 0 ? 1 : 0);
    }
  });

  window.addEventListener('keyup', e => Game.keysPressed.delete(e.code));
  window.addEventListener('blur', () => Game.keysPressed.clear());
  document.addEventListener('gesturestart', e => e.preventDefault());
  document.addEventListener('touchmove', e => {
    if (e.touches.length > 1) e.preventDefault();
  }, { passive: false });
}

function tryStartLongPress(wp) {
  if (Game.selectedTool || Game.isBuilding) return;
  for (const b of Game.buildings) {
    if (Math.hypot(wp.x - b.x, wp.y - b.y) < Math.max(b.w, b.d) * 0.6) {
      Game.hooks.haptic(15);
      Game.relocatingBuildingId = b.id;
      Game.draftBuilding = { type: b.type, x: wp.x, y: wp.y, readyToConfirm: true, validation: null };
      Game.isBuilding = true; // FIX: Switch to building mode instantly so drag works
      updateDraftValidation();
      return;
    }
  }
}

function onPointerDown(e) {
  e.preventDefault();
  unlockAudio();
  if (Game.deviceMode === 'mobile') lockLandscapeOrientation();

  Game.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  Game.lastPointer = { x: e.clientX, y: e.clientY };
  const wp = screenToWorld(e.clientX, e.clientY);
  Game.lastWorldPointer = wp;

  if (longPressTimer) clearTimeout(longPressTimer);

  if (Game.deviceMode === 'pc' && (e.button === 2 || (e.button === 0 && e.ctrlKey))) {
    if (Game.draftRoad || Game.draftBuilding || Game.draftUtil) { cancelGeneralDraft(); return; }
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
    Game.pointerStart = { x: e.clientX, y: e.clientY };
    Game.dragStartCam = { x: Game.camera.x, y: Game.camera.y };
    const tool = Game.selectedTool;

    if (!tool && !Game.draftBuilding) {
      Game.isPanning = true;
      longPressTimer = setTimeout(() => {
        if (Math.hypot(e.clientX - Game.pointerStart.x, e.clientY - Game.pointerStart.y) < 10) {
          tryStartLongPress(wp);
        }
      }, 350);
    } else if (tool && tool.id === 'query') {
      Game.hooks.showQueryInfo(wp.x, wp.y);
      Game.isPanning = true;
    } else if (tool && tool.special === 'roundabout') {
      if (tryUpgradeToRoundabout(wp.x, wp.y)) Game.hooks.playSfx('build');
    } else if (Game.draftBuilding) {
      if (Math.hypot(wp.x - Game.draftBuilding.x, wp.y - Game.draftBuilding.y) < 45) {
        Game.isBuilding = true;
      } else {
        Game.isPanning = true;
      }
    } else if (tool && tool.buildingType) {
      if (!Game.draftBuilding) {
        Game.draftBuilding = { type: tool.buildingType, x: wp.x, y: wp.y, readyToConfirm: true, validation: null };
        updateDraftValidation();
        Game.isBuilding = true;
      }
    } else if (tool && tool.roadType) {
      if (Game.draftRoad?.readyToConfirm) {
        const dr = Game.draftRoad;
        if (Math.hypot(wp.x - dr.points[0].x, wp.y - dr.points[0].y) < 26) { dr.dragHandle = 'start'; return; }
        if (Game.roadDrawMode === 'curved' && dr.points.length === 3) {
          if (Math.hypot(wp.x - dr.points[1].x, wp.y - dr.points[1].y) < 26) { dr.dragHandle = 'ctrl'; return; }
          if (Math.hypot(wp.x - dr.points[2].x, wp.y - dr.points[2].y) < 26) { dr.dragHandle = 'end'; return; }
        } else if (dr.hover && Math.hypot(wp.x - dr.hover.x, wp.y - dr.hover.y) < 26) { dr.dragHandle = 'end'; return; }
        Game.isPanning = true;
        return;
      }

      const snapped = snapRoadPoint(wp.x, wp.y, Game.draftRoad?.points[0] || null);
      if (Game.roadDrawMode === 'curved') {
        if (!Game.draftRoad) {
          Game.draftRoad = { points: [snapped], hover: snapped, readyToConfirm: false, dragHandle: null, validation: null };
          Game.hooks.showToast('〰️ 2-ci nöqtəyə (əyilmə zirvəsi) toxunun');
        } else if (Game.draftRoad.points.length === 1) {
          Game.draftRoad.points.push(snapped);
          Game.hooks.showToast('〰️ 3-cü nöqtəyə (son nöqtə) toxunun');
        } else {
          Game.draftRoad.points.push(snapped);
          Game.draftRoad.hover = snapped;
          Game.draftRoad.readyToConfirm = true;
        }
      } else {
        Game.draftRoad = { points: [snapped], hover: snapped, readyToConfirm: false, dragHandle: 'drawing', validation: null };
      }
      updateDraftValidation();
    } else if (tool && tool.underground) {
      if (Game.draftUtil?.readyToConfirm) {
        if (Math.hypot(wp.x - Game.draftUtil.end.x, wp.y - Game.draftUtil.end.y) < 26) { Game.draftUtil.dragHandle = 'end'; return; }
        Game.isPanning = true;
        return;
      }
      Game.draftUtil = { start: wp, end: wp, readyToConfirm: false, validation: null, dragHandle: 'drawing' };
      updateDraftValidation();
    } else if (tool && tool.zoneType) {
      Game.isBuilding = true;
      if (paintZoneBrush(wp.x, wp.y, tool.zoneType)) Game.hooks.playSfx('build');
    } else if (tool && tool.id === 'bulldoze') {
      Game.isBuilding = true;
      if (bulldozeAt(wp.x, wp.y)) Game.hooks.playSfx('bulldoze');
    }
  } else if (Game.pointers.size === 2) {
    if (longPressTimer) { clearTimeout(longPressTimer); longPressTimer = null; }
    Game.isBuilding = false;
    Game.isPanning = false;
    if (Game.draftRoad) Game.draftRoad.dragHandle = null;
    if (Game.draftUtil) Game.draftUtil.dragHandle = null;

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
  }
}

function onPointerMove(e) {
  Game.lastPointer = { x: e.clientX, y: e.clientY };
  const wp = screenToWorld(e.clientX, e.clientY);
  Game.lastWorldPointer = wp;

  if (longPressTimer && Math.hypot(e.clientX - Game.pointerStart.x, e.clientY - Game.pointerStart.y) > 10) {
    clearTimeout(longPressTimer);
    longPressTimer = null;
  }

  // Handle building drag
  if (Game.draftBuilding && Game.isBuilding) {
    Game.draftBuilding.x = wp.x;
    Game.draftBuilding.y = wp.y;
    updateDraftValidation();
  }

  if (Game.draftUtil && Game.selectedTool?.underground) {
    const dr = Game.draftUtil;
    if (dr.dragHandle === 'end' || dr.dragHandle === 'drawing') {
      dr.end = wp;
      updateDraftValidation();
    }
  }

  if (Game.draftRoad && Game.selectedTool?.roadType) {
    const dr = Game.draftRoad;
    if (dr.dragHandle === 'start') {
      dr.points[0] = snapRoadPoint(wp.x, wp.y);
      updateDraftValidation();
    } else if (dr.dragHandle === 'ctrl' && dr.points.length >= 2) {
      dr.points[1] = snapRoadPoint(wp.x, wp.y);
      updateDraftValidation();
    } else if (dr.dragHandle === 'end') {
      const snapped = snapRoadPoint(wp.x, wp.y, dr.points[0]);
      dr.hover = snapped;
      if (Game.roadDrawMode === 'curved' && dr.points.length === 3) dr.points[2] = snapped;
      updateDraftValidation();
    } else if (!dr.readyToConfirm) {
      const anchor = dr.points[dr.points.length - 1];
      const snapped = snapRoadPoint(wp.x, wp.y, anchor);
      dr.hover = snapped;
      if (Game.roadDrawMode === 'freehand' && Game.pointers.has(e.pointerId)) {
        if (Math.hypot(snapped.x - anchor.x, snapped.y - anchor.y) > 45) dr.points.push(snapped);
      }
      updateDraftValidation();
    }
  }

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
    const tool = Game.selectedTool;
    if (Game.isPanning && Game.dragStartCam && Game.pointerStart) {
      Game.camera.x = Game.dragStartCam.x + (e.clientX - Game.pointerStart.x);
      Game.camera.y = Game.dragStartCam.y + (e.clientY - Game.pointerStart.y);
    } else if (Game.isBuilding && tool?.zoneType) {
      paintZoneBrush(wp.x, wp.y, tool.zoneType);
    } else if (Game.isBuilding && tool?.id === 'bulldoze') {
      bulldozeAt(wp.x, wp.y);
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
  if (longPressTimer) { clearTimeout(longPressTimer); longPressTimer = null; }

  if (Game.pointers.size === 0) {
    const wp = screenToWorld(e.clientX, e.clientY);
    const tool = Game.selectedTool;

    if (Game.draftBuilding) {
      Game.isBuilding = false;
    }

    if (Game.draftUtil && tool?.underground) {
      const dr = Game.draftUtil;
      if (dr.dragHandle === 'drawing') {
        dr.end = wp;
        if (Math.hypot(dr.end.x - dr.start.x, dr.end.y - dr.start.y) >= 16) {
          dr.readyToConfirm = true;
        } else {
          Game.draftUtil = null;
        }
      }
      if (Game.draftUtil) {
        Game.draftUtil.dragHandle = null;
        updateDraftValidation();
      }
    }

    if (Game.draftRoad && tool?.roadType) {
      const dr = Game.draftRoad;
      if (dr.dragHandle === 'drawing') {
        if (Game.roadDrawMode === 'straight') {
          const endPt = snapRoadPoint(wp.x, wp.y, dr.points[0]);
          dr.hover = endPt;
          if (Math.hypot(endPt.x - dr.points[0].x, endPt.y - dr.points[0].y) >= 22) {
            dr.readyToConfirm = true;
          } else { Game.draftRoad = null; }
        } else if (Game.roadDrawMode === 'freehand') {
          if (dr.points.length >= 2) dr.readyToConfirm = true;
          else Game.draftRoad = null;
        }
      }
      if (Game.draftRoad) {
        Game.draftRoad.dragHandle = null;
        updateDraftValidation();
      }
    }

    if (Game.isPanning && Game.pointerStart && !tool && !Game.draftBuilding) {
      const moved = Math.hypot(e.clientX - Game.pointerStart.x, e.clientY - Game.pointerStart.y);
      if (moved < 8) Game.hooks.showQueryInfo(wp.x, wp.y);
    }

    Game.isPanning = false;
    Game.isRotating = false;
    Game.isBuilding = false;
    Game.dragStartCam = null;
    Game.rotateStartMouse = null;
    Game.pinchMidWorld = null;
  }
}