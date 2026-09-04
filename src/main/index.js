import { app, shell, BrowserWindow, ipcMain } from "electron";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { electronApp, optimizer, is } from "@electron-toolkit/utils";
import { createMpvMain } from "electron-mpv-video/main";
import icon from "../../resources/icon.png?asset";
import { loadSettings, saveSettings, loadTasks } from "./store.js";
import { initEngine, restoreTasks, destroyEngine } from "./torrent/engine.js";
import {
  registerIpc,
  setMainWindow,
  setSettings,
  getSettings,
  createBroadcast,
} from "./ipc.js";
import { closePlayerWindow, initPlayerWindow } from "./player-window.js";

const __dirname = dirname(fileURLToPath(import.meta.url));

// 保留沙箱关闭以便本机 GPU 进程能起来；播放默认走 webgl，不依赖 shared-texture
app.commandLine.appendSwitch("no-sandbox");
app.commandLine.appendSwitch("disable-gpu-sandbox");
app.commandLine.appendSwitch("ignore-gpu-blocklist");

const mpv = createMpvMain();
let isQuitting = false;

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    const mainWindow = BrowserWindow.getAllWindows()[0];
    if (mainWindow) {
      if (mainWindow.isMinimized()) {
        mainWindow.restore();
      }
      mainWindow.focus();
    }
  });
}

function createWindow() {
  const mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 960,
    minHeight: 640,
    show: false,
    autoHideMenuBar: true,
    title: "MagnetFlow",
    icon,
    webPreferences: {
      preload: fileURLToPath(new URL("../preload/index.mjs", import.meta.url)),
      sandbox: false,
      contextIsolation: true,
    },
  });

  setMainWindow(mainWindow);
  initPlayerWindow(mpv);
  mpv.attachWindow(mainWindow);

  mainWindow.on("closed", () => {
    closePlayerWindow();
  });

  mainWindow.on("ready-to-show", () => {
    mainWindow.show();
  });

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url);
    return { action: "deny" };
  });

  if (is.dev && process.env.ELECTRON_RENDERER_URL) {
    mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL);
  } else {
    mainWindow.loadFile(join(__dirname, "../renderer/index.html"));
  }
}

app.whenReady().then(async () => {
  if (!gotSingleInstanceLock) {
    return;
  }

  electronApp.setAppUserModelId("com.magnetflow.app");

  app.on("browser-window-created", (_, window) => {
    optimizer.watchWindowShortcuts(window);
  });

  const settings = loadSettings();
  saveSettings(settings);
  setSettings(settings);

  try {
    await initEngine({
      downloadPath: settings.downloadPath,
      uploadLimit: settings.uploadLimit,
      downloadLimit: settings.downloadLimit,
      listenPort: settings.listenPort,
      socksProxy: settings.socksProxy,
      onBroadcast: createBroadcast(),
    });
  } catch (error) {
    console.error("[engine] 初始化失败", error);
  }

  registerIpc(ipcMain);
  createWindow();

  restoreTasks(loadTasks(), settings.downloadPath).catch((error) => {
    console.error("恢复历史任务失败", error);
  });

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});

app.on("before-quit", async (event) => {
  if (isQuitting) {
    return;
  }
  event.preventDefault();
  isQuitting = true;
  try {
    await mpv.dispose();
  } catch (error) {
    console.error("退出时销毁 mpv 失败", error);
  }
  try {
    await destroyEngine({ deleteFiles: Boolean(getSettings()?.deleteOnExit) });
  } catch (error) {
    console.error("退出时销毁引擎失败", error);
  }
  app.exit(0);
});
