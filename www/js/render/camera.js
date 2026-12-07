import { HALF_W, HALF_H, TILE_W, MIN_ZOOM, MAX_ZOOM, DEFAULT_PITCH, BASE_ISO_ANGLE } from '../core/config.js';
import { Game, clamp } from '../core/state.js';

export function gridToIso(gx, gy) {
  const cx = gx - HALF_W;
  const cy = gy - HALF_H;
  const theta = Game.camera.angle + BASE_ISO_ANGLE;
  const cosT = Math.cos(theta);
  const sinT = Math.sin(theta);
  const rx = cx * cosT - cy * sinT;
  const ry = cx * sinT + cy * cosT;
  const scaleX = TILE_W * 0.70710678;
  return {
    x: rx * scaleX,
    y: ry * scaleX * Game.camera.pitch
  };
}

export function isoToGrid(ix, iy) {
  const scaleX = TILE_W * 0.70710678;
  const rx = ix / scaleX;
  const ry = iy / (scaleX * Game.camera.pitch);
  const theta = -(Game.camera.angle + BASE_ISO_ANGLE);
  const cosT = Math.cos(theta);
  const sinT = Math.sin(theta);
  const cx = rx * cosT - ry * sinT;
  const cy = rx * sinT + ry * cosT;
  return {
    gx: cx + HALF_W,
    gy: cy + HALF_H
  };
}

export function isoToScreen(ix, iy) {
  const c = Game.camera;
  return {
    x: ix * c.zoom + c.x + Game.width * 0.5,
    y: iy * c.zoom + c.y + Game.height * 0.5
  };
}

export function screenToGrid(sx, sy) {
  const c = Game.camera;
  const ix = (sx - Game.width * 0.5 - c.x) / c.zoom;
  const iy = (sy - Game.height * 0.5 - c.y) / c.zoom;
  const g = isoToGrid(ix, iy);
  return { gx: Math.floor(g.gx), gy: Math.floor(g.gy) };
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

export function getTileCornersScreen(gx, gy, inset = 1.0) {
  const pad = (1 - inset) * 0.5;
  const x0 = gx + pad, x1 = gx + 1 - pad;
  const y0 = gy + pad, y1 = gy + 1 - pad;
  const p0 = gridToIso(x0, y0);
  const p1 = gridToIso(x1, y0);
  const p2 = gridToIso(x1, y1);
  const p3 = gridToIso(x0, y1);
  return [
    isoToScreen(p0.x, p0.y),
    isoToScreen(p1.x, p1.y),
    isoToScreen(p2.x, p2.y),
    isoToScreen(p3.x, p3.y)
  ];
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
  Game.camera.zoom = 0.95;
  Game.camera.x = 0;
  Game.camera.y = 30;
  updateCameraHUD();
  Game.hooks.showToast('🧭 Kamera standart bucağa sıfırlandı');
}