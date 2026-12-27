// 요청 본문에서 Claude Code가 끼워 넣은 구조를 찾아낸다. 화면은 건드리지 않는다.

/** 메시지 안의 글 조각들. content가 글 하나여도 같은 모양으로 돌려준다. */
export function textBlocks(message) {
  if (typeof message.content === 'string') return [message.content];
  if (!Array.isArray(message.content)) return [];
  return message.content.filter((c) => c.type === 'text' && typeof c.text === 'string').map((c) => c.text);
}

export const skillName = (skill) => skill.input?.skill;
export const mcpServerName = (name) => name.split('__')[1] || '?';
export const mcpToolName = (name) => name.split('__').slice(2).join('__');

/** CLAUDE.md 묶음을 파일별로 나눈다. */
export function parseClaudeMdSections(text) {
  const re = /Contents of (.+?) \((.+?)\):\n\n([\s\S]*?)(?=\n\nContents of |\s*$)/g;
  return [...text.matchAll(re)].map(([, path, description, content]) => {
    const file = path.split('/').pop();
    const isGlobal = /global/i.test(description);
    let label = `📋 ${file}`;
    if (/memory/i.test(description) || /\/memory\//.test(path)) label = `🧠 Memory: ${file}`;
    else if (/\/rules\//.test(path)) label = `📜 ${isGlobal ? 'Global' : 'Local'} Rule: ${file}`;
    else if (/CLAUDE\.md$/i.test(path)) label = `📋 ${isGlobal ? 'Global' : 'Local'} CLAUDE.md`;
    const isLocalFile = /^📜 Local|^📋 Local CLAUDE/u.test(label);
    return { label, path, content: content.trim(), cls: isLocalFile ? 'cyan' : 'green', scope: isGlobal ? 'global' : 'local' };
  });
}

function slashCommands(text, countBefore) {
  return [...text.matchAll(/<command-message>([\s\S]*?)<\/command-message>/g)].map((m, i) => {
    const tag = m[1].trim();
    const after = text.slice(m.index + m[0].length, m.index + m[0].length + 200);
    const name = after.match(/^\s*<command-name>\s*\/(\S+)\s*<\/command-name>/)?.[1] // 지금 Claude Code가 쓰는 모양
      || tag.match(/^#\s*\/(\S+)/)?.[1] // # /commit
      || tag.match(/^(\S+)\s+is running/)?.[1] // commit is running…
      || (/^\w[\w-]*$/.test(tag) ? tag : `Cmd ${countBefore + i + 1}`);
    return { name, tag, full: text };
  });
}

const asText = (content) => (typeof content === 'string' ? content : JSON.stringify(content, null, 2));

export function detectMechanisms(body) {
  const found = { claudeMd: null, outputStyle: null, slashCommands: [], skills: [], subAgents: [], mcpTools: [] };
  if (!body) return found;

  // system이 두 덩어리 이상이면 뒤쪽은 출력 스타일 같은 추가 지시다
  if (Array.isArray(body.system) && body.system.length >= 2) {
    found.outputStyle = body.system.filter((s) => s.type === 'text').map((s) => s.text);
  }

  const reminders = [];
  for (const message of Array.isArray(body.messages) ? body.messages : []) {
    for (const text of textBlocks(message)) {
      for (const m of text.matchAll(/<system-reminder>([\s\S]*?)<\/system-reminder>/g)) {
        if (/Contents of /i.test(m[1])) reminders.push(m[1].trim());
      }
      found.slashCommands.push(...slashCommands(text, found.slashCommands.length));
    }
    for (const c of Array.isArray(message.content) ? message.content : []) {
      if (c.type === 'tool_use') {
        const use = { id: c.id, name: c.name, input: c.input };
        if (c.name === 'Skill') found.skills.push(use);
        else if (c.name === 'Task' || c.name === 'Agent') found.subAgents.push(use);
        else if (c.name?.startsWith('mcp__')) found.mcpTools.push(use);
      }
      if (c.type === 'tool_result') {
        const use = [...found.skills, ...found.mcpTools].find((u) => u.id === c.tool_use_id);
        if (use) use.result = asText(c.content);
      }
    }
  }
  if (reminders.length) found.claudeMd = reminders.join('\n\n');
  return found;
}
