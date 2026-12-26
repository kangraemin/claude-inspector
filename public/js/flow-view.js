// Tool Flow 탭. 질문, 도구 호출, 결과, 답을 차례로 보여 준다. Claude를 부르지 않는다.
import { esc } from './dom.js';
import { t } from './i18n.js';
import { toolFlow } from './tool-flow.js';

const PREVIEW = 120;
const oneLine = (text) => text.replace(/\s+/g, ' ').trim().slice(0, PREVIEW);
const tag = (text, cls = '') => `<span class="flow-tag ${cls}">${text}</span>`;
const textHtml = (text) => `<div class="flow-text">${esc(text)}</div>`;

function resultHtml({ result }, isNow) {
  if (!result) return `<div class="flow-result"><span class="flow-arrow">↳</span>${tag(t(isNow ? 'flow.pending' : 'flow.missing'), 'wait')}</div>`;
  return `<details class="flow-result">
    <summary><span class="flow-arrow">↳</span>${tag(t(result.isError ? 'flow.failed' : 'flow.result'), result.isError ? 'bad' : 'ok')}${result.isNew && !isNow ? tag(t('flow.isNew'), 'new') : ''}<span class="flow-preview">${esc(oneLine(result.text))}</span></summary>
    <div class="analysis-block">${esc(result.text)}</div>
  </details>`;
}

function callHtml(call, isNow) {
  const input = JSON.stringify(call.input ?? {}, null, 2);
  return `<div class="flow-call">
    <details>
      <summary><span class="flow-tool">${esc(call.name)}</span><span class="flow-preview">${esc(oneLine(input))}</span></summary>
      <div class="analysis-block">${esc(input)}</div>
      <button class="copy-small" data-action="showTool" data-tool="${esc(call.id)}"${isNow ? ' data-now="1"' : ''}>${t('flow.show')}</button>
    </details>
    ${resultHtml(call, isNow)}
  </div>`;
}

function stepHtml(step) {
  if (step.type === 'user') {
    return `<div class="flow-step user">
      <div class="flow-head">${step.texts.length ? t('flow.user') : 'Claude Code'}${step.injected ? tag(t('flow.injected', { count: step.injected })) : ''}</div>
      ${step.texts.map(textHtml).join('')}
    </div>`;
  }
  return `<div class="flow-step answer${step.isNow ? ' now' : ''}">
    <div class="flow-head">${t('flow.round', { n: step.round })}${step.isNow ? tag(t('flow.now'), 'new') : ''}${step.calls.length > 1 ? tag(t('flow.parallel', { count: step.calls.length })) : ''}</div>
    ${step.texts.map(textHtml).join('')}
    ${step.calls.map((call) => callHtml(call, step.isNow)).join('')}
  </div>`;
}

export function flowHtml(entry) {
  const steps = toolFlow(entry.body, entry.response);
  if (!steps.length) return `<div class="analysis-view"><div class="analysis-none">${t('flow.empty')}</div></div>`;
  return `<div class="analysis-view">
    <div class="view-head"><div class="view-title">${t('flow.title')}</div><div class="view-sub">${t('flow.desc')}</div></div>
    <div class="flow-steps">${steps.map(stepHtml).join('')}</div>
  </div>`;
}
