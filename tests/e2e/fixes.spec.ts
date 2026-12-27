// 예전에 틀렸거나 틀리기 쉬운 동작들. 다시 틀리면 안 된다.
import { expect, test } from '@playwright/test';
import { Harness } from './support/app';
import { HELD, MAIN, PLAIN, RESET } from './support/captures';

let h: Harness;
test.afterEach(async () => {
  const errors = h.pageErrors;
  await h.stop();
  expect(errors, '화면 스크립트 오류').toEqual([]);
});

const alive = (pid: number) => { try { process.kill(pid, 0); return true; } catch { return false; } };
const button = (name: string) => h.page.getByRole('button', { name, exact: true });
const bubbles = () => h.page.locator('.chat-bubble');
const count = (text: string, part: string) => text.split(part).length - 1;

async function analyzed({ locale = 'ko' } = {}) {
  h = await new Harness().start({ locale });
  await h.startProxy();
  await h.sendAll(MAIN);
  await h.tab('aiflow').click();
  await h.rows().first().click();
  h.claudeMode('ok', 'optimization');
  await h.page.locator('.aiflow-btn-primary').click();
  await expect(h.page.locator('#aiflowOptContent table')).toBeVisible();
}

async function ask(text: string) {
  await h.page.locator('#aiflowChatInput').fill(text);
  await h.page.locator('#aiflowChatInput').press('Enter');
}

test.describe('프록시', () => {
  test('서버와 연결이 끊기면 Response에 이유를 보여 준다', async () => {
    h = await new Harness().start();
    await h.startProxy();
    await h.send(RESET);
    await h.rows().first().click();
    await h.tab('response').click();
    await expect(h.detail()).toContainText('socket hang up');
    await expect(h.rows().first()).toContainText('ERR');
  });

  test('Claude Code가 먼저 끊으면 서버 쪽도 끊고, 온 데까지 보여 준다', async () => {
    h = await new Harness().start();
    await h.startProxy();
    const abort = new AbortController();
    await h.send(HELD, { signal: abort.signal });
    await h.rows().first().click();
    await h.tab('response').click();
    abort.abort();
    await expect.poll(() => h.upstreamAborted).toBe(1);
    await expect(h.detail()).toContainText('client disconnected');
    await expect(h.page.locator('#proxyDetailCode')).toContainText('"model"');
  });

  test('답이 오는 중에도 바로 꺼진다', async () => {
    h = await new Harness().start();
    await h.startProxy();
    await h.send(HELD);
    await h.page.locator('#proxyStartBtn').click();
    await expect(h.page.locator('#proxyStatus')).not.toHaveClass(/running/, { timeout: 2000 });
  });

  test('같은 순간에 온 요청도 응답이 제 줄에 붙는다', async () => {
    h = await new Harness().start();
    await h.startProxy();
    await Promise.all(Array.from({ length: 12 }, (_, i) => h.send({ body: { model: `m-${i}`, messages: [] }, reply: { json: { echo: `r-${i}` } } })));
    await expect(h.rows()).toHaveCount(12);
    await expect(h.rows().locator('text=200')).toHaveCount(12);
    await h.tab('response').click();
    for (let i = 0; i < 12; i++) {
      await h.rows().filter({ has: h.page.getByText(`m-${i}`, { exact: true }) }).click();
      await expect(h.page.locator('#proxyDetailCode')).toContainText(`"r-${i}"`);
    }
  });

  test('켜 둔 채 언어를 바꿔도 상태와 명령이 맞다', async () => {
    h = await new Harness().start();
    const port = await h.startProxy();
    await h.page.locator('#langToggleBtn').click();
    await expect(h.page.locator('#proxyStatusText')).toHaveText(`Running on port ${port}`);
    await expect(h.page.locator('#proxyCmdText')).toContainText(`localhost:${port} claude`);
    await expect(h.page.locator('#proxyPort')).toBeDisabled();
  });

  test('업데이트 배지를 누르면 설치한다', async () => {
    h = await new Harness().start();
    await h.app.evaluate(({ BrowserWindow, ipcMain }) => {
      ipcMain.removeHandler('update-install');
      ipcMain.handle('update-install', () => { (globalThis as any).installed = true; });
      BrowserWindow.getAllWindows()[0].webContents.send('update-downloaded', { version: '9.9.9' });
    });
    await h.page.locator('#updateBadge').click();
    await expect.poll(() => h.app.evaluate(() => (globalThis as any).installed)).toBe(true);
  });
});

