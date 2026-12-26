// AI Analysis 탭: 요청 고르기, 분석, 결과.
import { adviceHtml, autoToggleHtml, startAdviceIfAuto } from './ai-advice.js';
import { chatHtml } from './ai-chat.js';
import { ai, askAnalysis, failureText, pickedCaptures, resetAi } from './ai-state.js';
import { renderList } from './capture-list.js';
import { $, esc, onAction } from './dom.js';
import { drawChart } from './flowchart.js';
import { currentLocale, t } from './i18n.js';
import { analysisPrompt, parseAnalysis } from './prompts.js';
import { state } from './state.js';
import { startTips } from './tips.js';

const analyzeButton = (label, action, disabled = false) => `<button class="aiflow-btn aiflow-btn-primary" data-action="${action}"${disabled ? ' disabled' : ''}>${label}</button>`;
const statusHtml = (icon, body) => `<div class="aiflow-status"><div class="status-icon">${icon}</div>${body}</div>`;
const intro = () => `<div class="status-text">${t('aiflow.aiflowDesc')}</div>`;

function readyHtml() {
  if (!state.captures.length) return statusHtml('🧠', `${intro()}<div class="aiflow-none">${t('aiflow.noCaptures')}</div>`);
  const count = state.picked.size;
  const info = count ? t('aiflow.captureCount', { count }) : t('aiflow.selectToAnalyze');
  return statusHtml('🧠', `${intro()}<div class="aiflow-info-text">${info}</div>${analyzeButton(t('aiflow.analyzeBtn'), 'analyze', !count)}`);
}

const analyzingHtml = () => `<div class="aiflow-analyzing">
    <div class="aiflow-spinner large"></div>
    <div>
      <div class="aiflow-analyzing-text">${t('aiflow.analyzing')}</div>
      <div class="mono" id="aiflowElapsed" data-elapsed-since="${ai.startedAt}"></div>
    </div>
    <div id="aiflowTip"></div>
    <button class="cancel-btn" data-action="cancelAnalysis">${t('aiflow.cancelAnalysis')}</button>
  </div>`;

function boxHtml(mark, title, body, { sub = false, refs = '' } = {}) {
  return `<div class="aiflow-step">
    <div class="aiflow-step-header">
      <div class="aiflow-step-num${sub ? ' sub' : ''}">${mark}</div>
      <div class="aiflow-step-title">${title}</div>
      ${refs}
    </div>
    ${body}
  </div>`;
}

function stepHtml(step) {
  const tool = step.highlight ? ` data-tool="${esc(step.highlight)}"` : '';
  const refs = step.refs.map((n) => `<span class="aiflow-ref" data-action="jump" data-request="${n}"${tool} title="Request #${n}">${t('aiflow.requestRef', { n })}</span>`).join('');
  const text = step.body.split('\n').filter((line) => line.trim() && !/^\s*(\[Request\s*#|HIGHLIGHT:)/i.test(line)).join('\n');
  return boxHtml(step.num, esc(step.title), `<div class="aiflow-step-body">${esc(text)}</div>`, {
    sub: /sub-agent/i.test(step.body),
    refs: `<div class="aiflow-refs">${refs}</div>`,
  });
}

function resultHtml({ steps, summary, mermaid, raw }) {
  return `<div class="aiflow-container">
    <div class="aiflow-result-head">
      <div class="aiflow-result-title">${t('aiflow.summaryTitle')}</div>
      <div class="aiflow-result-actions">${autoToggleHtml()}<button class="aiflow-btn aiflow-btn-secondary" data-action="analyze">${t('aiflow.reanalyze')}</button></div>
    </div>
    ${steps.map(stepHtml).join('') || `<div class="aiflow-step"><div class="aiflow-step-body">${esc(raw.trim() || t('aiflow.noAnswer'))}</div></div>`}
    ${summary ? `<div class="aiflow-summary">${esc(summary)}</div>` : ''}
    ${mermaid ? boxHtml('⤵', t('aiflow.flowChartTitle'), '<div class="aiflow-mermaid" id="aiflowChart"></div>') : ''}
    ${boxHtml('⚡', t('aiflow.optimizationTitle'), `<div class="advice" id="aiflowOptContent">${adviceHtml()}</div>`)}
    ${chatHtml()}
  </div>`;
}

export function renderAi() {
  if (state.tab !== 'aiflow') return;
  const view = $('proxyDetailView');
  view.dataset.layout = ai.status === 'done' ? 'block' : 'scroll';
  if (ai.status === 'analyzing') {
    view.innerHTML = analyzingHtml();
    startTips($('aiflowTip'));
  } else if (ai.status === 'done') {
    view.innerHTML = resultHtml(ai.result);
    if (ai.result.mermaid) drawChart($('aiflowChart'), ai.result.mermaid);
  } else if (ai.status === 'error') {
    view.innerHTML = statusHtml('⚠️', `<div class="aiflow-error">${esc(ai.error)}</div>${analyzeButton(t('aiflow.reanalyze'), 'backToReady')}`);
  } else {
    view.innerHTML = readyHtml();
  }
}

/** 고를 요청이 생기거나 고른 요청이 밀려나면 안내가 달라진다. */
export function requestArrived() {
  if (ai.status === 'ready') renderAi();
}

async function analyze() {
  const captures = state.picked.size ? pickedCaptures() : ai.captures;
  if (!captures.length) return;
  resetAi();
  Object.assign(ai, { status: 'analyzing', captures, startedAt: Date.now() });
  renderAi();
  const result = await askAnalysis(analysisPrompt(captures, currentLocale()));
  if (!result) return;
  if (result.success) {
    ai.result = parseAnalysis(result.response);
    ai.status = 'done';
  } else {
    ai.error = t('aiflow.analyzeFail', { error: failureText(result) });
    ai.status = 'error';
  }
  renderAi();
  if (result.success) startAdviceIfAuto();
}

function backToReady() {
  resetAi();
  renderAi();
}

// ── 요청 고르기 ──
let lastPicked = null;

/** 돌고 있는 분석은 시작할 때 고른 요청으로 계속한다. 끝난 결과는 고른 요청과 달라지므로 지운다. */
function pickedChanged() {
  renderList();
  if (ai.status !== 'analyzing') backToReady();
}

function togglePick(id) {
  if (!state.picked.delete(id)) state.picked.add(id);
  lastPicked = id;
  pickedChanged();
}

function pickRange(id) {
  const ids = state.captures.map((entry) => entry.id);
  const [from, to] = [ids.indexOf(lastPicked), ids.indexOf(id)].sort((a, b) => a - b);
  if (from < 0) { togglePick(id); return; }
  ids.slice(from, to + 1).forEach((each) => state.picked.add(each));
  lastPicked = id;
  pickedChanged();
}

/** 몇 초째인지 적는 자리를 1초마다 고친다. */
export function initElapsed() {
  setInterval(() => {
    for (const el of document.querySelectorAll('[data-elapsed-since]')) el.textContent = `${Math.floor((Date.now() - el.dataset.elapsedSince) / 1000)}s`;
  }, 500);
}

onAction({
  analyze,
  backToReady,
  cancelAnalysis: backToReady,
  pick: (row, event) => (event.shiftKey ? pickRange : togglePick)(Number(row.dataset.id)),
  pickOne: (box) => togglePick(Number(box.dataset.id)),
  pickAll() {
    const all = state.picked.size === state.captures.length;
    state.picked = new Set(all ? [] : state.captures.map((entry) => entry.id));
    pickedChanged();
  },
});
