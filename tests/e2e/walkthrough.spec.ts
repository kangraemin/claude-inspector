// 화면에 있는 것을 전부 눌러 본다. 내부 함수는 쓰지 않는다.
// APP_ROOT로 다른 폴더의 앱을 켜서 리팩터링 전후를 같은 검사로 비교할 수 있다.
import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { Harness } from './support/app';
import { MAIN, OTHER_SESSION, OVERLOADED, PLAIN } from './support/captures';

const TEXT = {
  ko: {
    start: 'Start Proxy', stop: 'Stop Proxy', stopped: '중지됨', startFirst: '프록시를 먼저 시작하세요', empty: '캡처된 요청 없음',
    summary: '세션 흐름 요약', analyze: '세션 흐름 분석하기', cancel: '취소', again: '다시 분석', advice: '최적화 조언', send: '전송',
    autoOn: '자동분석 ON', autoOff: '자동분석 OFF', selectAll: '전체 선택', deselectAll: '전체 해제', copy: '복사', cost: '비용 계산',
    none: '감지된 메커니즘 없음', unknownPrice: '가격 모름', select: '요청을 선택하면', noCaptures: '분석할 캡처 데이터가 없습니다',
    pick: '왼쪽에서 분석할 요청을 선택하세요', onboard: '시작하기 →', port: '포트', lang: 'KO', fail: '분석 실패: Exit code 3',
  },
  en: {
    start: 'Start Proxy', stop: 'Stop Proxy', stopped: 'Stopped', startFirst: 'Start the proxy first', empty: 'No captured requests',
    summary: 'Session Flow Summary', analyze: 'Analyze Session Flow', cancel: 'Cancel', again: 'Re-analyze', advice: 'Optimization Advice', send: 'Send',
    autoOn: 'Auto ON', autoOff: 'Auto OFF', selectAll: 'Select all', deselectAll: 'Deselect all', copy: 'Copy', cost: 'Cost Breakdown',
    none: 'No mechanisms detected', unknownPrice: 'price unknown', select: 'Select a request to', noCaptures: 'No capture data to analyze',
    pick: 'Select requests to analyze from the left panel', onboard: 'Get Started →', port: 'Port', lang: 'EN', fail: 'Analysis failed: Exit code 3',
  },
} as const;

const ALL = [...MAIN, OTHER_SESSION, PLAIN, OVERLOADED];
// 목록은 최신이 위. 위에서부터 0=529, 1=PLAIN, 2=OTHER, 3=전체 턴, 4=MCP 턴, 5=첫 턴
const ROW = { overloaded: 0, plain: 1, other: 2, full: 3, mcp: 4, first: 5 };

let h: Harness;
test.afterEach(async () => {
  const errors = h.pageErrors;
  await h.stop();
  expect(errors, '화면 스크립트 오류').toEqual([]);
});

