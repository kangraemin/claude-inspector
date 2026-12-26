// 요청에 든 구조를 칩으로 보여 주고, 고르면 JSON에서 그 자리를 칠한다.
import { esc } from './dom.js';
import { t } from './i18n.js';
import { reveal } from './json-tree.js';
import { detectMechanisms, mcpToolName, parseClaudeMdSections } from './mechanisms.js';
import { state } from './state.js';

const COLORS = { cm: 'var(--green)', sc: 'var(--yellow)', sk: 'var(--purple)', sa: 'var(--orange)', mc: 'var(--cyan)' };

export function chipsOf(body) {
  const found = detectMechanisms(body);
  const chips = [];
  const add = (kind, key, label, target, color = kind) => chips.push({ kind, key, label, target, color });

  parseClaudeMdSections(found.claudeMd || '').forEach((s, i) => add('cm', `cm_${i}`, s.label, { path: s.path }, s.cls === 'cyan' ? 'st' : 'cm'));
  if (found.claudeMd && !chips.length) add('cm', 'cm', '📋 CLAUDE.md', { text: 'Contents of ' });
  found.slashCommands.forEach((cmd, i, all) => {
    const nth = all.slice(0, i).filter((other) => other.tag === cmd.tag).length;
    add('sc', `sc_${i}`, `⌨ /${cmd.name}`, { command: cmd.tag, nth });
  });
  found.skills.forEach((s, i) => add('sk', `sk_${i}`, `🔧 ${s.input?.skill || s.input?.command || `Skill ${i + 1}`}`, { toolUseId: s.id }));
  if (found.subAgents.length) add('sa', 'sa', '🤖 Sub-Agent', { toolUseId: found.subAgents[0].id });
  found.mcpTools.forEach((m, i) => add('mc', `mc_${i}`, `🔌 ${mcpToolName(m.name) || m.name}`, { toolUseId: m.id }));
  return chips;
}

export function chipBarHtml(chips) {
  if (!chips.length) return '';
  const active = chips.find((chip) => chip.key === state.chip);
  const buttons = chips.map((chip) => `<span class="mech-chip ${chip.color}${chip === active ? ' active' : ''}" data-action="chip" data-key="${esc(chip.key)}">${esc(chip.label)}</span>`).join('');
  const description = active ? `<div class="mech-filter-desc">
      <span class="mech-filter-desc-dot" style="background:${COLORS[active.kind]}"></span>
      <div class="mech-filter-desc-body">
        <span class="mech-filter-desc-who">${esc(t(`mechDesc.${active.kind}.who`))}</span>
        <span class="mech-filter-desc-what">${esc(t(`mechDesc.${active.kind}.what`))}</span>
      </div>
    </div>` : '';
  return `<div class="chip-row">${buttons}</div>${description}`;
}

export function clearHighlight(container) {
  for (const el of container.querySelectorAll('.mech-hl-text, .mech-hl-row')) {
    if (el.dataset.wrap === undefined) { el.classList.remove('mech-hl-text', 'mech-hl-row'); continue; }
    const parent = el.parentNode;
    el.replaceWith(...el.childNodes);
    parent.normalize();
  }
}

function scrollToHighlight(el) {
  requestAnimationFrame(() => el.scrollIntoView({ behavior: 'smooth', block: 'start' }));
}

function wrapText(el, from, to) {
  const range = document.createRange();
  range.setStart(el.firstChild, from);
  range.setEnd(el.firstChild, to);
  const span = document.createElement('span');
  span.className = 'mech-hl-text';
  span.dataset.wrap = '';
  range.surroundContents(span);
  return span;
}

/** 글 하나에서 start가 든 줄부터 end 앞까지(또는 end가 든 줄까지) 칠한다. */
function highlightLines(string, isStart, isEnd, includeEnd) {
  reveal(string);
  const lines = [...string.querySelectorAll('.jt-exp-line')];
  if (!lines.length) lines.push(string); // 짧은 글은 줄로 나뉘지 않는다
  const first = lines.findIndex((line) => isStart(line.textContent));
  const after = lines.findIndex((line, i) => (includeEnd ? i >= first : i > first) && isEnd(line.textContent));
  const last = after < 0 ? lines.length : after + (includeEnd ? 1 : 0);
  const chosen = lines.slice(first, last);
  chosen.forEach((line) => line.classList.add('mech-hl-text'));
  scrollToHighlight(chosen[0]);
}

const strings = (container) => [...container.querySelectorAll('.jt-str, .jt-str-long')];

function highlightSection(container, marker) {
  const string = strings(container).find((el) => el.textContent.includes(marker));
  if (!string) return;
  highlightLines(string, (text) => text.includes(marker), (text) => text.includes('Contents of '), false);
}

function highlightCommand(container, { command, nth }) {
  const open = '<command-message>';
  const close = '</command-message>';
  const holders = strings(container).filter((el) => el.textContent.includes(open) && el.textContent.replace(/\s+/g, ' ').includes(command.replace(/\s+/g, ' ')));
  const string = holders[nth] || holders[0];
  if (!string) return;
  reveal(string);
  const lines = string.matches('.jt-str') ? [string] : [...string.querySelectorAll('.jt-exp-line')];
  const line = lines.find((el) => el.textContent.includes(open) && el.textContent.includes(close));
  if (!line) { highlightLines(string, (s) => s.includes(open), (s) => s.includes(close), true); return; }
  const from = line.textContent.indexOf(open);
  scrollToHighlight(wrapText(line, from, line.textContent.indexOf(close, from) + close.length));
}

/** 그 id를 가진 도구 호출 덩어리 전체를 칠한다. */
export function highlightToolUse(container, id) {
  const string = strings(container).find((el) => el.textContent === `"${id}"`);
  const row = string?.closest('.jt-row').parentElement.closest('.jt-row');
  if (!row) return;
  reveal(string);
  row.classList.add('mech-hl-row');
  scrollToHighlight(row);
}

export function highlightChip(container, target) {
  if (target.toolUseId) highlightToolUse(container, target.toolUseId);
  else if (target.command) highlightCommand(container, target);
  else highlightSection(container, target.path ? `Contents of ${target.path} (` : target.text);
}
