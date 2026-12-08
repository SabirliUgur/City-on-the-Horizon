import { evalQuadBezier, getPointAlongSamples } from '../world/roads.js';
import {
  WORLD_SIZE, UNIT_SCALE, PIPE_COVERAGE_RADIUS, ROUNDABOUT_RADIUS,
  ROAD_SPECS, BUILDING_SPECS
} from '../core/config.js';
import {
  Game, clamp, lerp, riverCenterX, getElevationAt, getNightFactor,
  getNodeById, getConnectedSegments, getPollutionAt, getLandValueAt
} from '../core/state.js';
import {
  worldToScreen, getWorldDepth, getOrientedCornersScreen
} from './camera.js';

function drawPoly(ctx, pts, fill, stroke, lineWidth = 1) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lineWidth; ctx.stroke(); }
}

function drawGroundShadow(ctx, wx, wy, w, d, angle, baseElev) {
  if (Game.undergroundMode) return;
  const nf = getNightFactor();
  if (nf > 0.7) return;
  const shadowPts = getOrientedCornersScreen(wx + 4, wy + 5, w * 1.04, d * 1.04, angle, baseElev);
  drawPoly(ctx, shadowPts, `rgba(6, 12, 18, ${(0.28 * (1 - nf)).toFixed(2)})`);
}

function drawOrientedBox(ctx, wx, wy, w, d, angle, h, colorTop, colorLeft, colorRight, styleOpts = {}, elev = null) {
  const z = Game.camera.zoom;
  const nf = getNightFactor();
  const baseElev = elev !== null ? elev : getElevationAt(wx, wy);
  if (styleOpts.shadow !== false) {
    drawGroundShadow(ctx, wx, wy, w, d, angle, baseElev);
  }

  const basePts = getOrientedCornersScreen(wx, wy, w, d, angle, baseElev);
  const topPts = basePts.map(p => ({ x: p.x, y: p.y - h * z }));
  const centerScr = worldToScreen(wx, wy, baseElev);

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
    const isLeftish = e.avgX < centerScr.x;
    ctx.beginPath();
    ctx.moveTo(basePts[e.i].x, basePts[e.i].y);
    ctx.lineTo(basePts[e.j].x, basePts[e.j].y);
    ctx.lineTo(topPts[e.j].x, topPts[e.j].y);
    ctx.lineTo(topPts[e.i].x, topPts[e.i].y);
    ctx.closePath();
    ctx.fillStyle = isLeftish ? colorLeft : colorRight;
    ctx.fill();

    if (styleOpts.windows && h >= 15 && z >= 0.45) {
      const rows = Math.floor(h / 8.5);
      const glassBase = styleOpts.realistic ? 'rgba(254, 240, 138, ' : 'rgba(254, 240, 138, ';
      const modernGlass = styleOpts.realistic ? 'rgba(224, 242, 254, ' : 'rgba(186, 230, 253, ';
      
      let baseAlpha = styleOpts.glassTower ? 0.72 : 0.85;
      if (nf > 0.25) baseAlpha = 0.96;
      ctx.fillStyle = (styleOpts.glassTower ? modernGlass : glassBase) + baseAlpha + ')';
      
      const winSize = Math.max(1.5, 2.2 * z);
      for (let r = 0; r < rows; r++) {
        const ty = (r + 0.5) / rows;
        for (let c = 0; c < 3; c++) {
          const tx = (c + 1) / 4;
          const bx = lerp(basePts[e.i].x, basePts[e.j].x, tx);
          const by = lerp(basePts[e.i].y, basePts[e.j].y, tx);
          const wy2 = by - h * z * (0.16 + ty * 0.72);
          ctx.fillRect(bx - winSize * 0.5, wy2, winSize, winSize * 1.15);
        }
      }
    }
  }

  if (styleOpts.pitchedRoof) {
    const ridgeA = { x: (topPts[0].x + topPts[3].x) * 0.5, y: (topPts[0].y + topPts[3].y) * 0.5 - 6.5 * z };
    const ridgeB = { x: (topPts[1].x + topPts[2].x) * 0.5, y: (topPts[1].y + topPts[2].y) * 0.5 - 6.5 * z };
    drawPoly(ctx, [topPts[0], topPts[1], ridgeB, ridgeA], colorTop);
    drawPoly(ctx, [topPts[3], topPts[2], ridgeB, ridgeA], colorLeft);
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = Math.max(0.8, 1.1 * z);
    ctx.beginPath(); ctx.moveTo(ridgeA.x, ridgeA.y); ctx.lineTo(ridgeB.x, ridgeB.y); ctx.stroke();
  } else {
    drawPoly(ctx, topPts, colorTop, 'rgba(255,255,255,0.18)', Math.max(0.5, 0.8 * z));
    if (styleOpts.spire) {
      const roofMidY = (topPts[0].y + topPts[2].y) * 0.5;
      const roofMidX = (topPts[0].x + topPts[2].x) * 0.5;
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = Math.max(1.2, 1.6 * z);
      ctx.beginPath(); ctx.moveTo(roofMidX, roofMidY); ctx.lineTo(roofMidX, roofMidY - 12 * z); ctx.stroke();
      ctx.fillStyle = '#ef4444';
      ctx.beginPath(); ctx.arc(roofMidX, roofMidY - 12.5 * z, 1.6 * z, 0, Math.PI * 2); ctx.fill();
    }
  }
}

