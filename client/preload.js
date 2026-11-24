const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('boardHost', {
  setShoutVisible: (visible) => ipcRenderer.send('shout-visible', !!visible),
});
