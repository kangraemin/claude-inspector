// 흐름도 그리기. mermaid는 커서(3.5MB) 처음 필요할 때만 받는다.
import { esc } from './dom.js';

const MERMAID = {
  src: 'https://cdn.jsdelivr.net/npm/mermaid@11.17.2/dist/mermaid.min.js',
  integrity: 'sha384-EOXBFmc3gx5mb+vn0vPvvGqACToJD24hhacX5Yx+8NUUQrHIle/Qi5Bg9o3zKwW2',
};
let loading = null;

function load() {
  loading ??= new Promise((resolve, reject) => {
    const script = Object.assign(document.createElement('script'), { ...MERMAID, crossOrigin: 'anonymous' });
    script.onload = () => {
      window.mermaid.initialize({ startOnLoad: false, theme: 'dark', suppressErrorRendering: true });
      resolve(window.mermaid);
    };
    script.onerror = () => {
      loading = null; // 인터넷이 돌아오면 다시 받는다
      script.remove();
      reject(new Error('mermaid load failed'));
    };
    document.head.append(script);
  });
  return loading;
}

/** Claude가 쓴 코드에서 mermaid가 못 읽는 라벨만 고친다. */
export const cleanChart = (code) => code.replace(/\["([^\n]+?)"\]/g, (_, label) => `["${label.replace(/"/g, "'").replace(/__/g, '_').slice(0, 50)}"]`);

/** 그릴 수 없으면 코드를 글자로 보여 준다. */
export async function drawChart(box, code) {
  const chart = cleanChart(code);
  try {
    const mermaid = await load();
    if (!box.isConnected) return;
    const { svg } = await mermaid.render(`chart${Date.now()}`, chart);
    box.innerHTML = `<div class="mermaid">${svg}</div>`;
  } catch {
    box.innerHTML = `<pre class="chart-code">${esc(chart)}</pre>`;
  }
}
