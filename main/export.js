// 캡처를 JSON 파일로 저장하고, 저장한 파일을 다시 읽는다.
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

/** 내용이 맞는지는 화면이 확인한다. */
async function readFiles(_event, { title }) {
  const { filePaths, canceled } = await dialog.showOpenDialog({ title, properties: ['openFile', 'multiSelections'], filters: [{ name: 'JSON', extensions: ['json'] }] });
  if (canceled || !filePaths.length) return [];
  const files = await Promise.all(filePaths.map(async (file) => ({ name: path.basename(file), text: await fs.readFile(file, 'utf8') })));
  analytics.trackEvent('capture_imported', { count: files.length });
  return files;
}

function register(ipcMain) {
  ipcMain.handle('capture-export', saveOne);
  ipcMain.handle('capture-export-sessions', saveSessions);
  ipcMain.handle('capture-import', readFiles);
}

module.exports = { register };
