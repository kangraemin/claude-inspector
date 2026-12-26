// 캡처를 파일로 저장하고 다시 연다. 저장은 세션마다 JSON 파일 하나다.
import { requestArrived } from './ai-flow.js';
import { parseCaptureFile } from './capture-file.js';
import { flash } from './clipboard.js';
import { showOpened } from './detail.js';
import { onAction } from './dom.js';
import { t } from './i18n.js';
import { redact } from './redact.js';
import { state } from './state.js';

let lastOpenedId = 0; // 실시간 캡처의 번호와 겹치지 않게 아래로 센다

function exportFiles(shared) {
  const plain = state.captures.map(({ imported: _name, ...entry }) => entry);
  const sessions = Map.groupBy(shared ? redact(plain) : plain, (entry) => entry.sessionId.replace('session-', ''));
  const date = new Date().toISOString().slice(0, 10);
  return [...sessions].map(([id, entries], i) => ({
    filename: `claude-inspector-${sessions.size > 1 ? `session${i + 1}-` : ''}${id.slice(-6)}-${date}${shared ? '-shared' : ''}.json`,
    data: JSON.stringify(entries, null, 2),
  }));
}

async function save(button, shared) {
  const files = exportFiles(shared);
  if (!files.length) return;
  try {
    const [first] = files;
    const result = files.length === 1
      ? await window.electronAPI.exportOne({ data: first.data, defaultName: first.filename })
      : await window.electronAPI.exportSessions({ title: t('exporting.pickFolder'), files });
    if (!result.canceled) flash(button, files.length > 1 ? `Saved ${files.length}!` : 'Saved!', () => (shared ? 'Share' : 'Save'), 1200);
  } catch (err) {
    alert(err.message);
  }
}

async function open() {
  let files;
  try {
    files = await window.electronAPI.importCaptures({ title: t('exporting.open') });
  } catch (err) {
    alert(err.message);
    return;
  }
  const opened = [];
  const bad = [];
  for (const { name, text } of files) {
    try {
      for (const entry of parseCaptureFile(text)) {
        const id = --lastOpenedId;
        opened.push({ ...entry, id, sessionId: entry.sessionId || `session-file${-id}`, imported: name });
      }
    } catch {
      bad.push(name);
    }
  }
  if (opened.length) {
    showOpened(opened);
    requestArrived();
  }
  if (bad.length) alert(t('exporting.badFile', { name: bad.join(', ') }));
}

onAction({
  saveCaptures: (button) => save(button, false),
  shareCaptures: (button) => save(button, true),
  openCaptures: open,
});
