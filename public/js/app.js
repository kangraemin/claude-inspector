// 화면의 시작점. 모듈을 잇고 처음 화면을 그린다.
import { initChat } from './ai-chat.js';
import { initElapsed } from './ai-flow.js';
import { resetAi } from './ai-state.js';
import { clearList, renderList } from './capture-list.js';
import { initCost } from './cost.js';
import { initDetail, renderDetail } from './detail.js';
import { $, listenActions, onAction } from './dom.js';
import './capture-files.js';
import { currentLocale, onLocaleChange, renderStaticText, toggleLocale } from './i18n.js';
import { initProxy, renderProxy } from './proxy.js';
import { initSearch } from './search.js';
import { fetchTips } from './tips.js';
import { initUpdateBadge, renderUpdateBadge } from './update-badge.js';

const ONBOARDED = 'ci-onboarded';

function renderAll() {
  renderStaticText();
  $('langToggleBtn').textContent = currentLocale().toUpperCase();
  renderProxy();
  renderUpdateBadge();
  renderList();
  renderDetail();
}

async function showVersion() {
  try {
    const { version, hash } = await (await fetch('build-info.json')).json();
    $('buildVer').textContent = `v${version} (${hash})`;
  } catch { /* 개발 중에는 없을 수 있다 */ }
}

onAction({
  toggleLocale,
  clear() {
    clearList();
    resetAi();
    renderDetail();
  },
  closeOnboard() {
    localStorage.setItem(ONBOARDED, '1');
    $('onboardModal').hidden = true;
  },
});

document.body.classList.toggle('darwin', window.electronAPI.platform === 'darwin');
$('onboardModal').hidden = Boolean(localStorage.getItem(ONBOARDED));
onLocaleChange(renderAll);
listenActions();
initDetail();
initSearch();
initCost();
initChat();
initElapsed();
initUpdateBadge();
renderAll();
initProxy();
fetchTips();
showVersion();
