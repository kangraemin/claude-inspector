// 오른쪽 상세 화면. 탭에 맞는 본문을 그리고, 바뀐 곳만 다시 그린다.
import { renderAi } from './ai-flow.js';
import { ai } from './ai-state.js';
import { anatomyHtml } from './anatomy.js';
import { renderList } from './capture-list.js';
import { chipBarHtml, chipsOf, clearHighlight, highlightChip, highlightToolUse } from './chips.js';
import { copyFrom } from './clipboard.js';
import { costPillHtml } from './cost.js';
import { $, esc, onAction } from './dom.js';
import { t } from './i18n.js';
import { jsonTreeHtml } from './json-tree.js';
import { clearMarks, refreshMarks, resetSearch, searchBarHtml } from './search.js';
import { captureById, selectedEntry, state } from './state.js';

const COPYABLE = ['request', 'response'];
const treeHtml = (data) => `<div class="json-tree-view jt-lined" id="proxyDetailCode">${jsonTreeHtml(data)}</div>`;
const noteHtml = (text) => `<div class="detail-note">${text}</div>`;

function requestHtml(entry) {
  return entry.body ? costPillHtml(entry) + treeHtml(entry.body) : noteHtml(t('proxy.noBody'));
}

function responseHtml({ response }) {
  if (!response) return noteHtml(t('proxy.waitingResponse'));
  const error = response.error ? `<div class="detail-error">${esc(t('proxy.upstreamFail', { error: response.error }))}</div>` : '';
  if (response.body === null || response.body === undefined || response.body === '') return error || noteHtml(t('proxy.noBody'));
  return error + treeHtml(response.body);
}

const BODY = {
  request: requestHtml,
  response: responseHtml,
  analysis: (entry) => anatomyHtml(entry.body),
};

export function renderDetail() {
  if (state.tab === 'aiflow') { renderAi(); return; }
  const view = $('proxyDetailView');
  const entry = selectedEntry();
  view.dataset.layout = 'fixed';
  if (!entry) {
    view.innerHTML = `<div class="proxy-empty"><span class="proxy-empty-icon">🔍</span><span>${t('proxy.selectRequest')}</span></div>`;
    return;
  }
  const chips = state.tab === 'response' ? [] : chipsOf(entry.body);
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

/** 보고 있던 요청의 응답이 왔다. 응답과 상관있는 곳만 고친다. */
export function responseArrived(entry) {
  if (entry.id !== state.selectedId) return;
  if (state.tab === 'response') renderDetail();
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
  state.selectedId = entry.id;
  showTab(inResponse ? 'response' : 'request');
  document.querySelector('.prx-entry.selected')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  if (inRequest || inResponse) highlightToolUse($('proxyDetailCode'), inRequest || inResponse);
}

onAction({
  tab: (button) => showTab(button.dataset.dtab),
  open(row) {
    state.selectedId = Number(row.dataset.id);
    renderList();
    renderDetail();
  },
  chip(el) {
    state.chip = state.chip === el.dataset.key ? null : el.dataset.key;
    const chips = chipsOf(selectedEntry().body);
    $('chipBar').innerHTML = chipBarHtml(chips);
    showChip(chips);
  },
  jump,
  copyDetail(button) {
    const entry = selectedEntry();
    const data = state.tab === 'request' ? entry?.body : entry?.response?.body;
    if (data === null || data === undefined) return;
    copyFrom(button, typeof data === 'string' ? data : JSON.stringify(data, null, 2), '✓', () => t('copy.copy'));
  },
});
