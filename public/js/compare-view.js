// Compare 탭. 이전 요청과 견줘 늘고 빠지고 바뀐 것만 보여 준다.
import { timeOf } from './capture-list.js';
import { compareBodies } from './compare.js';
import { $, esc } from './dom.js';
import { byteLength } from './format.js';
import { t } from './i18n.js';
import { state } from './state.js';

const MARK = { added: '+', removed: '−', same: ' ' };
const kb = (bytes) => (bytes / 1024).toFixed(1);
function deltaText(bytes) {
  if (!bytes) return '';
  const size = Math.abs(bytes);
  return `${bytes > 0 ? '+' : '−'}${size < 1024 ? `${size} B` : `${kb(size)} KB`}`;
}

/** 따로 고르지 않았으면 같은 대화에서 바로 앞에 온 요청. 끊겨서 똑같이 다시 보낸 것은 건너뛴다. */
function baseOf(entry) {
  if (state.base) return state.base;
  const at = state.captures.indexOf(entry);
  const earlier = state.captures.filter((each, i) => i > at && each !== entry && each.body && each.sessionId === entry.sessionId);
  const body = JSON.stringify(entry.body);
  return earlier.find((each) => JSON.stringify(each.body) !== body) || earlier[0] || null;
}

function optionsHtml(entry, base) {
  const others = state.captures.filter((each) => each !== entry && each.body);
  if (base && !others.includes(base)) others.push(base); // 목록에서 밀려난 요청
  const label = (each) => `${timeOf(each)} · ${each.body.model || '?'} · ${t('compare.messageCount', { count: each.body.messages?.length ?? 0 })}`;
  return `<option value="" disabled${base ? '' : ' selected'}>${t('compare.choose')}</option>`
    + others.map((each) => `<option value="${each.id}"${each === base ? ' selected' : ''}>${esc(label(each))}</option>`).join('');
}

/** 새 요청이 오면 고를 것만 늘린다. 보던 비교는 그대로 둔다. */
export function refreshBaseOptions() {
  const select = $('compareBase');
  if (!select) return;
  const { value } = select;
  select.innerHTML = optionsHtml(state.selected, baseOf(state.selected));
  select.value = value;
}

const lineHtml = (line) => (line.type === 'skipped'
  ? `<div class="diff-skip">⋯ ${t('compare.skipped', { count: line.count })}</div>`
  : `<div class="diff-line ${line.type}"><span class="diff-mark">${MARK[line.type]}</span>${esc(line.value)}</div>`);

function changeHtml({ type, part, lines }) {
  const body = lines ? lines.map(lineHtml).join('') : esc(part.text);
  return `<div class="diff-change ${type}">
    <div class="diff-head"><span class="diff-badge ${type}">${t(`compare.${type}`)}</span><span class="diff-label">${esc(part.label)}</span><span class="diff-kind">${t(`kinds.${part.kind}`)}</span></div>
    <div class="analysis-block${lines ? ' diff-lines' : ''}">${body}</div>
  </div>`;
}

function groupHtml({ group, changes, same, delta }) {
  return `<div class="analysis-section" data-group="${group}">
    <div class="diff-group"><span>${t(`compare.${group}`)}</span><span class="diff-delta">${deltaText(delta)}</span></div>
    ${changes.map(changeHtml).join('') || `<div class="view-sub">${t('compare.unchanged')}</div>`}
    ${changes.length && same ? `<div class="view-sub">${t('compare.same', { count: same })}</div>` : ''}
  </div>`;
}

export function compareHtml(entry) {
  if (!entry.body) return `<div class="detail-note">${t('proxy.noBody')}</div>`;
  const base = baseOf(entry);
  const canChoose = base || state.captures.some((each) => each !== entry && each.body);
  const picker = canChoose ? `<label class="compare-pick"><span>${t('compare.base')}</span><select id="compareBase">${optionsHtml(entry, base)}</select></label>` : '';
  if (!base) return `<div class="analysis-view">${picker}<div class="analysis-none">${t(canChoose ? 'compare.none' : 'compare.alone')}</div></div>`;
  const [from, to] = [base, entry].map((each) => kb(byteLength(each.body)));
  return `<div class="analysis-view">
    ${picker}
    <div class="view-sub">${t('compare.total', { from, to })}</div>
    ${compareBodies(base.body, entry.body).map(groupHtml).join('')}
  </div>`;
}
