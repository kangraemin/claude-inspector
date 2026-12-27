import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bodyParts, sizeMap } from '../../public/js/parts.js';
import { byteLength } from '../../public/js/format.js';

const body = {
  model: 'm',
  system: [{ type: 'text', text: '시스템 글', cache_control: { type: 'ephemeral' } }],
  tools: [{ name: 'Read', description: '읽기' }, { name: 'mcp__a__b', description: 'x'.repeat(500) }],
  messages: [
    { role: 'user', content: [{ type: 'text', text: '<system-reminder>끼움</system-reminder>\n질문 "하나"' }, { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'A'.repeat(300) } }] },
    { role: 'assistant', content: [{ type: 'thinking', thinking: '음' }, { type: 'text', text: '볼게요' }, { type: 'tool_use', id: 't1', name: 'Read', input: { a: 1 } }] },
    { role: 'user', content: [{ type: 'tool_result', tool_use_id: 't1', content: [{ type: 'text', text: '내용' }, { type: 'image', source: { data: 'BBBB' } }] }] },
    { role: 'user', content: '글 하나' },
  ],
};

test('종류별 크기를 다 더하면 요청 크기다', () => {
  const { total, rows } = sizeMap(body);
  assert.equal(total, byteLength(body));
  assert.equal(rows.reduce((sum, row) => sum + row.bytes, 0), total);
  assert.ok(rows.every((row) => row.bytes > 0));
  assert.equal(rows[0].kind, 'mcpTools');
});

test('끼워 넣은 글과 사용자가 쓴 글, 도구 결과를 나눈다', () => {
  const kinds = bodyParts(body).filter((part) => part.group === 'messages').map((part) => part.kind);
  assert.deepEqual(kinds, ['injected', 'user', 'image', 'answer', 'answer', 'toolCall', 'toolResult', 'image', 'user']);
});

test('대화 중간의 system 메시지는 끼워 넣은 글이다', () => {
  const parts = bodyParts({ messages: [{ role: 'system', content: '훅 결과' }] });
  assert.deepEqual(parts.map((part) => part.kind), ['injected']);
});

test('빈 요청도 나눈다', () => {
  const { total, rows } = sizeMap({});
  assert.equal(total, 2);
  assert.deepEqual(rows.map((row) => row.kind), ['other']);
});
