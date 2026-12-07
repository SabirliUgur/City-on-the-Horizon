import { T, DIRS, TOOLS } from '../core/config.js';
import {
  Game, fmtMoney, isRoad, isZone, isBuilding,
  serializeCity, deserializeCity, resetGame
} from '../core/state.js';
import { updateCameraHUD, resetCameraOrientation } from '../render/camera.js';
import { applyDeviceMode } from '../input/controls.js';

export function showToast(msg) {
  const t = document.getElementById('toast');
  if (!t) return;
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(t._timer);
  t._timer = setTimeout(() => t.classList.remove('show'), 2200);
}

export function setGameSpeed(spd) {
  Game.speed = spd;
  document.querySelectorAll('#timeControls .tbtn').forEach(b => {
    b.classList.toggle('active', parseInt(b.dataset.speed, 10) === spd);
  });
}

export function activatePanMode() {
  Game.selectedTool = null;
  document.querySelectorAll('.tool').forEach(t => t.classList.remove('active'));
  document.getElementById('panModeBtn').classList.add('active');
}

export function toggleUndergroundMode(forceState = null) {
  Game.undergroundMode = forceState !== null ? forceState : !Game.undergroundMode;
  document.getElementById('ugToggleBtn').classList.toggle('active', Game.undergroundMode);
  if (Game.undergroundMode) {
    showToast('🕳️ Yeraltı görünüş: Boru (mavi) və Kabel (sarı)');
  }
}

export function updateOverlayIndicator() {
  const ind = document.getElementById('overlayIndicator');
  if (Game.overlay) {
    const names = {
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

export function showQueryInfo(x, y) {
  const tile = Game.map[y][x];
  const sheet = document.getElementById('infoSheet');
  document.getElementById('taxPanel').classList.remove('show');

  const names = {
    [T.GRASS]: 'Çəmənlik', [T.WATER]: 'Su hövzəsi', [T.SAND]: 'Sahil qumu', [T.TREE]: 'Meşə ağacı',
    [T.ROAD_LOCAL]: 'Məhəllə yolu', [T.ROAD_ONEWAY]: 'Biristiqamətli yol',
    [T.ROAD_TREE_LOCAL]: 'Ağaclı məhəllə yolu', [T.ROAD_AVENUE]: 'Prospekt',
    [T.ROAD_TREE_AVENUE]: 'Ağaclı prospekt', [T.ROUNDABOUT]: 'Dairəvi kəsişmə (Təkistiqamətli)',
    [T.HIGHWAY_EXIT]: 'Magistral çıxışı',
    [T.ZONE_R]: 'Yaşayış zonası (R)', [T.ZONE_C]: 'Ticarət zonası (C)', [T.ZONE_I]: 'Sənaye zonası (I)',
    [T.BUILDING_R]: 'Yaşayış binası', [T.BUILDING_C]: 'Ticarət mərkəzi', [T.BUILDING_I]: 'Sənaye obyekti',
    [T.POWER_WIND]: 'Külək turbini (25 MW)', [T.POWER_COAL]: 'İstilik stansiyası (80 MW)',
    [T.WATER_PUMP]: 'Su nasosu (120 m³)', [T.SEWAGE_PLANT]: 'Kanalizasiya təmizləyici (120 m³)',
    [T.BUS_STOP]: 'Avtobus dayanacağı', [T.PARK]: 'Şəhər parkı', [T.SCHOOL]: 'Orta məktəb'
  };

  const name = names[tile.type] || 'Ərazi';
  let html = `<div class="panelHeader"><h3>${name} (${x}, ${y})</h3><button class="closeMini" id="closeInfoSheetBtn">✕</button></div>`;
  if (tile.type === T.ROAD_ONEWAY) {
    html += `<div class="row"><span>Hərəkət istiqaməti:</span><span>${DIRS[(tile.roadDir || 0) % 8].name}</span></div>`;
  }
  if (isBuilding(tile.type) || isZone(tile.type)) {
    html += `<div class="row"><span>İnkişaf səviyyəsi:</span><span>Səviyyə ${tile.level} / 3</span></div>`;
  }
  if (isRoad(tile.type)) {
    html += `<div class="row"><span>Trafik sıxlığı:</span><span>${Math.round(tile.traffic * 100)}%</span></div>`;
  }
  html += `<div class="row"><span>Yeraltı xətlər:</span><span>${tile.hasPipe ? '🚰 Boru ' : ''}${tile.hasCable ? '🔌 Kabel' : (!tile.hasPipe ? 'Yoxdur' : '')}</span></div>`;
  html += `<div class="row"><span>Elektrik təchizatı:</span><span>${Game.powered[y][x] ? '⚡ Aktiv' : '❌ Yoxdur'}</span></div>`;
  html += `<div class="row"><span>Su təchizatı:</span><span>${Game.watered[y][x] ? '💧 Aktiv' : '❌ Boru lazımdır'}</span></div>`;
  html += `<div class="row"><span>Kanalizasiya:</span><span>${Game.sewaged[y][x] ? '🚽 Aktiv' : '❌ Boru lazımdır'}</span></div>`;
  html += `<div class="row"><span>Çirklənmə / Torpaq dəyəri:</span><span>${Math.round(Game.pollution[y][x])} / ${Math.round(Game.landValue[y][x])}</span></div>`;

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
    const el = document.createElement('div');
    el.className = 'tool' + (Game.selectedTool && Game.selectedTool.id === tool.id ? ' active' : '');
    const costLabel = tool.cost > 0 ? `$${tool.cost}` : 'Pulsuz';
    el.innerHTML = `<div class="ico">${tool.icon}</div><div>${tool.name}</div><div class="cost">${costLabel}</div>`;
    el.title = tool.desc || '';

    el.addEventListener('click', () => {
      Game.hooks.haptic(8);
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
      document.getElementById('taxPanel').classList.remove('show');

      if (tool.underground) {
        toggleUndergroundMode(true);
      }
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
  document.querySelectorAll('.catTab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.catTab').forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      Game.selectedCategory = tab.dataset.cat;
      renderToolGrid();
    });
  });

  document.querySelectorAll('#timeControls .tbtn').forEach(btn => {
    btn.addEventListener('click', () => {
      setGameSpeed(parseInt(btn.dataset.speed, 10));
    });
  });

  document.getElementById('panModeBtn').addEventListener('click', activatePanMode);
  document.getElementById('ugToggleBtn').addEventListener('click', () => toggleUndergroundMode());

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