const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('RackMachines', {
  missing: () => ipcRenderer.invoke('missing'),
  download: () => ipcRenderer.invoke('download'),
  open: (blades) => ipcRenderer.invoke('open', blades),
  ticket: (blade, names, incident) => ipcRenderer.invoke('ticket', blade, names, incident),
  check: (blade) => ipcRenderer.invoke('check', blade),
  close: () => ipcRenderer.invoke('close'),
  write: (blade, text) => ipcRenderer.send('write', blade, text),
  resize: (cols, rows) => ipcRenderer.send('resize', cols, rows),
  listen: (fn) => ipcRenderer.on('news', (_, kind, blade, data) => fn(kind, blade, data)),
});
