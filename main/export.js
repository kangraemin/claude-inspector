// 캡처를 JSON 파일로 저장한다.
const fs = require('node:fs/promises');
const path = require('node:path');
const { dialog } = require('electron');
const analytics = require('./analytics');

async function saveOne(_event, { data, defaultName }) {
  const { filePath, canceled } = await dialog.showSaveDialog({
    defaultPath: defaultName,
    filters: [{ name: 'JSON', extensions: ['json'] }],
  });
  if (canceled || !filePath) return { canceled: true };
  await fs.writeFile(filePath, data, 'utf8');
  analytics.trackEvent('capture_exported', { type: 'single' });
  return { saved: true, filePath };
}

async function saveSessions(_event, { title, files }) {
  const { filePaths, canceled } = await dialog.showOpenDialog({ title, properties: ['openDirectory', 'createDirectory'] });
  if (canceled || !filePaths.length) return { canceled: true };
  const [dir] = filePaths;
  await Promise.all(files.map(({ filename, data }) => fs.writeFile(path.join(dir, path.basename(filename)), data, 'utf8')));
  analytics.trackEvent('capture_exported', { type: 'bulk', count: files.length });
  return { saved: true, dir, count: files.length };
}

function register(ipcMain) {
  ipcMain.handle('capture-export', saveOne);
  ipcMain.handle('capture-export-sessions', saveSessions);
}

module.exports = { register };