for (const locale of ['ko', 'en'] as const) {
  const t = TEXT[locale];
  test.describe(locale, () => {
    test('첫 실행 안내와 빈 화면', async () => {
      h = await new Harness().start({ onboarded: false, locale });
      const { page } = h;
      const modal = page.locator('#onboardModal');
      await expect(modal).toBeVisible();
      await expect(modal.locator('li')).toHaveCount(3);
      await h.snap(`${locale}-01-onboard`);
      await page.getByRole('button', { name: t.onboard }).click();
      await expect(modal).toBeHidden();
      await h.reload();
      await expect(modal).toBeHidden();

      await expect(page.locator('#langToggleBtn')).toHaveText(t.lang);
      await expect(page.locator('#proxyList')).toContainText(t.empty);
      await expect(page.locator('#proxyCount')).toHaveText('0');
      await expect(page.locator('#proxyCmdText')).toHaveText(t.startFirst);
      await expect(page.locator('#updateBadge')).toBeHidden();
      for (const tab of ['request', 'response', 'analysis']) {
        await h.tab(tab).click();
        await expect(h.tab(tab)).toHaveClass(/active/);
        await expect(h.detail()).toContainText(t.select);
      }
      await h.tab('aiflow').click();
      await expect(h.detail()).toContainText(t.noCaptures);
      await h.snap(`${locale}-02-empty-ai`);

      // 언어를 바꾸면 바로 바뀌고 다음 실행에도 남는다
      const other = TEXT[locale === 'ko' ? 'en' : 'ko'];
      await page.locator('#langToggleBtn').click();
      await expect(page.locator('#langToggleBtn')).toHaveText(other.lang);
      await expect(page.locator('#proxyList')).toContainText(other.empty);
      await h.reload();
      await expect(page.locator('#langToggleBtn')).toHaveText(other.lang);
    });

    test('프록시 켜고 끄기, 명령 복사', async () => {
      h = await new Harness().start({ locale });
      const { page } = h;
      const start = page.locator('#proxyStartBtn');
      await expect(start).toHaveText(t.start);
      await expect(page.locator('#proxyStatusText')).toHaveText(t.stopped);
      const port = await h.startProxy();
      await expect(start).toHaveText(t.stop);
      await expect(page.locator('#proxyStatusText')).toContainText(String(port));
      const cmd = `ANTHROPIC_BASE_URL=http://localhost:${port} claude`;
      await expect(page.locator('#proxyCmdText')).toHaveText(cmd);
      const copy = page.locator('.field .copy-small');
      await copy.click();
      await expect(copy).toHaveText('✓');
      expect(await h.copied()).toBe(cmd);
      await expect(copy).toHaveText(t.copy, { timeout: 3000 });
      await h.snap(`${locale}-03-running`);
      await start.click();
      await expect(start).toHaveText(t.start);
      await expect(page.locator('#proxyStatus')).not.toHaveClass(/running/);
      await expect(page.locator('#proxyCmdText')).toHaveText(t.startFirst);
      await expect(fetch(`http://127.0.0.1:${port}/`)).rejects.toThrow();
      // 껐다 켜도 캡처가 한 번씩만 들어온다
      await start.click();
      await expect(start).toHaveText(t.stop);
      await h.sendAll([PLAIN]);
      await expect(h.rows()).toHaveCount(1);
    });

    test('목록, Request, Response, Anatomy', async () => {
      h = await new Harness().start({ locale });
      const { page } = h;
      await h.startProxy();
      await h.sendAll(ALL);
      await expect(h.rows()).toHaveCount(6);
      await expect(page.locator('#proxyCount')).toHaveText('6');
      await expect(h.rows().nth(ROW.overloaded)).toContainText('529');
      await expect(h.rows().nth(ROW.plain)).toContainText('claude-haiku-5-5');
      await expect(h.rows().nth(ROW.first)).toContainText('/v1/messages');
      await expect(h.rows().nth(ROW.first)).toContainText('200');
      const colors = await h.rows().evaluateAll((els) => els.map((el) => getComputedStyle(el).borderLeftColor));
      expect(colors[ROW.full]).toBe(colors[ROW.first]);
      expect(colors[ROW.mcp]).toBe(colors[ROW.first]);
      expect(colors[ROW.other]).not.toBe(colors[ROW.first]);
      await h.snap(`${locale}-04-list`);

      // ── Request
      await h.rows().nth(ROW.full).click();
      await expect(h.rows().nth(ROW.full)).toHaveClass(/selected/);
      const code = page.locator('#proxyDetailCode');
      await expect(code).toContainText('claude-opus-5-6');
      await expect(code.locator('.jt-line-info')).toContainText('lines total');
      await h.snap(`${locale}-05-request`);
      const root = code.locator('.jt-btn').first();
      await root.click();
      await expect(root).toHaveText('▶');
      await expect(code.locator('.jt-tag').first()).toContainText('tok ·');
      await code.locator('.jt-tag').first().click();
      await expect(root).toHaveText('▼');
      const longText = code.locator('.jt-str-long').first();
      await longText.locator('.jt-str-preview').click();
      await expect(longText.locator('.jt-str-expanded')).toBeVisible();
      await expect(longText.locator('.jt-exp-line').first()).toContainText('<system-reminder>');
      await h.snap(`${locale}-06-request-long`);
      await longText.locator('.jt-str-expanded .jt-str-toggle').click();
      await expect(longText.locator('.jt-str-expanded')).toBeHidden();

      // 요청 복사
      const copyDetail = page.locator('.dtabs .copy-small');
      await copyDetail.click();
      await expect(copyDetail).toHaveText('✓');
      expect(JSON.parse(await h.copied())).toEqual(MAIN[2].body);
      await expect(copyDetail).toHaveText(t.copy, { timeout: 3000 });

      // 비용
      const pill = page.locator('.proxy-token-pill');
      await expect(pill).toContainText('94%');
      await pill.click();
      const pop = page.locator('.token-popover');
      await expect(pop).toContainText(t.cost);
      await expect(pop.locator('.token-popover-row')).toHaveCount(6);
      const total = await pop.locator('.tp-total .tp-result').first().innerText();
      expect(total).toMatch(/^\$0\.0\d{3}$/);
      await h.snap(`${locale}-07-cost`);
      await pop.locator('.token-popover-copy').click();
      expect(await h.copied()).toContain(total);
      expect((await h.copied()).split('\n')).toHaveLength(10);
      await expect(pop).toBeVisible();
      await page.locator('.logo-text').click();
      await expect(pop).toHaveCount(0);

      // 구조 칩을 하나씩 누른다
      const chips = page.locator('.mech-chip');
      const labels = await chips.allInnerTexts();
      expect(labels).toEqual([
        '📋 Global CLAUDE.md', '📜 Global Rule: git.md', '📋 Local CLAUDE.md', '🧠 Memory: MEMORY.md',
        '⌨ /commit', '🔧 commit', '🤖 Sub-Agent', '🔌 query-docs',
      ]);
      const targets = ['/home/me/.claude/CLAUDE.md', 'git 규칙 본문입니다', '/work/app/CLAUDE.md', '사용자는 한국어를 쓴다', 'commit is running', 'toolu_skill', 'toolu_agent', 'toolu_mcp'];
      for (let i = 0; i < targets.length; i++) {
        await chips.nth(i).click();
        await expect(chips.nth(i)).toHaveClass(/active/);
        await expect(page.locator('.mech-chip.active')).toHaveCount(1);
        await expect(page.locator('.mech-filter-desc-who')).not.toBeEmpty();
        const marked = code.locator('.mech-hl-text, .mech-hl-row');
        await expect(marked.filter({ hasText: targets[i] }).first()).toBeVisible();
      }
      await h.snap(`${locale}-08-chip`);
      await chips.last().click();
      await expect(page.locator('.mech-chip.active')).toHaveCount(0);

      // ── Response: 스트리밍 조각이 한 덩어리로 합쳐져 있다
      await h.rows().nth(ROW.first).click();
      await h.tab('response').click();
      await expect(code).toContainText('mcp__context7__query-docs');
      await expect(code).not.toContainText('_json');
      await copyDetail.click();
      const copied = JSON.parse(await h.copied());
      expect(copied.content).toEqual((MAIN[0].reply.json as any).content);
      expect(copied.usage.output_tokens).toBe(340);
      await h.snap(`${locale}-09-response`);
      await h.rows().nth(ROW.mcp).click();
      await expect(code).toContainText('훅은 이렇게 써요');
      await h.rows().nth(ROW.overloaded).click();
      await expect(code).toContainText('overloaded_error');

      // ── Anatomy
      await h.tab('analysis').click();
      await expect(copyDetail).toBeHidden();
      await h.rows().nth(ROW.full).click();
      await expect(h.detail().locator('.analysis-section')).toHaveCount(6);
      await expect(h.detail()).toContainText('Output Style: 짧게 답한다');
      await expect(h.detail()).toContainText('useState 문서');
      await expect(h.detail()).toContainText('스킬 결과');
      await expect(h.detail().locator('.jt-json-block .jt-key').first()).toBeVisible();
      await h.snap(`${locale}-10-anatomy`);
      for (let i = 0; i < 8; i++) {
        await chips.nth(i).click();
        await expect(h.detail().locator('.mech-section-active')).toHaveCount(1);
      }
      await h.snap(`${locale}-11-anatomy-chip`);
      await h.rows().nth(ROW.plain).click();
      await expect(h.detail()).toContainText(t.none);
      await h.snap(`${locale}-12-anatomy-none`);

      // 가격을 모르는 모델은 지어내지 않는다
      await h.tab('request').click();
      await expect(copyDetail).toBeVisible();
      await h.rows().nth(ROW.other).click();
      await expect(pill).toContainText(t.unknownPrice);
      await pill.click();
      await expect(pop.locator('.tp-total .tp-result').first()).toHaveText(t.unknownPrice);
    });

    test('검색', async () => {
      h = await new Harness().start({ locale });
      const { page } = h;
      await h.startProxy();
      await h.sendAll(MAIN);
      await h.rows().first().click();
      const input = page.locator('#proxyDetailSearchInput');
      const marks = h.detail().locator('#proxyDetailCode mark.search-hl, .analysis-view mark.search-hl');
      const currentIndex = () => marks.evaluateAll((els) => els.findIndex((el) => el.classList.contains('current')));
      for (const tab of ['request', 'analysis']) {
        await h.tab(tab).click();
        await page.keyboard.press('Meta+f');
        await expect(input).toBeFocused();
        await page.keyboard.type('commit');
        await expect.poll(() => marks.count()).toBeGreaterThan(1);
        await expect.poll(currentIndex).toBe(0);
        await expect(input).toBeFocused();
        await page.keyboard.press('Enter');
        expect(await currentIndex()).toBe(1);
        await page.keyboard.press('Shift+Enter');
        expect(await currentIndex()).toBe(0);
        await page.keyboard.press('Shift+Enter');
        expect(await currentIndex()).toBe((await marks.count()) - 1);
        await h.snap(`${locale}-13-search-${tab}`);
        await page.keyboard.press('Escape');
        await expect(marks).toHaveCount(0);
      }
      await h.tab('response').click();
      await input.fill('커밋');
      await expect(marks).toHaveCount(1);
      await h.tab('analysis').click();
      await expect(input).toHaveValue('');
      await input.fill('useState');
      await expect(marks).toHaveCount(1);
      await h.detail().locator('.msg-search-clear').click();
      await expect(marks).toHaveCount(0);
      await expect(input).toHaveValue('');
    });

    test('AI 분석, 조언, 대화', async () => {
      h = await new Harness().start({ locale });
      const { page } = h;
      await h.startProxy();
      await h.sendAll([...MAIN, PLAIN]);
      await h.tab('aiflow').click();
      const analyze = page.getByRole('button', { name: t.analyze });
      await expect(analyze).toBeDisabled();
      await expect(h.detail()).toContainText(t.pick);
      const checked = page.locator('.prx-entry.aiflow-checked');
      const all = page.locator('#proxyList > div').first();

      // 고르기: 행, 체크박스, Shift, 전체
      await h.rows().nth(1).click();
      await expect(checked).toHaveCount(1);
      await h.rows().nth(3).click({ modifiers: ['Shift'] });
      await expect(checked).toHaveCount(3);
      await h.rows().nth(2).locator('input').click();
      await expect(checked).toHaveCount(2);
      await expect(all).toContainText(t.selectAll);
      await all.locator('input').click();
      await expect(checked).toHaveCount(4);
      await expect(all).toContainText(t.deselectAll);
      await all.locator('input').click();
      await expect(checked).toHaveCount(0);
      await h.rows().nth(1).click();
      await h.rows().nth(3).click({ modifiers: ['Shift'] });
      await expect(h.detail()).toContainText('3');
      await h.snap(`${locale}-14-ai-ready`);

      await analyze.click();
      await expect(page.locator('#aiflowTip')).not.toBeEmpty();
      await expect(h.detail()).toContainText(t.summary);
      const steps = h.detail().locator('.aiflow-step');
      await expect(steps).toHaveCount(4);
      await expect(steps.nth(0)).toContainText('문서 찾기 <첫 단계>');
      await expect(steps.nth(0)).toContainText('"ToolSearch"로 스키마를');
      await expect(steps.nth(0)).not.toContainText('HIGHLIGHT');
      await expect(steps.nth(1).locator('.aiflow-step-num')).toHaveClass(/sub/);
      await expect(steps.nth(2).locator('svg')).toBeVisible({ timeout: 15_000 });
      await expect(steps.nth(2)).toContainText('ToolSearch: fetch');
      const advice = page.locator('#aiflowOptContent');
      await expect(advice.locator('table td').first()).toHaveText('<b>a.md</b>');
      await expect(advice.locator('strong')).toHaveText('CLAUDE.md');
      await h.snap(`${locale}-15-ai-result`);
      const calls = h.claudeCalls();
      expect(calls.map((c) => c.kind)).toEqual(['analysis', 'optimization']);
      expect(calls[0].prompt).toContain('"request_num": 3');
      expect(calls[0].prompt).toContain('/commit');
      expect(calls[1].prompt).toContain('git 규칙 본문입니다');
      if (process.env.SNAP_DIR) fs.writeFileSync(path.join(process.env.SNAP_DIR, `${locale}-prompts.json`), JSON.stringify(calls.map(({ kind, args, prompt }) => ({ kind, args, prompt })), null, 2));

      // 대화
      const input = page.locator('#aiflowChatInput');
      await input.fill('무슨 도구를 썼어? <i>');
      await input.press('Enter');
      const bubbles = page.locator('.chat-bubble');
      await expect(bubbles).toHaveCount(2);
      await expect(bubbles.nth(0)).toHaveText('무슨 도구를 썼어? <i>');
      await expect(bubbles.nth(1).locator('strong')).toHaveText('MCP');
      await expect(input).toBeEnabled();
      await input.fill('하나 더');
      await page.getByRole('button', { name: t.send, exact: true }).click();
      await expect(bubbles).toHaveCount(4);
      await expect(input).toBeEnabled();
      const chat = h.claudeCalls().filter((c) => c.kind === 'chat');
      expect(chat).toHaveLength(2);
      expect(chat[1].prompt).toContain('하나 더');
      if (process.env.SNAP_DIR) fs.writeFileSync(path.join(process.env.SNAP_DIR, `${locale}-chat.json`), JSON.stringify(chat.map(({ args, prompt }) => ({ args, prompt })), null, 2));
      await input.blur();
      await h.snap(`${locale}-16-chat`);

      // 단계의 요청 번호를 누르면 그 요청의 그 도구로 간다
      await steps.nth(0).locator('.aiflow-ref').nth(1).click();
      await expect(h.tab('request')).toHaveClass(/active/);
      await expect(h.rows().nth(2)).toHaveClass(/selected/);
      await expect(page.locator('.mech-hl-row')).toContainText('toolu_mcp');

      // 돌아오면 결과와 대화가 그대로다
      await h.tab('aiflow').click();
      await expect(bubbles).toHaveCount(4);
      await expect(advice.locator('table')).toBeVisible();

      // 자동 조언 끄기는 저장된다
      const auto = page.getByRole('button', { name: t.autoOn });
      await auto.click();
      await expect(page.getByRole('button', { name: t.autoOff })).toBeVisible();

      // 다시 분석, 조언 다시 받기와 취소
      h.claudeMode('slow', 'optimization');
      await advice.getByRole('button', { name: t.again }).click();
      await expect(advice).toContainText('부분 답');
      await advice.getByRole('button', { name: t.cancel }).click();
      await expect(advice.getByRole('button', { name: t.cancel })).toHaveCount(0);

      // 선택을 바꾸면 처음으로 돌아간다
      await h.rows().nth(0).click();
      await expect(analyze).toBeEnabled();
      await analyze.click();
      await expect(h.detail()).toContainText(t.summary);
      await expect(advice.getByRole('button', { name: `⚡ ${t.advice}` })).toBeVisible();
      await page.getByRole('button', { name: t.autoOff }).click();
      await expect(advice).toContainText('부분 답');
    });

    test('분석 실패, 다시 하기, 취소', async () => {
      h = await new Harness().start({ locale });
      const { page } = h;
      await h.startProxy();
      await h.sendAll(MAIN);
      await h.tab('aiflow').click();
      await h.rows().first().click();
      const analyze = page.getByRole('button', { name: t.analyze });
      h.claudeMode('fail');
      await analyze.click();
      await expect(h.detail().locator('.aiflow-error')).toHaveText(t.fail);
      await h.snap(`${locale}-17-ai-error`);
      await h.detail().getByRole('button', { name: t.again }).click();
      h.claudeMode('slow');
      await analyze.click();
      await expect(h.detail().locator('.aiflow-spinner')).toBeVisible();
      await expect(page.locator('#aiflowElapsed')).toHaveText(/\ds/);
      await h.detail().getByRole('button', { name: t.cancel }).click();
      await expect(analyze).toBeEnabled();
    });

    test('저장과 비우기', async () => {
      h = await new Harness().start({ locale });
      const { page, app } = h;
      const out = path.join(h.dir, 'out');
      fs.mkdirSync(out);
      await app.evaluate(({ dialog }, dir) => {
        dialog.showSaveDialog = (async (...a: any[]) => ({ canceled: false, filePath: `${dir}/${a.at(-1).defaultPath.split('/').pop()}` })) as any;
        dialog.showOpenDialog = (async () => ({ canceled: false, filePaths: [dir] })) as any;
      }, out);
      const save = page.locator('#exportBtn');
      await save.click();
      expect(fs.readdirSync(out)).toEqual([]);

      await h.startProxy();
      await h.sendAll(MAIN);
      await save.click();
      await expect(save).toHaveText('Saved!');
      const [one] = fs.readdirSync(out);
      expect(one).toMatch(/^claude-inspector-.{6}-\d{4}-\d\d-\d\d\.json$/);
      const saved = JSON.parse(fs.readFileSync(path.join(out, one), 'utf8'));
      expect(saved.map((c: any) => c.body)).toEqual([...MAIN].reverse().map((s) => s.body));
      expect(saved[0].response.status).toBe(200);
      await expect(save).toHaveText('Save', { timeout: 3000 });

      fs.rmSync(path.join(out, one));
      await h.sendAll([OTHER_SESSION]);
      await save.click();
      await expect(save).toHaveText('Saved 2!');
      expect(fs.readdirSync(out)).toHaveLength(2);

      await h.rows().first().click();
      await page.locator('.config-footer .btn-copy').click();
      await expect(h.rows()).toHaveCount(0);
      await expect(page.locator('#proxyCount')).toHaveText('0');
      await expect(h.detail()).toContainText(t.select);
      await expect(page.locator('#proxyStatus')).toHaveClass(/running/);
      await h.sendAll([PLAIN]);
      await expect(h.rows()).toHaveCount(1);
    });
  });
}

