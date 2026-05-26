const { app, BrowserWindow, Menu, Tray, ipcMain, nativeImage, shell, dialog } = require("electron");
const { spawn } = require("node:child_process");
const path = require("node:path");
const { inspectPort, killProcess, killProcesses, getPrivilegeInfo } = require("./portService");

let mainWindow = null;
let tray = null;
let isQuitting = false;

const isWindows = process.platform === "win32";

// Chromium 自带的 GPU/磁盘缓存，与端口查询无关；开发时多开实例易触发 0x5 拒绝访问
app.commandLine.appendSwitch("disable-gpu-shader-disk-cache");
app.commandLine.appendSwitch("disable-gpu-program-cache");

if (!app.isPackaged) {
  app.setPath("userData", path.join(app.getPath("temp"), "ConchPort", "userData"));
}

function assetPath(...segments) {
  return path.join(__dirname, "..", "..", "assets", ...segments);
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1080,
    height: 720,
    minWidth: 920,
    minHeight: 600,
    title: "ConchPort",
    backgroundColor: "#eef4fc",
    icon: assetPath("icon.ico"),
    frame: !isWindows,
    titleBarStyle: isWindows ? "hidden" : "default",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  mainWindow.loadFile(path.join(__dirname, "..", "renderer", "index.html"));

  mainWindow.on("close", (event) => {
    if (!isQuitting) {
      event.preventDefault();
      mainWindow.hide();
    }
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

function escapePsSingleQuoted(value) {
  return String(value).replace(/'/g, "''");
}

function getRelaunchTarget() {
  const exePath = process.execPath;
  const workDir = app.isPackaged ? path.dirname(exePath) : app.getAppPath();
  const args = app.isPackaged ? [] : [workDir];
  return { exePath, workDir, args };
}

function relaunchAsAdministrator() {
  if (!isWindows) {
    return;
  }

  const { exePath, workDir, args } = getRelaunchTarget();
  const file = escapePsSingleQuoted(exePath);
  const dir = escapePsSingleQuoted(workDir);
  const argString = args.length > 0 ? args.map((arg) => escapePsSingleQuoted(arg)).join(" ") : "";
  const command = [
    "$ErrorActionPreference = 'Stop'",
    "try {",
    "  $shell = New-Object -ComObject Shell.Application",
    `  $shell.ShellExecute('${file}', '${escapePsSingleQuoted(argString)}', '${dir}', 'runas', 1)`,
    "  exit 0",
    "} catch {",
    "  if ($_.Exception.Message -match 'canceled|cancelled|1223') { exit 1223 }",
    "  exit 1",
    "}",
  ].join("; ");

  const child = spawn(
    "powershell.exe",
    ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", command],
    { windowsHide: true },
  );

  child.on("error", (error) => {
    dialog.showMessageBox(mainWindow ?? undefined, {
      type: "error",
      title: "ConchPort",
      message: "无法启动管理员实例",
      detail: error.message,
    });
  });

  child.on("exit", (code) => {
    if (code === 0) {
      isQuitting = true;
      app.quit();
      return;
    }

    if (code === 1223) {
      return;
    }

    dialog.showMessageBox(mainWindow ?? undefined, {
      type: "warning",
      title: "ConchPort",
      message: "未能以管理员身份重新打开",
      detail: "请从开始菜单或安装目录右键「以管理员身份运行」启动本程序。",
    });
  });
}

async function refreshTrayMenu() {
  if (!tray) {
    return;
  }

  const privilege = await getPrivilegeInfo();
  const template = [
    { label: "打开 ConchPort", click: showMainWindow },
    { label: "快速查询 80", click: () => quickInspect(80) },
    { label: "快速查询 8080", click: () => quickInspect(8080) },
  ];

  if (isWindows && !privilege.isElevated) {
    template.push({ type: "separator" }, { label: "以管理员身份打开", click: relaunchAsAdministrator });
  }

  template.push(
    { type: "separator" },
    {
      label: "退出",
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  );

  tray.setContextMenu(Menu.buildFromTemplate(template));
}

function createTray() {
  const icon = nativeImage.createFromPath(assetPath("icon.ico"));
  tray = new Tray(icon);
  tray.setToolTip("ConchPort");
  tray.on("double-click", showMainWindow);
  refreshTrayMenu();
}

function showMainWindow() {
  if (!mainWindow) {
    createWindow();
  }
  mainWindow.show();
  mainWindow.focus();
}

function quickInspect(port) {
  showMainWindow();
  mainWindow.webContents.send("quick-inspect", port);
}

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  createWindow();
  createTray();
  app.on("activate", showMainWindow);
});

app.on("before-quit", () => {
  isQuitting = true;
});

app.on("window-all-closed", () => {});

ipcMain.handle("app:get-platform", () => ({
  platform: process.platform,
  isWindows,
}));

ipcMain.handle("privilege:get", async () => {
  const info = await getPrivilegeInfo();
  refreshTrayMenu();
  return info;
});

ipcMain.handle("port:inspect", async (_event, port) => {
  if (!isWindows) {
    throw new Error("ConchPort 仅支持 Windows。");
  }
  return inspectPort(port);
});

ipcMain.handle("process:kill", async (_event, pid) => {
  if (!isWindows) {
    throw new Error("ConchPort 仅支持 Windows。");
  }
  return killProcess(pid);
});

ipcMain.handle("process:kill-batch", async (_event, pids) => {
  if (!isWindows) {
    throw new Error("ConchPort 仅支持 Windows。");
  }
  return killProcesses(pids);
});

ipcMain.handle("app:open-external", async (_event, url) => {
  await shell.openExternal(url);
});

ipcMain.handle("window:minimize", () => {
  mainWindow?.minimize();
});

ipcMain.handle("window:toggle-maximize", () => {
  if (!mainWindow) {
    return { maximized: false };
  }
  if (mainWindow.isMaximized()) {
    mainWindow.unmaximize();
  } else {
    mainWindow.maximize();
  }
  return { maximized: mainWindow.isMaximized() };
});

ipcMain.handle("window:is-maximized", () => Boolean(mainWindow?.isMaximized()));

ipcMain.handle("window:close", () => {
  mainWindow?.close();
});
