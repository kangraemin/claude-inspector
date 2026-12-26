// 캡처를 세션마다 JSON 파일로 저장한다.
import { flash } from './clipboard.js';
import { onAction } from './dom.js';
import { t } from './i18n.js';
import { state } from './state.js';

function exportFiles() {
  const sessions = Map.groupBy(state.captures, (entry) => entry.sessionId.replace('session-', ''));
  const date = new Date().toISOString().slice(0, 10);
  return [...sessions].map(([id, entries], i) => ({
    filename: `claude-inspector-${sessions.size > 1 ? `session${i + 1}-` : ''}${id.slice(-6)}-${date}.json`,
    data: JSON.stringify(entries, null, 2),
  }));
}

async function save(button) {
  const files = exportFiles();
  if (!files.length) return;
  try {
    const [first] = files;
    const result = files.length === 1
      ? await window.electronAPI.exportOne({ data: first.data, defaultName: first.filename })
      : await window.electronAPI.exportSessions({ title: t('exporting.pickFolder'), files });
    if (!result.canceled) flash(button, files.length > 1 ? `Saved ${files.length}!` : 'Saved!', () => 'Save', 1200);
  } catch (err) {
    alert(err.message);
  }
}

onAction({ saveCaptures: save });
