import { app, shell, BrowserWindow, ipcMain } from "electron";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { electronApp, optimizer, is } from "@electron-toolkit/utils";
import { createMpvMain } from "electron-mpv-video/main";
import icon from "../../resources/icon.png?asset";
import { loadSettings, saveSettings, loadTasks, saveTasks } from "./store.js";
import {
  initEngine,
  restoreTasks,
  destroyEngine,
  persistableTasks,
} from "./torrent/engine.js";
import {
  registerIpc,
  setMainWindow,
  setSettings,
  getSettings,
  createBroadcast,
} from "./ipc.js";
import { closePlayerWindow, initPlayerWindow } from "./player-window.js";
import { forceKillRqbit } from "./torrent/rqbit-process.js";
import {
  createTray,
  destroyTray,
  hideMainWindow,
  showMainWindow,
} from "./tray.js";
import { updateTrackersSilently } from "./torrent/trackers.js";

const __dirname = dirname(fileURLToPath(import.meta.url));

// 关闭沙箱以便 GPU / shared-texture 能起来；播放必须走共享纹理，
// webgl/canvas2d 软件渲染每帧拷贝 RGBA，主进程会卡死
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
    if (isQuitting) {
      forceKillRqbit();
      app.exit(0);
      return;
    }
    if (!showMainWindow()) {
      createWindow();
    }
  });
}

function createWindow() {
  const mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 1280,
    minHeight: 800,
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

  // 主窗口 ×：默认藏到托盘；播放窗不受影响，仍直接关闭
  mainWindow.on("close", (event) => {
    if (isQuitting) {
      void closePlayerWindow();
      return;
    }
    if (getSettings()?.closeToTray !== false) {
      event.preventDefault();
      hideMainWindow();
      return;
    }
    void closePlayerWindow();
  });

  mainWindow.on("ready-to-show", () => {
    mainWindow.show();
  });

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url);
    return { action: "deny" };
  });

  if (is.dev) {
    mainWindow.webContents.on(
      "console-message",
      (_, level, message, line, sourceId) => {
        console.log(
          `[renderer console ${level}] ${message} (${sourceId}:${line})`,
        );
      },
    );
  }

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
  if (!settings.torrentClawApiKey && process.env.TORRENTCLAW_API_KEY) {
    settings.torrentClawApiKey = String(process.env.TORRENTCLAW_API_KEY).trim();
  }
  saveSettings(settings);
  setSettings(settings);

  try {
    await initEngine({
      downloadPath: settings.downloadPath,
      uploadLimit: settings.uploadLimit,
      stopUploadWhenIdle: settings.stopUploadWhenIdle,
      downloadLimit: settings.downloadLimit,
      listenPort: settings.listenPort,
      socksProxy: settings.socksProxy,
      maxConcurrentDownloads: settings.maxConcurrentDownloads,
      savedTasks: loadTasks(),
      onBroadcast: createBroadcast(),
    });
    saveTasks(persistableTasks());
  } catch (error) {
    console.error("[engine] 初始化失败", error);
  }

  registerIpc(ipcMain);
  createWindow();
  createTray(icon, { onQuit: () => app.quit() });

  restoreTasks(loadTasks(), settings.downloadPath)
    .then(() => {
      saveTasks(persistableTasks());
    })
    .catch((error) => {
      console.error("恢复历史任务失败", error);
    });

  // 启动后后台拉最新 XIU2 名单写入 userData；rqbit 已带上 --trackers-filename，当次进程不会重载，下次启动才用新文件
  setTimeout(() => {
    updateTrackersSilently().catch(() => {});
  }, 3000);

  app.on("activate", () => {
    if (!showMainWindow()) {
      createWindow();
    }
  });
});

app.on("window-all-closed", () => {
  if (isQuitting) {
    return;
  }
  if (getSettings()?.closeToTray !== false) {
    return;
  }
  if (process.platform !== "darwin") {
    app.quit();
  }
});

function withTimeout(promise, ms) {
  return Promise.race([
    Promise.resolve(promise),
    new Promise((resolve) => setTimeout(resolve, ms)),
  ]);
}

app.on("before-quit", (event) => {
  if (!gotSingleInstanceLock) {
    return;
  }
  if (isQuitting) {
    return;
  }
  event.preventDefault();
  isQuitting = true;

  try {
    saveTasks(persistableTasks());
  } catch (error) {
    console.error("[app] 退出时保存任务失败", error);
  }

  destroyTray();

  // 先同步杀掉 sidecar，避免后续 await 卡住后 rqbit 成为孤儿进程
  forceKillRqbit();

  const hardExit = setTimeout(() => {
    console.error("[app] 退出清理超时，强制结束进程");
    app.exit(0);
  }, 2500);

  void (async () => {
    try {
      await withTimeout(closePlayerWindow(), 800);
      await withTimeout(mpv.dispose(), 800);
      await withTimeout(
        destroyEngine({ deleteFiles: Boolean(getSettings()?.deleteOnExit) }),
        1200,
      );
    } catch (error) {
      console.error("退出时清理资源失败", error);
    } finally {
      clearTimeout(hardExit);
      app.exit(0);
    }
  })();
});
