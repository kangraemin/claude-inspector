import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toolFlow } from '../../public/js/tool-flow.js';

const call = (id, name) => ({ type: 'tool_use', id, name, input: {} });
const result = (id, content, rest = {}) => ({ type: 'tool_result', tool_use_id: id, content, ...rest });

test('호출마다 제 결과를 붙이고, 이번에 처음 실린 결과를 표시한다', () => {
  const body = { messages: [
    { role: 'user', content: '<system-reminder>x</system-reminder>질문' },
    { role: 'assistant', content: [call('a', 'Read')] },
    { role: 'user', content: [result('a', '가')] },
    { role: 'assistant', content: [{ type: 'text', text: '둘 다' }, call('b', 'Bash'), call('c', 'Grep')] },
    { role: 'user', content: [result('c', '다'), result('b', [{ type: 'text', text: '나' }], { is_error: true })] },
  ] };
  const steps = toolFlow(body, { body: { content: [call('d', 'Edit')] } });
  assert.deepEqual(steps.map((s) => s.type), ['user', 'answer', 'answer', 'answer']);
  assert.deepEqual([steps[0].texts, steps[0].injected], [['질문'], 1]);
  assert.deepEqual(steps[1].calls[0].result, { text: '가', isError: false, isNew: false });
  assert.deepEqual(steps[2].calls.map((c) => [c.name, c.result.text, c.result.isError, c.result.isNew]), [['Bash', '나', true, true], ['Grep', '다', false, true]]);
  assert.deepEqual([steps[3].isNow, steps[3].calls[0].result], [true, null]);
});

test('대화 중간의 system 메시지는 사용자 글이 아니다', () => {
  const [, step] = toolFlow({ messages: [{ role: 'user', content: 'q' }, { role: 'system', content: '훅 결과' }] });
  assert.deepEqual(step, { type: 'user', texts: [], injected: 1 });
});

test('응답이 없거나 글이어도 푼다', () => {
  assert.deepEqual(toolFlow({}, undefined), []);
  assert.equal(toolFlow({ messages: [{ role: 'user', content: 'q' }] }, { body: 'Bad gateway' }).length, 1);
});
