// 캡처를 Claude에게 보낼 글로 바꾸고, 돌아온 답을 화면이 쓰는 모양으로 읽는다. 화면은 건드리지 않는다.
// 여기서 받는 captures는 언제나 오래된 것부터다. Request #1이 가장 먼저 온 요청이다.
import { detectMechanisms, mcpToolName, parseClaudeMdSections, skillName, textBlocks } from './mechanisms.js';

const languageName = (locale) => (locale === 'ko' ? 'Korean' : 'English');
const contentsOf = (message) => (Array.isArray(message.content) ? message.content : []);

function typedText(message) {
  return textBlocks(message)
    .map((text) => text.replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, '').trim().slice(0, 200))
    .filter(Boolean).join(' ');
}

function mechanismNames(found) {
  const names = [];
  if (found.claudeMd) names.push('CLAUDE.md');
  if (found.slashCommands.length) names.push(`/${found.slashCommands.map((s) => s.name).join(', /')}`);
  if (found.skills.length) names.push(`Skill:${found.skills.map((s) => skillName(s) || '?').join(',')}`);
  if (found.subAgents.length) names.push('SubAgent');
  if (found.mcpTools.length) names.push(`MCP:${found.mcpTools.map((m) => mcpToolName(m.name)).join(',')}`);
  return names;
}

/** 요청마다 요약을 만든다. 본 대화의 요청은 앞 요청에 없던 도구와 구조만 적어 글을 줄인다. */
export function summarizeCaptures(captures) {
  let lastAgentCaller = null;
  let seen = null; // 본 대화에서 지금까지 나온 도구와 구조

  return captures.map((entry, index) => {
    const requestNum = index + 1;
    const messages = entry.body?.messages || [];
    const summary = { request_num: requestNum, model: entry.body?.model || 'unknown', messages_count: messages.length };

    const typed = messages.filter((m) => m.role === 'user').map(typedText).filter(Boolean);
    if (typed.length) summary.user_messages = typed.slice(-2);

    const tools = [...new Set(messages.flatMap(contentsOf).filter((c) => c.type === 'tool_use').map((c) => c.name))];
    const isSubAgent = messages.length <= 3 && lastAgentCaller !== null;
    summary.session = isSubAgent ? `sub-agent(from Request #${lastAgentCaller})` : 'main';
    if (!isSubAgent && tools.some((name) => ['Agent', 'Task', 'TeamCreate'].includes(name))) lastAgentCaller = requestNum;

    const found = detectMechanisms(entry.body);
    const mechanisms = mechanismNames(found);
    const fresh = (list, known) => (seen && !isSubAgent ? list.filter((x) => !known.has(x)) : list);
    const newTools = fresh(tools, seen?.tools);
    const newMechanisms = fresh(mechanisms, seen?.mechanisms);
    if (newTools.length) summary.tools = newTools;
    if (newMechanisms.length) summary.mechanisms = newMechanisms;

    if (!seen && !isSubAgent && found.claudeMd) {
      const sections = parseClaudeMdSections(found.claudeMd);
      if (sections.length) summary.prompt_injections = sections.map((s) => ({ label: s.label, chars: s.content.length, scope: s.scope }));
    }

    const { usage, content } = entry.response?.body || {};
    if (usage) {
      summary.tokens = {
        input: usage.input_tokens || 0,
        output: usage.output_tokens || 0,
        cache_read: usage.cache_read_input_tokens || 0,
        cache_write: usage.cache_creation_input_tokens || 0,
      };
    }
    if (Array.isArray(content)) {
      const used = content.filter((c) => c.type === 'tool_use').map((c) => c.name);
      if (used.length) summary.response_tools = [...new Set(used)];
      const said = content.filter((c) => c.type === 'text' && c.text);
      if (said.length) summary.response_preview = [said[0].text.slice(0, 150)];
    }

    if (!isSubAgent) {
      seen = {
        tools: new Set([...(seen?.tools || []), ...tools]),
        mechanisms: new Set([...(seen?.mechanisms || []), ...mechanisms]),
      };
    }
    return summary;
  });
}

