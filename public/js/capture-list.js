// 가운데 줄의 캡처 목록. 누르면 무엇을 할지는 탭에 따라 다르다(open = 보기, pick = 분석에 고르기).
import { $, esc } from './dom.js';
import { currentLocale, t } from './i18n.js';
import { MAX_CAPTURES, captureById, state } from './state.js';

const SESSION_COLORS = ['var(--blue)', 'var(--green)', 'var(--orange)', 'var(--purple)', 'var(--cyan)', 'var(--yellow)'];
const sessionColors = new Map();
let timer = null;

function colorOf(sessionId) {
  if (!sessionColors.has(sessionId)) sessionColors.set(sessionId, SESSION_COLORS[sessionColors.size % SESSION_COLORS.length]);
  return sessionColors.get(sessionId);
}

export const timeOf = (entry) => (entry.at ? new Date(entry.at).toLocaleTimeString(currentLocale() === 'ko' ? 'ko-KR' : 'en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : entry.ts);

function statusHtml({ response, imported }) {
  if (!response && imported) return '<span class="prx-status">–</span>';
  if (!response) return '<span class="prx-status">…</span>';
  const ok = !response.error && response.status < 400;
  return `<span class="prx-status ${ok ? 'ok' : 'bad'}">${response.status || 'ERR'}</span>`;
}

function rowHtml(entry, picking) {
  const picked = picking && state.picked.has(entry.id);
  const classes = ['prx-entry', entry === state.selected && 'selected', picked && 'aiflow-checked'].filter(Boolean).join(' ');
  const checkbox = picking ? `<input type="checkbox" class="aiflow-check" data-action="pickOne" data-id="${entry.id}"${picked ? ' checked' : ''}>` : '';
  const model = entry.body?.model ? `<div class="prx-model">${esc(entry.body.model)}</div>` : '';
  return `<div class="${classes}" data-action="${picking ? 'pick' : 'open'}" data-id="${entry.id}" style="border-left:3px solid ${colorOf(entry.sessionId)}">
      <div class="prx-line">
        ${checkbox}
        ${entry.imported ? `<span class="prx-file" title="${esc(entry.imported)}">📂</span>` : ''}
        <span class="prx-method">${esc(entry.method)}</span>
        <span class="prx-path">${esc(entry.path)}</span>
        ${statusHtml(entry)}
        <span class="prx-ts">${esc(timeOf(entry))}</span>
      </div>
      ${model}
    </div>`;
}

function pickAllHtml() {
  const all = state.picked.size === state.captures.length;
  return `<div class="pick-all"><label><input type="checkbox" class="aiflow-check" data-action="pickAll"${all ? ' checked' : ''}>${t(all ? 'aiflow.deselectAll' : 'aiflow.selectAll')}</label></div>`;
}

export function renderList() {
  clearTimeout(timer);
  timer = null;
  const list = $('proxyList');
  const picking = state.tab === 'aiflow';
  $('proxyCount').textContent = state.captures.length;
  list.classList.toggle('aiflow-mode', picking);
  list.innerHTML = state.captures.length
    ? (picking ? pickAllHtml() : '') + state.captures.map((entry) => rowHtml(entry, picking)).join('')
    : `<div class="hist-empty">${t('proxy.noCaptures')}</div>`;
}

/** 요청이 몰려 와도 목록은 한 번만 그린다. */
function renderListSoon() {
  timer ??= setTimeout(renderList, 50);
}

export function addRequest(entry) {
  state.captures.unshift(entry);
  // 파일에서 연 것은 밀어내지 않는다
  const old = state.captures.filter((each) => !each.imported)[MAX_CAPTURES];
  if (old) {
    state.captures.splice(state.captures.indexOf(old), 1);
    state.picked.delete(old.id);
  }
  renderListSoon();
}

/** 파일에서 연 캡처를 맨 위에 둔다. */
export function addOpened(entries) {
  state.captures.unshift(...entries);
  renderList();
}

/** 이미 목록에서 밀려난 요청의 응답이면 null을 돌려준다. */
export function addResponse(response) {
  const entry = captureById(response.id) || (state.selected?.id === response.id && state.selected);
  if (!entry) return null;
  entry.response = response;
  renderListSoon();
  return entry;
}

export function clearList() {
  state.captures = [];
  state.selected = null;
  state.base = null;
  state.picked.clear();
  sessionColors.clear();
  renderList();
}
