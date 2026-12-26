// 지금 보이는 본문에서 글자를 찾는다. 나무를 다시 그리지 않으므로 펼쳐 둔 것이 그대로 남는다.
import { $, esc, onAction } from './dom.js';
import { t } from './i18n.js';
import { reveal } from './json-tree.js';
import { state } from './state.js';

const TYPING_DELAY = 150;
// 화면이 덧붙인 글자는 본문이 아니다. 긴 글의 미리보기는 본문과 겹쳐서 뺀다.
const NOT_CONTENT = '.jt-str-preview, .flow-preview, .jt-tag, .jt-btn, .jt-str-toggle, .jt-line-info';

let current = -1;
let timer = null;

const root = () => $('proxyDetailCode') || document.querySelector('.analysis-view');
const marks = () => [...(root()?.querySelectorAll('mark.search-hl') || [])];

export function searchBarHtml() {
  const button = (action, key, label, cls) => `<button class="${cls}" data-action="${action}" title="${esc(t(key))}">${label}</button>`;
  return `<div class="msg-search-bar">
    <input type="text" class="msg-search-input" id="proxyDetailSearchInput" placeholder="${esc(t('analysis.searchPlaceholder'))}" value="${esc(state.search)}">
    <div class="search-nav" id="searchNav" hidden>
      <span id="searchCounter"></span>
      ${button('searchPrev', 'search.prev', '▲', 'search-nav-btn')}
      ${button('searchNext', 'search.next', '▼', 'search-nav-btn')}
      ${button('searchClear', 'search.clear', '✕', 'msg-search-clear')}
    </div>
  </div>`;
}

export function clearMarks() {
  for (const mark of marks()) {
    const parent = mark.parentNode;
    mark.replaceWith(...mark.childNodes);
    parent.normalize();
  }
}

function addMarks(container, query) {
  const re = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
  const texts = [];
  while (walker.nextNode()) texts.push(walker.currentNode);
  for (const node of texts) {
    if (node.parentElement.closest(NOT_CONTENT)) continue;
    const text = node.textContent;
    const pieces = [];
    let last = 0;
    for (const match of text.matchAll(re)) {
      const mark = document.createElement('mark');
      mark.className = 'search-hl';
      mark.textContent = match[0];
      pieces.push(text.slice(last, match.index), mark);
      last = match.index + match[0].length;
    }
    if (pieces.length) node.replaceWith(...pieces, text.slice(last));
  }
}

function showCurrent(list, { scroll }) {
  list.forEach((mark, i) => mark.classList.toggle('current', i === current));
  $('searchNav').hidden = !state.search;
  $('searchCounter').textContent = list.length ? `${current + 1}/${list.length}` : '0';
  if (!list.length || !scroll) return;
  reveal(list[current]);
  list[current].scrollIntoView({ behavior: 'smooth', block: 'center' });
}

/** 본문을 새로 그린 뒤나 칩을 바꾼 뒤에 부른다. 보던 순서는 유지한다. */
export function refreshMarks({ scroll = false } = {}) {
  const container = root();
  if (!container || !$('searchNav')) return;
  clearMarks();
  if (state.search) addMarks(container, state.search);
  const list = marks();
  current = list.length ? Math.min(Math.max(current, 0), list.length - 1) : -1;
  showCurrent(list, { scroll });
}

function search(query) {
  clearTimeout(timer);
  timer = null;
  state.search = query;
  current = 0;
  refreshMarks({ scroll: true });
}

export function resetSearch() {
  clearTimeout(timer);
  timer = null;
  state.search = '';
  current = -1;
}

function move(step) {
  const list = marks();
  if (!list.length) return;
  current = (current + step + list.length) % list.length;
  showCurrent(list, { scroll: true });
}

function clear() {
  const input = $('proxyDetailSearchInput');
  input.value = '';
  search('');
  input.focus();
}

function schedule(input) {
  clearTimeout(timer);
  timer = setTimeout(() => search(input.value), TYPING_DELAY);
}

export function initSearch() {
  const isInput = (el) => el.id === 'proxyDetailSearchInput';
  document.addEventListener('input', (e) => { if (isInput(e.target) && !e.isComposing) schedule(e.target); });
  document.addEventListener('compositionend', (e) => { if (isInput(e.target)) schedule(e.target); });
  document.addEventListener('keydown', (e) => {
    const input = $('proxyDetailSearchInput');
    if (!input) return;
    if ((e.metaKey || e.ctrlKey) && e.key === 'f') {
      e.preventDefault();
      input.focus();
      input.select();
    }
    if (e.target !== input || e.isComposing) return;
    if (e.key === 'Escape' && input.value) clear();
    if (e.key === 'Enter') {
      e.preventDefault();
      if (timer) search(input.value); // 방금 친 글자까지 찾는다
      else move(e.shiftKey ? -1 : 1);
    }
  });
}

onAction({
  searchPrev: () => move(-1),
  searchNext: () => move(1),
  searchClear: clear,
});
