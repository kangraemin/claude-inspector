// Request 탭 위의 크기·토큰·비용 줄과, 누르면 열리는 계산 내역.
import { copyFrom } from './clipboard.js';
import { esc, onAction } from './dom.js';
import { byteLength, estimateTokens, formatTokens } from './format.js';
import { t } from './i18n.js';
import { PRICING_DATE, costOf } from './pricing.js';
import { selectedEntry } from './state.js';

const PRICING_URL = 'https://platform.claude.com/docs/en/about-claude/pricing';
const LINES = [
  ['cacheRead', 'token.cacheRead', 'token.descCacheRead'],
  ['cacheWrite', 'token.cacheWrite', 'token.descCacheWrite'],
  ['uncached', 'token.uncachedInput', 'token.descUncached'],
  ['output', 'token.output', 'token.descOutput'],
];
const dollars = (n) => (n === null ? '—' : `$${n.toFixed(4)}`);

/** 응답에 사용량이 없으면 null. */
export function costSummary(entry) {
  const usage = entry.response?.body?.usage;
  if (!usage) return null;
  const { rows, total } = costOf(entry.body?.model || entry.response.body.model, usage);
  const input = rows.cacheRead.tokens + rows.cacheWrite.tokens + rows.uncached.tokens;
  return { rows, total, input, output: rows.output.tokens, cachePercent: input ? Math.round((rows.cacheRead.tokens / input) * 100) : 0 };
}

const sizeInKb = (entry) => (byteLength(entry.body) / 1024).toFixed(1);
const totalText = ({ total }) => (total === null ? t('token.priceUnknown') : dollars(total));

export function costPillHtml(entry) {
  const badge = (text, cls = '') => `<span class="tt-badge ${cls}">${esc(text)}</span>`;
  const size = badge(`${sizeInKb(entry)} KB`);
  const cost = costSummary(entry);
  if (!cost) {
    const tokens = formatTokens(estimateTokens(byteLength(entry.body)));
    return `<div class="proxy-token-pill" id="costPill">${size}${badge(`~${tokens} tok (${t('token.estimated')})`)}</div>`;
  }
  return `<div class="proxy-token-pill" id="costPill" data-action="cost">${size}`
    + badge(`${t('token.input')} ${formatTokens(cost.input)}`)
    + badge(`${t('token.output')} ${formatTokens(cost.output)}`)
    + (cost.cachePercent > 0 ? badge(`${t('token.cache')} ${cost.cachePercent}%`, 'green') : '')
    + badge(totalText(cost), 'yellow')
    + '</div>';
}

const modelOf = (entry) => entry.body?.model || entry.response.body.model || t('token.unknown');
const priceText = ({ price }) => (price === null ? '' : ` × $${Number(price.toFixed(4))}/MTok`);

function costText(entry, cost) {
  return [
    `${t('token.model')}: ${modelOf(entry)}`,
    `${t('token.reqSize')}: ${sizeInKb(entry)} KB`,
    '',
    ...LINES.map(([key, label]) => {
      const row = cost.rows[key];
      return `${t(label)}: ${formatTokens(row.tokens)} tok${row.price === null ? '' : `${priceText(row)} = ${dollars(row.cost)}`}`;
    }),
    '',
    `${t('token.total')}: ${totalText(cost)}`,
    `${t('token.cacheHitRate')}: ${cost.cachePercent}%`,
  ].join('\n');
}

function popoverHtml(entry, cost) {
  const rows = LINES.map(([key, label, description]) => {
    const row = cost.rows[key];
    return `<div class="token-popover-row"><span class="tp-label">${t(label)}</span><span class="tp-formula">${formatTokens(row.tokens)} tok${priceText(row)}</span><span class="tp-result">${dollars(row.cost)}</span></div>
      <div class="tp-desc">${t(description)}</div>`;
  }).join('');
  const total = (label, value) => `<div class="token-popover-row tp-total"><span class="tp-label">${t(label)}</span><span class="tp-result">${value}</span></div>`;
  const notes = [
    t(entry.isApiKey ? 'token.noteApi' : 'token.noteSubscription'),
    t('token.notePricingDate', { date: PRICING_DATE }),
    `${t('token.noteModelPrice')} (<a href="${PRICING_URL}" target="_blank" rel="noreferrer">${t('token.noteOfficialDoc')}</a>)`,
    t('token.noteMTok'),
    cost.cachePercent >= 50 && t('token.noteCacheSaving', { pct: cost.cachePercent }),
  ].filter(Boolean);
  return `<div class="token-popover">
    <div class="token-popover-title"><span>${t('token.costTitle')}</span><span class="token-popover-copy" data-action="copyCost">${t('token.copyBtn')}</span></div>
    <div class="token-popover-info">${t('token.model')}: ${esc(modelOf(entry))} · ${t('token.reqSize')}: ${sizeInKb(entry)} KB</div>
    ${rows}
    ${total('token.total', totalText(cost))}
    ${total('token.cacheHitRate', `${cost.cachePercent}%`)}
    <div class="token-popover-note">${notes.join('<br>')}</div>
  </div>`;
}

export function initCost() {
  document.addEventListener('click', (event) => {
    if (!event.target.closest('#costPill')) document.querySelector('.token-popover')?.remove();
  });
}

onAction({
  cost(pill, event) {
    if (event.target.closest('.token-popover')) return;
    const open = pill.querySelector('.token-popover');
    if (open) { open.remove(); return; }
    const entry = selectedEntry();
    if (entry) pill.insertAdjacentHTML('beforeend', popoverHtml(entry, costSummary(entry)));
  },
  copyCost(button) {
    const entry = selectedEntry();
    if (entry) copyFrom(button, costText(entry, costSummary(entry)), t('token.copied'), () => t('token.copyBtn'));
  },
});
