import { GRID_W, GRID_H, HALF_W, HALF_H, TILE_W, PIPE_COVERAGE_RADIUS, BASE_ISO_ANGLE, T, DIRS } from '../core/config.js';
import {
  Game, clamp, lerp, inBounds, tileAt, isRoad, isZone, isBuilding,
  isRoadIntersection, hasAdjacentRoad
} from '../core/state.js';
import { gridToIso, isoToScreen, screenToGrid, getTileCornersScreen } from './camera.js';
import { canPlaceTool } from '../world/map.js';

function drawQuad(ctx, pts, fill, stroke, lineWidth = 1) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  ctx.lineTo(pts[1].x, pts[1].y);
  ctx.lineTo(pts[2].x, pts[2].y);
  ctx.lineTo(pts[3].x, pts[3].y);
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lineWidth; ctx.stroke(); }
}

function drawBuilding(ctx, gx, gy, sx, sy, z, scaleFactor, height, colorTop, colorLeft, colorRight, windows) {
  const basePts = getTileCornersScreen(gx, gy, scaleFactor);
  const h = height * z;
  const topPts = basePts.map(p => ({ x: p.x, y: p.y - h }));

  const edges = [0, 1, 2, 3].map(i => {
    const j = (i + 1) % 4;
    return {
      i, j,
      avgY: (basePts[i].y + basePts[j].y) * 0.5,
      avgX: (basePts[i].x + basePts[j].x) * 0.5
    };
  });
  edges.sort((a, b) => b.avgY - a.avgY);
  const frontEdges = edges.slice(0, 2);

  for (const e of frontEdges) {
    const isLeftish = e.avgX < sx;
    ctx.beginPath();
    ctx.moveTo(basePts[e.i].x, basePts[e.i].y);
    ctx.lineTo(basePts[e.j].x, basePts[e.j].y);
    ctx.lineTo(topPts[e.j].x, topPts[e.j].y);
    ctx.lineTo(topPts[e.i].x, topPts[e.i].y);
    ctx.closePath();
    ctx.fillStyle = isLeftish ? colorLeft : colorRight;
    ctx.fill();

    if (windows && height >= 16 && z >= 0.45) {
      const rows = Math.floor(height / 9);
      ctx.fillStyle = 'rgba(254, 240, 138, 0.78)';
      const winSize = Math.max(1.5, 2.2 * z);
      for (let r = 0; r < rows; r++) {
        const ty = (r + 0.5) / rows;
        for (let c = 0; c < 2; c++) {
          const tx = (c + 1) / 3;
          const bx = lerp(basePts[e.i].x, basePts[e.j].x, tx);
          const by = lerp(basePts[e.i].y, basePts[e.j].y, tx);
          const wy = by - h * (0.18 + ty * 0.68);
          ctx.fillRect(bx - winSize * 0.5, wy, winSize, winSize * 1.2);
        }
      }
    }
  }

  drawQuad(ctx, topPts, colorTop, 'rgba(255,255,255,0.12)', Math.max(0.5, 0.8 * z));
}

