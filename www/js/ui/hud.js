import { APP_VERSION, MILESTONES, ROAD_SPECS, BUILDING_SPECS, TOOLS } from '../core/config.js';
import {
  Game, fmtMoney, distPointToSegment, isWaterAt, getElevationAt, getRiverFlowSpeedAt,
  getPollutionAt, getLandValueAt, serializeCity, deserializeCity, resetGame
} from '../core/state.js';
import { updateCameraHUD, resetCameraOrientation } from '../render/camera.js';
import { applyDeviceMode, confirmGeneralDraft, cancelGeneralDraft } from '../input/controls.js';
import { setSoundEnabled } from '../audio/soundEngine.js';

export function showToast(msg) {
  const t = document.getElementById('toast');
  if (!t) return;
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(t._timer);
  t._timer = setTimeout(() => t.classList.remove('show'), 2500);
}

export function setGameSpeed(spd) {
  Game.speed = spd;
  document.querySelectorAll('#timeControls .tbtn').forEach(b => {
    b.classList.toggle('active', parseInt(b.dataset.speed, 10) === spd);
  });
}

export function activatePanMode() {
  Game.selectedTool = null;
  Game.draftRoad = null;
  Game.draftUtil = null;
  Game.draftBuilding = null;
  updateGeneralConfirmUI();
  document.querySelectorAll('.tool').forEach(t => t.classList.remove('active'));
  document.getElementById('panModeBtn').classList.add('active');
  document.getElementById('roadModeBar').classList.remove('show');
}

export function toggleUndergroundMode(forceState = null) {
  Game.undergroundMode = forceState !== null ? forceState : !Game.undergroundMode;
  document.getElementById('ugToggleBtn').classList.toggle('active', Game.undergroundMode);
  if (Game.undergroundMode) {
    showToast('🕳️ Yeraltı görünüş: Boru (mavi) və Kabel (sarı)');
  }
}

export function updateGeneralConfirmUI() {
  const bar = document.getElementById('roadConfirmBar');
  const info = document.getElementById('roadConfirmInfo');
  const okBtn = document.getElementById('roadConfirmBtn');
  if (!bar) return;

  let show = false;
  let val = { ok: false, cost: 0, reason: '', length: 0, angleDeg: 0 };
  let prefix = '';
  let text = '';

  if (Game.draftRoad && Game.draftRoad.readyToConfirm && Game.selectedTool?.roadType) {
    show = true;
    val = Game.draftRoad.validation || val;
    prefix = val.isBridge ? '🌉 ' : '🛣️ ';
    const lenStr = Math.round(val.length || 0) + 'm';
    const costStr = '$' + val.cost;
    const angStr = val.angleDeg !== undefined ? ' · ' + val.angleDeg + '°' : '';
    text = val.ok ? `${prefix}${lenStr} · ${costStr}${angStr}` : `⚠️ ${val.reason}`;
  } else if (Game.draftUtil && Game.draftUtil.readyToConfirm && Game.selectedTool?.underground) {
    show = true;
    val = Game.draftUtil.validation || val;
    prefix = Game.selectedTool.underground === 'pipe' ? '🚰 ' : '🔌 ';
    text = val.ok ? `${prefix}$${val.cost}` : `⚠️ ${val.reason}`;
  } else if (Game.draftBuilding && Game.draftBuilding.readyToConfirm) {
    show = true;
    val = Game.draftBuilding.validation || val;
    const spec = BUILDING_SPECS[Game.draftBuilding.type];
    prefix = spec ? '🏢 ' : '';
    const costText = Game.relocatingBuildingId ? 'Pulsuz köçürmə' : `$${spec?.cost || 0}`;
    text = val.ok ? `${prefix}${costText}` : `⚠️ ${val.reason}`;
  }

  if (show) {
    info.textContent = text;
    info.style.color = val.ok ? '#7dd3fc' : '#fca5a5';
    okBtn.disabled = !val.ok;
    bar.classList.add('show');
  } else {
    bar.classList.remove('show');
  }
}

