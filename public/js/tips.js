// 분석을 기다리는 동안 보여 주는 팁. 저장소의 tips.json을 쓰고, 못 받으면 내장 팁을 쓴다.
import { currentLocale, t } from './i18n.js';

const TIPS_URL = 'https://raw.githubusercontent.com/kangraemin/claude-inspector/main/public/tips.json';
const EVERY_MS = 10_000;
const FADE_MS = 400;
let remote = null;
let timer = null;

export async function fetchTips() {
  try {
    const res = await fetch(TIPS_URL, { signal: AbortSignal.timeout(5000) });
    if (res.ok) remote = await res.json();
  } catch { /* 내장 팁을 쓴다 */ }
}

function shuffled(list) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function startTips(el) {
  const all = remote?.[currentLocale()] || t('aiflow.tips');
  let queue = shuffled(all);
  const show = () => {
    if (!queue.length) queue = shuffled(all);
    el.textContent = queue.pop();
  };
  show();
  clearInterval(timer);
  timer = setInterval(() => {
    if (!el.isConnected) { clearInterval(timer); return; }
    el.classList.add('fading');
    setTimeout(() => { show(); el.classList.remove('fading'); }, FADE_MS);
  }, EVERY_MS);
}
