import { APP_VERSION, GITHUB_REPO } from '../core/config.js';
import { Game } from '../core/state.js';

const API_URL = `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`;

export function triggerSubtleHaptic(ms = 8) {
  try {
    if (navigator.vibrate) navigator.vibrate(ms);
  } catch (_) {}
}

function isNewerVersion(latest, current) {
  const clean = (v) => v.replace(/^v/i, '').split('.').map(n => parseInt(n, 10) || 0);
  const l = clean(latest);
  const c = clean(current);
  const len = Math.max(l.length, c.length);
  for (let i = 0; i < len; i++) {
    const lv = l[i] || 0;
    const cv = c[i] || 0;
    if (lv > cv) return true;
    if (lv < cv) return false;
  }
  return false;
}

function showUpdateBanner(version, notes, url) {
  let banner = document.getElementById('ghUpdateBanner');
  if (!banner) {
    banner = document.createElement('div');
    banner.id = 'ghUpdateBanner';
    banner.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.75);backdrop-filter:blur(8px);z-index:9999;display:flex;align-items:center;justify-content:center;padding:20px;';
    document.body.appendChild(banner);
  }
  banner.innerHTML = `
    <div style="max-width:380px;width:100%;background:rgba(18,24,40,0.96);border:1px solid rgba(125,211,252,0.4);border-radius:16px;padding:20px;color:#e8ecf4;box-shadow:0 12px 40px rgba(0,0,0,0.6);">
      <h3 style="color:#7dd3fc;margin-bottom:8px;font-size:16px;">🚀 Yeni Versiya Mövcuddur (${version})</h3>
      <p style="font-size:12px;opacity:0.85;margin-bottom:12px;max-height:100px;overflow-y:auto;white-space:pre-line;">${notes}</p>
      <div style="display:flex;gap:8px;">
        <button id="ghUpdLater" style="flex:1;padding:10px;border-radius:10px;border:1px solid rgba(255,255,255,0.15);background:rgba(255,255,255,0.06);color:#cbd5e1;font-weight:600;cursor:pointer;">Sonra</button>
        <button id="ghUpdDownload" style="flex:1;padding:10px;border-radius:10px;border:none;background:linear-gradient(90deg,#0284c7,#6366f1);color:#fff;font-weight:600;cursor:pointer;">Yüklə (.APK)</button>
      </div>
    </div>
  `;
  document.getElementById('ghUpdLater').onclick = () => banner.remove();
  document.getElementById('ghUpdDownload').onclick = () => window.open(url, '_blank');
}

export async function checkGitHubUpdates(manual = false) {
  try {
    if (manual) Game.hooks.showToast('Yeniləmələr yoxlanılır...');
    const res = await fetch(API_URL, { headers: { Accept: 'application/vnd.github.v3+json' } });
    if (!res.ok) {
      if (manual) Game.hooks.showToast('Hələ ki, buraxılış (Release) tapılmadı.');
      return;
    }
    const data = await res.json();
    const latestTag = data.tag_name || '';
    const apkAsset = (data.assets || []).find(a => a.name.endsWith('.apk'));
    const downloadUrl = apkAsset ? apkAsset.browser_download_url : data.html_url;

    if (isNewerVersion(latestTag, APP_VERSION)) {
      showUpdateBanner(latestTag, data.body || 'Yeni funksiyalar və xəta düzəlişləri.', downloadUrl);
    } else if (manual) {
      Game.hooks.showToast(`Ən son versiyadasınız (v${APP_VERSION})`);
    }
  } catch (_) {
    if (manual) Game.hooks.showToast('İnternet bağlantısı yoxdur (Oflayn rejim).');
  }
}

export function initUpdater() {
  document.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button, .tool, .catTab, .tbtn, .mbtn')) {
      triggerSubtleHaptic(8);
    }
  }, { passive: true });

  const updBtn = document.getElementById('btnCheckUpdate');
  if (updBtn) {
    updBtn.textContent = `🔄 Yeniləmələri yoxla (v${APP_VERSION})`;
    updBtn.onclick = () => checkGitHubUpdates(true);
  }

  let lastBackPress = 0;
  document.addEventListener('backbutton', (e) => {
    e.preventDefault();
    const openModal = document.querySelector('.modal.show, #infoSheet.show, #taxPanel.show');
    if (openModal) {
      openModal.classList.remove('show');
      return;
    }
    const now = Date.now();
    if (now - lastBackPress < 2000) {
      if (navigator.app && navigator.app.exitApp) navigator.app.exitApp();
    } else {
      lastBackPress = now;
      Game.hooks.showToast('Çıxmaq üçün geri düyməsini təkrar basın');
    }
  }, false);

  setTimeout(() => checkGitHubUpdates(false), 3000);
}