export function updateOverlayIndicator() {
  const ind = document.getElementById('overlayIndicator');
  if (Game.overlay) {
    const names = {
      terrain: '⛰️ Relyef və yüksəklik xətləri',
      traffic: '🚦 Trafik sıxlığı rejimi',
      pollution: '☣️ Çirklənmə rejimi',
      landvalue: '💎 Torpaq dəyəri rejimi'
    };
    ind.textContent = names[Game.overlay];
    ind.classList.add('show');
  } else {
    ind.classList.remove('show');
  }
}

export function updateHUD() {
  document.getElementById('sPop').textContent = Game.population.toLocaleString('az');
  document.getElementById('sMoney').textContent = fmtMoney(Game.money);

  const hh = String(Math.floor(Game.timeOfDay)).padStart(2, '0');
  const mm = String(Math.floor((Game.timeOfDay % 1) * 60)).padStart(2, '0');
  document.getElementById('sClock').textContent = `G${Game.dayCount} ${hh}:${mm}`;
  const isNight = Game.timeOfDay >= 20 || Game.timeOfDay < 6;
  document.getElementById('clockIcon').textContent = isNight ? '🌙' : '☀️';

  const curMs = MILESTONES[Game.milestoneIdx] || MILESTONES[0];
  const nextMs = MILESTONES[Game.milestoneIdx + 1];
  document.getElementById('msRankName').textContent = curMs.name;
  if (nextMs) {
    const pct = Math.min(100, Math.max(0, ((Game.population - curMs.pop) / (nextMs.pop - curMs.pop)) * 100));
    document.getElementById('msNextPop').textContent = `${Game.population}/${nextMs.pop}`;
    document.getElementById('msFill').style.width = pct + '%';
  } else {
    document.getElementById('msNextPop').textContent = 'MAX';
    document.getElementById('msFill').style.width = '100%';
  }

  const net = Game.income - Game.expense;
  const incEl = document.getElementById('sIncome');
  incEl.textContent = (net >= 0 ? '+' : '') + fmtMoney(net) + '/g';
  incEl.parentElement.classList.remove('good', 'bad');
  incEl.parentElement.classList.add(net >= 0 ? 'good' : 'bad');

  const happyEl = document.getElementById('sHappy');
  happyEl.textContent = Math.round(Game.happiness) + '%';
  happyEl.parentElement.classList.remove('good', 'bad', 'warn');
  happyEl.parentElement.classList.add(Game.happiness > 60 ? 'good' : Game.happiness > 35 ? 'warn' : 'bad');

  const pEl = document.getElementById('sPower');
  pEl.textContent = `${Game.powerUsed}/${Game.powerCap}`;
  pEl.parentElement.classList.remove('good', 'bad', 'warn');
  pEl.parentElement.classList.add(Game.powerCap === 0 ? 'warn' : (Game.powerUsed <= Game.powerCap ? 'good' : 'bad'));

  const wEl = document.getElementById('sWater');
  wEl.textContent = `${Game.waterUsed}/${Game.waterCap}`;
  wEl.parentElement.classList.remove('good', 'bad', 'warn');
  wEl.parentElement.classList.add(Game.waterCap === 0 ? 'warn' : (Game.waterUsed <= Game.waterCap ? 'good' : 'bad'));

  const sEl = document.getElementById('sSewage');
  sEl.textContent = `${Game.sewageUsed}/${Game.sewageCap}`;
  sEl.parentElement.classList.remove('good', 'bad', 'warn');
  sEl.parentElement.classList.add(Game.sewageCap === 0 ? 'warn' : (Game.sewageUsed <= Game.sewageCap ? 'good' : 'bad'));

  document.getElementById('rciR').style.width = Game.demand.R + '%';
  document.getElementById('rciC').style.width = Game.demand.C + '%';
  document.getElementById('rciI').style.width = Game.demand.I + '%';
}