export function analysisPrompt(captures, locale) {
  const summaries = summarizeCaptures(captures);
  const lang = languageName(locale);
  return `You are analyzing a Claude Code CLI session captured by a proxy inspector.
Below is a JSON array of ${summaries.length} API request/response pairs, ordered oldest-first.
Each has a "request_num" (e.g., Request #1 = oldest, Request #${summaries.length} = newest).
The "session" field indicates: "main" = main conversation, "sub-agent(from Request #N)" = spawned by an Agent/Task tool call in Request #N.

Analyze the session flow and produce a structured summary in ${lang}.

Focus on:
- MCP tool discovery → schema loading → actual tool calls
- Skill search → Skill loading → execution chains
- ToolSearch → ToolUse chains
- Sub-agent spawning and what they did
- Slash command → Skill execution flows
- Multi-turn conversation progression

When you detect these patterns, explain the MECHANISM:
- **MCP dynamic loading**: Claude Code has deferred MCP tools. When Claude needs one, it calls ToolSearch to fetch the schema, then the tool becomes callable. Explain this loading chain when you see ToolSearch → mcp__* patterns.
- **Skill loading**: When a slash command is used, Claude Code injects it via <command-message>. Claude then calls the Skill tool to load and execute the skill prompt. Explain this when you see command-message → Skill tool_use patterns.
- **ToolSearch → ToolUse**: Deferred tools aren't loaded until needed. ToolSearch fetches their schemas on demand. Explain when you see ToolSearch followed by a tool_use for the searched tool.

Output format (strictly follow):
---
STEP 1: [short title]
[Request #N, Request #M]
HIGHLIGHT: <most_relevant_tool_use_name or "none">
[2-3 sentence description. When MCP/Skill mechanisms are involved, explain HOW the loading works.]

STEP 2: [short title]
[Request #N]
HIGHLIGHT: <tool_use_name or "none">
[2-3 sentence description]
---

Rules:
- Group related requests into the same step
- Always reference specific Request #N numbers in brackets
- HIGHLIGHT must be a single tool_use name (e.g., "ToolSearch", "mcp__context7__query-docs", "Skill") or "none"
- When MCP or Skill mechanisms are involved, include a brief explanation of HOW the loading works
- For each step, explain the full causal chain: what Claude called → what the response returned → how Claude interpreted that response → what Claude decided to do next
- Use "response_tools" field to identify what tools came back in each response
- Make Claude's decision explicit: "Claude received X from the response, which meant Y, so it called Z next"
- If sub-agent requests exist, clearly indicate they are sub-agent calls
- Number steps sequentially (STEP 1, STEP 2, ...)
- End with a one-line overall session summary after the last step
- "tools" and "mechanisms" fields show only NEW entries vs the previous main request (delta). Absence means same as before.

After the summary, output a MERMAID flowchart showing the INTERNAL MECHANISM flow (not just request connections).
Show how Claude Code's prompt augmentation pipeline works across requests:
---
MERMAID:
graph TD
    A["User asks question"] --> B["Claude needs MCP tool"]
    B --> C["ToolSearch: fetch schema"]
    C --> D["Schema loaded: mcp__x__y"]
    D --> E["tool_use: mcp__x__y"]
    E --> F["tool_result returned"]
    F --> G["Claude generates answer"]
---

Rules for MERMAID:
- Use graph TD (top-down)
- Every chain must follow this 3-step pattern: [Claude calls tool] --> (Response: what came back) --> {Claude decides: why next action} --> [Claude calls next tool]
- The decision node {} is mandatory: it explains WHY Claude took the next action based on what the response returned. Without this node, causality is missing.
- Example chain:
    A["resolve-library-id<br/>(Req 4)"] --> B("Response: library ID returned")
    B --> C{"Claude: has ID, needs docs"}
    C --> D["query-docs\n(Req 5)"]
- Include these patterns when detected:
  - ToolSearch → schema returned → Claude: now callable → tool_use (deferred tool loading)
  - command-message → Skill tool_use → skill prompt injected → Claude: executes skill (skill loading)
  - Agent/Task tool_use → sub-agent spawned → sub-agent result (sub-agent flow)
  - system-reminder injection (CLAUDE.md loading)
- Use descriptive node labels like "ToolSearch: fetch mcp schema" not "Req 1"
- Add Request numbers as annotations: e.g., A["ToolSearch: fetch schema<br/>(Req 1)"]
- Do NOT use # character in labels
- Keep labels under 50 characters
- Use different node shapes: [] for Claude actions, () for responses/results, {} for Claude decisions
- CRITICAL: bracket pairs must match — ["..."] or ("...") or {"..."} — never mix open/close types like ("..."]
- Use <br/> for line breaks inside node labels, never actual newlines or \n

Data:
${JSON.stringify(summaries, null, 1)}`;
}

