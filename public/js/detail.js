// 오른쪽 상세 화면. 탭에 맞는 본문을 그리고, 바뀐 곳만 다시 그린다.
import { renderAi } from './ai-flow.js';
import { ai } from './ai-state.js';
import { anatomyHtml } from './anatomy.js';
import { addOpened, renderList } from './capture-list.js';
import { chipBarHtml, chipsOf, clearHighlight, highlightChip, highlightToolUse } from './chips.js';
import { copyFrom } from './clipboard.js';
import { compareHtml } from './compare-view.js';
import { costPillHtml } from './cost.js';
import { $, esc, onAction } from './dom.js';
import { t } from './i18n.js';
import { jsonTreeHtml } from './json-tree.js';
import { flowHtml } from './flow-view.js';
import { clearMarks, refreshMarks, resetSearch, searchBarHtml } from './search.js';
import { sizeHtml } from './size-view.js';
import { captureById, state } from './state.js';

const COPYABLE = ['request', 'response'];
const WITH_CHIPS = ['request', 'analysis'];
const treeHtml = (data) => `<div class="json-tree-view jt-lined" id="proxyDetailCode">${jsonTreeHtml(data)}</div>`;
const noteHtml = (text) => `<div class="detail-note">${text}</div>`;

function requestHtml(entry) {
  return entry.body ? costPillHtml(entry) + treeHtml(entry.body) : noteHtml(t('proxy.noBody'));
}

function responseHtml({ response, imported }) {
  if (!response) return noteHtml(t(imported ? 'proxy.noResponse' : 'proxy.waitingResponse'));
  const error = response.error ? `<div class="detail-error">${esc(t('proxy.upstreamFail', { error: response.error }))}</div>` : '';
  if (response.body === null || response.body === undefined || response.body === '') return error || noteHtml(t('proxy.noBody'));
  return error + treeHtml(response.body);
}

const BODY = {
  request: requestHtml,
  response: responseHtml,
  analysis: (entry) => anatomyHtml(entry.body),
  size: (entry) => (entry.body ? sizeHtml(entry) : noteHtml(t('proxy.noBody'))),
  flow: flowHtml,
  compare: compareHtml,
};

export function renderDetail() {
  if (state.tab === 'aiflow') { renderAi(); return; }
  const view = $('proxyDetailView');
  const entry = state.selected;
  view.dataset.layout = 'fixed';
  if (!entry) {
    view.innerHTML = `<div class="proxy-empty"><span class="proxy-empty-icon">🔍</span><span>${t('proxy.selectRequest')}</span></div>`;
    return;
  }
  const chips = WITH_CHIPS.includes(state.tab) ? chipsOf(entry.body) : [];
  if (!chips.some((chip) => chip.key === state.chip)) state.chip = null;
  view.innerHTML = `${searchBarHtml()}<div class="chip-bar" id="chipBar">${chipBarHtml(chips)}</div>${BODY[state.tab](entry)}`;
  showChip(chips);
}

/** 고른 칩의 자리를 칠하고 그리로 옮긴다. 검색 표시는 그 위에 다시 입힌다. */
function showChip(chips) {
  const chip = chips.find((c) => c.key === state.chip);
  const code = $('proxyDetailCode');
  clearMarks();
  if (code) {
    clearHighlight(code);
    if (chip) highlightChip(code, chip.target);
  } else {
    document.querySelector('.mech-section-active')?.classList.remove('mech-section-active');
    const section = chip && document.querySelector(`.analysis-view [data-mech-key="${chip.key}"]`);
    section?.classList.add('mech-section-active');
    section?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }
  refreshMarks();
}

export function showTab(tab) {
  state.tab = tab;
  state.chip = null;
  resetSearch();
  for (const button of document.querySelectorAll('.dtab')) button.classList.toggle('active', button.dataset.dtab === tab);
  $('copyDetailBtn').hidden = !COPYABLE.includes(tab);
  window.electronAPI.trackEvent('detail_tab_viewed', { tab });
  renderList();
  renderDetail();
}

/** 끝에 덧붙기만 하는 화면을 다시 그린다. 보던 자리와 펼친 것은 그대로 둔다. */
function renderInPlace() {
  const view = () => document.querySelector('.analysis-view');
  const top = view()?.scrollTop ?? 0;
  const opened = [...document.querySelectorAll('.analysis-view details')].map((box) => box.open);
  const input = document.activeElement?.id === 'proxyDetailSearchInput' ? document.activeElement : null;
  const [typed, from, to] = [input?.value, input?.selectionStart, input?.selectionEnd];
  renderDetail();
  document.querySelectorAll('.analysis-view details').forEach((box, i) => { box.open = opened[i] ?? box.open; });
  if (view()) view().scrollTop = top;
  if (input) {
    const next = $('proxyDetailSearchInput');
    next.value = typed;
    next.focus();
    next.setSelectionRange(from, to);
  }
}

/** 보고 있던 요청의 응답이 왔다. 응답과 상관있는 곳만 고친다. */
export function responseArrived(entry) {
  if (entry !== state.selected) return;
  if (state.tab === 'response') renderDetail();
  if (state.tab === 'size' || state.tab === 'flow') renderInPlace();
  const pill = $('costPill');
  if (state.tab === 'request' && pill) pill.outerHTML = costPillHtml(entry);
}

const toolUseIn = (blocks, name) => (Array.isArray(blocks) ? blocks.find((c) => c.type === 'tool_use' && c.name === name)?.id : null);

/** 분석 결과의 Request #n에서 그 요청으로 간다. 도구 이름이 있으면 그 호출까지 간다. */
function jump(ref) {
  const entry = captureById(ai.captures[ref.dataset.request - 1]?.id);
  if (!entry) return; // 50개가 넘어 목록에서 밀려난 요청이다
  const { tool } = ref.dataset;
  const inRequest = tool && (entry.body?.messages || []).map((m) => toolUseIn(m.content, tool)).find(Boolean);
  const inResponse = tool && !inRequest && toolUseIn(entry.response?.body?.content, tool);
  select(entry);
  showTab(inResponse ? 'response' : 'request');
  document.querySelector('.prx-entry.selected')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  if (inRequest || inResponse) highlightToolUse($('proxyDetailCode'), inRequest || inResponse);
}

function select(entry) {
  state.selected = entry;
  state.base = null;
}

/** 파일에서 연 캡처를 목록에 올리고 가장 최근 것을 보여 준다. */
export function showOpened(entries) {
  addOpened(entries);
  select(entries[0]);
  renderList();
  renderDetail();
}

export function initDetail() {
  document.addEventListener('change', ({ target }) => {
    if (target.id !== 'compareBase') return;
    state.base = captureById(Number(target.value));
    renderDetail();
  });
}

onAction({
  tab: (button) => showTab(button.dataset.dtab),
  open(row) {
    select(captureById(Number(row.dataset.id)));
    renderList();
    renderDetail();
  },
  chip(el) {
    state.chip = state.chip === el.dataset.key ? null : el.dataset.key;
    const chips = chipsOf(state.selected.body);
    $('chipBar').innerHTML = chipBarHtml(chips);
    showChip(chips);
  },
  jump,
  showTool({ dataset }) {
    showTab(dataset.now ? 'response' : 'request');
    highlightToolUse($('proxyDetailCode'), dataset.tool);
  },
  copyDetail(button) {
    const entry = state.selected;
    const data = state.tab === 'request' ? entry?.body : entry?.response?.body;
    if (data === null || data === undefined) return;
    copyFrom(button, typeof data === 'string' ? data : JSON.stringify(data, null, 2), '✓', () => t('copy.copy'));
  },
});