export function showQueryInfo(wx, wy) {
  const sheet = document.getElementById('infoSheet');
  document.getElementById('taxPanel').classList.remove('show');

  const elev = Math.round(getElevationAt(wx, wy));
  const onWater = isWaterAt(wx, wy);

  let title = onWater ? `Axar Çay Yatağı (${elev}m)` : `Ərazi (${Math.round(wx)}m, ${Math.round(wy)}m)`;
  let rows = [];

  if (onWater) {
    rows.push(['Axın istiqaməti / sürəti', `Şimal → Cənub · ${getRiverFlowSpeedAt(wy)} m/s`]);
  }

  const hitBld = Game.buildings.find(b => Math.hypot(wx - b.x, wy - b.y) < Math.max(b.w, b.d) * 0.65);
  const hitLot = Game.lots.find(l => Math.hypot(wx - l.x, wy - l.y) < 18);
  const hitNode = Game.nodes.find(n => n.isRoundabout && Math.hypot(wx - n.x, wy - n.y) < 35);
  let hitSeg = null;
  for (const seg of Game.segments) {
    if (!seg.samples) continue;
    for (let i = 0; i < seg.samples.length - 1; i++) {
      if (distPointToSegment(wx, wy, seg.samples[i].x, seg.samples[i].y, seg.samples[i + 1].x, seg.samples[i + 1].y).dist < 18) {
        hitSeg = seg; break;
      }
    }
    if (hitSeg) break;
  }

  if (hitBld) {
    const spec = BUILDING_SPECS[hitBld.type];
    title = spec ? spec.name : hitBld.type;
    rows.push(['Elektrik', hitBld.powered ? '⚡ Aktiv' : '❌ Yoxdur']);
    rows.push(['Su / Kanalizasiya', hitBld.watered && hitBld.sewaged ? '💧 Aktiv' : '❌ Boru lazımdır']);
  } else if (hitLot) {
    const zNames = { R: 'Yaşayış', C: 'Ticarət', I: 'Sənaye' };
    title = hitLot.zone ? `${zNames[hitLot.zone]} Zonası` : 'Boş Yolboyu Parsel';
    rows.push(['İnkişaf səviyyəsi', `Səviyyə ${hitLot.level} / 3`]);
    rows.push(['Elektrik', hitLot.powered ? '⚡ Aktiv' : '❌ Kabel lazımdır']);
    rows.push(['Su təchizatı', hitLot.watered ? '💧 Aktiv' : '❌ Su borusu lazımdır']);
    rows.push(['Kanalizasiya', hitLot.sewaged ? '🚽 Aktiv' : '❌ Kanalizasiya qurğusu/boru lazımdır']);
  } else if (hitNode) {
    title = 'Dairəvi Kəsişmə (Təkistiqamətli)';
  } else if (hitSeg) {
    const spec = ROAD_SPECS[hitSeg.type] || ROAD_SPECS.road_local;
    title = spec.name + (hitSeg.isBridge ? ' (Körpü)' : '');
    rows.push(['Uzunluq / Zolaq', `${Math.round(hitSeg.length)} m · ${spec.lanes} zolaq`]);
    rows.push(['Trafik sıxlığı', `${Math.round(hitSeg.traffic * 100)}%`]);
  }

  rows.push(['Relyef yüksəkliyi', `+${elev} m`]);
  rows.push(['Çirklənmə / Torpaq dəyəri', `${Math.round(getPollutionAt(wx, wy))} / ${Math.round(getLandValueAt(wx, wy))}`]);

  let html = `<div class="panelHeader"><h3>${title}</h3><button class="closeMini" id="closeInfoSheetBtn">✕</button></div>`;
  for (const [k, v] of rows) {
    html += `<div class="row"><span>${k}:</span><span>${v}</span></div>`;
  }

  sheet.innerHTML = html;
  sheet.classList.add('show');
  const closeBtn = document.getElementById('closeInfoSheetBtn');
  if (closeBtn) closeBtn.onclick = () => sheet.classList.remove('show');
}

