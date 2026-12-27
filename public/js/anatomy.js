// Anatomy 탭. 요청에 끼워 넣어진 구조를 종류별로 풀어서 보여 준다.
import { esc } from './dom.js';
import { t } from './i18n.js';
import { jsonTreeHtml } from './json-tree.js';
import { detectMechanisms, mcpServerName, mcpToolName, parseClaudeMdSections } from './mechanisms.js';

const block = (text, color) => `<div class="analysis-block highlight-${color}">${esc(text)}</div>`;
const jsonBlock = (value, color) => (value && typeof value === 'object'
  ? `<div class="analysis-block highlight-${color} jt-json-block jt-lined">${jsonTreeHtml(value)}</div>`
  : block(value ?? '', color));
const field = (name, value) => `<div class="analysis-kv"><span class="ak">${name}</span><span class="av">${esc(value)}</span></div>`;
const result = (text, color) => `${field('result (tool_result)', '')}${block(text, color)}`;

const section = (key, color, title, description, body) => `<div class="analysis-section" data-mech-key="${key}">
    <div class="analysis-section-title ${color}">${title}</div>
    <div class="analysis-desc">${description}</div>
    ${body}
  </div>`;

function claudeMdSection(claudeMd) {
  const files = parseClaudeMdSections(claudeMd).map((file, i) => {
    const color = file.scope === 'global' ? 'green' : 'blue';
    return `<div class="analysis-file" data-mech-key="cm_${i}">
      <div class="analysis-file-label ${color}">${esc(file.label)}</div>
      <div class="analysis-file-path">${esc(file.path)}</div>
      ${block(file.content, color)}
    </div>`;
  }).join('');
  return section('cm', 'green', esc(t('analysis.claudeMdTitle')), esc(t('analysis.claudeMdDesc')), files || block(claudeMd, 'green'));
}

function sections(body) {
  const found = detectMechanisms(body);
  const list = [];
  if (found.claudeMd) list.push(claudeMdSection(found.claudeMd));
  if (found.outputStyle) {
    list.push(section('st', 'blue', t('analysis.outputStyleTitle'), t('analysis.outputStyleDesc'), block(found.outputStyle.slice(1).join('\n\n---\n\n'), 'blue')));
  }
  found.slashCommands.forEach((cmd, i) => {
    list.push(section(`sc_${i}`, 'yellow', t('analysis.slashCmdTitle'), esc(t('analysis.slashCmdDesc', { cmd: cmd.name })), block(cmd.full, 'yellow')));
  });
  const linked = found.slashCommands.length > 0; // 슬래시 커맨드가 스킬을 부른 흐름
  found.skills.forEach((skill, i) => {
    const output = skill.result ? result(skill.result, 'purple') : `<div class="analysis-kv"><span class="ak">${t('analysis.noToolResult')}</span></div>`;
    list.push(section(`sk_${i}`, 'purple', t(linked ? 'analysis.skillLinkedTitle' : 'analysis.skillTitle'), t(linked ? 'analysis.skillLinkedDesc' : 'analysis.skillDesc'),
      field('id', skill.id) + jsonBlock(skill.input, 'purple') + output));
  });
  for (const agent of found.subAgents) {
    list.push(section('sa', 'orange', `${esc(agent.name)} — Sub-Agent`, t('analysis.subAgentDesc'),
      field('subagent_type', agent.input?.subagent_type || agent.input?.type || '?') + jsonBlock(agent.input, 'orange')));
  }
  found.mcpTools.forEach((tool, i) => {
    const title = `🔌 ${esc(mcpToolName(tool.name) || tool.name)} <span class="analysis-server">(${esc(mcpServerName(tool.name))})</span>`;
    list.push(section(`mc_${i}`, 'cyan', title, t('mechDesc.mc.what'),
      field('id', tool.id) + jsonBlock(tool.input, 'cyan') + (tool.result ? result(tool.result, 'cyan') : '')));
  });
  return list;
}

export function anatomyHtml(body) {
  const list = sections(body);
  const content = list.length
    ? (body.model ? field('model', body.model) : '') + list.join('')
    : `<div class="analysis-none">${t('analysis.noMechanisms')}</div>`;
  return `<div class="analysis-view">${content}</div>`;
}
