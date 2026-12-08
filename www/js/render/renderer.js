import {
  WORLD_SIZE, UNIT_SCALE, PIPE_COVERAGE_RADIUS, ROUNDABOUT_RADIUS,
  ROAD_SPECS
} from '../core/config.js';
import {
  Game, clamp, lerp, riverCenterX, getElevationAt,
  getConnectedSegments, getPollutionAt, getLandValueAt
} from '../core/state.js';
import {
  worldToScreen, getWorldDepth, getOrientedCornersScreen
} from './camera.js';
import { evalQuadBezier } from '../world/roads.js';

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
  const shadowPts = getOrientedCornersScreen(wx + 4, wy + 5, w * 1.04, d * 1.04, angle, baseElev);
  drawPoly(ctx, shadowPts, 'rgba(6, 12, 18, 0.28)');
}

function drawOrientedBox(ctx, wx, wy, w, d, angle, h, colorTop, colorLeft, colorRight, styleOpts = {}, elev = null) {
  const z = Game.camera.zoom;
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
      ctx.fillStyle = styleOpts.glassTower ? 'rgba(186, 230, 253, 0.72)' : 'rgba(254, 240, 138, 0.85)';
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

  // Roof variations (Gabled house roof, tiered skyscraper crown, or flat roof)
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

function drawSegmentFlat(ctx, seg) {
  if (!seg.samples || seg.samples.length < 2) return;
  const z = Game.camera.zoom;
  const spec = ROAD_SPECS[seg.type] || ROAD_SPECS.road_local;
  const pxScale = UNIT_SCALE * z * 0.70710678;

  const trace = () => {
    ctx.beginPath();
    for (let i = 0; i < seg.samples.length; i++) {
      const sp = seg.samples[i];
      const p = worldToScreen(sp.x, sp.y, sp.elev);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
  };

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (seg.isBridge) {
    for (let i = 2; i < seg.samples.length - 2; i += 4) {
      const sp = seg.samples[i];
      const pDeck = worldToScreen(sp.x, sp.y, sp.elev);
      const pWater = worldToScreen(sp.x, sp.y);
      const pierH = Math.max(4, pWater.y - pDeck.y);
      ctx.fillStyle = '#475569';
      ctx.fillRect(pDeck.x - 2.5 * z, pDeck.y, 5 * z, pierH);
    }
    trace();
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = (spec.width + 6) * pxScale;
    ctx.stroke();
  }

  if (spec.trees && !seg.isBridge) {
    trace();
    ctx.strokeStyle = '#2d7a47';
    ctx.lineWidth = spec.width * pxScale;
    ctx.stroke();
  }

  const asphaltW = spec.trees ? spec.width * 0.68 : spec.width;
  trace();
  ctx.strokeStyle = seg.type === 'highway' ? '#181d28' : (spec.lanes === 4 ? '#222733' : '#333946');
  ctx.lineWidth = asphaltW * pxScale;
  ctx.stroke();

  trace();
  ctx.strokeStyle = seg.type === 'highway' || spec.lanes === 4
    ? 'rgba(250, 204, 21, 0.24)'
    : 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = Math.max(1, 1.3 * z);
  if (spec.lanes === 2 && !spec.oneWay) ctx.setLineDash([7 * z, 9 * z]);
  ctx.stroke();
  ctx.setLineDash([]);

  if (spec.oneWay && seg.length > 35) {
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.44)';
    ctx.lineWidth = Math.max(1.4, 1.8 * z);
    for (let i = 1; i < seg.samples.length - 1; i += 3) {
      const sp = seg.samples[i];
      const cosA = Math.cos(sp.angle), sinA = Math.sin(sp.angle);
      const tip = worldToScreen(sp.x + cosA * 6, sp.y + sinA * 6, sp.elev);
      const back = worldToScreen(sp.x - cosA * 6, sp.y - sinA * 6, sp.elev);
      const left = worldToScreen(sp.x - sinA * 4, sp.y + cosA * 4, sp.elev);
      const right = worldToScreen(sp.x + sinA * 4, sp.y - cosA * 4, sp.elev);
      ctx.beginPath();
      ctx.moveTo(back.x, back.y);
      ctx.lineTo(tip.x, tip.y);
      ctx.moveTo(left.x, left.y);
      ctx.lineTo(tip.x, tip.y);
      ctx.lineTo(right.x, right.y);
      ctx.stroke();
    }
  }

  if (Game.overlay === 'traffic') {
    trace();
    const col = seg.traffic < 0.3 ? 'rgba(74, 222, 128, 0.55)'
      : seg.traffic < 0.7 ? 'rgba(250, 204, 21, 0.65)'
      : 'rgba(239, 68, 68, 0.78)';
    ctx.strokeStyle = col;
    ctx.lineWidth = asphaltW * pxScale;
    ctx.stroke();
  }

  ctx.restore();
}

function drawJunctionPads(ctx) {
  const z = Game.camera.zoom;
  const pxScale = UNIT_SCALE * z * 0.70710678;

  for (const node of Game.nodes) {
    if (node.isRoundabout) continue;
    const conn = getConnectedSegments(node.id);
    if (conn.length < 3) continue;

    let maxW = 20;
    let isAve = false;
    for (const s of conn) {
      const spec = ROAD_SPECS[s.type] || ROAD_SPECS.road_local;
      const aw = spec.trees ? spec.width * 0.68 : spec.width;
      if (aw > maxW) maxW = aw;
      if (spec.lanes === 4) isAve = true;
    }

    const scr = worldToScreen(node.x, node.y);
    const rx = maxW * 0.52 * pxScale;
    const ry = rx * Game.camera.pitch;

    ctx.fillStyle = isAve ? '#222733' : '#333946';
    ctx.beginPath();
    ctx.ellipse(scr.x, scr.y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();

    // Subtle crosswalk ring at major intersections
    if (z > 0.65) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.lineWidth = Math.max(1.2, 2 * z);
      ctx.setLineDash([3 * z, 4 * z]);
      ctx.beginPath();
      ctx.ellipse(scr.x, scr.y, rx * 1.15, ry * 1.15, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }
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

  ctx.clearRect(0, 0, W, H);

  // 1. EXTENDED HORIZON TERRAIN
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

  // Topographic Elevation Shading & Contour Lines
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

  drawPoly(
    ctx,
    worldCorners,
    null,
    ug ? 'rgba(56, 189, 248, 0.45)' : 'rgba(250, 204, 21, 0.35)',
    1.8
  );

  const hx = WORLD_SIZE * 0.68;
  const hStart = worldToScreen(hx, WORLD_SIZE - 12);
  const hEnd = worldToScreen(hx, WORLD_SIZE + EXT);
  ctx.strokeStyle = '#181d28';
  ctx.lineWidth = 38 * UNIT_SCALE * z * 0.707;
  ctx.beginPath(); ctx.moveTo(hStart.x, hStart.y); ctx.lineTo(hEnd.x, hEnd.y); ctx.stroke();

  // 2. GRAVITY-DRIVEN FLOWING RIVER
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

  // 3. DATA OVERLAY HEAT FIELDS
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

  // 5. ROADS, JUNCTION PADS & ROUNDABOUTS
  ctx.save();
  ctx.globalAlpha = ug ? 0.28 : 1.0;
  for (const seg of Game.segments) drawSegmentFlat(ctx, seg);
  drawJunctionPads(ctx);
  for (const node of Game.nodes) {
    if (node.isRoundabout) drawRoundaboutFlat(ctx, node);
  }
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
    } else {
      const fills = { R: 'rgba(74, 222, 128, 0.34)', C: 'rgba(96, 165, 250, 0.34)', I: 'rgba(250, 204, 21, 0.34)' };
      const strokes = { R: 'rgba(74, 222, 128, 0.85)', C: 'rgba(96, 165, 250, 0.85)', I: 'rgba(250, 204, 21, 0.85)' };
      drawPoly(ctx, pts, fills[l.zone], strokes[l.zone], Math.max(1, 1.2 * z));
    }
  }
  ctx.restore();

  // 7. DEPTH-SORTED 3D OBJECTS
  const renderables = [];

  for (const tr of Game.trees) {
    renderables.push({ kind: 'tree', depth: getWorldDepth(tr.x, tr.y), tr });
  }
  for (const l of Game.lots) {
    if (l.zone) {
      renderables.push({ kind: 'zoneLot', depth: getWorldDepth(l.x, l.y), l });
    }
  }
  for (const b of Game.buildings) {
    renderables.push({ kind: 'civicBuilding', depth: getWorldDepth(b.x, b.y), b });
  }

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
        const palettes = {
          R: [['#f8fafc', '#22c55e', '#15803d'], ['#6ee7b7', '#10b981', '#047857'], ['#bbf7d0', '#4ade80', '#166534']],
          C: [['#93c5fd', '#3b82f6', '#1d4ed8'], ['#7dd3fc', '#0ea5e9', '#0369a1'], ['#bae6fd', '#38bdf8', '#075985']],
          I: [['#fde68a', '#eab308', '#a16207'], ['#fcd34d', '#f59e0b', '#b45309'], ['#fef08a', '#facc15', '#854d0e']]
        };
        h = heights[l.zone][l.level] || 14;
        const pal = palettes[l.zone][clamp(l.level - 1, 0, 2)];
        const styleOpts = {
          windows: l.zone !== 'I' && l.level >= 2,
          pitchedRoof: l.zone === 'R' && l.level === 1,
          glassTower: l.zone === 'C' && l.level >= 2,
          spire: (l.zone === 'C' || l.zone === 'R') && l.level === 3
        };
        drawOrientedBox(ctx, l.x, l.y, l.w * 0.76, l.d * 0.76, l.angle, h, pal[0], pal[1], pal[2], styleOpts);

        // Industrial smokestack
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
        if (!ug) {
          const alerts = [];
          if (!b.powered) alerts.push('⚡');
          if (!b.watered) alerts.push('💧');
          if (!b.sewaged) alerts.push('🚽');
          if (alerts.length > 0) drawStatusBadge(ctx, b.x, b.y, b.h, alerts);
        }
      } else if (b.type === 'bus_stop') {
        drawOrientedBox(ctx, b.x, b.y, b.w, b.d, b.angle, b.h, '#facc15', '#3b82f6', '#1d4ed8', {});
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

  // 8. AMBIENT DRIFTING CLOUD SHADOWS (Atmosphere & Depth)
  if (!ug) {
    ctx.save();
    for (let i = 0; i < 3; i++) {
      const cx = ((Game.animTime * 14 + i * 520) % (WORLD_SIZE + 600)) - 300;
      const cy = 220 + i * 380;
      const cScr = worldToScreen(cx, cy);
      ctx.fillStyle = 'rgba(7, 13, 24, 0.14)';
      ctx.beginPath();
      ctx.ellipse(cScr.x, cScr.y, 170 * z, 95 * z * cam.pitch, 0.2, 0, Math.PI * 2);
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
    const val = Game.draftRoad.validation || { ok: true, cost: 0, length: 0, isBridge: false };

    ctx.strokeStyle = val.ok ? 'rgba(56, 189, 248, 0.70)' : 'rgba(239, 68, 68, 0.72)';
    ctx.lineWidth = pxW;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();

    if (Game.roadDrawMode === 'curved' && pts.length === 2) {
      for (let i = 0; i <= 20; i++) {
        const bp = evalQuadBezier(pts[0], pts[1], hov, i / 20);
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

    const hScr = worldToScreen(hov.x, hov.y);
    const label = val.ok
      ? `${val.isBridge ? '🌉 ' : ''}${Math.round(val.length)}m · $${val.cost}`
      : `⚠️ ${val.reason}`;
    ctx.font = 'bold 11px sans-serif';
    const boxW = Math.max(96, ctx.measureText(label).width + 16);

    ctx.fillStyle = 'rgba(10, 15, 28, 0.92)';
    ctx.strokeStyle = val.ok ? '#38bdf8' : '#ef4444';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(hScr.x + 12, hScr.y - 28, boxW, 22, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = val.ok ? '#7dd3fc' : '#fca5a5';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, hScr.x + 20, hScr.y - 17);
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

  if (Game.lastWorldPointer && Game.selectedTool) {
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

  ctx.restore();
}