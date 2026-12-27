// 앱의 시작점. 기능은 main/ 폴더에 나눠 두고 여기서는 켜고 끄는 순서만 정한다.
require('dotenv').config({ quiet: true });
require('./main/crash-report').init();

const path = require('node:path');
const { app, BrowserWindow, ipcMain } = require('electron');
const analytics = require('./main/analytics');
const claude = require('./main/claude');
const captureExport = require('./main/export');
const proxy = require('./main/proxy');
const updater = require('./main/updater');
const { openWindow } = require('./main/window');

proxy.register(ipcMain);
claude.register(ipcMain);
captureExport.register(ipcMain);
updater.register(ipcMain);
ipcMain.on('analytics-track', (_event, name, params = {}) => analytics.trackEvent(name, params));

let openedAt = null;

app.whenReady().then(() => {
  analytics.init();
  openedAt = Date.now();
  analytics.trackEvent('app_open');
  if (process.platform === 'darwin') app.dock.setIcon(path.join(__dirname, 'assets/icon.png'));
  openWindow();
  updater.start();
  app.on('activate', () => {
    const [win] = BrowserWindow.getAllWindows();
    if (win) win.show();
    else openWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('before-quit', () => {
  proxy.stop();
  claude.cancelAll();
  if (openedAt) analytics.trackEvent('session_ended', { duration_sec: Math.round((Date.now() - openedAt) / 1000) });
});
