// AI Analysis 탭의 상태와, 사용자의 claude를 부르는 두 통로(분석·조언 / 대화).
import { t } from './i18n.js';
import { state } from './state.js';

const api = window.electronAPI;
const freshAdvice = () => ({ status: 'idle', text: '', partial: '' });
const freshChat = () => ({ messages: [], busy: false });

export const ai = {
  status: 'ready', // ready | analyzing | done | error
  error: '',
  result: null,
  captures: [], // 분석에 쓴 요청들. 오래된 것부터라서 Request #1이 맨 앞이다
  advice: freshAdvice(),
  chat: freshChat(),
};

/** 멈추거나 새로 부른 뒤에 늦게 온 답은 버린다. 그때는 null을 돌려준다. */
function channel(call, cancel, onText) {
  let latest = 0;
  return {
    async ask(data, listener) {
      const mine = ++latest;
      const stopListening = onText((text) => { if (mine === latest) listener?.(text); });
      try {
        const result = await call(data);
        return mine === latest ? result : null;
      } finally {
        stopListening();
      }
    },
    stop() {
      latest += 1;
      cancel();
    },
  };
}

const analysisChannel = channel(api.analyze, api.cancelAnalyze, api.onAnalyzeProgress);
const chatChannel = channel(api.chat, api.cancelChat, api.onChatChunk);

export const askAnalysis = (prompt, onProgress) => analysisChannel.ask({ prompt }, onProgress);
export const stopAnalysis = () => analysisChannel.stop();
export const askChat = (data, onChunk) => chatChannel.ask(data, onChunk);

export function failureText({ code, error }) {
  const known = t('aiflow.errors')[code];
  return known ? known.replace('{error}', error) : error || 'unknown';
}

/** 돌던 것을 모두 멈추고 처음 화면으로 돌린다. */
export function resetAi() {
  stopAnalysis();
  chatChannel.stop();
  Object.assign(ai, { status: 'ready', error: '', result: null, captures: [], advice: freshAdvice(), chat: freshChat() });
}

/** 고른 요청을 오래된 것부터 돌려준다. */
export const pickedCaptures = () => state.captures.filter((entry) => state.picked.has(entry.id)).reverse();
