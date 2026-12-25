import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { priceFor, costOf } = require('../../public/pricing.js');
const { parseSseStream } = require('../../sse.js');

test('모델 이름이 비슷해도 제 가격을 고른다', () => {
  assert.equal(priceFor('claude-opus-5-6').input, 4);
  assert.equal(priceFor('claude-opus-5').input, 5);
  assert.equal(priceFor('claude-opus-4-20250514').input, 15);
  assert.equal(priceFor('claude-opus-4-5-20251101').input, 5);
  assert.equal(priceFor('claude-sonnet-4-5-20250929').input, 3);
  assert.equal(priceFor('claude-opus-5-6[1m]').input, 4);
  assert.equal(priceFor('claude-haiku-5-5', 1000).input, 0.1);
  assert.equal(priceFor('claude-haiku-5-5', 100001).input, 0.5);
});

test('표에 없는 모델은 짐작하지 않는다', () => {
  assert.equal(priceFor('claude-opus-5-9'), null);
  assert.equal(priceFor(''), null);
  assert.equal(costOf('claude-opus-5-9', { input_tokens: 5 }).total, null);
});

test('캐시 읽기도 돈으로 세고, 1시간 캐시 쓰기는 2배로 센다', () => {
  const { rows, total } = costOf('claude-opus-5-6', {
    input_tokens: 1e6, output_tokens: 1e6, cache_read_input_tokens: 1e6,
    cache_creation_input_tokens: 2e6, cache_creation: { ephemeral_1h_input_tokens: 1e6 },
  });
  assert.equal(rows.cacheRead.cost, 0.2);
  assert.equal(rows.cacheWrite.cost, 5 + 8);
  assert.equal(+total.toFixed(4), 4 + 20 + 0.2 + 13);
});

test('스트리밍 응답에서 도구 인자를 조립한다', () => {
  const ev = (d) => `data: ${JSON.stringify(d)}\n\n`;
  const msg = parseSseStream([
    { type: 'message_start', message: { model: 'm', content: [], usage: { input_tokens: 1 } } },
    { type: 'content_block_start', index: 0, content_block: { type: 'tool_use', name: 'Read', input: {} } },
    { type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: '{"a":' } },
    { type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: '1}' } },
    { type: 'content_block_stop', index: 0 },
    { type: 'message_delta', delta: { stop_reason: 'tool_use' }, usage: { output_tokens: 3 } },
  ].map(ev).join(''));
  assert.deepEqual(msg.content[0].input, { a: 1 });
  assert.equal(msg.content[0]._json, undefined);
  assert.equal(msg.usage.output_tokens, 3);
});
