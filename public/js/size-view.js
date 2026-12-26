// Size 탭. 요청이 무엇으로 차 있는지 막대로 보여 준다. 줄을 누르면 큰 것부터 펼친다.
import { costSummary } from './cost.js';
import { esc } from './dom.js';
import { estimateTokens, formatTokens } from './format.js';
import { t } from './i18n.js';
import { sizeMap } from './parts.js';

const MAX_ITEMS = 30;
const percent = (share) => (share >= 0.1 ? (share * 100).toFixed(0) : (share * 100).toFixed(1));
const tokens = (kind, bytes) => (kind === 'image' ? '' : `~${formatTokens(estimateTokens(bytes))} tok`);

function itemsHtml({ kind, items }) {
  const rows = items.slice(0, MAX_ITEMS).map((part) => `<div class="size-item"><span class="size-item-name">${esc(part.label)}</span><span>${tokens(kind, part.bytes)}</span></div>`);
  if (items.length > MAX_ITEMS) rows.push(`<div class="size-item">${t('size.more', { count: items.length - MAX_ITEMS })}</div>`);
  return rows.join('');
}

function rowHtml(row, widest) {
  return `<details class="size-row kind-${row.kind}">
    <summary>
      <span class="size-name">${t(`kinds.${row.kind}`)}${row.items.length ? ` <span class="size-count">${row.items.length}</span>` : ''}</span>
      <span class="size-track"><span class="size-fill" style="width:${((row.share / widest) * 100).toFixed(2)}%"></span></span>
      <span class="size-share">${percent(row.share)}%</span>
      <span class="size-tokens">${tokens(row.kind, row.bytes)}</span>
    </summary>
    <div class="size-items">${itemsHtml(row)}</div>
  </details>`;
}

export function sizeHtml(entry) {
  const { total, rows } = sizeMap(entry.body);
  const measured = costSummary(entry)?.input;
  const kb = (total / 1024).toFixed(1);
  const headline = t(measured ? 'size.actual' : 'size.total', { kb, tokens: formatTokens(measured || estimateTokens(total)) });
  return `<div class="analysis-view">
    <div class="view-head"><div class="view-title">${t('size.title')}</div><div class="view-sub">${headline}</div></div>
    <div class="size-stack">${rows.map((row) => `<span class="kind-${row.kind}" style="flex-grow:${row.bytes}" title="${esc(`${t(`kinds.${row.kind}`)} ${percent(row.share)}%`)}"></span>`).join('')}</div>
    <div>${rows.map((row) => rowHtml(row, rows[0].share)).join('')}</div>
    <div class="view-sub">${t('size.note')}</div>
  </div>`;
}
