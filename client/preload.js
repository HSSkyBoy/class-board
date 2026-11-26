const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('boardHost', {
  setShoutVisible: (visible) => ipcRenderer.send('shout-visible', !!visible),
  getCollapsed: () => ipcRenderer.invoke('board-collapsed-get'),
  setCollapsed: (collapsed) => ipcRenderer.send('board-collapsed-set', !!collapsed),
  // The tray can collapse/expand the card too; the page follows.
  onCollapsed: (cb) => ipcRenderer.on('board-collapsed', (_e, v) => cb(!!v)),
  log: (msg) => ipcRenderer.send('log', msg),
});
