import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compareBodies, diffLines, diffSequence } from '../../public/js/compare.js';

const user = (text) => ({ role: 'user', content: [{ type: 'text', text }] });
const group = (result, name) => result.find((each) => each.group === name);
const brief = (changes) => changes.map((change) => [change.type, change.part.text]);

test('같은 것을 짝지으면 앞뒤 목록이 그대로 되살아난다', () => {
  const letters = 'abc';
  let seed = 7;
  const random = (n) => { seed = (seed * 16807) % 2147483647; return seed % n; };
  for (let i = 0; i < 300; i++) {
    const [a, b] = [0, 1].map(() => Array.from({ length: random(8) }, () => letters[random(3)]));
    const steps = diffSequence(a, b);
    assert.deepEqual(steps.filter((s) => s.type !== 'added').map((s) => s.value), a);
    assert.deepEqual(steps.filter((s) => s.type !== 'removed').map((s) => s.value), b);
  }
});

test('다음 요청에는 덧붙은 답과 도구 결과만 나온다', () => {
  const first = { model: 'm', messages: [user('질문')] };
  const next = { model: 'm', messages: [user('질문'), { role: 'assistant', content: [{ type: 'tool_use', id: 't', name: 'Read', input: {} }] }, { role: 'user', content: [{ type: 'tool_result', tool_use_id: 't', content: '결과' }] }] };
  const messages = group(compareBodies(first, next), 'messages');
  assert.deepEqual(brief(messages.changes), [['added', '{}'], ['added', '결과']]);
  assert.equal(messages.same, 1);
  assert.ok(messages.delta > 0);
});

test('CLAUDE.md 한 줄을 고치면 그 줄만 바뀐 것으로 나온다', () => {
  const at = (rule) => ({ messages: [user(`<system-reminder>\n1\n2\n3\n4\n5\n${rule}\n7</system-reminder>`)] });
  const [change] = group(compareBodies(at('짧게'), at('길게')), 'messages').changes;
  assert.equal(change.type, 'changed');
  assert.deepEqual(change.lines.filter((line) => line.type !== 'same').map((line) => [line.type, line.value ?? line.count]), [['skipped', 4], ['removed', '짧게'], ['added', '길게']]);
});

test('캐시 표시가 옮겨 가거나 도구 순서만 바뀌면 달라진 것이 아니다', () => {
  const mark = { cache_control: { type: 'ephemeral' } };
  const a = { system: [{ type: 'text', text: 's', ...mark }], tools: [{ name: 'A' }, { name: 'B', ...mark }], messages: [user('q')] };
  const b = { system: [{ type: 'text', text: 's' }], tools: [{ name: 'B' }, { name: 'A' }], messages: [{ role: 'user', content: [{ type: 'text', text: 'q', ...mark }] }] };
  assert.ok(compareBodies(a, b).every((each) => !each.changes.length));
});

test('도구가 늘고 빠지고 바뀐 것을 이름으로 찾는다', () => {
  const result = compareBodies({ tools: [{ name: 'A', d: 1 }, { name: 'B' }] }, { tools: [{ name: 'A', d: 2 }, { name: 'C' }] });
  assert.deepEqual(group(result, 'tools').changes.map((c) => [c.type, c.part.label]), [['changed', 'A'], ['added', 'C'], ['removed', 'B']]);
});

test('아주 긴 글도 멈추지 않는다', () => {
  const lines = (word) => Array.from({ length: 5000 }, (_, i) => `${word} ${i}`).join('\n');
  assert.equal(diffLines(lines('a'), lines('b')).length, 10000);
});
