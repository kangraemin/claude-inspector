import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { chatContext, parseAnalysis, summarizeCaptures } from '../../public/js/prompts.js';

const { chatPrompt } = createRequire(import.meta.url)('../../main/claude.js');
const turn = (n, ...tools) => ({
  id: n, response: null,
  body: { model: 'm', messages: [...Array(n * 4).fill({ role: 'user', content: '말' }), { role: 'assistant', content: tools.map((name) => ({ type: 'tool_use', name })) }] },
});

test('요약은 오래된 것부터 번호를 매기고, 새로 나온 도구만 적는다', () => {
  const [first, second] = summarizeCaptures([turn(1, 'Read'), turn(2, 'Read', 'Edit')]);
  assert.equal(first.request_num, 1);
  assert.deepEqual(first.tools, ['Read']);
  assert.deepEqual(second.tools, ['Edit']);
});

test('Agent를 부른 뒤의 짧은 요청은 서브에이전트로 본다', () => {
  const [, sub] = summarizeCaptures([turn(1, 'Agent'), { id: 2, body: { model: 'm', messages: [{ role: 'user', content: '일' }] } }]);
  assert.equal(sub.session, 'sub-agent(from Request #1)');
});

test('단계·참조·도구·요약을 읽는다', () => {
  const { steps, summary, mermaid } = parseAnalysis(
    'STEP 1: 탐색\n[Request #1, Request #2]\nHIGHLIGHT: mcp__context7__query-docs\n설명\n\nSTEP 2: 수정\n[Request #3]\nHIGHLIGHT: none\n전체 요약입니다.',
  );
  assert.deepEqual(steps.map((s) => [s.num, s.title, s.refs, s.highlight]), [
    [1, '탐색', [1, 2], 'mcp__context7__query-docs'],
    [2, '수정', [3], null],
  ]);
  assert.equal(summary, '전체 요약입니다.');
  assert.equal(mermaid, null);
});

test('흐름도 코드는 울타리 없이 꺼낸다', () => {
  const { mermaid } = parseAnalysis('STEP 1: 대화\n[Request #1]\n설명\n\nMERMAID:\n```mermaid\ngraph TD\n    A["a"] --> B["b"]\n```\n---');
  assert.match(mermaid, /^graph TD/);
  assert.doesNotMatch(mermaid, /```/);
});

test('형식을 안 지킨 답은 원문만 남긴다', () => {
  assert.equal(parseAnalysis('').steps.length, 0);
  assert.equal(parseAnalysis('그냥 글').raw, '그냥 글');
});

test('대화에는 분석 결과와 캡처 원본이 함께 들어간다', () => {
  const context = chatContext(parseAnalysis('STEP 1: 탐색\n[Request #1]\n설명'), [turn(1, 'Read')]);
  assert.match(context, /탐색/);
  assert.match(context, /Raw capture data for detailed questions:/);
});

test('지난 대화 뒤에 이번 질문을 한 번만 붙인다', () => {
  const said = (role, content) => ({ role, content });
  assert.equal(chatPrompt('C', [said('user', 'q1')]), 'C\n\n---\n\nq1');
  assert.equal(chatPrompt('C', [said('user', 'q1'), said('assistant', 'a1'), said('user', 'q2')]), 'C\n\n---\n\nHuman: q1\n\nAssistant: a1\n\nHuman: q2');
});
