// 배울 때 쓰는 기능들: 크기 지도, 도구 호출 흐름, 두 요청 비교, 저장한 캡처 다시 열기.
import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { Harness } from './support/app';
import { HELD, MAIN, OTHER_SESSION, PLAIN } from './support/captures';
import type { Scenario } from './support/captures';

let h: Harness;
test.afterEach(async () => {
  const errors = h.pageErrors;
  await h.stop();
  expect(errors, '화면 스크립트 오류').toEqual([]);
});

const openFiles = async (files: string[]) => {
  await h.app.evaluate(({ dialog }, filePaths) => { dialog.showOpenDialog = (async () => ({ canceled: !filePaths.length, filePaths })) as any; }, files);
  await h.page.locator('#openBtn').click();
};
const saveTo = (dir: string) => h.app.evaluate(({ dialog }, dir) => {
  dialog.showSaveDialog = (async (...a: any[]) => ({ canceled: false, filePath: `${dir}/${a.at(-1).defaultPath.split('/').pop()}` })) as any;
}, dir);
const write = (name: string, value: unknown) => {
  const file = path.join(h.dir, name);
  fs.writeFileSync(file, typeof value === 'string' ? value : JSON.stringify(value));
  return file;
};
const captured = (body: any, extra = {}) => ({ id: 1, at: '2026-12-27T00:00:00.000Z', ts: '09:00:00', method: 'POST', path: '/v1/messages', body, isApiKey: false, sessionId: 'session-a', ...extra });

async function withMain(locale = 'ko') {
  h = await new Harness().start({ locale });
  await h.startProxy();
  await h.sendAll(MAIN);
}

for (const locale of ['ko', 'en']) {
  test(`${locale}: 크기 지도, 흐름, 비교가 번역되지 않은 글 없이 나온다`, async () => {
    await withMain(locale);
    await h.rows().first().click();
    for (const tab of ['size', 'flow', 'compare']) {
      await h.tab(tab).click();
      await expect(h.page.locator('.analysis-view')).toBeVisible();
      const text = await h.detail().innerText();
      expect(text).not.toMatch(/\b(size|flow|compare|kinds)\.\w+|undefined|NaN|\{\w+\}/);
      await h.snap(`learning-${locale}-${tab}`);
    }
  });
}

test('크기 지도는 몫을 다 더하면 100%이고, 줄을 누르면 조각이 나온다', async () => {
  await withMain();
  await h.rows().first().click();
  await h.tab('size').click();
  const shares = await h.page.locator('.size-share').allInnerTexts();
  expect(Math.abs(shares.reduce((sum, s) => sum + parseFloat(s), 0) - 100)).toBeLessThan(3);
  await expect(h.detail()).toContainText('실제 입력');
  const row = h.page.locator('.size-row.kind-toolCall');
  await expect(row.locator('.size-items')).toBeHidden();
  await row.locator('summary').click();
  await expect(row.locator('.size-items')).toContainText('mcp__context7__query-docs');
});

test('흐름은 호출과 결과를 잇고, JSON의 그 자리로 간다', async () => {
  await withMain();
  await h.rows().nth(1).click();
  await h.tab('flow').click();
  const calls = h.page.locator('.flow-call');
  await expect(calls).toHaveCount(2);
  await expect(calls.nth(0)).not.toContainText('이번 요청에 처음 실림');
  await expect(calls.nth(1)).toContainText('이번 요청에 처음 실림');
  await expect(calls.nth(1)).toContainText('useState 문서');
  await expect(h.page.locator('.flow-step.now')).toContainText('훅은 이렇게 써요');
  await calls.nth(1).locator('summary').first().click();
  await calls.nth(1).getByRole('button', { name: 'JSON에서 보기' }).click();
  await expect(h.tab('request')).toHaveClass(/active/);
  await expect(h.page.locator('.mech-hl-text, .mech-hl-row').first()).toBeVisible();
});