test.describe('상세 화면', () => {
  test('보던 요청의 응답이 와도 자리가 그대로다', async () => {
    h = await new Harness().start();
    await h.startProxy();
    await h.send({ body: MAIN.at(-1)!.body, reply: { hold: true } });
    await h.rows().first().click();
    await expect(h.page.locator('.proxy-token-pill')).toContainText('추정');
    const code = await h.page.locator('#proxyDetailCode').elementHandle();
    await code!.evaluate((el) => { el.scrollTop = 200; });
    h.held[0].end('event: message_delta\ndata: {"type":"message_delta","delta":{},"usage":{"input_tokens":7,"output_tokens":3}}\n\n');
    await expect(h.page.locator('.proxy-token-pill')).toContainText('출력 3');
    expect(await code!.evaluate((el) => el.isConnected && el.scrollTop)).toBe(200);
  });

  test('검색하면 몇 번째인지 보이고, 지우기 단추가 나온다', async () => {
    h = await new Harness().start();
    await h.startProxy();
    await h.sendAll(MAIN);
    await h.rows().first().click();
    for (const tab of ['request', 'analysis']) {
      await h.tab(tab).click();
      await h.page.locator('#proxyDetailSearchInput').fill('commit');
      await expect(h.page.locator('.search-nav')).toContainText(/1\/\d+/);
      await h.page.locator('.msg-search-clear').click();
      await expect(h.page.locator('mark.search-hl')).toHaveCount(0);
      await expect(h.page.locator('.search-nav')).toBeHidden();
    }
  });

  test('보던 요청이 목록에서 밀려나도 계속 볼 수 있다', async () => {
    h = await new Harness().start();
    await h.startProxy();
    await h.send(MAIN.at(-1)!);
    await h.rows().first().click();
    for (let i = 0; i < 50; i++) await h.send({ body: { model: `m-${i}`, messages: [] }, reply: { json: {} } });
    await expect(h.rows().last()).toContainText('m-0');
    await h.page.locator('.mech-chip').first().click();
    await expect(h.page.locator('.mech-chip').first()).toHaveClass(/active/);
    await h.tab('response').click();
    await expect(h.page.locator('#proxyDetailCode')).toContainText('"usage"');
  });

  test('Anatomy 설명에 태그 이름이 보인다', async () => {
    h = await new Harness().start();
    await h.startProxy();
    await h.sendAll(MAIN);
    await h.rows().first().click();
    await h.tab('analysis').click();
    await expect(h.detail()).toContainText('<system-reminder>');
    await expect(h.detail()).toContainText('<command-message>');
  });
});

test('저장 파일 이름으로 세션을 구분할 수 있다', async () => {
  h = await new Harness().start();
  await h.startProxy();
  await h.send(PLAIN);
  await h.app.evaluate(({ dialog }) => {
    dialog.showSaveDialog = (async (options: any) => { (globalThis as any).savedAs = options.defaultPath; return { canceled: true }; }) as any;
  });
  await h.page.locator('#exportBtn').click();
  await expect.poll(() => h.app.evaluate(() => (globalThis as any).savedAs)).toMatch(/^claude-inspector-(?!sessio)\w+-\d{4}-\d\d-\d\d\.json$/);
});