/** 규칙 파일은 대화 내내 같으므로 처음 나온 요청에서 한 번만 꺼낸다. */
export function adviceData(captures) {
  const claudeMd = captures.map((entry) => detectMechanisms(entry.body).claudeMd).find(Boolean);
  const usages = captures.map((entry) => entry.response?.body?.usage).filter(Boolean);
  const sum = (key) => usages.reduce((total, usage) => total + (usage[key] || 0), 0);
  return {
    request_count: captures.length,
    prompt_injections: claudeMd
      ? parseClaudeMdSections(claudeMd).map((s) => ({ file: s.label, chars: s.content.length, content: s.content }))
      : [],
    token_summary: { total_input: sum('input_tokens'), total_output: sum('output_tokens'), requests: usages.length },
  };
}

export function advicePrompt(captures, locale) {
  const lang = languageName(locale);
  return `Analyze this Claude Code session and provide optimization advice in ${lang}.

Focus ONLY on things the user can control and fix:
- prompt_injections.content: read the actual file contents and identify redundant/verbose/rarely-triggered sections. Give specific line-level examples.
- Flag any injection over 2000 chars as potentially bloated.
- Check if rules are duplicated across multiple files.
- If everything looks lean already, say so briefly.

Do NOT mention cache efficiency. Be concise. Use bullet points. Give specific file names and sizes.

Data:
${JSON.stringify(adviceData(captures), null, 1)}`;
}

export function chatContext(result, captures) {
  const steps = result.steps.map((s) => `STEP ${s.num}: ${s.title}\n${s.body}`).join('\n\n');
  return `You are a helpful assistant analyzing a Claude Code CLI session captured by an inspector tool.

Here is the session analysis:

${steps}

Summary: ${result.summary || ''}

Raw capture data for detailed questions:
${JSON.stringify(summarizeCaptures(captures), null, 1)}

Answer questions about this session concisely.`;
}

/** Claude의 분석 답을 단계, 한 줄 요약, 흐름도 코드로 나눈다. */
export function parseAnalysis(text) {
  const heads = [...text.matchAll(/STEP\s+(\d+)\s*:\s*(.+?)(?:\n|\r)/g)];
  const chartStart = text.search(/\n\s*-*\s*\nMERMAID:/i);
  const textEnd = chartStart > 0 ? chartStart : text.length;

  const steps = heads.map((head, i) => {
    const body = text.slice(head.index + head[0].length, heads[i + 1]?.index ?? textEnd).trim();
    const highlight = body.match(/HIGHLIGHT:\s*(.+)/i)?.[1].trim();
    return {
      num: Number(head[1]),
      title: head[2].trim(),
      body,
      refs: [...new Set([...body.matchAll(/Request\s*#(\d+)/gi)].map((m) => Number(m[1])))],
      highlight: !highlight || highlight === 'none' ? null : highlight,
    };
  });

  const lastLine = steps.at(-1)?.body.split('\n').map((l) => l.trim()).filter(Boolean).at(-1) || '';
  const chart = text.match(/MERMAID:\s*\n([\s\S]*?)(?:\n---|\s*$)/i)?.[1]
    .replace(/^```[\w]*\s*\n?/gm, '').replace(/```\s*$/gm, '').trim();

  return { steps, summary: /^\[Request/.test(lastLine) ? '' : lastLine, mermaid: chart || null, raw: text };
}