function drawTree(ctx, sx, sy, z, variant) {
  ctx.fillStyle = '#5a3a1e';
  ctx.fillRect(sx - 1 * z, sy - 4 * z, 2 * z, 6 * z);
  const radius = (4.5 + variant * 2.2) * z;
  ctx.fillStyle = variant > 0.5 ? '#2d6a3e' : '#3a8a4e';
  ctx.beginPath();
  ctx.arc(sx, sy - 6 * z - radius * 0.6, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.beginPath();
  ctx.arc(sx - radius * 0.3, sy - 7 * z - radius * 0.7, radius * 0.45, 0, Math.PI * 2);
  ctx.fill();
}

function drawRoadFlat(ctx, gx, gy, pts, sx, sy, z, tile) {
  const type = tile.type;
  const conn = tile.roadConn;
  const isAvenue = type === T.ROAD_AVENUE || type === T.ROAD_TREE_AVENUE;
  const isTreeRoad = type === T.ROAD_TREE_LOCAL || type === T.ROAD_TREE_AVENUE;
  const isOneWay = type === T.ROAD_ONEWAY;

  const edges = [];
  for (const d of DIRS) {
    if (conn & d.bit) {
      const edgeIso = gridToIso(gx + 0.5 + d.dx * 0.5, gy + 0.5 + d.dy * 0.5);
      const edgeScr = isoToScreen(edgeIso.x, edgeIso.y);
      edges.push({ dx: edgeScr.x - sx, dy: edgeScr.y - sy, bit: d.bit });
    }
  }

  if (edges.length === 2) {
    const sum = edges[0].bit + edges[1].bit;
    edges[0].isStraight = (sum === 17 || sum === 34 || sum === 68 || sum === 136);
  }

  ctx.save();
  ctx.translate(sx, sy);
  ctx.scale(1, Game.camera.pitch);

  function tracePath() {
    ctx.beginPath();
    if (edges.length === 0) {
      ctx.moveTo(0, 0); ctx.lineTo(0.1, 0);
    } else if (edges.length === 2 && edges[0].isStraight) {
      ctx.moveTo(edges[0].dx, edges[0].dy / Game.camera.pitch);
      ctx.lineTo(edges[1].dx, edges[1].dy / Game.camera.pitch);
    } else if (edges.length === 2) {
      ctx.moveTo(edges[0].dx, edges[0].dy / Game.camera.pitch);
      ctx.quadraticCurveTo(0, 0, edges[1].dx, edges[1].dy / Game.camera.pitch);
    } else {
      for (const e of edges) {
        ctx.moveTo(0, 0);
        ctx.lineTo(e.dx, e.dy / Game.camera.pitch);
      }
    }
  }

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (isTreeRoad) {
    tracePath();
    ctx.strokeStyle = '#2d7a47';
    ctx.lineWidth = (isAvenue ? 1.05 : 0.85) * TILE_W * z;
    ctx.stroke();
  }

  tracePath();
  ctx.strokeStyle = isAvenue ? '#222733' : '#333946';
  ctx.lineWidth = (isAvenue ? 0.75 : 0.5) * TILE_W * z;
  ctx.stroke();

  tracePath();
  ctx.strokeStyle = isAvenue ? 'rgba(250, 204, 21, 0.15)' : 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = Math.max(1, (isAvenue ? 1.5 : 1) * z);
  if (!isAvenue && !isOneWay) ctx.setLineDash([7 * z, 9 * z]);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  if (isOneWay) {
    const dir = DIRS[(tile.roadDir || 0) % 8];
    const pBackIso = gridToIso(gx + 0.5 - dir.dx * 0.22, gy + 0.5 - dir.dy * 0.22);
    const pTipIso = gridToIso(gx + 0.5 + dir.dx * 0.22, gy + 0.5 + dir.dy * 0.22);
    const perp = { dx: -dir.dy * 0.15, dy: dir.dx * 0.15 };
    const pLeftIso = gridToIso(gx + 0.5 + perp.dx, gy + 0.5 + perp.dy);
    const pRightIso = gridToIso(gx + 0.5 - perp.dx, gy + 0.5 - perp.dy);

    const pTip = isoToScreen(pTipIso.x, pTipIso.y);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
    ctx.lineWidth = Math.max(1.5, 2 * z);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(isoToScreen(pBackIso.x, pBackIso.y).x, isoToScreen(pBackIso.x, pBackIso.y).y);
    ctx.lineTo(pTip.x, pTip.y);
    ctx.moveTo(isoToScreen(pLeftIso.x, pLeftIso.y).x, isoToScreen(pLeftIso.x, pLeftIso.y).y);
    ctx.lineTo(pTip.x, pTip.y);
    ctx.lineTo(isoToScreen(pRightIso.x, pRightIso.y).x, isoToScreen(pRightIso.x, pRightIso.y).y);
    ctx.stroke();
  }
}

function drawRoadTrees(ctx, gx, gy, z, tile) {
  if (z <= 0.48) return;
  const isAvenue = tile.type === T.ROAD_TREE_AVENUE;
  const treeOffsets = isAvenue
    ? [{ dx: 0.14, dy: 0.14 }, { dx: 0.86, dy: 0.86 }, { dx: 0.5, dy: 0.5 }]
    : [{ dx: 0.14, dy: 0.14 }, { dx: 0.86, dy: 0.86 }];
  for (const off of treeOffsets) {
    const tIso = gridToIso(gx + off.dx, gy + off.dy);
    const tScr = isoToScreen(tIso.x, tIso.y);
    ctx.fillStyle = '#5a3a1e';
    ctx.fillRect(tScr.x - 0.8 * z, tScr.y - 2.5 * z, 1.6 * z, 3.5 * z);
    ctx.fillStyle = isAvenue ? '#10b981' : '#22c55e';
    ctx.beginPath();
    ctx.arc(tScr.x, tScr.y - 4.2 * z, 2.5 * z, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawRoundaboutFlat(ctx, sx, sy, z) {
  const rx = TILE_W * 0.44 * z;
  const ry = rx * Game.camera.pitch;

  ctx.fillStyle = '#222733';
  ctx.beginPath();
  ctx.ellipse(sx, sy, rx * 1.15, ry * 1.15, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#475569';
  ctx.beginPath();
  ctx.ellipse(sx, sy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#1e2430';
  ctx.beginPath();
  ctx.ellipse(sx, sy, rx * 0.90, ry * 0.90, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
  ctx.lineWidth = Math.max(1.2, 1.6 * z);
  const spin = -Game.animTime * 1.4;
  for (let i = 0; i < 4; i++) {
    const a = spin + i * (Math.PI * 0.5);
    const arcLen = 0.38;
    ctx.beginPath();
    ctx.ellipse(sx, sy, rx * 0.68, ry * 0.68, 0, a - arcLen, a);
    ctx.stroke();

    const tipX = sx + Math.cos(a - arcLen) * rx * 0.68;
    const tipY = sy + Math.sin(a - arcLen) * ry * 0.68;
    ctx.fillStyle = 'rgba(56, 189, 248, 0.4)';
    ctx.beginPath();
    ctx.arc(tipX, tipY, Math.max(1.3, 1.8 * z), 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = '#22c55e';
  ctx.beginPath();
  ctx.ellipse(sx, sy, rx * 0.42, ry * 0.42, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.1)';
  ctx.lineWidth = Math.max(1, 1.2 * z);
  ctx.stroke();
}

function drawRoundaboutTrees(ctx, sx, sy, z) {
  ctx.fillStyle = '#facc15';
  ctx.beginPath();
  ctx.arc(sx, sy - 1.5 * z, 2.2 * z, 0, Math.PI * 2);
  ctx.fill();
}

function drawHighwayExit(ctx, gx, gy, pts, z) {
  drawQuad(ctx, pts, '#181c26', 'rgba(250,204,21,0.3)', 1);
  const topMid = isoToScreen(gridToIso(gx + 0.5, gy).x, gridToIso(gx + 0.5, gy).y);
  const botMid = isoToScreen(gridToIso(gx + 0.5, gy + 1).x, gridToIso(gx + 0.5, gy + 1).y);
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = Math.max(1.5, 2 * z);
  ctx.beginPath();
  ctx.moveTo(topMid.x, topMid.y);
  ctx.lineTo(botMid.x, botMid.y);
  ctx.stroke();
}

function drawZone(ctx, gx, gy, zoneType, z) {
  const colors = {
    [T.ZONE_R]: 'rgba(74, 222, 128, 0.34)',
    [T.ZONE_C]: 'rgba(96, 165, 250, 0.34)',
    [T.ZONE_I]: 'rgba(250, 204, 21, 0.34)'
  };
  const borders = {
    [T.ZONE_R]: 'rgba(74, 222, 128, 0.85)',
    [T.ZONE_C]: 'rgba(96, 165, 250, 0.85)',
    [T.ZONE_I]: 'rgba(250, 204, 21, 0.85)'
  };
  drawQuad(ctx, getTileCornersScreen(gx, gy, 0.90), colors[zoneType], borders[zoneType], Math.max(1, 1.2 * z));
}

function drawResidential(ctx, gx, gy, sx, sy, z, level) {
  const heights = [0, 14, 26, 42];
  const h = heights[level] || 14;
  const palettes = [
    ['#86efac', '#22c55e', '#16a34a'],
    ['#6ee7b7', '#10b981', '#059669'],
    ['#bbf7d0', '#4ade80', '#15803d']
  ];
  const c = palettes[clamp(level - 1, 0, 2)];
  drawBuilding(ctx, gx, gy, sx, sy, z, 0.72, h, c[0], c[1], c[2], level >= 2);
}

function drawCommercial(ctx, gx, gy, sx, sy, z, level) {
  const heights = [0, 16, 30, 50];
  const h = heights[level] || 16;
  const palettes = [
    ['#93c5fd', '#3b82f6', '#2563eb'],
    ['#7dd3fc', '#0ea5e9', '#0284c7'],
    ['#bae6fd', '#38bdf8', '#0369a1']
  ];
  const c = palettes[clamp(level - 1, 0, 2)];
  drawBuilding(ctx, gx, gy, sx, sy, z, 0.74, h, c[0], c[1], c[2], level >= 2);
  if (level >= 2) {
    ctx.fillStyle = 'rgba(250, 204, 21, 0.92)';
    ctx.fillRect(sx - 4 * z, sy - (h + 4) * z, 8 * z, 3 * z);
  }
}

function drawIndustrial(ctx, gx, gy, sx, sy, z, level) {
  const heights = [0, 12, 20, 28];
  const h = heights[level] || 12;
  const palettes = [
    ['#fde68a', '#eab308', '#ca8a04'],
    ['#fcd34d', '#f59e0b', '#d97706'],
    ['#fef08a', '#facc15', '#a16207']
  ];
  const c = palettes[clamp(level - 1, 0, 2)];
  drawBuilding(ctx, gx, gy, sx, sy, z, 0.80, h, c[0], c[1], c[2], false);
  ctx.fillStyle = '#57534e';
  ctx.fillRect(sx + 6 * z, sy - (h + 10) * z, 3.5 * z, 11 * z);
  ctx.fillStyle = 'rgba(200, 200, 200, 0.45)';
  const t = Game.animTime * 2.2;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(sx + 7.5 * z + Math.sin(t + i) * 2 * z, sy - (h + 13 + i * 4) * z, (1.8 + i * 0.7) * z, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawWindTurbine(ctx, sx, sy, z) {
  ctx.fillStyle = '#e5e7eb';
  ctx.fillRect(sx - 1.2 * z, sy - 22 * z, 2.4 * z, 23 * z);
  ctx.fillStyle = '#d1d5db';
  ctx.beginPath();
  ctx.arc(sx, sy - 22 * z, 2.2 * z, 0, Math.PI * 2);
  ctx.fill();
  const angle = Game.animTime * (Game.speed > 0 ? 2.4 : 0);
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = Math.max(1.2, 2 * z);
  for (let i = 0; i < 3; i++) {
    const a = angle + i * (Math.PI * 2 / 3);
    ctx.beginPath();
    ctx.moveTo(sx, sy - 22 * z);
    ctx.lineTo(sx + Math.cos(a) * 12 * z, sy - 22 * z + Math.sin(a) * 12 * z);
    ctx.stroke();
  }
}

function drawCoalPlant(ctx, gx, gy, sx, sy, z) {
  drawBuilding(ctx, gx, gy, sx, sy, z, 0.82, 22, '#78716c', '#57534e', '#44403c', false);
  ctx.fillStyle = '#44403c';
  ctx.fillRect(sx - 9 * z, sy - 36 * z, 4 * z, 18 * z);
  ctx.fillRect(sx + 5 * z, sy - 36 * z, 4 * z, 18 * z);
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(sx - 9 * z, sy - 32 * z, 4 * z, 2 * z);
  ctx.fillRect(sx + 5 * z, sy - 32 * z, 4 * z, 2 * z);
  const t = Game.animTime * 2.0;
  ctx.fillStyle = 'rgba(110, 110, 110, 0.55)';
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.arc(sx - 7 * z + Math.sin(t + i) * 3 * z, sy - (40 + i * 5) * z, (2.5 + i * 0.8) * z, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(sx + 7 * z + Math.cos(t + i) * 3 * z, sy - (40 + i * 5) * z, (2.5 + i * 0.8) * z, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawWaterPump(ctx, gx, gy, sx, sy, z) {
  drawBuilding(ctx, gx, gy, sx, sy, z, 0.65, 11, '#60a5fa', '#2563eb', '#1e40af', false);
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(sx + 6 * z, sy - 6 * z, 9 * z, 3 * z);
  ctx.strokeStyle = '#e0f2fe';
  ctx.lineWidth = Math.max(1.2, 1.8 * z);
  ctx.beginPath();
  ctx.arc(sx - 5 * z, sy - 8 * z, 4 * z, 0, Math.PI * 2);
  ctx.stroke();
}

function drawSewagePlant(ctx, gx, gy, sx, sy, z) {
  drawBuilding(ctx, gx, gy, sx, sy, z, 0.78, 12, '#34d399', '#059669', '#065f46', false);
  ctx.fillStyle = '#0f766e';
  ctx.beginPath();
  ctx.ellipse(sx - 4 * z, sy - 13 * z, 6 * z, 3.5 * z, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#a7f3d0';
  ctx.lineWidth = Math.max(1, 1.2 * z);
  ctx.stroke();
}

function drawBusStopShelter(ctx, sx, sy, z) {
  ctx.fillStyle = 'rgba(250, 204, 21, 0.92)';
  ctx.fillRect(sx - 7 * z, sy - 9 * z, 14 * z, 2.5 * z);
  ctx.fillStyle = '#78716c';
  ctx.fillRect(sx - 6 * z, sy - 6.5 * z, 1.2 * z, 7 * z);
  ctx.fillRect(sx + 5 * z, sy - 6.5 * z, 1.2 * z, 7 * z);
  ctx.fillStyle = '#3b82f6';
  ctx.fillRect(sx + 8 * z, sy - 14 * z, 2 * z, 10 * z);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(sx + 7 * z, sy - 16 * z, 4 * z, 4 * z);
}

function drawParkFlat(ctx, gx, gy) {
  drawQuad(ctx, getTileCornersScreen(gx, gy, 0.92), 'rgba(74, 222, 128, 0.36)', 'rgba(134, 239, 172, 0.45)', 1);
}

function drawParkTrees(ctx, sx, sy, z, variant) {
  const positions = [
    { x: -7, y: -2 }, { x: 6, y: -4 }, { x: 0, y: 4 }, { x: -3, y: -7 }
  ];
  const count = 2 + Math.floor(variant * 3);
  for (let i = 0; i < count && i < positions.length; i++) {
    const p = positions[i];
    ctx.fillStyle = '#5a3a1e';
    ctx.fillRect(sx + p.x * z, sy + (p.y - 3) * z, 1.5 * z, 4 * z);
    ctx.fillStyle = '#22c55e';
    ctx.beginPath();
    ctx.arc(sx + (p.x + 0.75) * z, sy + (p.y - 5) * z, 3.2 * z, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawSchool(ctx, gx, gy, sx, sy, z) {
  drawBuilding(ctx, gx, gy, sx, sy, z, 0.76, 18, '#fbbf24', '#d97706', '#b45309', true);
  ctx.fillStyle = '#78716c';
  ctx.fillRect(sx + 8 * z, sy - 25 * z, 1.2 * z, 10 * z);
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(sx + 9.2 * z, sy - 25 * z, 5 * z, 3 * z);
}

function drawUndergroundNetwork(ctx, gx, gy, sx, sy, z, tile) {
  const activePipe = Game.pipeActive[gy][gx];
  const activeCable = Game.cableActive[gy][gx];

  if (tile.hasPipe) {
    ctx.strokeStyle = activePipe ? '#22d3ee' : '#0e7490';
    ctx.lineWidth = Math.max(2.5, 4 * z);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(sx, sy, 3.2 * z, 0, Math.PI * 2);
    ctx.stroke();

    for (const d of DIRS) {
      const n = tileAt(gx + d.dx, gy + d.dy);
      if (n && (n.hasPipe || n.type === T.WATER_PUMP || n.type === T.SEWAGE_PLANT)) {
        const edgeIso = gridToIso(gx + 0.5 + d.dx * 0.5, gy + 0.5 + d.dy * 0.5);
        const edgeScr = isoToScreen(edgeIso.x, edgeIso.y);
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(edgeScr.x, edgeScr.y);
        ctx.stroke();
      }
    }
  }

  if (tile.hasCable) {
    const offY = tile.hasPipe ? -3 * z : 0;
    ctx.strokeStyle = activeCable ? '#facc15' : '#854d0e';
    ctx.lineWidth = Math.max(1.8, 2.4 * z);
    ctx.setLineDash([4 * z, 3 * z]);
    for (const d of DIRS) {
      const n = tileAt(gx + d.dx, gy + d.dy);
      if (n && (n.hasCable || n.type === T.POWER_WIND || n.type === T.POWER_COAL || isZone(n.type) || isBuilding(n.type))) {
        const edgeIso = gridToIso(gx + 0.5 + d.dx * 0.5, gy + 0.5 + d.dy * 0.5);
        const edgeScr = isoToScreen(edgeIso.x, edgeIso.y);
        ctx.beginPath();
        ctx.moveTo(sx, sy + offY);
        ctx.lineTo(edgeScr.x, edgeScr.y + offY);
        ctx.stroke();
      }
    }
    ctx.setLineDash([]);
    ctx.fillStyle = activeCable ? '#fef08a' : '#a16207';
    ctx.beginPath();
    ctx.arc(sx, sy + offY, 2.2 * z, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawStatusBadge(ctx, sx, sy, z, icons) {
  if (!icons.length || z < 0.5) return;
  const text = icons.join('');
  const padX = 5 * z;
  const h = 15 * z;
  ctx.font = `bold ${Math.round(10 * z)}px sans-serif`;
  const w = ctx.measureText(text).width + padX * 2;
  const by = sy - 30 * z + Math.sin(Game.animTime * 4) * 2 * z;

  ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
  ctx.strokeStyle = 'rgba(248, 113, 113, 0.85)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(sx - w * 0.5, by - h * 0.5, w, h, 4 * z);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#fca5a5';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, sx, by + 0.5 * z);
}

function drawOverlay(ctx, pts, value, mode) {
  let color = null;
  if (mode === 'traffic') {
    if (value < 0.3) color = 'rgba(74, 222, 128, 0.42)';
    else if (value < 0.7) color = 'rgba(250, 204, 21, 0.52)';
    else color = 'rgba(239, 68, 68, 0.65)';
  } else if (mode === 'pollution') {
    const a = clamp(value / 100, 0, 0.72);
    if (a > 0.02) color = `rgba(168, 85, 247, ${a})`;
  } else if (mode === 'landvalue') {
    const v = clamp(value / 100, 0, 1);
    const r = Math.floor(lerp(80, 250, v));
    const g = Math.floor(lerp(110, 215, v));
    const b = Math.floor(lerp(220, 90, v));
    color = `rgba(${r}, ${g}, ${b}, 0.48)`;
  }
  if (color) drawQuad(ctx, pts, color);
}

function drawVehicle(ctx, x, y, z, color) {
  const w = 5 * z, h = 3 * z;
  ctx.fillStyle = color;
  ctx.fillRect(x - w * 0.5, y - h * 0.5, w, h);
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillRect(x - w * 0.25, y - h * 0.25, w * 0.3, h * 0.4);
}

export function render() {
  const ctx = Game.ctx;
  const W = Game.width, H = Game.height;
  const z = Game.camera.zoom;
  const ug = Game.undergroundMode;

  ctx.clearRect(0, 0, W, H);

  const theta = Game.camera.angle + BASE_ISO_ANGLE;
  const cosT = Math.cos(theta);
  const sinT = Math.sin(theta);

  const visibleTiles = [];
  for (let y = 0; y < GRID_H; y++) {
    for (let x = 0; x < GRID_W; x++) {
      const centerIso = gridToIso(x + 0.5, y + 0.5);
      const scr = isoToScreen(centerIso.x, centerIso.y);
      if (scr.x < -TILE_W * 2 * z || scr.x > W + TILE_W * 2 * z ||
          scr.y < -TILE_W * 3 * z || scr.y > H + TILE_W * 2 * z) {
        continue;
      }
      const cx = (x + 0.5) - HALF_W;
      const cy = (y + 0.5) - HALF_H;
      const depth = cx * sinT + cy * cosT;
      visibleTiles.push({ x, y, scr, depth });
    }
  }
  visibleTiles.sort((a, b) => a.depth - b.depth);

  ctx.save();

  // SPLINE RIVER BACKGROUND
  const c = Game.camera;
  ctx.save();
  ctx.translate(Game.width * 0.5 + c.x, Game.height * 0.5 + c.y);
  ctx.scale(1, c.pitch);
  ctx.beginPath();
  for (let y = -2; y <= GRID_H + 2; y += 0.5) {
    const rx = GRID_W * 0.34 + Math.sin(y * 0.32) * 3 + Math.cos(y * 0.14) * 2;
    const pIso = gridToIso(rx, y);
    const pFlatX = pIso.x * c.zoom;
    const pFlatY = (pIso.y / c.pitch) * c.zoom;
    if (y === -2) ctx.moveTo(pFlatX, pFlatY);
    else ctx.lineTo(pFlatX, pFlatY);
  }
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  ctx.strokeStyle = ug ? '#3b3328' : '#d4a574';
  ctx.lineWidth = 4.2 * TILE_W * z * 0.707;
  ctx.stroke();

  ctx.strokeStyle = ug ? '#0c2442' : '#1e40af';
  ctx.lineWidth = 2.6 * TILE_W * z * 0.707;
  ctx.stroke();

  if (!ug && z > 0.55) {
    ctx.strokeStyle = 'rgba(147, 197, 253, 0.15)';
    ctx.lineWidth = Math.max(1, 1.5 * z);
    ctx.setLineDash([20 * z, 15 * z]);
    ctx.lineDashOffset = -Game.animTime * 18 * z;
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();

  // PASS 1: GROUND & FLAT SURFACES
  for (const item of visibleTiles) {
    const { x, y, scr } = item;
    const tile = Game.map[y][x];
    const pts = getTileCornersScreen(x, y, 1.0);

    ctx.globalAlpha = ug ? 0.35 : 1.0;
    if (tile.type !== T.WATER && tile.type !== T.SAND) {
      const shade = 0.86 + tile.variant * 0.14;
      const r = Math.floor((ug ? 14 : 34) * shade);
      const g = Math.floor((ug ? 26 : 118) * shade);
      const b = Math.floor((ug ? 38 : 60) * shade);
      drawQuad(ctx, pts, `rgb(${r},${g},${b})`, ug ? 'rgba(56,189,248,0.08)' : 'rgba(0,0,0,0.06)', 0.5);
    }

    if (tile.hasPipe || tile.hasCable) {
      ctx.globalAlpha = ug ? 1.0 : 0.26;
      drawUndergroundNetwork(ctx, x, y, scr.x, scr.y, z, tile);
    }
    if (ug && Game.pipeActive[y][x]) {
      ctx.globalAlpha = 0.12;
      drawQuad(ctx, pts, '#22d3ee');
    }

    ctx.globalAlpha = ug ? 0.24 : 1.0;
    if (isRoad(tile.type) && tile.type !== T.BUS_STOP) {
      if (tile.type === T.ROUNDABOUT) drawRoundaboutFlat(ctx, scr.x, scr.y, z);
      else if (tile.type === T.HIGHWAY_EXIT) drawHighwayExit(ctx, x, y, pts, z);
      else drawRoadFlat(ctx, x, y, pts, scr.x, scr.y, z, tile);
    } else if (tile.type === T.BUS_STOP) {
      drawRoadFlat(ctx, x, y, pts, scr.x, scr.y, z, tile);
    } else if (isZone(tile.type)) {
      drawZone(ctx, x, y, tile.type, z);
    } else if (tile.type === T.PARK) {
      drawParkFlat(ctx, x, y);
    }

    if (Game.overlay) {
      if (Game.overlay === 'traffic' && isRoad(tile.type)) {
        drawOverlay(ctx, pts, tile.traffic, 'traffic');
      } else if (Game.overlay === 'pollution') {
        drawOverlay(ctx, pts, Game.pollution[y][x], 'pollution');
      } else if (Game.overlay === 'landvalue') {
        drawOverlay(ctx, pts, Game.landValue[y][x], 'landvalue');
      }
    }
  }

  // PASS 2: TALL OBJECTS
  const tallObjects = [];
  for (const item of visibleTiles) {
    const { x, y, scr, depth } = item;
    const tile = Game.map[y][x];
    if (tile.type === T.TREE) tallObjects.push({ type: 'tree', x, y, scr, depth, tile });
    else if ([T.BUILDING_R, T.BUILDING_C, T.BUILDING_I, T.POWER_WIND, T.POWER_COAL,
              T.WATER_PUMP, T.SEWAGE_PLANT, T.SCHOOL].includes(tile.type)) {
      tallObjects.push({ type: 'building', x, y, scr, depth, tile });
    }
    else if (tile.type === T.PARK) tallObjects.push({ type: 'parkTrees', x, y, scr, depth, tile });
    else if (tile.type === T.ROAD_TREE_LOCAL || tile.type === T.ROAD_TREE_AVENUE) tallObjects.push({ type: 'roadTrees', x, y, scr, depth, tile });
    else if (tile.type === T.BUS_STOP) tallObjects.push({ type: 'busStop', x, y, scr, depth, tile });
    else if (tile.type === T.ROUNDABOUT) tallObjects.push({ type: 'roundaboutTrees', x, y, scr, depth, tile });
  }

  if (!ug) {
    for (const v of Game.vehicles) {
      let gx = lerp(v.px, v.x, v.progress) + 0.5;
      let gy = lerp(v.py, v.y, v.progress) + 0.5;
      if (v.inRoundabout) {
        const orbitAngle = v.orbitStart - v.progress * Math.PI * 1.25;
        gx = v.x + 0.5 + Math.cos(orbitAngle) * 0.28;
        gy = v.y + 0.5 + Math.sin(orbitAngle) * 0.28;
      }
      const depth = (gx - HALF_W) * sinT + (gy - HALF_H) * cosT;
      const iso = gridToIso(gx, gy);
      const scr = isoToScreen(iso.x, iso.y);
      tallObjects.push({ type: 'vehicle', scr, depth, v });
    }
  }

  tallObjects.sort((a, b) => a.depth - b.depth);

  ctx.globalAlpha = ug ? 0.24 : 1.0;
  for (const obj of tallObjects) {
    if (obj.type === 'tree') drawTree(ctx, obj.scr.x, obj.scr.y, z, obj.tile.variant);
    else if (obj.type === 'building') {
      const t = obj.tile;
      if (t.type === T.BUILDING_R) drawResidential(ctx, obj.x, obj.y, obj.scr.x, obj.scr.y, z, t.level);
      else if (t.type === T.BUILDING_C) drawCommercial(ctx, obj.x, obj.y, obj.scr.x, obj.scr.y, z, t.level);
      else if (t.type === T.BUILDING_I) drawIndustrial(ctx, obj.x, obj.y, obj.scr.x, obj.scr.y, z, t.level);
      else if (t.type === T.POWER_WIND) drawWindTurbine(ctx, obj.scr.x, obj.scr.y, z);
      else if (t.type === T.POWER_COAL) drawCoalPlant(ctx, obj.x, obj.y, obj.scr.x, obj.scr.y, z);
      else if (t.type === T.WATER_PUMP) drawWaterPump(ctx, obj.x, obj.y, obj.scr.x, obj.scr.y, z);
      else if (t.type === T.SEWAGE_PLANT) drawSewagePlant(ctx, obj.x, obj.y, obj.scr.x, obj.scr.y, z);
      else if (t.type === T.SCHOOL) drawSchool(ctx, obj.x, obj.y, obj.scr.x, obj.scr.y, z);

      if (!ug) {
        const alerts = [];
        if (!hasAdjacentRoad(obj.x, obj.y)) alerts.push('🛣️');
        if (!Game.powered[obj.y][obj.x]) alerts.push('⚡');
        if (!Game.watered[obj.y][obj.x]) alerts.push('💧');
        if (!Game.sewaged[obj.y][obj.x]) alerts.push('🚽');
        if (alerts.length > 0) drawStatusBadge(ctx, obj.scr.x, obj.scr.y, z, alerts);
      }
    }
    else if (obj.type === 'parkTrees') drawParkTrees(ctx, obj.scr.x, obj.scr.y, z, obj.tile.variant);
    else if (obj.type === 'roadTrees') drawRoadTrees(ctx, obj.x, obj.y, z, obj.tile);
    else if (obj.type === 'roundaboutTrees') drawRoundaboutTrees(ctx, obj.scr.x, obj.scr.y, z);
    else if (obj.type === 'busStop') drawBusStopShelter(ctx, obj.scr.x, obj.scr.y, z);
    else if (obj.type === 'vehicle') {
      ctx.globalAlpha = 1.0;
      drawVehicle(ctx, obj.scr.x, obj.scr.y, z, obj.v.color);
      ctx.globalAlpha = ug ? 0.24 : 1.0;
    }
  }

  // PASS 3: HIGHLIGHTS & HOVERS
  ctx.globalAlpha = 1.0;
  if (Game.selectedTool && Game.selectedTool.id === 'roundabout') {
    for (const item of visibleTiles) {
      if (isRoadIntersection(item.x, item.y)) {
        const pulse = 0.32 + 0.15 * Math.sin(Game.animTime * 5);
        drawQuad(ctx, getTileCornersScreen(item.x, item.y, 0.96), `rgba(56, 189, 248, ${pulse})`, 'rgba(250, 204, 21, 0.95)', Math.max(1.5, 2 * z));
      }
    }
  }

  if (Game.selectedTool && Game.lastPointer) {
    const g = screenToGrid(Game.lastPointer.x, Game.lastPointer.y);
    if (inBounds(g.gx, g.gy)) {
      const tool = Game.selectedTool;
      const previewRadius = tool.underground === 'pipe' ? PIPE_COVERAGE_RADIUS : (tool.radius || 0);
      if (previewRadius > 0) {
        for (let dy = -previewRadius; dy <= previewRadius; dy++) {
          for (let dx = -previewRadius; dx <= previewRadius; dx++) {
            const nx = g.gx + dx, ny = g.gy + dy;
            if (inBounds(nx, ny) && Math.hypot(dx, dy) <= previewRadius) {
              drawQuad(ctx, getTileCornersScreen(nx, ny, 0.95), 'rgba(34, 211, 238, 0.18)');
            }
          }
        }
      }

      const ok = tool.id === 'query' ? true : canPlaceTool(g.gx, g.gy, tool);
      const fill = ok ? 'rgba(125, 211, 252, 0.38)' : 'rgba(239, 68, 68, 0.38)';
      const border = ok ? 'rgba(125, 211, 252, 0.95)' : 'rgba(239, 68, 68, 0.95)';
      drawQuad(ctx, getTileCornersScreen(g.gx, g.gy, 0.98), fill, border, 1.5);
    }
  }

  ctx.restore();
}