const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("conchport", {
  getPlatform: () => ipcRenderer.invoke("app:get-platform"),
  getPrivilege: () => ipcRenderer.invoke("privilege:get"),
  inspectPort: (port) => ipcRenderer.invoke("port:inspect", port),
  killProcess: (pid) => ipcRenderer.invoke("process:kill", pid),
  killProcesses: (pids) => ipcRenderer.invoke("process:kill-batch", pids),
  onQuickInspect: (handler) => {
    const listener = (_event, port) => handler(port);
    ipcRenderer.on("quick-inspect", listener);
    return () => ipcRenderer.removeListener("quick-inspect", listener);
  },
  minimizeWindow: () => ipcRenderer.invoke("window:minimize"),
  toggleMaximizeWindow: () => ipcRenderer.invoke("window:toggle-maximize"),
  isWindowMaximized: () => ipcRenderer.invoke("window:is-maximized"),
  closeWindow: () => ipcRenderer.invoke("window:close"),
});
