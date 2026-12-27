// 새 버전은 뒤에서 받고, 설치는 사용자가 배지를 눌렀을 때만 한다.
const { app } = require('electron');
const { autoUpdater } = require('electron-updater');
const { send } = require('./window');

function register(ipcMain) {
  ipcMain.handle('update-install', () => autoUpdater.quitAndInstall());
}

function start() {
  if (!app.isPackaged) return;
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = false;
  autoUpdater.on('update-available', ({ version }) => send('update-available', { version }));
  autoUpdater.on('download-progress', ({ percent }) => send('update-progress', { percent: Math.round(percent) }));
  autoUpdater.on('update-downloaded', ({ version }) => send('update-downloaded', { version }));
  autoUpdater.checkForUpdates().catch(() => {});
}

module.exports = { register, start };
