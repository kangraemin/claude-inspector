const path = require('node:path');
const { BrowserWindow, shell } = require('electron');

const PAGE = path.join(__dirname, '../public/index.html');
const isMac = process.platform === 'darwin';

let current = null;

function openWindow() {
  const win = new BrowserWindow({
    width: 1320,
    height: 860,
    minWidth: 980,
    minHeight: 620,
    icon: path.join(__dirname, '../assets/icon.png'),
    webPreferences: {
      preload: path.join(__dirname, '../preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
    titleBarStyle: isMac ? 'hiddenInset' : 'default',
    ...(isMac ? { trafficLightPosition: { x: 12, y: 19 } } : {}),
    title: 'Claude Inspector',
    backgroundColor: '#1e1e1e',
    show: false,
  });
  current = win;
  win.loadFile(PAGE);

  // 처음 켤 때 맥의 격리 검사가 파일을 잠깐 잠글 수 있어 다시 읽는다
  win.webContents.on('did-fail-load', () => {
    setTimeout(() => { if (!win.isDestroyed()) win.loadFile(PAGE); }, 1500);
  });
  win.once('ready-to-show', () => win.show());
  // ready-to-show가 안 와도 창은 보이게 한다
  setTimeout(() => { if (!win.isDestroyed() && !win.isVisible()) win.show(); }, 3000);

  // 바깥 링크는 앱이 아니라 브라우저에서 연다
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
}

/** 화면으로 메시지를 보낸다. 창이 닫혀 있으면 조용히 버린다. */
function send(channel, data) {
  if (current && !current.isDestroyed()) current.webContents.send(channel, data);
}

module.exports = { openWindow, send };
