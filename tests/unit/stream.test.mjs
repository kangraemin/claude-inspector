import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { parseSseStream } = require('../../main/sse.js');
const { sessionIdOf } = require('../../main/session.js');

const EVENTS = [
  { type: 'message_start', message: { model: 'm', content: [], usage: { input_tokens: 1 } } },
  { type: 'content_block_start', index: 0, content_block: { type: 'tool_use', name: 'Read', input: {} } },
  { type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: '{"a":' } },
  { type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: '1}' } },
  { type: 'content_block_stop', index: 0 },
  { type: 'message_delta', delta: { stop_reason: 'tool_use' }, usage: { output_tokens: 3 } },
];
const stream = (events, eol = '\n') => events.map((e) => `event: ${e.type}${eol}data: ${JSON.stringify(e)}${eol}${eol}`).join('');

test('스트리밍 응답을 메시지 하나로 되돌린다', () => {
  for (const eol of ['\n', '\r\n']) {
    const msg = parseSseStream(stream(EVENTS, eol));
    assert.deepEqual(msg.content[0].input, { a: 1 });
    assert.equal(msg.content[0]._json, undefined);
    assert.equal(msg.stop_reason, 'tool_use');
    assert.deepEqual(msg.usage, { input_tokens: 1, output_tokens: 3 });
  }
});

test('중간에 끊긴 스트림도 온 데까지 읽는다', () => {
  const msg = parseSseStream(stream(EVENTS.slice(0, 3)));
  assert.equal(msg.content[0].name, 'Read');
  assert.equal(msg.content[0].input, '{"a":');
});

test('스트림이 아니면 null이다', () => {
  assert.equal(parseSseStream('Bad gateway'), null);
});

const body = (first, ...rest) => ({ messages: [{ role: 'user', content: first }, ...rest.map((content) => ({ role: 'assistant', content }))] });

test('같은 대화면 턴이 늘고 끼워 넣은 글이 달라도 번호가 같다', () => {
  assert.equal(
    sessionIdOf(body('<system-reminder>1</system-reminder>안녕', 'a'), 1),
    sessionIdOf(body([{ type: 'text', text: '<system-reminder>2</system-reminder>' }, { type: 'text', text: '안녕' }], 'a', 'b'), 2),
  );
  assert.notEqual(sessionIdOf(body('안녕', 'a'), 1), sessionIdOf(body('잘 가', 'a'), 1));
});

test('메시지가 하나뿐이면 요청마다 따로 둔다', () => {
  assert.notEqual(sessionIdOf(body('안녕'), 1), sessionIdOf(body('안녕'), 2));
  assert.equal(sessionIdOf(null, 3), 'session-3');
});
