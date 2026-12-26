// 왼쪽 줄: 프록시 켜고 끄기, 실행 명령.
import { requestArrived } from './ai-flow.js';
import { addRequest, addResponse } from './capture-list.js';
import { copyFrom } from './clipboard.js';
import { refreshBaseOptions } from './compare-view.js';
import { responseArrived } from './detail.js';
import { $, onAction } from './dom.js';
import { t } from './i18n.js';

const api = window.electronAPI;
const DEFAULT_PORT = 9090;
let port = null; // 켜져 있을 때만 값이 있다
let busy = false;

const command = () => `ANTHROPIC_BASE_URL=http://localhost:${port} claude`;

export function renderProxy() {
  const running = port !== null;
  const button = $('proxyStartBtn');
  $('proxyStatus').classList.toggle('running', running);
  $('proxyStatusText').textContent = running ? t('proxy.running', { port }) : t('proxy.stopped');
  $('proxyCmdText').classList.toggle('ready', running);
  $('proxyCmdText').textContent = running ? command() : t('proxy.startFirst');
  $('proxyPort').disabled = running;
  button.classList.toggle('stop', running);
  button.disabled = busy;
  if (busy) button.innerHTML = '<span class="spin"></span>';
  else button.textContent = t(running ? 'proxy.stopProxy' : 'proxy.startProxy');
}

function started(actualPort) {
  port = actualPort;
  $('proxyPort').value = port;
}

async function start() {
  const result = await api.proxyStart(Number($('proxyPort').value) || DEFAULT_PORT);
  if (result.error) throw new Error(result.code === 'port' ? t('proxy.badPort') : result.error);
  started(result.port);
}

async function toggle() {
  let failure = null;
  busy = true;
  renderProxy();
  try {
    if (port === null) await start();
    else {
      await api.proxyStop();
      port = null;
    }
  } catch (err) {
    failure = err;
  }
  busy = false;
  renderProxy();
  if (failure) alert(t('proxy.startFail') + failure.message);
}

/** 화면을 새로고침해도 켜진 프록시를 이어받는다. */
export async function initProxy() {
  api.onProxyRequest((entry) => {
    addRequest(entry);
    requestArrived();
    refreshBaseOptions();
  });
  api.onProxyResponse((response) => {
    const entry = addResponse(response);
    if (entry) responseArrived(entry);
  });
  const status = await api.proxyStatus();
  if (status.running) started(status.port);
  renderProxy();
}

onAction({
  toggleProxy: toggle,
  copyCommand: (button) => { if (port !== null) copyFrom(button, command(), '✓', () => t('copy.copy')); },
});
