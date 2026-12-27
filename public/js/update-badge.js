// 새 버전 받기와 설치. 설치한 앱에서만 알림이 온다.
import { $, onAction } from './dom.js';
import { t } from './i18n.js';

const api = window.electronAPI;
let current = null; // { key, vars }

export function renderUpdateBadge() {
  const badge = $('updateBadge');
  badge.hidden = !current;
  if (!current) return;
  badge.textContent = t(`update.${current.key}`, current.vars);
  badge.disabled = current.key !== 'ready';
}

export function initUpdateBadge() {
  const show = (key) => (vars) => {
    current = { key, vars };
    renderUpdateBadge();
  };
  api.onUpdateAvailable(show('downloading'));
  api.onUpdateProgress(show('progress'));
  api.onUpdateDownloaded(show('ready'));
}

onAction({ installUpdate: () => api.installUpdate() });
