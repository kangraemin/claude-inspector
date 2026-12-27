// 프록시로 보낼 가짜 Claude Code 요청들. 앱이 알아보는 다섯 가지 구조가 모두 들어 있다.
const LONG_RULE = Array.from({ length: 12 }, (_, i) => `- 규칙 ${i + 1}: 커밋 메시지는 한글로 쓰고 이유를 함께 적는다`).join('\n');

const CLAUDE_MD = `<system-reminder>
As you answer the user's questions, you can use the following context:
# claudeMd
Contents of /home/me/.claude/CLAUDE.md (user's private global instructions for all projects):

# Global rules
- 답은 짧게
${LONG_RULE}

Contents of /home/me/.claude/rules/git.md (user's private global instructions for all projects):

git 규칙 본문입니다

Contents of /work/app/CLAUDE.md (project instructions, checked into the codebase):

# Project rules
- 테스트를 먼저 돌린다

Contents of /home/me/.claude/memory/MEMORY.md (user's auto-memory, persists across conversations):

- 사용자는 한국어를 쓴다
</system-reminder>`;

const SKILLS = '<system-reminder>\nThe following skills are available for use with the Skill tool:\n- commit: 커밋을 만든다\n</system-reminder>';

const usage = { input_tokens: 1200, output_tokens: 340, cache_read_input_tokens: 48000, cache_creation_input_tokens: 2000 };

const firstTurn = [
  { role: 'user', content: [{ type: 'text', text: CLAUDE_MD }, { type: 'text', text: SKILLS }, { type: 'text', text: 'React 문서 찾아서 알려줘 <b>굵게</b> & "따옴표"' }] },
];

const mcpTurn = [
  ...firstTurn,
  { role: 'assistant', content: [{ type: 'tool_use', id: 'toolu_search', name: 'ToolSearch', input: { query: 'context7' } }] },
  { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'toolu_search', content: 'loaded' }] },
  { role: 'assistant', content: [{ type: 'tool_use', id: 'toolu_mcp', name: 'mcp__context7__query-docs', input: { topic: 'hooks', limit: 3 } }] },
  { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'toolu_mcp', content: 'useState 문서' }] },
];

const fullTurn = [
  ...mcpTurn,
  { role: 'user', content: [{ type: 'text', text: '<command-message>commit is running…</command-message><command-name>/commit</command-name>' }] },
  { role: 'assistant', content: [{ type: 'tool_use', id: 'toolu_skill', name: 'Skill', input: { skill: 'commit' } }] },
  { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'toolu_skill', content: '스킬 결과' }] },
  { role: 'assistant', content: [{ type: 'tool_use', id: 'toolu_agent', name: 'Agent', input: { subagent_type: 'Explore', prompt: '파일을 찾아라' } }] },
  { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'toolu_agent', content: '찾음' }] },
];

const system = [{ type: 'text', text: 'You are Claude Code.' }, { type: 'text', text: '# Output Style: 짧게 답한다' }];

const textAnswer = (text: string) => ({ type: 'message', role: 'assistant', content: [{ type: 'text', text }], stop_reason: 'end_turn', usage });
const toolAnswer = (id: string, name: string) => ({ type: 'message', role: 'assistant', content: [{ type: 'tool_use', id, name, input: { a: 1 } }], stop_reason: 'tool_use', usage });

export type Scenario = { body: unknown; reply: { status?: number; json?: any; sse?: boolean; hold?: boolean; reset?: boolean; text?: string } };

export const MAIN: Scenario[] = [
  { body: { model: 'claude-opus-5-6', stream: true, system, messages: mcpTurn.slice(0, 3) }, reply: { json: toolAnswer('toolu_mcp', 'mcp__context7__query-docs'), sse: true } },
  { body: { model: 'claude-opus-5-6', stream: true, system, messages: mcpTurn }, reply: { json: textAnswer('훅은 이렇게 써요'), sse: true } },
  { body: { model: 'claude-opus-5-6', stream: false, system, messages: fullTurn }, reply: { json: textAnswer('커밋했어요') } },
];

export const OTHER_SESSION: Scenario = {
  body: { model: 'claude-unknown-9', messages: [{ role: 'user', content: '다른 세션' }, { role: 'assistant', content: '네' }] },
  reply: { json: textAnswer('다른 답') },
};

export const PLAIN: Scenario = { body: { model: 'claude-haiku-5-5', messages: [{ role: 'user', content: '안녕' }] }, reply: { json: textAnswer('안녕하세요') } };

export const OVERLOADED: Scenario = { body: { model: 'claude-opus-5-6', messages: [{ role: 'user', content: '바쁨' }] }, reply: { status: 529, json: { type: 'error', error: { type: 'overloaded_error', message: 'Overloaded' } } } };

export const HELD: Scenario = { body: { model: 'claude-opus-5-6', messages: [{ role: 'user', content: '기다림' }] }, reply: { hold: true } };

export const RESET: Scenario = { body: { model: 'claude-opus-5-6', messages: [{ role: 'user', content: '끊김' }] }, reply: { reset: true } };
