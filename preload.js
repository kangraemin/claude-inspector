const { contextBridge, ipcRenderer } = require('electron');

const invoke = (channel) => (data) => ipcRenderer.invoke(channel, data);

/** 듣기 시작하고, 그만 듣는 함수를 돌려준다. */
const listen = (channel) => (callback) => {
  const handler = (_event, data) => callback(data);
  ipcRenderer.on(channel, handler);
  return () => ipcRenderer.removeListener(channel, handler);
};

contextBridge.exposeInMainWorld('electronAPI', {
  platform: process.platform,

  proxyStart: invoke('proxy-start'),
  proxyStop: invoke('proxy-stop'),
  proxyStatus: invoke('proxy-status'),
  onProxyRequest: listen('proxy-request'),
  onProxyResponse: listen('proxy-response'),

  analyze: invoke('aiflow-analyze'),
  cancelAnalyze: invoke('aiflow-analyze-cancel'),
  onAnalyzeProgress: listen('aiflow-progress'),
  chat: invoke('aiflow-chat'),
  cancelChat: invoke('aiflow-chat-cancel'),
  onChatChunk: listen('aiflow-chat-chunk'),

  exportOne: invoke('capture-export'),
  exportSessions: invoke('capture-export-sessions'),
  importCaptures: invoke('capture-import'),

  onUpdateAvailable: listen('update-available'),
  onUpdateProgress: listen('update-progress'),
  onUpdateDownloaded: listen('update-downloaded'),
  installUpdate: invoke('update-install'),

  trackEvent: (name, params) => ipcRenderer.send('analytics-track', name, params),
});