test('첫 요청의 응답에 든 호출은 결과를 기다린다고 나오고 Response로 간다', async () => {
  await withMain();
  await h.rows().last().click();
  await h.tab('flow').click();
  const now = h.page.locator('.flow-step.now .flow-call');
  await expect(now).toContainText('결과는 다음 요청에 실려요');
  await now.locator('summary').first().click();
  await now.getByRole('button', { name: 'JSON에서 보기' }).click();
  await expect(h.tab('response')).toHaveClass(/active/);
});

test('흐름을 보는 중에 응답이 와도 펼친 것이 그대로다', async () => {
  h = await new Harness().start();
  await h.startProxy();
  const body: any = { ...(MAIN[1].body as any), metadata: { n: 1 } };
  const abort = new AbortController();
  await h.send({ body, reply: HELD.reply }, { signal: abort.signal });
  await h.rows().first().click();
  await h.tab('flow').click();
  await h.page.locator('.flow-call summary').first().click();
  await expect(h.page.locator('.flow-call details[open]')).toHaveCount(1);
  abort.abort();
  await expect(h.page.locator('.flow-step.now')).toHaveCount(1);
  await expect(h.page.locator('.flow-call details[open]')).toHaveCount(1);
});

test('비교는 같은 대화의 바로 앞 요청을 고르고, 다른 요청으로 바꿀 수 있다', async () => {
  await withMain();
  await h.send(OTHER_SESSION);
  await expect(h.rows()).toHaveCount(4);
  await h.rows().nth(2).click(); // MAIN 두 번째
  await h.tab('compare').click();
  const messages = h.page.locator('[data-group="messages"]');
  await expect(messages.locator('.diff-badge')).toHaveText(['추가', '추가']);
  await expect(messages).toContainText('useState 문서');
  await expect(h.page.locator('[data-group="system"]')).toContainText('달라진 것 없음');

  const options = h.page.locator('#compareBase option:not([disabled])');
  await expect(options).toHaveCount(3);
  await h.page.locator('#compareBase').selectOption({ index: 1 }); // 다른 세션
  await expect(h.page.locator('[data-group="settings"]')).toContainText('claude-unknown-9');

  // 새 요청이 와도 보던 비교는 그대로고 고를 것만 는다
  const chosen = await h.page.locator('#compareBase').inputValue();
  await h.send(PLAIN);
  await expect(options).toHaveCount(4);
  await expect(h.page.locator('#compareBase')).toHaveValue(chosen);
});

test('끊겨서 똑같이 다시 보낸 요청은 건너뛰고 비교한다', async () => {
  h = await new Harness().start();
  await h.startProxy();
  await h.sendAll([MAIN[0], MAIN[1], MAIN[1]]);
  await h.rows().first().click();
  await h.tab('compare').click();
  await expect(h.page.locator('[data-group="messages"]')).toContainText('useState 문서');
});

test('비교할 요청이 없으면 이유를 알려 준다', async () => {
  h = await new Harness().start();
  await h.startProxy();
  await h.send(PLAIN);
  await h.rows().first().click();
  await h.tab('compare').click();
  await expect(h.detail()).toContainText('요청이 두 개 있어야 해요');
  await h.send(OTHER_SESSION);
  await expect(h.rows()).toHaveCount(2);
  await h.rows().first().click();
  await expect(h.detail()).toContainText('앞선 요청이 없어요');
});

test('저장한 파일을 프록시 없이 다시 열면 같은 내용이 나온다', async () => {
  await withMain();
  await saveTo(h.dir);
  await h.page.locator('#exportBtn').click();
  await expect(h.page.locator('#exportBtn')).toHaveText('Saved!');
  const file = fs.readdirSync(h.dir).find((f) => f.startsWith('claude-inspector-'))!;
  await h.rows().first().click();
  await h.tab('request').click();
  const before = await h.page.locator('#proxyDetailCode').innerText();
  await h.reload();
  await expect(h.rows()).toHaveCount(0);
  await openFiles([path.join(h.dir, file)]);
  await expect(h.rows()).toHaveCount(3);
  await expect(h.page.locator('.prx-file')).toHaveCount(3);
  expect(await h.page.locator('#proxyDetailCode').innerText()).toBe(before);
  await h.tab('compare').click();
  await expect(h.page.locator('[data-group="messages"] .diff-badge').first()).toBeVisible();

  // 연 것 위에 실시간 캡처가 쌓이고, 다시 저장해도 파일 표시는 들어가지 않는다
  await openFiles([path.join(h.dir, file)]);
  await expect(h.rows()).toHaveCount(6);
  fs.rmSync(path.join(h.dir, file));
  await h.page.locator('#exportBtn').click();
  await expect(h.page.locator('#exportBtn')).toHaveText('Saved!');
  expect(fs.readFileSync(path.join(h.dir, file), 'utf8')).not.toContain('"imported"');
});