function drawTreeAt(ctx, wx, wy, r, variant) {
  const z = Game.camera.zoom;
  const scr = worldToScreen(wx, wy);
  ctx.fillStyle = 'rgba(6, 12, 18, 0.24)';
  ctx.beginPath();
  ctx.ellipse(scr.x + 2.5 * z, scr.y + 1 * z, r * 0.9 * z, r * 0.45 * z, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#5a3a1e';
  ctx.fillRect(scr.x - 1.1 * z, scr.y - 4.5 * z, 2.2 * z, 6.5 * z);
  const rad = r * z;
  ctx.fillStyle = variant > 0.5 ? '#2d6a3e' : '#3a8a4e';
  ctx.beginPath();
  ctx.arc(scr.x, scr.y - 6 * z - rad * 0.55, rad, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.beginPath();
  ctx.arc(scr.x - rad * 0.3, scr.y - 7 * z - rad * 0.65, rad * 0.45, 0, Math.PI * 2);
  ctx.fill();
}

function traceSamplesPath(ctx, samples, startIdx = 0, endIdx = null) {
  const last = endIdx !== null ? endIdx : samples.length - 1;
  ctx.beginPath();
  for (let i = startIdx; i <= last; i++) {
    const sp = samples[i];
    const p = worldToScreen(sp.x, sp.y, sp.elev);
    if (i === startIdx) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  }
}

function drawZebraCrosswalk(ctx, cx, cy, angle, asphaltWidth, elev) {
  const z = Game.camera.zoom;
  if (z < 0.55) return;
  const stripes = asphaltWidth >= 28 ? 5 : 4;
  const span = asphaltWidth * 0.76;
  const nx = -Math.sin(angle);
  const ny = Math.cos(angle);
  const tx = Math.cos(angle);
  const ty = Math.sin(angle);

  ctx.strokeStyle = 'rgba(248, 250, 252, 0.72)';
  ctx.lineWidth = Math.max(1.4, 2.2 * z);
  ctx.lineCap = 'butt';

  for (let i = 0; i < stripes; i++) {
    const off = -span * 0.5 + (i + 0.5) * (span / stripes);
    const sx = cx + nx * off;
    const sy = cy + ny * off;
    const p1 = worldToScreen(sx - tx * 3.2, sy - ty * 3.2, elev);
    const p2 = worldToScreen(sx + tx * 3.2, sy + ty * 3.2, elev);
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();
  }
}

function drawAllRoadsSeamless(ctx) {
  const z = Game.camera.zoom;
  const pxScale = UNIT_SCALE * z * 0.70710678;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (const seg of Game.segments) {
    if (!seg.samples || seg.samples.length < 2) continue;
    const spec = ROAD_SPECS[seg.type] || ROAD_SPECS.road_local;
    if (seg.isBridge) {
      for (let i = 2; i < seg.samples.length - 2; i += 4) {
        const sp = seg.samples[i];
        const pDeck = worldToScreen(sp.x, sp.y, sp.elev);
        const pWater = worldToScreen(sp.x, sp.y);
        ctx.fillStyle = '#475569';
        ctx.fillRect(pDeck.x - 2.5 * z, pDeck.y, 5 * z, Math.max(4, pWater.y - pDeck.y));
      }
      traceSamplesPath(ctx, seg.samples);
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = (spec.width + 6) * pxScale;
      ctx.stroke();
    } else if (spec.trees) {
      traceSamplesPath(ctx, seg.samples);
      ctx.strokeStyle = '#2d7a47';
      ctx.lineWidth = spec.width * pxScale;
      ctx.stroke();
    }
  }

  for (const seg of Game.segments) {
    if (!seg.samples || seg.samples.length < 2) continue;
    const spec = ROAD_SPECS[seg.type] || ROAD_SPECS.road_local;
    const asphaltW = spec.trees ? spec.width * 0.68 : spec.width;
    traceSamplesPath(ctx, seg.samples);
    ctx.strokeStyle = seg.type === 'highway' ? '#181d28' : (spec.lanes === 4 ? '#222733' : '#333946');
    ctx.lineWidth = asphaltW * pxScale;
    ctx.stroke();
  }

  for (const node of Game.nodes) {
    const conn = getConnectedSegments(node.id);
    if (node.isRoundabout) {
      drawRoundaboutFlat(ctx, node);
      continue;
    }
    if (conn.length < 2) continue;

    let maxW = 18;
    let isAve = false;
    for (const s of conn) {
      const spec = ROAD_SPECS[s.type] || ROAD_SPECS.road_local;
      const aw = spec.trees ? spec.width * 0.68 : spec.width;
      if (aw > maxW) maxW = aw;
      if (spec.lanes === 4) isAve = true;
    }
    const scr = worldToScreen(node.x, node.y);
    const rx = maxW * 0.54 * pxScale;
    const ry = rx * Game.camera.pitch;
    ctx.fillStyle = isAve ? '#222733' : '#333946';
    ctx.beginPath();
    ctx.ellipse(scr.x, scr.y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  for (const seg of Game.segments) {
    if (!seg.samples || seg.samples.length < 2) continue;
    const spec = ROAD_SPECS[seg.type] || ROAD_SPECS.road_local;
    const n0 = getNodeById(seg.startId);
    const n1 = getNodeById(seg.endId);
    const c0 = n0 ? getConnectedSegments(n0.id).length : 0;
    const c1 = n1 ? getConnectedSegments(n1.id).length : 0;

    const trimStartDist = (n0 && n0.isRoundabout) ? 14 : (c0 >= 3 ? 22 : 0);
    const trimEndDist = (n1 && n1.isRoundabout) ? 14 : (c1 >= 3 ? 22 : 0);

    const usable = seg.samples.filter(sp => sp.dist >= trimStartDist && sp.dist <= seg.length - trimEndDist);
    if (usable.length >= 2) {
      traceSamplesPath(ctx, usable);
      ctx.strokeStyle = seg.type === 'highway' || spec.lanes === 4
        ? 'rgba(250, 204, 21, 0.26)'
        : 'rgba(255, 255, 255, 0.18)';
      ctx.lineWidth = Math.max(1, 1.3 * z);
      if (spec.lanes === 2 && !spec.oneWay) ctx.setLineDash([7 * z, 9 * z]);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    if (spec.oneWay && seg.length > 42) {
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
      ctx.lineWidth = Math.max(1.4, 1.8 * z);
      for (let i = 2; i < seg.samples.length - 2; i += 3) {
        const sp = seg.samples[i];
        const cosA = Math.cos(sp.angle), sinA = Math.sin(sp.angle);
        const tip = worldToScreen(sp.x + cosA * 6, sp.y + sinA * 6, sp.elev);
        const back = worldToScreen(sp.x - cosA * 6, sp.y - sinA * 6, sp.elev);
        const left = worldToScreen(sp.x - sinA * 4, sp.y + cosA * 4, sp.elev);
        const right = worldToScreen(sp.x + sinA * 4, sp.y - cosA * 4, sp.elev);
        ctx.beginPath();
        ctx.moveTo(back.x, back.y); ctx.lineTo(tip.x, tip.y);
        ctx.moveTo(left.x, left.y); ctx.lineTo(tip.x, tip.y); ctx.lineTo(right.x, right.y);
        ctx.stroke();
      }
    }
  }

  for (const node of Game.nodes) {
    const conn = getConnectedSegments(node.id);
    const needsCrosswalk = node.isRoundabout ? conn.length >= 1 : conn.length >= 3;
    if (!needsCrosswalk) continue;

    for (const seg of conn) {
      if (seg.isBridge || seg.type === 'highway' || seg.length < 28) continue;
      const spec = ROAD_SPECS[seg.type] || ROAD_SPECS.road_local;
      const asphaltW = spec.trees ? spec.width * 0.68 : spec.width;
      const stepBack = node.isRoundabout ? 10 : Math.max(17, asphaltW * 0.62);
      const dAlong = seg.startId === node.id ? stepBack : (seg.length - stepBack);
      const pt = getPointAlongSamples(seg.samples, clamp(dAlong, 2, seg.length - 2));
      drawZebraCrosswalk(ctx, pt.x, pt.y, pt.angle, asphaltW, pt.elev);
    }
  }

  if (Game.overlay === 'traffic') {
    for (const seg of Game.segments) {
      if (!seg.samples || seg.samples.length < 2) continue;
      const spec = ROAD_SPECS[seg.type] || ROAD_SPECS.road_local;
      const asphaltW = spec.trees ? spec.width * 0.68 : spec.width;
      traceSamplesPath(ctx, seg.samples);
      ctx.strokeStyle = seg.traffic < 0.3 ? 'rgba(74, 222, 128, 0.55)'
        : seg.traffic < 0.7 ? 'rgba(250, 204, 21, 0.65)'
        : 'rgba(239, 68, 68, 0.78)';
      ctx.lineWidth = asphaltW * pxScale;
      ctx.stroke();
    }
  }

  ctx.restore();
}

function drawRoundaboutFlat(ctx, node) {
  const z = Game.camera.zoom;
  const scr = worldToScreen(node.x, node.y);
  const rx = ROUNDABOUT_RADIUS * UNIT_SCALE * z * 0.70710678;
  const ry = rx * Game.camera.pitch;

  ctx.fillStyle = '#222733';
  ctx.beginPath();
  ctx.ellipse(scr.x, scr.y, rx * 1.12, ry * 1.12, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#475569';
  ctx.beginPath();
  ctx.ellipse(scr.x, scr.y, rx * 0.96, ry * 0.96, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#1e2430';
  ctx.beginPath();
  ctx.ellipse(scr.x, scr.y, rx * 0.88, ry * 0.88, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(56, 189, 248, 0.28)';
  ctx.lineWidth = Math.max(1.2, 1.6 * z);
  const spin = -Game.animTime * 1.4;
  for (let i = 0; i < 4; i++) {
    const a = spin + i * (Math.PI * 0.5);
    ctx.beginPath();
    ctx.ellipse(scr.x, scr.y, rx * 0.68, ry * 0.68, 0, a - 0.38, a);
    ctx.stroke();
  }

  ctx.fillStyle = '#22c55e';
  ctx.beginPath();
  ctx.ellipse(scr.x, scr.y, rx * 0.42, ry * 0.42, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawStatusBadge(ctx, wx, wy, height, icons) {
  const z = Game.camera.zoom;
  if (!icons.length || z < 0.45) return;
  const scr = worldToScreen(wx, wy);
  const text = icons.join('');
  ctx.font = `bold ${Math.round(10 * z)}px sans-serif`;
  const w = ctx.measureText(text).width + 10 * z;
  const h = 15 * z;
  const by = scr.y - (height + 16) * z + Math.sin(Game.animTime * 4) * 2 * z;

  ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
  ctx.strokeStyle = 'rgba(248, 113, 113, 0.9)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.roundRect(scr.x - w * 0.5, by - h * 0.5, w, h, 4 * z);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#fca5a5';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, scr.x, by + 0.5 * z);
}

export function render() {
  const ctx = Game.ctx;
  const W = Game.width, H = Game.height;
  const z = Game.camera.zoom;
  const ug = Game.undergroundMode;
  const cam = Game.camera;
  const nf = getNightFactor();

  ctx.clearRect(0, 0, W, H);

  // 1. HORIZON TERRAIN
  const EXT = 1400;
  const outerCorners = [
    worldToScreen(-EXT, -EXT, 18),
    worldToScreen(WORLD_SIZE + EXT, -EXT, 22),
    worldToScreen(WORLD_SIZE + EXT, WORLD_SIZE + EXT, 4),
    worldToScreen(-EXT, WORLD_SIZE + EXT, 6)
  ];
  drawPoly(ctx, outerCorners, ug ? '#08101c' : '#19542c');

  const worldCorners = [
    worldToScreen(0, 0),
    worldToScreen(WORLD_SIZE, 0),
    worldToScreen(WORLD_SIZE, WORLD_SIZE),
    worldToScreen(0, WORLD_SIZE)
  ];
  drawPoly(ctx, worldCorners, ug ? '#0c1624' : '#23753d');

  const step = 120;
  for (let y = -240; y < WORLD_SIZE + 240; y += step) {
    for (let x = -240; x < WORLD_SIZE + 240; x += step) {
      const h = getElevationAt(x + step * 0.5, y + step * 0.5);
      const pts = [
        worldToScreen(x, y),
        worldToScreen(x + step, y),
        worldToScreen(x + step, y + step),
        worldToScreen(x, y + step)
      ];
      if (!ug) {
        if (Game.overlay === 'terrain') {
          const t = clamp((h - 2) / 28, 0, 1);
          const r = Math.floor(lerp(34, 217, t));
          const g = Math.floor(lerp(139, 119, t));
          const b = Math.floor(lerp(68, 54, t));
          drawPoly(ctx, pts, `rgba(${r}, ${g}, ${b}, 0.55)`, 'rgba(255, 255, 255, 0.18)', 0.9);
        } else if (h > 15) {
          const shade = clamp((h - 15) / 22, 0, 0.28);
          drawPoly(ctx, pts, `rgba(187, 247, 208, ${shade})`, 'rgba(255, 255, 255, 0.04)', 0.6);
        }
      }
    }
  }

  drawPoly(ctx, worldCorners, null, ug ? 'rgba(56, 189, 248, 0.45)' : 'rgba(250, 204, 21, 0.35)', 1.8);

  const hx = WORLD_SIZE * 0.68;
  const hStart = worldToScreen(hx, WORLD_SIZE - 12);
  const hEnd = worldToScreen(hx, WORLD_SIZE + EXT);
  ctx.strokeStyle = '#181d28';
  ctx.lineWidth = 38 * UNIT_SCALE * z * 0.707;
  ctx.beginPath(); ctx.moveTo(hStart.x, hStart.y); ctx.lineTo(hEnd.x, hEnd.y); ctx.stroke();

  // 2. FLOWING RIVER
  const riverScale = UNIT_SCALE * z * 0.70710678;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (let y = -EXT; y <= WORLD_SIZE + EXT; y += 30) {
    const p = worldToScreen(riverCenterX(y), y);
    if (y === -EXT) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  }
  ctx.strokeStyle = ug ? '#2e2922' : '#d4a574';
  ctx.lineWidth = 148 * riverScale;
  ctx.stroke();

  ctx.strokeStyle = ug ? '#0b2240' : '#1d4ed8';
  ctx.lineWidth = 102 * riverScale;
  ctx.stroke();

  if (!ug && z > 0.42) {
    ctx.strokeStyle = 'rgba(147, 197, 253, 0.28)';
    ctx.lineWidth = Math.max(1.2, 2.1 * z);
    ctx.setLineDash([24 * z, 18 * z]);
    ctx.lineDashOffset = -Game.animTime * 28 * z;
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();

  // 3. OVERLAYS
  if (Game.overlay === 'pollution' || Game.overlay === 'landvalue') {
    for (let y = 60; y < WORLD_SIZE; y += 90) {
      for (let x = 60; x < WORLD_SIZE; x += 90) {
        const scr = worldToScreen(x, y);
        const rad = 58 * UNIT_SCALE * z * 0.707;
        if (Game.overlay === 'pollution') {
          const p = getPollutionAt(x, y);
          if (p > 2) {
            ctx.fillStyle = `rgba(168, 85, 247, ${clamp(p / 110, 0, 0.65)})`;
            ctx.beginPath();
            ctx.ellipse(scr.x, scr.y, rad, rad * cam.pitch, 0, 0, Math.PI * 2);
            ctx.fill();
          }
        } else {
          const v = getLandValueAt(x, y) / 100;
          ctx.fillStyle = `rgba(${Math.floor(lerp(70, 250, v))}, ${Math.floor(lerp(110, 215, v))}, ${Math.floor(lerp(220, 80, v))}, 0.34)`;
          ctx.beginPath();
          ctx.ellipse(scr.x, scr.y, rad, rad * cam.pitch, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  // 4. UNDERGROUND PIPES & CABLES
  if (Game.utilEdges.length > 0) {
    ctx.save();
    ctx.globalAlpha = ug ? 1.0 : 0.28;
    const nodeMap = new Map(Game.utilNodes.map(n => [n.id, n]));
    for (const e of Game.utilEdges) {
      const a = nodeMap.get(e.aId), b = nodeMap.get(e.bId);
      if (!a || !b) continue;
      const sa = worldToScreen(a.x, a.y), sb = worldToScreen(b.x, b.y);

      if (e.kind === 'pipe' && ug) {
        ctx.strokeStyle = e.active ? 'rgba(34, 211, 238, 0.14)' : 'rgba(14, 116, 144, 0.08)';
        ctx.lineWidth = PIPE_COVERAGE_RADIUS * 2 * UNIT_SCALE * z * 0.707;
        ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(sa.x, sa.y); ctx.lineTo(sb.x, sb.y); ctx.stroke();
      }

      ctx.strokeStyle = e.kind === 'pipe'
        ? (e.active ? '#22d3ee' : '#0e7490')
        : (e.active ? '#facc15' : '#854d0e');
      ctx.lineWidth = Math.max(2, (e.kind === 'pipe' ? 3.5 : 2.2) * z);
      ctx.setLineDash(e.kind === 'cable' ? [5 * z, 4 * z] : []);
      ctx.beginPath(); ctx.moveTo(sa.x, sa.y); ctx.lineTo(sb.x, sb.y); ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();
  }

  // 5. SEAMLESS ROADS & CROSSWALKS
  ctx.save();
  ctx.globalAlpha = ug ? 0.28 : 1.0;
  drawAllRoadsSeamless(ctx);
  ctx.restore();

  if (Game.selectedTool && Game.selectedTool.roadType) {
    for (const n of Game.nodes) {
      const scr = worldToScreen(n.x, n.y);
      ctx.fillStyle = n.isRoundabout ? 'rgba(250, 204, 21, 0.85)' : 'rgba(56, 189, 248, 0.75)';
      ctx.beginPath();
      ctx.arc(scr.x, scr.y, Math.max(3, 4 * z), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 6. ROADSIDE LOTS
  const showEmptyLots = Game.selectedTool && Game.selectedTool.zoneType;
  ctx.save();
  ctx.globalAlpha = ug ? 0.22 : 1.0;
  for (const l of Game.lots) {
    if (!l.zone && !showEmptyLots) continue;
    const pts = getOrientedCornersScreen(l.x, l.y, l.w * 0.9, l.d * 0.9, l.angle);
    if (!l.zone) {
      drawPoly(ctx, pts, 'rgba(255, 255, 255, 0.08)', 'rgba(125, 211, 252, 0.32)', 1);
    } else if (Game.selectedCategory === 'zones') {
      const fills = { R: 'rgba(74, 222, 128, 0.34)', C: 'rgba(96, 165, 250, 0.34)', I: 'rgba(250, 204, 21, 0.34)' };
      const strokes = { R: 'rgba(74, 222, 128, 0.85)', C: 'rgba(96, 165, 250, 0.85)', I: 'rgba(250, 204, 21, 0.85)' };
      drawPoly(ctx, pts, fills[l.zone], strokes[l.zone], Math.max(1, 1.2 * z));
    }
  }
  ctx.restore();

  // 7. DEPTH-SORTED 3D OBJECTS
  const renderables = [];
  for (const tr of Game.trees) renderables.push({ kind: 'tree', depth: getWorldDepth(tr.x, tr.y), tr });
  for (const l of Game.lots) {
    if (l.zone) renderables.push({ kind: 'zoneLot', depth: getWorldDepth(l.x, l.y), l });
  }
  for (const b of Game.buildings) renderables.push({ kind: 'civicBuilding', depth: getWorldDepth(b.x, b.y), b });

  if (z > 0.5) {
    for (const seg of Game.segments) {
      const spec = ROAD_SPECS[seg.type];
      if (!spec || !spec.trees || seg.isBridge || !seg.samples) continue;
      const off = spec.width * 0.39;
      for (let i = 1; i < seg.samples.length - 1; i += 2) {
        const sp = seg.samples[i];
        const nx = -Math.sin(sp.angle), ny = Math.cos(sp.angle);
        for (const side of [-1, 1]) {
          const tx = sp.x + nx * off * side;
          const ty = sp.y + ny * off * side;
          renderables.push({ kind: 'roadTree', depth: getWorldDepth(tx, ty), tx, ty });
        }
      }
    }
  }

  const activeVehicles = [];
  if (!ug) {
    for (const v of Game.vehicles) {
      const seg = Game.segments.find(s => s.id === v.segId);
      const spec = seg ? (ROAD_SPECS[seg.type] || ROAD_SPECS.road_local) : ROAD_SPECS.road_local;
      let laneOff = 0;
      if (!v.orbitNodeId) {
        laneOff = spec.lanes === 4
          ? spec.width * (v.lane === 1 ? 0.14 : 0.31)
          : spec.width * 0.22;
      }
      const rx = v.x - Math.sin(v.angle) * laneOff;
      const ry = v.y + Math.cos(v.angle) * laneOff;
      activeVehicles.push({ v, rx, ry });
      renderables.push({ kind: 'vehicle', depth: getWorldDepth(rx, ry), v, rx, ry });
    }
  }

  renderables.sort((a, b) => a.depth - b.depth);

  ctx.save();
  ctx.globalAlpha = ug ? 0.24 : 1.0;

  for (const item of renderables) {
    if (item.kind === 'tree') {
      drawTreeAt(ctx, item.tr.x, item.tr.y, item.tr.r, item.tr.variant);
    } else if (item.kind === 'roadTree') {
      drawTreeAt(ctx, item.tx, item.ty, 3.6, 0.7);
    } else if (item.kind === 'zoneLot') {
      const l = item.l;
      let h = 2;
      if (l.level > 0) {
        const heights = { R: [0, 14, 28, 48], C: [0, 17, 34, 56], I: [0, 13, 21, 30] };
        h = heights[l.zone][l.level] || 14;
        
        let pal;
        const showZoningColors = (Game.selectedCategory === 'zones');
        if (showZoningColors) {
          const palettes = {
            R: [['#f8fafc', '#22c55e', '#15803d'], ['#6ee7b7', '#10b981', '#047857'], ['#bbf7d0', '#4ade80', '#166534']],
            C: [['#93c5fd', '#3b82f6', '#1d4ed8'], ['#7dd3fc', '#0ea5e9', '#0369a1'], ['#bae6fd', '#38bdf8', '#075985']],
            I: [['#fde68a', '#eab308', '#a16207'], ['#fcd34d', '#f59e0b', '#b45309'], ['#fef08a', '#facc15', '#854d0e']]
          };
          pal = palettes[l.zone][clamp(l.level - 1, 0, 2)];
        } else {
          // REALISTIC COLORS FALLBACK
          const realR = [['#e2e8f0','#94a3b8','#64748b'], ['#fecaca','#f87171','#dc2626'], ['#fef08a','#facc15','#ca8a04'], ['#fed7aa','#fdba74','#ea580c']];
          const realC = [['#bae6fd','#38bdf8','#0284c7'], ['#e2e8f0','#94a3b8','#475569'], ['#ddd6fe','#a78bfa','#7c3aed'], ['#ccfbf1','#2dd4bf','#0f766e']];
          const realI = [['#d6d3d1','#a8a29e','#78716c'], ['#fed7aa','#f97316','#c2410c'], ['#fde047','#eab308','#a16207'], ['#9ca3af','#4b5563','#374151']];
          const varVal = l.variant !== undefined ? l.variant : 0;
          const vIdx = clamp(Math.floor(varVal * 4) % 4, 0, 3);
          if (l.zone === 'R') pal = realR[vIdx] || realR[0];
          else if (l.zone === 'C') pal = realC[vIdx] || realC[0];
          else pal = realI[vIdx] || realI[0];
        }

        const styleOpts = {
          realistic: !showZoningColors,
          windows: l.zone !== 'I' && l.level >= 2,
          pitchedRoof: l.zone === 'R' && l.level === 1,
          glassTower: l.zone === 'C' && l.level >= 2,
          spire: (l.zone === 'C' || l.zone === 'R') && l.level === 3
        };
        drawOrientedBox(ctx, l.x, l.y, l.w * 0.76, l.d * 0.76, l.angle, h, pal[0], pal[1], pal[2], styleOpts);

        if (l.zone === 'I') {
          const scr = worldToScreen(l.x, l.y);
          ctx.fillStyle = '#475569';
          ctx.fillRect(scr.x + 3 * z, scr.y - (h + 9) * z, 3 * z, 10 * z);
        }
      }

      if (!ug) {
        const alerts = [];
        if (!l.powered) alerts.push('⚡');
        if (!l.watered) alerts.push('💧');
        if (!l.sewaged) alerts.push('🚽');
        if (alerts.length > 0) drawStatusBadge(ctx, l.x, l.y, h, alerts);
      }
    } else if (item.kind === 'civicBuilding') {
      const b = item.b;
      const scr = worldToScreen(b.x, b.y);
      if (b.type === 'power_wind') {
        ctx.fillStyle = '#e5e7eb';
        ctx.fillRect(scr.x - 1.3 * z, scr.y - 24 * z, 2.6 * z, 24 * z);
        const ang = Game.animTime * (Game.speed > 0 ? 2.5 : 0);
        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = Math.max(1.3, 2 * z);
        for (let i = 0; i < 3; i++) {
          const a = ang + i * (Math.PI * 2 / 3);
          ctx.beginPath();
          ctx.moveTo(scr.x, scr.y - 24 * z);
          ctx.lineTo(scr.x + Math.cos(a) * 13 * z, scr.y - 24 * z + Math.sin(a) * 13 * z);
          ctx.stroke();
        }
      } else if (b.type === 'power_coal') {
        drawOrientedBox(ctx, b.x, b.y, b.w, b.d, b.angle, b.h, '#78716c', '#57534e', '#44403c', {});
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(scr.x - 6 * z, scr.y - 36 * z, 4 * z, 14 * z);
        ctx.fillRect(scr.x + 4 * z, scr.y - 36 * z, 4 * z, 14 * z);
      } else if (b.type === 'solar_plant') {
        drawOrientedBox(ctx, b.x, b.y, b.w, b.d, b.angle, b.h, '#38bdf8', '#0284c7', '#1e3a8a', {});
      } else if (b.type === 'water_pump') {
        drawOrientedBox(ctx, b.x, b.y, b.w, b.d, b.angle, b.h, '#60a5fa', '#2563eb', '#1e40af', {});
      } else if (b.type === 'sewage_plant') {
        drawOrientedBox(ctx, b.x, b.y, b.w, b.d, b.angle, b.h, '#34d399', '#059669', '#065f46', {});
      } else if (b.type === 'park') {
        const pts = getOrientedCornersScreen(b.x, b.y, b.w, b.d, b.angle);
        drawPoly(ctx, pts, 'rgba(74, 222, 128, 0.42)', 'rgba(134, 239, 172, 0.7)', 1.2);
        drawTreeAt(ctx, b.x - 8, b.y - 5, 5.5, 0.3);
        drawTreeAt(ctx, b.x + 8, b.y + 4, 6.2, 0.8);
      } else if (b.type === 'school') {
        drawOrientedBox(ctx, b.x, b.y, b.w, b.d, b.angle, b.h, '#fbbf24', '#d97706', '#b45309', { windows: true });
      } else if (b.type === 'hospital') {
        drawOrientedBox(ctx, b.x, b.y, b.w, b.d, b.angle, b.h, '#f8fafc', '#cbd5e1', '#94a3b8', { windows: true });
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(scr.x - 6 * z, scr.y - (b.h + 2) * z, 12 * z, 3.5 * z);
        ctx.fillRect(scr.x - 1.8 * z, scr.y - (b.h + 6) * z, 3.6 * z, 11.5 * z);
      } else if (b.type === 'fire_station') {
        drawOrientedBox(ctx, b.x, b.y, b.w, b.d, b.angle, b.h, '#ef4444', '#dc2626', '#991b1b', { windows: true });
      } else if (b.type === 'police_station') {
        drawOrientedBox(ctx, b.x, b.y, b.w, b.d, b.angle, b.h, '#3b82f6', '#1d4ed8', '#1e3a8a', { windows: true });
      } else if (b.type === 'bus_stop') {
        drawOrientedBox(ctx, b.x, b.y, b.w, b.d, b.angle, b.h, '#facc15', '#3b82f6', '#1d4ed8', {});
      }

      if (b.id === Game.relocatingBuildingId) {
        ctx.fillStyle = 'rgba(56, 189, 248, 0.35)';
        ctx.beginPath(); ctx.ellipse(scr.x, scr.y, 40*z, 20*z, 0, 0, Math.PI*2); ctx.fill();
      }

      if (!ug && ['school', 'hospital', 'fire_station', 'police_station'].includes(b.type)) {
        const alerts = [];
        if (!b.powered) alerts.push('⚡');
        if (!b.watered) alerts.push('💧');
        if (!b.sewaged) alerts.push('🚽');
        if (alerts.length > 0) drawStatusBadge(ctx, b.x, b.y, b.h, alerts);
      }
    } else if (item.kind === 'vehicle') {
      ctx.globalAlpha = 1.0;
      const isBus = item.v.kind === 'bus';
      drawOrientedBox(
        ctx,
        item.rx,
        item.ry,
        isBus ? 14 : 9,
        isBus ? 6 : 4.8,
        item.v.angle,
        isBus ? 4.8 : 3.2,
        isBus ? '#38bdf8' : item.v.color,
        isBus ? '#0284c7' : item.v.color,
        '#1e293b',
        { shadow: false },
        item.v.elev || getElevationAt(item.rx, item.ry)
      );
      ctx.globalAlpha = ug ? 0.24 : 1.0;
    }
  }
  ctx.restore();

  // 8. DAY / NIGHT LIGHTING & HEADLIGHTS
  if (!ug && nf > 0.04) {
    ctx.save();
    ctx.fillStyle = `rgba(7, 13, 34, ${(nf * 0.56).toFixed(2)})`;
    ctx.fillRect(0, 0, W, H);

    ctx.globalCompositeOperation = 'lighter';

    if (z > 0.48) {
      for (const seg of Game.segments) {
        if (!seg.samples) continue;
        for (let i = 2; i < seg.samples.length - 1; i += 4) {
          const sp = seg.samples[i];
          const p = worldToScreen(sp.x, sp.y, sp.elev);
          const grad = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, 18 * z);
          grad.addColorStop(0, `rgba(253, 224, 71, ${(0.34 * nf).toFixed(2)})`);
          grad.addColorStop(1, 'rgba(253, 224, 71, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(p.x, p.y, 18 * z, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    for (const av of activeVehicles) {
      const cosA = Math.cos(av.v.angle);
      const sinA = Math.sin(av.v.angle);
      const elev = av.v.elev || getElevationAt(av.rx, av.ry);
      const front = worldToScreen(av.rx + cosA * 12, av.ry + sinA * 12, elev);
      const rear = worldToScreen(av.rx - cosA * 5, av.ry - sinA * 5, elev);

      const hGrad = ctx.createRadialGradient(front.x, front.y, 1, front.x, front.y, 14 * z);
      hGrad.addColorStop(0, `rgba(254, 249, 195, ${(0.65 * nf).toFixed(2)})`);
      hGrad.addColorStop(1, 'rgba(254, 249, 195, 0)');
      ctx.fillStyle = hGrad;
      ctx.beginPath();
      ctx.arc(front.x, front.y, 14 * z, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = `rgba(239, 68, 68, ${(0.85 * nf).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(rear.x, rear.y, Math.max(1.5, 2.2 * z), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 9. LIVE BLUEPRINT PREVIEWS
  ctx.save();
  ctx.globalAlpha = 1.0;

  if (Game.selectedTool && Game.selectedTool.special === 'roundabout') {
    const pulse = 0.4 + 0.2 * Math.sin(Game.animTime * 5);
    for (const n of Game.nodes) {
      if (!n.isRoundabout && getConnectedSegments(n.id).length >= 2) {
        const scr = worldToScreen(n.x, n.y);
        const rx = ROUNDABOUT_RADIUS * UNIT_SCALE * z * 0.707;
        ctx.strokeStyle = `rgba(250, 204, 21, ${pulse + 0.3})`;
        ctx.fillStyle = `rgba(56, 189, 248, ${pulse * 0.6})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(scr.x, scr.y, rx, rx * cam.pitch, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
  }

  if (Game.draftRoad && Game.draftRoad.points.length > 0 && Game.selectedTool && Game.selectedTool.roadType) {
    const pts = Game.draftRoad.points;
    const hov = Game.draftRoad.hover || pts[pts.length - 1];
    const spec = ROAD_SPECS[Game.selectedTool.roadType] || ROAD_SPECS.road_local;
    const pxW = spec.width * UNIT_SCALE * z * 0.70710678;
    const val = Game.draftRoad.validation || { ok: true, cost: 0, length: 0, isBridge: false, angleDeg: 0 };

    ctx.strokeStyle = val.ok ? 'rgba(56, 189, 248, 0.75)' : 'rgba(239, 68, 68, 0.75)';
    ctx.lineWidth = pxW;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();

    if (Game.roadDrawMode === 'curved' && pts.length >= 2) {
      const endPt = pts.length === 3 ? pts[2] : hov;
      for (let i = 0; i <= 22; i++) {
        const bp = evalQuadBezier(pts[0], pts[1], endPt, i / 22);
        const sc = worldToScreen(bp.x, bp.y);
        if (i === 0) ctx.moveTo(sc.x, sc.y);
        else ctx.lineTo(sc.x, sc.y);
      }
    } else if (Game.roadDrawMode === 'freehand' && pts.length > 1) {
      for (let i = 0; i < pts.length; i++) {
        const sc = worldToScreen(pts[i].x, pts[i].y);
        if (i === 0) ctx.moveTo(sc.x, sc.y);
        else ctx.lineTo(sc.x, sc.y);
      }
    } else {
      const s0 = worldToScreen(pts[0].x, pts[0].y);
      const s1 = worldToScreen(hov.x, hov.y);
      ctx.moveTo(s0.x, s0.y);
      ctx.lineTo(s1.x, s1.y);
    }
    ctx.stroke();

    if (Game.draftRoad.readyToConfirm) {
      const handlePts = Game.roadDrawMode === 'curved' && pts.length === 3
        ? [pts[0], pts[1], pts[2]]
        : [pts[0], hov];
      handlePts.forEach((hp, idx) => {
        const hs = worldToScreen(hp.x, hp.y);
        ctx.fillStyle = idx === 1 && handlePts.length === 3 ? '#facc15' : '#38bdf8';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(hs.x, hs.y, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });
    }
  }

  if (Game.draftUtil && Game.draftUtil.start && Game.draftUtil.end) {
    const sa = worldToScreen(Game.draftUtil.start.x, Game.draftUtil.start.y);
    const sb = worldToScreen(Game.draftUtil.end.x, Game.draftUtil.end.y);
    ctx.strokeStyle = Game.selectedTool?.underground === 'pipe' ? '#22d3ee' : '#facc15';
    ctx.lineWidth = 3 * z;
    ctx.setLineDash([6 * z, 4 * z]);
    ctx.beginPath(); ctx.moveTo(sa.x, sa.y); ctx.lineTo(sb.x, sb.y); ctx.stroke();
    ctx.setLineDash([]);
  }

  if (Game.lastWorldPointer && Game.selectedTool && !Game.draftRoad?.readyToConfirm) {
    const wp = Game.lastWorldPointer;
    const tool = Game.selectedTool;
    const hov = Game.draftRoad?.hover || wp;
    const scr = worldToScreen(hov.x, hov.y);

    const previewRad = tool.underground === 'pipe' ? PIPE_COVERAGE_RADIUS : (tool.radius || 0);
    if (previewRad > 0) {
      const rx = previewRad * UNIT_SCALE * z * 0.707;
      ctx.fillStyle = 'rgba(34, 211, 238, 0.14)';
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.6)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(scr.x, scr.y, rx, rx * cam.pitch, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.strokeStyle = hov.snapType === 'node' ? '#facc15' : '#38bdf8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(scr.x, scr.y, hov.snapType ? 9 : 5, 0, Math.PI * 2);
    ctx.stroke();
  }

  if (Game.draftBuilding) {
    const bType = Game.draftBuilding.type;
    const spec = BUILDING_SPECS[bType];
    if (spec) {
      const db = Game.draftBuilding;
      const valid = db.validation ? db.validation.ok : true;
      const angle = db.validation ? db.validation.angle : 0;
      
      drawOrientedBox(ctx, db.x, db.y, spec.w, spec.d, angle, spec.h, 
        valid ? 'rgba(56, 189, 248, 0.6)' : 'rgba(239, 68, 68, 0.6)', 
        valid ? 'rgba(2, 132, 199, 0.6)' : 'rgba(185, 28, 28, 0.6)', 
        'rgba(15, 23, 42, 0.6)', { shadow: false }
      );
    }
  }

  ctx.restore();
}