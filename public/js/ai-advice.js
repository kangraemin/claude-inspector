// 분석 결과 아래의 최적화 조언.
import { ai, askAnalysis, failureText, stopAnalysis } from './ai-state.js';
import { $, esc, onAction } from './dom.js';
import { currentLocale, t } from './i18n.js';
import { markdownToHtml } from './markdown.js';
import { advicePrompt } from './prompts.js';

const STORAGE_KEY = 'ci-auto-optimize';
let auto = localStorage.getItem(STORAGE_KEY) !== 'false';

const button = (label) => `<button class="copy-small" data-action="advice">${label}</button>`;

export function adviceHtml() {
  const { status, text, partial, startedAt } = ai.advice;
  if (status === 'running') {
    return `<div class="advice-running">
        <div class="aiflow-spinner small"></div>
        <span>${t('aiflow.analyzing')}</span>
        <span class="mono" data-elapsed-since="${startedAt}"></span>
        <button class="copy-small" data-action="cancelAdvice">${t('aiflow.cancelAnalysis')}</button>
      </div>
      ${partial ? `<div class="advice-partial">${esc(partial)}</div>` : ''}`;
  }
  if (status === 'done') return `<div class="advice-text">${markdownToHtml(text)}</div>${button(t('aiflow.reanalyze'))}`;
  return `<div class="advice-intro">${t('aiflow.optimizationDesc')}</div>${button(`⚡ ${t('aiflow.optimizationTitle')}`)}`;
}

export const autoToggleHtml = () => `<button class="copy-small auto-toggle${auto ? ' on' : ''}" data-action="autoAdvice">${t(auto ? 'aiflow.autoOn' : 'aiflow.autoOff')}</button>`;

function render() {
  const box = $('aiflowOptContent');
  if (!box) return;
  box.innerHTML = adviceHtml();
  const partial = box.querySelector('.advice-partial');
  if (partial) partial.scrollTop = partial.scrollHeight;
}

async function start() {
  if (ai.advice.status === 'running') return;
  ai.advice = { status: 'running', text: '', partial: '', startedAt: Date.now() };
  render();
  const result = await askAnalysis(advicePrompt(ai.captures, currentLocale()), (all) => {
    ai.advice.partial = all;
    render();
  });
  if (!result) return;
  let text = t('aiflow.noAnswer');
  if (!result.success) text = t('aiflow.analyzeFail', { error: failureText(result) });
  else if (result.response.trim()) text = result.response;
  ai.advice = { status: 'done', text, partial: '' };
  render();
  $('aiflowOptContent')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

export function startAdviceIfAuto() {
  if (auto && ai.advice.status === 'idle') start();
}

onAction({
  advice: start,
  cancelAdvice() {
    stopAnalysis();
    ai.advice = { status: 'idle', text: '', partial: '' };
    render();
  },
  autoAdvice(el) {
    auto = !auto;
    localStorage.setItem(STORAGE_KEY, String(auto));
    el.outerHTML = autoToggleHtml();
    startAdviceIfAuto();
  },
});
