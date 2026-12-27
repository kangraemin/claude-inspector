import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detectMechanisms, mcpServerName, mcpToolName, parseClaudeMdSections } from '../../public/js/mechanisms.js';

const GLOBAL = "user's private global instructions for all projects";
const file = (path, desc, content = '# 제목\n본문') => `Contents of ${path} (${desc}):\n\n${content}`;
const user = (text) => ({ role: 'user', content: text });
const call = (id, name, input = {}) => ({ role: 'assistant', content: [{ type: 'tool_use', id, name, input }] });
const answer = (id, content) => ({ role: 'user', content: [{ type: 'tool_result', tool_use_id: id, content }] });

test('파일마다 나누고 전역·로컬·규칙·메모리를 구분한다', () => {
  const sections = parseClaudeMdSections([
    file('/home/me/.claude/CLAUDE.md', GLOBAL),
    file('/home/me/.claude/rules/git.md', GLOBAL),
    file('/work/CLAUDE.md', 'project instructions, checked into the codebase'),
    file('/home/me/.claude/projects/work/memory/MEMORY.md', "user's auto-memory, persists across conversations"),
  ].join('\n\n'));
  assert.deepEqual(sections.map((s) => [s.label, s.scope]), [
    ['📋 Global CLAUDE.md', 'global'],
    ['📜 Global Rule: git.md', 'global'],
    ['📋 Local CLAUDE.md', 'local'],
    ['🧠 Memory: MEMORY.md', 'local'],
  ]);
  assert.equal(sections[2].content, '# 제목\n본문');
  assert.equal(sections[2].path, '/work/CLAUDE.md');
});

test('머리말이 없으면 나눌 것도 없다', () => {
  assert.deepEqual(parseClaudeMdSections('아무 내용 없음'), []);
});

test('CLAUDE.md, 출력 스타일, 슬래시 커맨드를 찾는다', () => {
  const found = detectMechanisms({
    system: [{ type: 'text', text: '기본' }, { type: 'text', text: '스타일' }],
    messages: [user(`<system-reminder>\n${file('/work/CLAUDE.md', 'project instructions')}\n</system-reminder>\n안녕`), user('<command-message>commit</command-message>\n<command-name>/commit</command-name>')],
  });
  assert.equal(found.claudeMd, file('/work/CLAUDE.md', 'project instructions'));
  assert.deepEqual(found.outputStyle, ['기본', '스타일']);
  assert.equal(found.slashCommands.length, 1);
  assert.match(found.slashCommands[0].name, /commit/);
});

test('스킬·서브에이전트·MCP 호출을 결과와 짝짓는다', () => {
  const found = detectMechanisms({ messages: [
    call('a', 'Skill', { skill: 'e2e' }), answer('a', '스킬 결과'),
    call('b', 'Agent', { prompt: 'x' }), call('c', 'Task'),
    call('d', 'mcp__context7__query-docs'), answer('d', [{ type: 'text', text: '문서' }]),
  ] });
  assert.equal(found.skills[0].input.skill, 'e2e');
  assert.match(String(found.skills[0].result), /스킬 결과/);
  assert.deepEqual(found.subAgents.map((s) => s.name), ['Agent', 'Task']);
  assert.match(String(found.mcpTools[0].result), /문서/);
  assert.equal(mcpServerName(found.mcpTools[0].name), 'context7');
  assert.equal(mcpToolName(found.mcpTools[0].name), 'query-docs');
});

test('본문이 없어도 빈 결과를 돌려준다', () => {
  for (const body of [null, {}, { messages: [] }]) {
    const found = detectMechanisms(body);
    assert.ok(!found.claudeMd && !found.outputStyle);
    assert.equal(found.slashCommands.length + found.skills.length + found.subAgents.length + found.mcpTools.length, 0);
  }
});