export function renderToolGrid() {
  const grid = document.getElementById('toolGrid');
  grid.innerHTML = '';
  const tools = TOOLS[Game.selectedCategory] || [];

  for (const tool of tools) {
    const isLocked = tool.unlockPop && Game.population < tool.unlockPop && Game.milestoneIdx === 0;
    const el = document.createElement('div');
    el.className = 'tool'
      + (Game.selectedTool && Game.selectedTool.id === tool.id ? ' active' : '')
      + (isLocked ? ' locked' : '');
    const costLabel = isLocked ? `🔒 ${tool.unlockPop} əhali` : (tool.cost > 0 ? `$${tool.cost}` : 'Pulsuz');
    el.innerHTML = `<div class="ico">${tool.icon}</div><div>${tool.name}</div><div class="cost">${costLabel}</div>`;
    el.title = tool.desc || '';

    el.addEventListener('click', () => {
      Game.hooks.haptic(8);
      Game.hooks.playSfx('click');

      if (isLocked) {
        showToast(`🔒 Bu tikili ${tool.unlockPop} əhaliyə çatanda açılacaq`);
        return;
      }

      if (tool.action) {
        handleImmediateAction(tool);
        return;
      }

      if (Game.selectedTool && Game.selectedTool.id === tool.id) {
        activatePanMode();
        return;
      }

      document.querySelectorAll('.tool').forEach(t => t.classList.remove('active'));
      el.classList.add('active');
      document.getElementById('panModeBtn').classList.remove('active');
      Game.selectedTool = tool;
      Game.draftRoad = null;
      Game.draftUtil = null;
      Game.draftBuilding = null;
      updateGeneralConfirmUI();
      document.getElementById('taxPanel').classList.remove('show');

      document.getElementById('roadModeBar').classList.toggle('show', Boolean(tool.roadType));
      if (tool.underground) toggleUndergroundMode(true);
      if (tool.desc) showToast(`${tool.icon} ${tool.desc}`);
    });

    grid.appendChild(el);
  }
}

function handleImmediateAction(tool) {
  if (tool.id === 'tax') {
    document.getElementById('infoSheet').classList.remove('show');
    document.getElementById('taxPanel').classList.toggle('show');
  } else if (tool.id.startsWith('overlay_')) {
    const mode = tool.id.replace('overlay_', '');
    Game.overlay = Game.overlay === mode ? null : mode;
    updateOverlayIndicator();
  } else if (tool.id === 'save_export') {
    showModal('İxrac et', 'Aşağıdakı JSON mətnini kopyalayıb saxlayın:', serializeCity(), 'Kopyala', () => {
      const ta = document.getElementById('modalText');
      ta.select();
      try { document.execCommand('copy'); } catch (_) {}
      showToast('📋 JSON buferə kopyalandı');
    });
  } else if (tool.id === 'save_import') {
    showModal('İdxal et', 'Əvvəllər ixrac etdiyiniz JSON mətnini bura yapışdırın:', '', 'Yüklə', (text) => {
      try {
        deserializeCity(text);
        hideModal();
        showToast('Şəhər uğurla yükləndi');
      } catch (e) {
        showToast('Xəta: ' + e.message);
      }
    });
  } else if (tool.id === 'save_reset') {
    showModal(
      'Yeni Şəhər',
      'Mövcud şəhər və bütün irəliləyiş silinəcək. Davam etmək istəyirsiniz?',
      null,
      'Bəli, sıfırla',
      () => {
        resetGame();
        hideModal();
      },
      true
    );
  }
}

export function showModal(title, desc, text, actionLabel, actionFn, isDanger = false) {
  document.getElementById('modalTitle').textContent = title;
  document.getElementById('modalDesc').textContent = desc;
  const ta = document.getElementById('modalText');
  ta.value = text || '';
  ta.style.display = text !== null ? 'block' : 'none';
  const btn = document.getElementById('modalAction');
  btn.textContent = actionLabel;
  btn.classList.toggle('danger', isDanger);
  btn.onclick = () => {
    if (actionFn) actionFn(ta.value);
    else hideModal();
  };
  document.getElementById('modal').classList.add('show');
}

export function hideModal() {
  document.getElementById('modal').classList.remove('show');
}