test.describe('프록시와 업데이트', () => {
  test('헤더는 그대로 넘기고, 키는 화면에 안 보낸다', async () => {
    h = await new Harness().start();
    await h.startProxy();
    await h.send(PLAIN, { headers: { 'x-api-key': 'k-secret-value', 'anthropic-version': '2023-06-01', 'accept-encoding': 'gzip' } });
    const got = h.upstreamHeaders[0];
    expect(got.host).toContain('anthropic.com');
    expect(got.authorization).toBe('Bearer test');
    expect(got['x-api-key']).toBe('k-secret-value');
    expect(got['anthropic-version']).toBe('2023-06-01');
    expect(got['accept-encoding']).toBeUndefined();
    await h.rows().first().click();
    expect(await h.page.content()).not.toContain('k-secret-value');
  });

  test('50개까지만 남긴다', async () => {
    h = await new Harness().start();
    await h.startProxy();
    for (let i = 0; i < 53; i++) await h.send({ body: { model: `m-${i}`, messages: [] }, reply: { json: { ok: i } } });
    await expect(h.rows()).toHaveCount(50);
    await expect(h.rows().first()).toContainText('m-52');
    await expect(h.rows().last()).toContainText('m-3');
  });

  test('새로고침해도 켜진 프록시를 이어받는다', async () => {
    h = await new Harness().start();
    const port = await h.startProxy();
    await h.reload();
    await expect(h.page.locator('#proxyStatus')).toHaveClass(/running/);
    expect(await h.port()).toBe(port);
    await h.sendAll([PLAIN]);
    await expect(h.rows()).toHaveCount(1);
  });

  test('쓰는 중인 포트는 피하고, 잘못된 포트는 알린다', async () => {
    h = await new Harness().start();
    const { page } = h;
    const http = await import('node:http');
    const busy = http.createServer();
    await new Promise<void>((r) => busy.listen(0, '127.0.0.1', r));
    const taken = (busy.address() as any).port;
    await page.locator('#proxyPort').fill(String(taken));
    await page.locator('#proxyStartBtn').click();
    await expect(page.locator('#proxyStatus')).toHaveClass(/running/);
    const used = await h.port();
    expect(used).not.toBe(taken);
    await expect(page.locator('#proxyCmdText')).toContainText(String(used));
    busy.close();
    await page.locator('#proxyStartBtn').click();
    await expect(page.locator('#proxyStatus')).not.toHaveClass(/running/);
    await page.locator('#proxyPort').fill('80');
    await page.locator('#proxyStartBtn').click();
    await expect.poll(() => h.dialogs.length).toBe(1);
    expect(h.dialogs[0]).toContain('1024–65535');
    await expect(page.locator('#proxyStartBtn')).toBeEnabled();
  });

  test('업데이트 배지', async () => {
    h = await new Harness().start();
    const badge = h.page.locator('#updateBadge');
    const emit = (channel: string, data: unknown) => h.app.evaluate(({ BrowserWindow }, [c, d]) => BrowserWindow.getAllWindows()[0].webContents.send(c as string, d), [channel, data]);
    await emit('update-available', { version: '9.9.9' });
    await expect(badge).toBeVisible();
    await expect(badge).toContainText('v9.9.9');
    await emit('update-progress', { percent: 42 });
    await expect(badge).toContainText('42%');
    await emit('update-downloaded', { version: '9.9.9' });
    await expect(badge).toContainText('v9.9.9');
  });
});
