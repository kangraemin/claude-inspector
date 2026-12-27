// 분석·조언·대화는 사용자의 claude를 불러서 한다.
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const analytics = require('./analytics');
const { send } = require('./window');

// CLAUDE_P_MAX=100: 앱을 한 번 켠 동안 사용자의 claude를 부르는 총 횟수. 넘으면 부르지 않고 알린다.
const CLAUDE_P_MAX = 100;
const TIMEOUT_MS = 5 * 60_000;
// 훅 없이, 로그인은 그대로 쓰게 하는 설정 파일
const NO_HOOKS = path.join(os.tmpdir(), 'claude-inspector-nohooks.json');
// Finder에서 켠 앱은 터미널의 PATH를 못 받아서 자주 쓰는 설치 위치를 더한다
const EXTRA_PATHS = ['.local/bin', '.claude/local', '.npm-global/bin', '.bun/bin'].map((p) => path.join(os.homedir(), p))
  .concat('/opt/homebrew/bin', '/usr/local/bin');

let calls = 0;
const running = { analyze: null, chat: null };

/**
 * claude를 한 번 부른다. 같은 종류가 이미 돌고 있으면 그건 멈춘다.
 * 실패는 { success: false, code, error }로 돌려주고, 문장은 화면이 사용자의 언어로 만든다.
 */
function run(kind, prompt, onText) {
  cancel(kind);
  if (calls >= CLAUDE_P_MAX) return Promise.resolve({ success: false, code: 'limit', error: String(CLAUDE_P_MAX) });
  calls += 1;
  fs.writeFileSync(NO_HOOKS, JSON.stringify({ hooks: {} }));

  return new Promise((resolve) => {
    const child = spawn('claude', ['-p', '--model', 'sonnet', '--settings', NO_HOOKS], {
      cwd: os.tmpdir(),
      env: { ...process.env, PATH: [process.env.PATH, ...EXTRA_PATHS].filter(Boolean).join(path.delimiter) },
    });
    let stdout = '';
    let timer = null;
    const job = {
      finish(result) {
        if (running[kind] === job) running[kind] = null;
        clearTimeout(timer);
        resolve(result);
      },
      stop(result) {
        job.finish(result);
        child.kill();
      },
    };
    running[kind] = job;
    timer = setTimeout(() => job.stop({ success: false, code: 'timeout', error: 'timeout' }), TIMEOUT_MS);

    child.stdin.on('error', () => {}); // claude가 없거나 먼저 끝나면 close/error가 결과를 알린다
    child.stdin.end(prompt); // 인자로 넘기면 길이 제한(약 256KB)에 걸린다
    child.stderr.resume();
    child.stdout.setEncoding('utf8'); // 조각 사이에서 한글이 잘리지 않게 한다
    child.stdout.on('data', (text) => {
      stdout += text;
      if (running[kind] === job) onText(text, stdout);
    });
    child.on('error', (err) => job.finish({ success: false, code: err.code === 'ENOENT' ? 'not-found' : 'spawn', error: err.message }));
    child.on('close', (code) => {
      if (code !== 0 && !stdout) job.finish({ success: false, code: 'exit', error: `Exit code ${code}` });
      else job.finish({ success: true, response: stdout });
    });
  });
}

function cancel(kind) {
  running[kind]?.stop({ success: false, code: 'cancelled', error: 'cancelled' });
}

function cancelAll() {
  Object.keys(running).forEach(cancel);
}

async function analyze(_event, { prompt }) {
  analytics.trackEvent('aiflow_analyze_started');
  const startedAt = Date.now();
  const result = await run('analyze', prompt, (_text, all) => send('aiflow-progress', all));
  analytics.trackEvent('aiflow_analyze_done', {
    success: result.success ? 1 : 0,
    duration_sec: Math.round((Date.now() - startedAt) / 1000),
  });
  return result;
}

/** messages의 마지막이 이번 질문이다. */
function chatPrompt(context, messages) {
  const history = messages.slice(0, -1).map((m) => `${m.role === 'user' ? 'Human' : 'Assistant'}: ${m.content}`).join('\n\n');
  const question = messages.at(-1).content;
  return `${context}\n\n---\n\n${history ? `${history}\n\nHuman: ${question}` : question}`;
}

function chat(_event, { systemContext, messages }) {
  analytics.trackEvent('aiflow_chat_sent', { turn: messages.length });
  return run('chat', chatPrompt(systemContext, messages), (text) => send('aiflow-chat-chunk', text));
}

function register(ipcMain) {
  ipcMain.handle('aiflow-analyze', analyze);
  ipcMain.handle('aiflow-analyze-cancel', () => cancel('analyze'));
  ipcMain.handle('aiflow-chat', chat);
  ipcMain.handle('aiflow-chat-cancel', () => cancel('chat'));
}

module.exports = { register, cancelAll, chatPrompt };
