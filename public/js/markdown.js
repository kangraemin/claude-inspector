// Claude의 답을 보여 줄 만큼만 마크다운을 읽는다. 먼저 전부 이스케이프해서 답에 든 HTML은 글자로만 보인다.
import { esc } from './dom.js';

const isTableRow = (line) => /^\|(.+)\|$/.test(line);
const isDivider = (line) => /^\|[-\s|:]+\|$/.test(line);

function tableHtml(lines) {
  const rows = lines.filter((line) => !isDivider(line)).map((line, i) => {
    const tag = i === 0 ? 'th' : 'td';
    return `<tr>${line.slice(1, -1).split('|').map((cell) => `<${tag}>${cell.trim()}</${tag}>`).join('')}</tr>`;
  });
  return `<table class="md-table">${rows.join('')}</table>`;
}

function groupTables(lines) {
  const out = [];
  let table = [];
  const flush = () => {
    if (table.length) out.push(tableHtml(table));
    table = [];
  };
  for (const line of lines) {
    if (isTableRow(line)) { table.push(line); continue; }
    flush();
    out.push(line);
  }
  flush();
  return out;
}

const item = (cls, mark) => `<div class="md-item ${cls}"><span>${mark}</span><span>$1</span></div>`;

export function markdownToHtml(markdown) {
  if (!markdown) return '';
  return groupTables(esc(markdown).split('\n')).join('\n')
    .replace(/^### (.+)$/gm, '<div class="md-h3">$1</div>')
    .replace(/^## (.+)$/gm, '<div class="md-h2">$1</div>')
    .replace(/^# (.+)$/gm, '<div class="md-h1">$1</div>')
    .replace(/^---+$/gm, '<hr class="md-hr">')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
    .replace(/`([^`]+)`/g, '<code class="md-code">$1</code>')
    .replace(/^ {2,}[-*] (.+)$/gm, item('md-nested', '◦'))
    .replace(/^(\d+)\. (.+)$/gm, '<div class="md-item"><span>$1.</span><span>$2</span></div>')
    .replace(/^[-*] (.+)$/gm, item('', '•'))
    .replace(/\n\n+/g, '<div class="md-gap"></div>')
    .replace(/\n(?=<div|<hr|<table)/g, '')
    .replace(/(<\/div>|<\/table>|<hr class="md-hr">)\n/g, '$1')
    .replace(/\n/g, '<br>');
}
