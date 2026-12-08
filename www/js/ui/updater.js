import { APP_VERSION, GITHUB_REPO } from '../core/config.js';
import { Game } from '../core/state.js';

const RELEASES_API = `https://api.github.com/repos/${GITHUB_REPO}/releases?per_page=5`;
const RELEASES_ATOM = `https://github.com/${GITHUB_REPO}/releases.atom`;

export function triggerSubtleHaptic(ms = 8) {
  try {
    if (navigator.vibrate) navigator.vibrate(ms);
  } catch (_) {}
}

function isNewerVersion(latest, current) {
  const clean = (v) => String(v || '').replace(/^v/i, '').trim().split('.').map(n => parseInt(n, 10) || 0);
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

function buildDirectApkUrl(tag) {
  const cleanTag = tag.startsWith('v') ? tag : `v${tag}`;
  return `https://github.com/${GITHUB_REPO}/releases/download/${cleanTag}/CityOnTheHorizon-${cleanTag}.apk`;
}

async function fetchLatestFromApi() {
  const res = await fetch(`${RELEASES_API}&_t=${Date.now()}`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`HTTP_${res.status}`);
  const list = await res.json();
  if (!Array.isArray(list)) throw new Error('INVALID_JSON');
  const rel = list.find(r => !r.draft && !r.prerelease) || list.find(r => !r.draft);
  if (!rel || !rel.tag_name) return null;

  const apkAsset = (rel.assets || []).find(a => a.name && a.name.endsWith('.apk'));
  return {
    tag: rel.tag_name,
    notes: rel.body || 'Yeni funksiyalar və təkmilləşdirmələr.',
    url: apkAsset ? apkAsset.browser_download_url : buildDirectApkUrl(rel.tag_name),
    pageUrl: rel.html_url || `https://github.com/${GITHUB_REPO}/releases/latest`
  };
}

async function fetchLatestFromAtom() {
  const res = await fetch(`${RELEASES_ATOM}?_t=${Date.now()}`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`ATOM_${res.status}`);
  const xmlText = await res.text();
  const doc = new DOMParser().parseFromString(xmlText, 'text/xml');
  const entry = doc.querySelector('entry');
  if (!entry) return null;

  const linkEl = entry.querySelector('link[href]');
  const href = linkEl ? linkEl.getAttribute('href') : '';
  const match = href.match(/\/releases\/tag\/([^/?#]+)/);
  const tag = match ? decodeURIComponent(match[1]) : (entry.querySelector('title')?.textContent || '').trim();
  if (!tag) return null;

  return {
    tag,
    notes: 'Yeni buraxılış mövcuddur. Birbaşa .APK paketini endirib quraşdıra bilərsiniz.',
    url: buildDirectApkUrl(tag),
    pageUrl: href || `https://github.com/${GITHUB_REPO}/releases/latest`
  };
}

function showUpdateBanner(info) {
  let banner = document.getElementById('ghUpdateBanner');
  if (!banner) {
    banner = document.createElement('div');
    banner.id = 'ghUpdateBanner';
    banner.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.78);backdrop-filter:blur(8px);z-index:9999;display:flex;align-items:center;justify-content:center;padding:20px;';
    document.body.appendChild(banner);
  }
  banner.innerHTML = `
    <div style="max-width:390px;width:100%;background:rgba(16,23,40,0.98);border:1px solid rgba(125,211,252,0.45);border-radius:16px;padding:20px;color:#e8ecf4;box-shadow:0 16px 48px rgba(0,0,0,0.7);">
      <h3 style="color:#7dd3fc;margin-bottom:8px;font-size:16px;">🚀 Yeni Versiya Mövcuddur (${info.tag})</h3>
      <p style="font-size:12px;opacity:0.88;margin-bottom:12px;max-height:110px;overflow-y:auto;white-space:pre-line;line-height:1.45;">${info.notes}</p>
      <div style="display:flex;gap:8px;margin-bottom:10px;">
        <button id="ghUpdLater" style="flex:1;padding:10px;border-radius:10px;border:1px solid rgba(255,255,255,0.15);background:rgba(255,255,255,0.06);color:#cbd5e1;font-weight:700;cursor:pointer;">Sonra</button>
        <button id="ghUpdDownload" style="flex:1;padding:10px;border-radius:10px;border:none;background:linear-gradient(90deg,#0284c7,#6366f1);color:#fff;font-weight:700;cursor:pointer;">Yüklə (.APK)</button>
      </div>
      <div style="text-align:center;">
        <a href="${info.pageUrl}" target="_blank" rel="noopener" style="font-size:11px;color:#94a3b8;text-decoration:underline;">GitHub Release səhifəsini aç</a>
      </div>
    </div>
  `;
  document.getElementById('ghUpdLater').onclick = () => banner.remove();
  document.getElementById('ghUpdDownload').onclick = () => {
    Game.hooks.showToast('📥 APK endirilməsi başladılır...');
    window.location.href = info.url;
  };
}

export async function checkGitHubUpdates(manual = false) {
  try {
    if (manual) Game.hooks.showToast('Yeniləmələr yoxlanılır...');
    let latest = null;
    try {
      latest = await fetchLatestFromApi();
    } catch (_) {
      latest = await fetchLatestFromAtom();
    }

    if (!latest) {
      if (manual) Game.hooks.showToast('Buraxılış məlumatı tapılmadı.');
      return;
    }

    if (isNewerVersion(latest.tag, APP_VERSION)) {
      showUpdateBanner(latest);
    } else if (manual) {
      Game.hooks.showToast(`Ən son versiyadasınız (v${APP_VERSION})`);
    }
  } catch (err) {
    if (manual) Game.hooks.showToast('Bağlantı xətası (Oflayn rejim).');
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