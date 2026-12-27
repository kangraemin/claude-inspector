// Claude Code와 API 사이에 서서 요청과 응답을 그대로 넘기고, 사본을 화면에 보낸다.
const http = require('node:http');
const https = require('node:https');
const analytics = require('./analytics');
const { sessionIdOf } = require('./session');
const { parseSseStream } = require('./sse');
const { send } = require('./window');

const API_HOST = 'api.anthropic.com';
const MAX_RAW_TEXT = 4000;

let server = null;
let lastId = 0;

function parseJson(text) {
  try { return JSON.parse(text); } catch { return null; }
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function describeRequest(req, bodyText) {
  // 같은 순간에 여러 요청이 와도 번호가 겹치지 않아야 한다
  lastId = Math.max(lastId + 1, Date.now());
  const now = new Date();
  const body = parseJson(bodyText);
  return {
    id: lastId,
    at: now.toISOString(),
    ts: now.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
    method: req.method,
    path: req.url,
    body,
    isApiKey: Boolean(req.headers['x-api-key']), // 키 값은 화면에 보내지 않는다
    sessionId: sessionIdOf(body, lastId),
  };
}

function responseBody(chunks) {
  const text = Buffer.concat(chunks).toString('utf8');
  return parseJson(text) || parseSseStream(text) || text.slice(0, MAX_RAW_TEXT);
}

async function handle(req, res) {
  let bodyBuf;
  try { bodyBuf = await readBody(req); } catch { res.destroy(); return; }

  const captured = describeRequest(req, bodyBuf.toString());
  analytics.trackEvent('proxy_request_captured', { model: captured.body?.model || 'unknown', stream: Boolean(captured.body?.stream) });
  send('proxy-request', captured);

  // 결과는 요청마다 한 번만 알린다
  let reported = false;
  const report = (result) => {
    if (reported) return;
    reported = true;
    send('proxy-response', { id: captured.id, ...result });
  };

  const headers = { ...req.headers, host: API_HOST };
  delete headers['accept-encoding']; // 압축되지 않은 응답을 받아야 읽을 수 있다

  const chunks = [];
  let upstreamStatus;
  // 중간에 끊기면 그때까지 온 만큼 보여 준다
  const fail = (err) => {
    if (res.headersSent) res.destroy();
    else {
      res.writeHead(502, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: err.message }));
    }
    report({ status: upstreamStatus, body: chunks.length ? responseBody(chunks) : null, error: err.message });
  };

  const upstream = https.request({ hostname: API_HOST, port: 443, path: req.url, method: req.method, headers }, (upRes) => {
    upstreamStatus = upRes.statusCode;
    res.writeHead(upRes.statusCode, upRes.headers);
    upRes.on('data', (chunk) => { chunks.push(chunk); res.write(chunk); });
    upRes.on('end', () => {
      res.end();
      setImmediate(() => report({ status: upstreamStatus, body: responseBody(chunks) }));
    });
    upRes.on('error', fail);
  });
  upstream.on('error', fail);

  // 끈 뒤에는 오던 답만 마저 넘기고 연결을 닫는다
  res.on('finish', () => { if (!server) req.socket.end(); });
  // Claude Code가 먼저 끊으면(Esc) API 쪽도 끊는다
  res.on('close', () => { if (!res.writableEnded) upstream.destroy(new Error('client disconnected')); });

  upstream.end(bodyBuf);
}

function start(port) {
  if (!Number.isInteger(port) || port < 1024 || port > 65535) return { code: 'port', error: 'Invalid port: must be 1024–65535' };
  if (server) return status();
  return new Promise((resolve) => {
    const next = http.createServer(handle);
    let retried = false;
    next.on('listening', () => {
      server = next;
      analytics.trackEvent('proxy_started');
      resolve(status());
    });
    next.on('error', (err) => {
      if (err.code === 'EADDRINUSE' && !retried) {
        retried = true;
        next.listen(0, '127.0.0.1'); // 쓰는 중이면 빈 포트를 고른다
      } else {
        resolve({ error: err.message });
      }
    });
    next.listen(port, '127.0.0.1');
  });
}

function status() {
  return server ? { running: true, port: server.address().port } : { running: false };
}

/** 새 요청은 바로 막는다. 오던 답은 끝까지 넘기되 기다리지는 않는다. */
function stop() {
  if (server) {
    server.close();
    server = null;
    analytics.trackEvent('proxy_stopped');
  }
  return { stopped: true };
}

function register(ipcMain) {
  ipcMain.handle('proxy-start', (_event, port = 9090) => start(port));
  ipcMain.handle('proxy-status', status);
  ipcMain.handle('proxy-stop', stop);
}

module.exports = { register, stop };
