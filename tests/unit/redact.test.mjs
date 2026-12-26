import { test } from 'node:test';
import assert from 'node:assert/strict';
import { redact } from '../../public/js/redact.js';

const clean = (text) => redact([{ body: { messages: [{ role: 'user', content: text }] } }])[0].body.messages[0].content;

test('사용자 이름을 경로와 그 밖의 자리에서 가린다', () => {
  assert.equal(clean('/Users/jane-doe/app 와 -Users-jane-doe-app, 소유자 jane-doe'), '/Users/user/app 와 -Users-user-app, 소유자 user');
  assert.equal(clean('/Users/jane.doe/app -Users-jane-doe-app'), '/Users/user/app -Users-user-app');
  assert.equal(clean('C:\\Users\\jane\\app'), 'C:\\Users\\user\\app');
  assert.equal(clean('/home/홍길동/app'), '/home/user/app');
});

test('짧은 이름이 다른 낱말 속에 있으면 두고, 뼈대에 쓰는 낱말은 경로에서만 가린다', () => {
  assert.equal(clean('/Users/gram/x program gram'), '/Users/user/x program user');
  const [entry] = redact([{ body: { model: 'claude-opus-5-6', messages: [{ role: 'user', content: '/home/claude/x' }] } }]);
  assert.equal(entry.body.model, 'claude-opus-5-6');
  assert.equal(entry.body.messages[0].content, '/home/user/x');
});

test('이메일과 키를 가린다', () => {
  assert.equal(clean('jane@corp.co.kr git@github.com:a/b'), 'user@example.com git@github.com:a/b');
  const fake = ['sk', 'ant', 'x'.repeat(30)].join('-');
  assert.equal(clean(`키 ${fake}`), '키 [SECRET]');
  assert.equal(clean('API_KEY=abcdefgh1234'), 'API_KEY=[SECRET]');
  assert.equal(clean('{"password": "hunter2hunter2"}'), '{"password": "[SECRET]"}');
  assert.equal(clean(`Bearer ${'t'.repeat(24)}`), 'Bearer [SECRET]');
});

test('토큰 수 같은 숫자와 대화 글은 그대로 두고, 계정 번호는 지운다', () => {
  const entry = { id: 1, body: { max_tokens: 32000, metadata: { user_id: 'user_abc_account_def' }, messages: [] }, response: { body: { usage: { input_tokens: 12 } } } };
  const [out] = redact([entry]);
  assert.equal(out.body.max_tokens, 32000);
  assert.deepEqual(out.response.body.usage, { input_tokens: 12 });
  assert.equal(out.body.metadata.user_id, '[REDACTED]');
  assert.equal(entry.body.metadata.user_id, 'user_abc_account_def');
});

test('그림처럼 긴 글도 바로 끝난다', () => {
  const started = performance.now();
  for (const piece of ['A', 'a-', 'eyJ-', 'a.', 'secret-']) clean(piece.repeat(500000));
  assert.ok(performance.now() - started < 5000);
});
