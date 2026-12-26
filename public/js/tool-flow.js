// 요청 하나에 쌓인 대화를 질문 → 도구 호출 → 결과 → 답 순서로 푼다. 화면은 건드리지 않는다.
import { blocksOf, isToolCall, resultText, splitInjected } from './parts.js';

/**
 * user: 사용자가 보낸 글. injected는 Claude Code가 끼워 넣은 글의 수. texts가 비면 끼워 넣은 글뿐이다
 * answer: 모델이 한 번 답한 것. calls에 도구 호출과 그 결과가 들어 있다
 */
export function toolFlow(body, response) {
  const messages = Array.isArray(body?.messages) ? body.messages : [];
  const lastAnswer = messages.findLastIndex((message) => message.role === 'assistant');
  const results = new Map();
  messages.forEach((message, i) => {
    for (const block of blocksOf(message)) {
      if (block.tool_use_id) results.set(block.tool_use_id, { text: resultText(block.content), isError: Boolean(block.is_error), isNew: i > lastAnswer });
    }
  });

  const steps = [];
  let round = 0;
  const addAnswer = (blocks, isNow) => {
    const texts = blocks.filter((b) => b.type === 'text' && b.text?.trim()).map((b) => b.text);
    const calls = blocks.filter(isToolCall).map(({ id, name, input }) => ({ id, name, input, result: results.get(id) || null }));
    round += 1;
    steps.push({ type: 'answer', round, texts, calls, isNow });
  };
  for (const message of messages) {
    const blocks = blocksOf(message);
    if (message.role === 'assistant') { addAnswer(blocks, false); continue; }
    const pieces = blocks.filter((b) => b.type === 'text').flatMap((b) => splitInjected(b.text || '', message.role));
    const texts = pieces.filter((p) => !p.injected).map((p) => p.text.trim());
    const injected = pieces.length - texts.length;
    if (pieces.length) steps.push({ type: 'user', texts, injected });
  }
  if (Array.isArray(response?.body?.content)) {
    const blocks = blocksOf(response.body);
    for (const block of blocks) if (block.tool_use_id) results.set(block.tool_use_id, { text: resultText(block.content), isError: false, isNew: true });
    addAnswer(blocks, true);
  }
  return steps;
}
