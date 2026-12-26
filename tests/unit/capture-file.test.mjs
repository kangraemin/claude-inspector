import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCaptureFile } from '../../public/js/capture-file.js';

const parse = (value) => parseCaptureFile(JSON.stringify(value));
const entry = { id: 5, at: '2026-12-27T00:00:00.000Z', ts: '09:00:00', method: 'POST', path: '/v1/messages', body: { model: 'm', messages: [{ role: 'user', content: 'q' }] }, sessionId: 'session-a', response: { id: 5, status: 200, body: { content: [] } } };

test('저장한 모양을 그대로 읽는다', () => {
  const [read] = parse([entry]);
  assert.deepEqual(read.body, entry.body);
  assert.deepEqual(read.response, { status: 200, body: { content: [] } });
  assert.equal(read.sessionId, 'session-a');
  assert.equal(read.id, undefined);
});

test('시각이 없는 예전 파일도 읽는다', () => {
  const { at: _at, ...old } = entry;
  assert.deepEqual([parse([old])[0].at, parse([old])[0].ts], [null, '09:00:00']);
});

test('모양이 다른 파일은 받지 않는다', () => {
  assert.throws(() => parseCaptureFile('글'));
  for (const bad of [{}, [], [1], [{ a: 1 }], [{ body: 'x' }], [{ body: { messages: 'x' } }], [{ body: { messages: [null] } }], [{ body: { messages: [{ content: [null] }] } }], [{ body: { tools: [1] } }], [{ body: { system: [{ text: 1 }] } }], [{ body: {}, response: 3 }]]) {
    assert.throws(() => parse(bad), JSON.stringify(bad));
  }
});