test.describe('AI', () => {
  test('취소하면 claude도 끝나고, 늦은 답이 나타나지 않는다', async () => {
    h = await new Harness().start();
    await h.startProxy();
    await h.sendAll(MAIN);
    await h.tab('aiflow').click();
    await h.rows().first().click();
    h.claudeMode('slow');
    await button('세션 흐름 분석하기').click();
    await expect.poll(() => h.claudeCalls().length).toBe(1);
    await button('취소').click();
    await expect.poll(() => alive(h.claudeCalls()[0].pid)).toBe(false);
    await expect(button('세션 흐름 분석하기')).toBeEnabled();
    await expect(h.page.locator('.aiflow-error')).toHaveCount(0);
  });

  test('비우면 돌던 조언도 멈춘다', async () => {
    await analyzed();
    h.claudeMode('slow', 'optimization');
    await h.page.locator('#aiflowOptContent').getByRole('button').click();
    await expect(h.page.locator('#aiflowOptContent')).toContainText('부분 답');
    const { pid } = h.claudeCalls().at(-1)!;
    await h.page.locator('.config-footer .btn-copy').click();
    await expect.poll(() => alive(pid)).toBe(false);
    await expect(h.detail()).toContainText('분석할 캡처 데이터가 없습니다');
  });

  test('질문은 프롬프트 끝에 한 번만 들어간다', async () => {
    await analyzed();
    await ask('첫 질문');
    await expect(bubbles().nth(1)).toContainText('MCP');
    await expect(h.page.locator('#aiflowChatInput')).toBeEnabled();
    await ask('둘째 질문');
    await expect(bubbles().nth(3)).toContainText('MCP');
    const { prompt } = h.claudeCalls().filter((c) => c.kind === 'chat')[1];
    expect(prompt.endsWith('Human: 둘째 질문')).toBe(true);
    expect(count(prompt, '둘째 질문')).toBe(1);
    expect(count(prompt, '첫 질문')).toBe(1);
  });

  test('답이 오는 중에 탭을 옮겼다 와도 두 번 보낼 수 없다', async () => {
    await analyzed();
    h.claudeMode('slow', 'chat');
    await ask('느린 질문');
    await expect(bubbles().nth(1)).toContainText('부분 답');
    await h.tab('request').click();
    await h.tab('aiflow').click();
    await expect(h.page.locator('#aiflowChatInput')).toBeDisabled();
    await expect(bubbles().nth(1)).toContainText('부분 답');
  });

  test('빈 답은 빈 말풍선으로 남기지 않는다', async () => {
    await analyzed({ locale: 'en' });
    h.claudeMode('empty', 'chat');
    await ask('hello');
    await expect(bubbles().nth(1)).toContainText('⚠');
    await expect(h.page.locator('#aiflowChatInput')).toBeEnabled();
    h.claudeMode('ok', 'chat');
    await ask('again');
    await expect(bubbles().nth(3)).toContainText('MCP');
    expect(h.claudeCalls().at(-1)!.prompt).not.toContain('⚠');
  });

  test('분석한 뒤 새 요청이 와도 번호는 분석한 요청을 가리킨다', async () => {
    h = await new Harness().start();
    await h.startProxy();
    await h.sendAll(MAIN);
    await h.tab('aiflow').click();
    await h.page.locator('#proxyList input').first().click();
    await button('세션 흐름 분석하기').click();
    const second = h.page.locator('.aiflow-ref[title="Request #2"]');
    await expect(second).toBeVisible();
    await h.sendAll([PLAIN, PLAIN]);
    await second.click();
    await expect(h.rows().nth(3)).toHaveClass(/selected/); // 새것 둘, 세 번째 턴, 그다음이 두 번째 턴
  });

  test('AI 탭을 보는 중에 요청이 와도 안내가 맞다', async () => {
    h = await new Harness().start();
    await h.startProxy();
    await h.tab('aiflow').click();
    await expect(h.page.locator('.aiflow-none')).toBeVisible();
    await h.send(MAIN[0]);
    await expect(h.page.locator('.aiflow-none')).toHaveCount(0);
    await expect(h.page.locator('.aiflow-btn-primary')).toBeDisabled();
  });

  test('영어 화면의 오류는 영어로 나온다', async () => {
    h = await new Harness().start({ locale: 'en' });
    await h.page.locator('#proxyPort').fill('80');
    await h.page.locator('#proxyStartBtn').click();
    await expect.poll(() => h.dialogs.length).toBe(1);
    expect(h.dialogs[0]).not.toMatch(/[가-힣]/);
  });
});
