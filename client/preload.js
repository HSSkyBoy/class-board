const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('boardHost', {
  setShoutVisible: (visible) => ipcRenderer.send('shout-visible', !!visible),
  getCollapsed: () => ipcRenderer.invoke('board-collapsed-get'),
  setCollapsed: (collapsed) => ipcRenderer.send('board-collapsed-set', !!collapsed),
});
