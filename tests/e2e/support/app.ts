// 앱을 새 사용자 폴더·가짜 API 서버·가짜 claude와 함께 켠다.
// APP_ROOT를 주면 다른 폴더의 앱을 켠다. 리팩터링 전후를 같은 테스트로 비교할 때 쓴다.
import { _electron as electron, expect } from '@playwright/test';
import type { ElectronApplication, Page } from '@playwright/test';
import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import type { Scenario } from './captures';

export const ROOT = process.env.APP_ROOT || path.resolve(__dirname, '../../..');
const SNAP_DIR = process.env.SNAP_DIR;

function toSse(message: any): string[] {
  const { content, usage, ...rest } = message;
  const events: any[] = [{ type: 'message_start', message: { ...rest, content: [], usage: { ...usage, output_tokens: 1 } } }];
  content.forEach((block: any, index: number) => {
    if (block.type === 'text') {
      events.push({ type: 'content_block_start', index, content_block: { type: 'text', text: '' } });
      for (const ch of block.text.match(/.{1,3}/gu)) events.push({ type: 'content_block_delta', index, delta: { type: 'text_delta', text: ch } });
    } else {
      events.push({ type: 'content_block_start', index, content_block: { ...block, input: {} } });
      for (const part of JSON.stringify(block.input).match(/.{1,4}/g)!) events.push({ type: 'content_block_delta', index, delta: { type: 'input_json_delta', partial_json: part } });
    }
    events.push({ type: 'content_block_stop', index });
  });
  events.push({ type: 'message_delta', delta: { stop_reason: rest.stop_reason }, usage: { output_tokens: usage.output_tokens } }, { type: 'message_stop' });
  return events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`);
}

export class Harness {
  app!: ElectronApplication;
  page!: Page;
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ci-e2e-'));
  pageErrors: string[] = [];
  dialogs: string[] = [];
  held: http.ServerResponse[] = [];
  private receiving: Response[] = []; // 놓으면 메모리를 정리할 때 연결이 끊긴다
  upstreamAborted = 0;
  upstreamHeaders: http.IncomingHttpHeaders[] = [];
  private replies = new Map<string, Scenario['reply']>();
  private api = http.createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      this.upstreamHeaders.push(req.headers);
      const reply = this.replies.get(Buffer.concat(chunks).toString()) || { json: { ok: true } };
      if (reply.reset) { req.socket.destroy(); return; }
      if (reply.hold) {
        res.writeHead(200, { 'content-type': 'text/event-stream' });
        res.write('event: message_start\ndata: {"type":"message_start","message":{"model":"m","content":[]}}\n\n');
        res.on('close', () => { if (!res.writableEnded) this.upstreamAborted += 1; });
        this.held.push(res);
        return;
      }
      if (reply.sse) {
        res.writeHead(200, { 'content-type': 'text/event-stream' });
        for (const part of toSse(reply.json)) res.write(part);
        res.end();
        return;
      }
      res.writeHead(reply.status || 200, { 'content-type': 'application/json' });
      res.end(reply.text ?? JSON.stringify(reply.json));
    });
  });

  async start({ onboarded = true, locale = 'ko' } = {}) {
    await new Promise<void>((r) => this.api.listen(0, '127.0.0.1', r));
    this.app = await electron.launch({
      args: ['-r', path.join(__dirname, 'main-hook.cjs'), ROOT, `--user-data-dir=${path.join(this.dir, 'profile')}`],
      env: {
        ...process.env as Record<string, string>,
        NODE_ENV: 'test',
        SENTRY_DSN: '', SENTRY_CLIENT_KEY: '',
        FAKE_API_PORT: String((this.api.address() as AddressInfo).port),
        FAKE_CLAUDE_DIR: this.dir,
        PATH: `${path.join(__dirname, 'bin')}:${process.env.PATH}`,
      },
    });
    this.page = await this.app.firstWindow();
    this.page.on('pageerror', (e) => this.pageErrors.push(e.message));
    this.page.on('dialog', (d) => { this.dialogs.push(d.message()); d.accept(); });
    await this.page.waitForLoadState('domcontentloaded');
    await this.page.evaluate(({ onboarded, locale }) => {
      localStorage.setItem('ci-lang', locale);
      if (onboarded) localStorage.setItem('ci-onboarded', '1');
    }, { onboarded, locale });
    await this.reload();
    return this;
  }

  async reload() {
    await this.page.reload();
    await this.page.waitForLoadState('load');
    // 사용자의 진짜 클립보드를 덮어쓰지 않는다
    await this.page.evaluate(() => {
      (window as any).__copied = null;
      navigator.clipboard.writeText = (t: string) => { (window as any).__copied = t; return Promise.resolve(); };
    });
  }

  async stop() {
    this.held.forEach((r) => r.destroy());
    await this.app.close();
    this.api.closeAllConnections();
    this.api.close();
    fs.rmSync(this.dir, { recursive: true, force: true });
  }

  copied() { return this.page.evaluate(() => (window as any).__copied as string); }
  tab(name: string) { return this.page.locator(`.dtab[data-dtab="${name}"]`); }
  rows() { return this.page.locator('.prx-entry'); }
  detail() { return this.page.locator('#proxyDetailView'); }
  claudeMode(mode: string, kind?: string) { fs.writeFileSync(path.join(this.dir, kind ? `mode-${kind}` : 'mode'), mode); }
  claudeCalls(): { kind: string; pid: number; args: string[]; prompt: string }[] {
    try { return fs.readFileSync(path.join(this.dir, 'calls.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l)); } catch { return []; }
  }

  async startProxy() {
    const free = http.createServer();
    await new Promise<void>((r) => free.listen(0, '127.0.0.1', r));
    const port = (free.address() as AddressInfo).port;
    await new Promise((r) => free.close(r));
    await this.page.locator('#proxyPort').fill(String(port));
    await this.page.locator('#proxyStartBtn').click();
    await expect(this.page.locator('#proxyStatus')).toHaveClass(/running/);
    return port;
  }

  port() { return this.page.locator('#proxyPort').inputValue().then(Number); }

  /** Claude Code인 척 프록시로 요청을 보낸다. hold가 아니면 끝까지 받은 글을 돌려준다. */
  async send(s: Scenario, { signal, headers = {} }: { signal?: AbortSignal; headers?: Record<string, string> } = {}) {
    const body = JSON.stringify(s.body);
    this.replies.set(body, s.reply);
    const res = await fetch(`http://127.0.0.1:${await this.port()}/v1/messages?beta=true`, {
      method: 'POST', body, signal, headers: { 'content-type': 'application/json', authorization: 'Bearer test', ...headers },
    });
    if (!s.reply.hold) return res.text();
    this.receiving.push(res);
    return '';
  }

  async sendAll(list: Scenario[]) {
    for (const s of list) { await this.send(s); await new Promise((r) => setTimeout(r, 30)); }
    await expect(this.rows().locator('text=…')).toHaveCount(0);
  }

  /** SNAP_DIR가 있을 때만 화면과 글자를 남긴다(전후 비교용). */
  async snap(name: string) {
    if (!SNAP_DIR) return;
    fs.mkdirSync(SNAP_DIR, { recursive: true });
    await this.page.mouse.move(5, 5);
    await this.page.waitForTimeout(700);
    await this.page.addStyleTag({ content: '.prx-ts,#buildVer{visibility:hidden!important} *{caret-color:transparent!important;animation:none!important;transition:none!important}' });
    await this.page.screenshot({ path: path.join(SNAP_DIR, `${name}.png`) });
    const text = await this.page.evaluate(() => document.body.innerText);
    fs.writeFileSync(path.join(SNAP_DIR, `${name}.txt`), text.replace(/(오전|오후) \d+:\d+:\d+/g, 'TIME').replace(/localhost:\d+|포트 \d+|port \d+/g, 'PORT'));
  }
}