export function setupUI() {
  const verEl = document.getElementById('settingsVersionText');
  if (verEl) verEl.textContent = `v${APP_VERSION}`;

  document.querySelectorAll('.catTab').forEach(tab => {
    tab.addEventListener('click', () => {
      Game.hooks.playSfx('click');
      document.querySelectorAll('.catTab').forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      Game.selectedCategory = tab.dataset.cat;
      renderToolGrid();
    });
  });

  document.querySelectorAll('.rmBtn[data-rmode]').forEach(btn => {
    btn.addEventListener('click', () => {
      Game.hooks.playSfx('click');
      document.querySelectorAll('.rmBtn[data-rmode]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      Game.roadDrawMode = btn.dataset.rmode;
      Game.draftRoad = null;
      updateGeneralConfirmUI();
      const labels = { straight: '📏 Düz yol rejimi', curved: '〰️ 3 nöqtəli əyri Bezier rejimi', freehand: '✍️ Barmaqla sərbəst cığır rejimi' };
      showToast(labels[Game.roadDrawMode]);
    });
  });

  // Safe binding for confirm buttons (in case HTML is cached or misaligned)
  const cBtn = document.getElementById('roadConfirmBtn');
  if (cBtn) cBtn.addEventListener('click', confirmGeneralDraft);
  const caBtn = document.getElementById('roadCancelBtn');
  if (caBtn) caBtn.addEventListener('click', cancelGeneralDraft);

  document.querySelectorAll('#timeControls .tbtn').forEach(btn => {
    btn.addEventListener('click', () => {
      Game.hooks.playSfx('click');
      setGameSpeed(parseInt(btn.dataset.speed, 10));
    });
  });

  document.getElementById('panModeBtn').addEventListener('click', activatePanMode);
  document.getElementById('ugToggleBtn').addEventListener('click', () => toggleUndergroundMode());

  const soundBtn = document.getElementById('soundToggleBtn');
  const savedSound = localStorage.getItem('cityOnHorizon_sound');
  if (savedSound === '0') {
    setSoundEnabled(false);
    soundBtn.textContent = '🔇';
  }
  soundBtn.addEventListener('click', () => {
    setSoundEnabled(!Game.soundEnabled);
    soundBtn.textContent = Game.soundEnabled ? '🔊' : '🔇';
    showToast(Game.soundEnabled ? '🔊 Səs effektləri açıldı' : '🔇 Səs bağlandı');
  });

  document.querySelectorAll('.segBtn[data-light]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.segBtn[data-light]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      Game.lightingMode = btn.dataset.light;
    });
  });

  const openSettings = () => document.getElementById('settingsModal').classList.add('show');
  const closeSettings = () => document.getElementById('settingsModal').classList.remove('show');
  document.getElementById('openSettingsBtn').addEventListener('click', openSettings);
  document.getElementById('hudModeBadge').addEventListener('click', openSettings);
  document.getElementById('closeSettingsBtn').addEventListener('click', closeSettings);
  document.getElementById('closeSettingsTop').addEventListener('click', closeSettings);
  document.getElementById('modePcBtn').addEventListener('click', () => applyDeviceMode('pc', true));
  document.getElementById('modeMobileBtn').addEventListener('click', () => applyDeviceMode('mobile', true));
  document.getElementById('resetCamBtn').addEventListener('click', resetCameraOrientation);

  document.getElementById('compassPill').addEventListener('click', resetCameraOrientation);
  document.getElementById('mobRotateBtn').addEventListener('click', () => {
    Game.camera.angle += Math.PI * 0.25;
    updateCameraHUD();
    Game.hooks.haptic(8);
  });
  document.getElementById('mobTiltBtn').addEventListener('click', () => {
    Game.camera.pitch = Game.camera.pitch > 0.65 ? 0.42 : (Game.camera.pitch < 0.46 ? 0.55 : 0.78);
    updateCameraHUD();
    Game.hooks.haptic(8);
  });

  const slider = document.getElementById('taxSlider');
  slider.addEventListener('input', () => {
    Game.taxRate = parseInt(slider.value, 10);
    document.getElementById('taxVal').textContent = Game.taxRate + '%';
  });

  document.getElementById('closeTaxBtn').addEventListener('click', () => {
    document.getElementById('taxPanel').classList.remove('show');
  });

  document.getElementById('modalCancel').addEventListener('click', hideModal);

  const savedMode = localStorage.getItem('cityOnHorizon_deviceMode');
  if (savedMode === 'pc' || savedMode === 'mobile') {
    applyDeviceMode(savedMode, false);
  } else {
    const isTouchDevice = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0 && window.innerWidth < 900);
    applyDeviceMode(isTouchDevice ? 'mobile' : 'pc', false);
  }

  renderToolGrid();
  updateCameraHUD();
  updateHUD();
}