test('연 파일은 실시간 캡처 50개가 넘어도 남는다', async () => {
  h = await new Harness().start();
  await openFiles([write('a.json', [captured({ model: 'from-file', messages: [] })])]);
  await h.startProxy();
  for (let i = 0; i < 52; i++) await h.send({ body: { model: `m${i}`, messages: [] }, reply: { json: { ok: true } } } as Scenario);
  await expect(h.page.locator('#proxyCount')).toHaveText('51');
  await expect(h.rows().last()).toContainText('from-file');
});

test('캡처 파일이 아니면 알려 주고, 맞는 파일은 연다', async () => {
  h = await new Harness().start();
  await openFiles([]);
  await openFiles([write('bad.json', '{"a":1}'), write('good.json', [captured({ model: 'ok', messages: [{ role: 'user', content: 'q' }] })])]);
  await expect(h.rows()).toHaveCount(1);
  await expect.poll(() => h.dialogs).toEqual(['캡처 파일이 아니에요: bad.json']);
  await h.tab('response').click();
  await expect(h.detail()).toContainText('응답이 아직 없던');
});

test('남이 준 파일에 든 태그는 글로만 나온다', async () => {
  h = await new Harness().start();
  const evil = '<img src=x onerror="window.__evil=1">';
  const messages = [{ role: 'user', content: evil }, { role: 'assistant', content: [{ type: 'tool_use', id: `"${evil}`, name: evil, input: { [evil]: evil } }] }, { role: 'user', content: [{ type: 'tool_result', tool_use_id: `"${evil}`, content: evil }] }];
  const response = { status: evil, body: { model: evil, content: [{ type: 'text', text: evil }], usage: { input_tokens: evil, output_tokens: evil } }, error: evil };
  await openFiles([write(`x.json`, [captured({ model: evil, [evil]: evil, system: evil, tools: [{ name: evil }], messages }, { ts: evil, at: evil, method: evil, path: evil, sessionId: `s${evil}`, response }), captured({ model: evil, messages: [] })])]);
  await expect(h.rows()).toHaveCount(2);
  for (const tab of ['request', 'response', 'analysis', 'size', 'flow', 'compare', 'aiflow']) {
    await h.tab(tab).click();
    await expect(h.page.locator('.proxy-detail img, .proxy-list img')).toHaveCount(0);
  }
  await h.tab('compare').click();
  await h.page.locator('#compareBase').selectOption({ index: 1 });
  await expect(h.page.locator('.proxy-detail img')).toHaveCount(0);
  expect(await h.page.evaluate(() => (window as any).__evil)).toBeUndefined();
});

test('Share는 이름과 이메일을 가리고, 가린 파일도 다시 열린다', async () => {
  h = await new Harness().start();
  await h.startProxy();
  await h.send({ body: { model: 'm', metadata: { user_id: 'account_1' }, messages: [{ role: 'user', content: '/Users/janedoe/app jane@corp.com' }] }, reply: PLAIN.reply });
  await saveTo(h.dir);
  await expect(h.rows().first()).toContainText('200');
  await h.page.locator('#shareBtn').click();
  await expect(h.page.locator('#shareBtn')).toHaveText('Saved!');
  await expect(h.page.locator('#shareBtn')).toHaveText('Share', { timeout: 3000 });
  const file = path.join(h.dir, fs.readdirSync(h.dir).find((f) => f.endsWith('-shared.json'))!);
  const text = fs.readFileSync(file, 'utf8');
  expect(text).not.toMatch(/janedoe|jane@|account_1/);
  expect(text).toContain('/Users/user/app user@example.com');
  await openFiles([file]);
  await expect(h.rows()).toHaveCount(2);
});
