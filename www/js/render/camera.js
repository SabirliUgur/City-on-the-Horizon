import { HALF_WORLD, UNIT_SCALE, MIN_ZOOM, MAX_ZOOM, DEFAULT_PITCH, BASE_ISO_ANGLE } from '../core/config.js';
import { Game, clamp, getElevationAt } from '../core/state.js';

export function worldToIso(wx, wy) {
  const cx = (wx - HALF_WORLD) * UNIT_SCALE;
  const cy = (wy - HALF_WORLD) * UNIT_SCALE;
  const theta = Game.camera.angle + BASE_ISO_ANGLE;
  const cosT = Math.cos(theta);
  const sinT = Math.sin(theta);
  const rx = cx * cosT - cy * sinT;
  const ry = cx * sinT + cy * cosT;
  return {
    x: rx * 0.70710678,
    y: ry * 0.70710678 * Game.camera.pitch
  };
}

export function isoToWorld(ix, iy) {
  const rx = ix / 0.70710678;
  const ry = iy / (0.70710678 * Game.camera.pitch);
  const theta = -(Game.camera.angle + BASE_ISO_ANGLE);
  const cosT = Math.cos(theta);
  const sinT = Math.sin(theta);
  const cx = rx * cosT - ry * sinT;
  const cy = rx * sinT + ry * cosT;
  return {
    x: cx / UNIT_SCALE + HALF_WORLD,
    y: cy / UNIT_SCALE + HALF_WORLD
  };
}

export function isoToScreen(ix, iy) {
  const c = Game.camera;
  return {
    x: ix * c.zoom + c.x + Game.width * 0.5,
    y: iy * c.zoom + c.y + Game.height * 0.5
  };
}

export function worldToScreen(wx, wy, elev = null) {
  const iso = worldToIso(wx, wy);
  const h = elev !== null ? elev : getElevationAt(wx, wy);
  return isoToScreen(iso.x, iso.y - h);
}

export function screenToWorld(sx, sy) {
  const c = Game.camera;
  const ix = (sx - Game.width * 0.5 - c.x) / c.zoom;
  const iy = (sy - Game.height * 0.5 - c.y) / c.zoom;
  const p0 = isoToWorld(ix, iy);
  const h0 = getElevationAt(p0.x, p0.y);
  const p1 = isoToWorld(ix, iy + h0);
  const h1 = getElevationAt(p1.x, p1.y);
  return isoToWorld(ix, iy + h1);
}

export function getWorldDepth(wx, wy) {
  const theta = Game.camera.angle + BASE_ISO_ANGLE;
  const cx = wx - HALF_WORLD;
  const cy = wy - HALF_WORLD;
  return cx * Math.sin(theta) + cy * Math.cos(theta);
}

export function getOrientedCornersScreen(wx, wy, w, d, angle, elev = null) {
  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);
  const hw = w * 0.5;
  const hd = d * 0.5;
  const baseElev = elev !== null ? elev : getElevationAt(wx, wy);
  return [
    worldToScreen(wx - hw * cosA + hd * sinA, wy - hw * sinA - hd * cosA, baseElev),
    worldToScreen(wx + hw * cosA + hd * sinA, wy + hw * sinA - hd * cosA, baseElev),
    worldToScreen(wx + hw * cosA - hd * sinA, wy + hw * sinA + hd * cosA, baseElev),
    worldToScreen(wx - hw * cosA - hd * sinA, wy - hw * sinA + hd * cosA, baseElev)
  ];
}

export function zoomAtPoint(newZoom, sx, sy) {
  newZoom = clamp(newZoom, MIN_ZOOM, MAX_ZOOM);
  const c = Game.camera;
  const wx = (sx - Game.width * 0.5 - c.x) / c.zoom;
  const wy = (sy - Game.height * 0.5 - c.y) / c.zoom;
  c.zoom = newZoom;
  c.x = sx - Game.width * 0.5 - wx * c.zoom;
  c.y = sy - Game.height * 0.5 - wy * c.zoom;
}

export function updateCameraHUD() {
  const deg = Math.round(((Game.camera.angle * 180 / Math.PI) % 360 + 360) % 360);
  const tiltDeg = Math.round(Math.asin(clamp(Game.camera.pitch, 0.2, 0.95)) * 180 / Math.PI);
  const angleText = document.getElementById('camAngleText');
  const needle = document.getElementById('compassNeedle');
  if (angleText) angleText.textContent = `${deg}° · ${tiltDeg}°`;
  if (needle) needle.style.transform = `rotate(${deg}deg)`;
}

export function resetCameraOrientation() {
  Game.camera.angle = 0;
  Game.camera.pitch = DEFAULT_PITCH;
  Game.camera.zoom = 0.92;
  Game.camera.x = 0;
  Game.camera.y = 20;
  updateCameraHUD();
  Game.hooks.showToast('🧭 Kamera standart bucağa sıfırlandı');
}