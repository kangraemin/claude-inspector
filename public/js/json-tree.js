// JSON을 접고 펼 수 있는 나무로 그린다. 접힘은 .jt-folded 클래스 하나로 정한다.
import { esc, onAction } from './dom.js';
import { byteLength, estimateTokens, formatTokens } from './format.js';

const LONG_STRING = 300;
const dim = (text) => `<span class="jt-dim">${text}</span>`;

function longStringHtml(text, ctx) {
  const lines = esc(text).replace(/\\n/g, '\n').split('\n');
  const rows = lines.map((line, i) => {
    const lineNo = i === 0 ? ctx.line : ++ctx.line;
    const open = i === 0 ? '"' : '';
    const close = i === lines.length - 1 ? '"' : '';
    return `<div class="jt-exp-line" data-ln="${lineNo}">${open}${line}${close}</div>`;
  }).join('');
  const preview = esc(text.slice(0, 80)).replace(/\\n|\n/g, ' ');
  return '<span class="jt-str-long jt-folded">'
    + '<span class="jt-str-toggle jt-when-folded" data-action="fold">▶</span>'
    + `<span class="jt-str-preview" data-action="fold">"${preview}…" <span class="jt-chars">(${text.length} chars)</span></span>`
    + `<div class="jt-str-expanded"><span class="jt-str-toggle" data-action="fold">▼</span>${rows}</div>`
    + '</span>';
}

function branchHtml(value, trailing, ctx) {
  const isArray = Array.isArray(value);
  const [open, close] = isArray ? '[]' : '{}';
  const entries = Object.entries(value);
  if (!entries.length) return `<span>${open}${close}</span>${trailing}`;

  const rows = entries.map(([key, child], i) => {
    const lineNo = ++ctx.line;
    const comma = i < entries.length - 1 ? dim(',') : '';
    const label = isArray ? '' : `<span class="jt-key">"${esc(key)}"</span>${dim(': ')}`;
    return `<div class="jt-row jt-child" data-ln="${lineNo}">${label}${valueHtml(child, comma, ctx)}</div>`;
  }).join('');

  const bytes = byteLength(value);
  const percent = (bytes / ctx.totalBytes) * 100;
  const share = percent >= 1 ? percent.toFixed(0) : percent >= 0.1 ? percent.toFixed(1) : '<0.1';
  const size = `<span class="jt-tok">~${formatTokens(estimateTokens(bytes))} tok · ${esc(share)}%</span>`;
  return '<span class="jt-node">'
    + '<span class="jt-btn" data-action="fold">▼</span>'
    + dim(open)
    + `<span class="jt-tag" data-action="fold">${open}${entries.length}${close} ${size}${trailing}</span>`
    + `<span class="jt-body">${rows}<div class="jt-row" data-ln="${++ctx.line}">${dim(close)}${trailing}</div></span>`
    + '</span>';
}

function valueHtml(value, trailing, ctx) {
  if (value === null) return `<span class="jt-null">null</span>${trailing}`;
  if (typeof value === 'boolean') return `<span class="jt-bool">${value}</span>${trailing}`;
  if (typeof value === 'number') return `<span class="jt-num">${value}</span>${trailing}`;
  if (typeof value === 'object') return branchHtml(value, trailing, ctx);
  if (value.length > LONG_STRING) return longStringHtml(value, ctx) + trailing;
  return `<span class="jt-str">"${esc(value)}"</span>${trailing}`;
}

/** JSON이 아닌 글은 글자 그대로 보여 준다. */
export function jsonTreeHtml(data) {
  let value = data;
  if (typeof data === 'string') {
    try { value = JSON.parse(data); } catch { return `<div class="jt-plain">${esc(data)}</div>`; }
  }
  const ctx = { line: 0, totalBytes: byteLength(value) };
  const tree = valueHtml(value, '', ctx);
  return `${tree}<div class="jt-line-info">${ctx.line} lines total</div>`;
}

function setFolded(node, folded) {
  node.classList.toggle('jt-folded', folded);
  const button = node.querySelector(':scope > .jt-btn');
  if (button) button.textContent = folded ? '▶' : '▼';
}

/** 접힌 가지 안에 있는 요소를 보이게 한다. */
export function reveal(el) {
  for (let box = el.closest('details'); box; box = box.parentElement.closest('details')) box.open = true;
  for (let node = el.closest('.jt-folded'); node; node = node.closest('.jt-folded')) setFolded(node, false);
}

onAction({
  fold(el) {
    const node = el.closest('.jt-node, .jt-str-long');
    setFolded(node, !node.classList.contains('jt-folded'));
  },
});
