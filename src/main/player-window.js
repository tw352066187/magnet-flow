import { BrowserWindow } from "electron";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { is } from "@electron-toolkit/utils";
import icon from "../../resources/icon.png?asset";

const __dirname = dirname(fileURLToPath(import.meta.url));
const preloadPath = fileURLToPath(
  new URL("../preload/index.mjs", import.meta.url),
);

let playerWindow = null;
let mpv = null;

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => resolve("timeout"), ms);
    Promise.resolve(promise)
      .then((value) => {
        clearTimeout(timer);
        resolve(value);
      })
      .catch((error) => {
        clearTimeout(timer);
        reject(error);
      });
  });
}

async function flushPlayerHistory(window) {
  if (!window || window.isDestroyed() || window.webContents.isDestroyed()) {
    return;
  }
  try {
    await withTimeout(
      window.webContents.executeJavaScript(
        'typeof window.__flushPlayerHistory === "function" && window.__flushPlayerHistory()',
        true,
      ),
      400,
    );
  } catch {
    // 页面可能正在卸载
  }
}

async function stopPlayerInWindow(window) {
  if (!window || window.isDestroyed() || window.webContents.isDestroyed()) {
    return;
  }
  try {
    await withTimeout(
      window.webContents.executeJavaScript(
        'window.__playerClosing = true; typeof window.__stopPlayer === "function" && window.__stopPlayer()',
        true,
      ),
      400,
    );
  } catch {
    // 页面可能正在卸载
  }
}

async function destroyPlayerWindow(window) {
  if (!window || window.isDestroyed()) {
    return;
  }
  if (window._mpvDetaching) {
    if (!window.isDestroyed()) {
      window.destroy();
    }
    return;
  }
  window._mpvDetaching = true;
  if (playerWindow === window) {
    playerWindow = null;
  }

  await stopPlayerInWindow(window);

  try {
    await withTimeout(mpv?.detachWindow(window), 500);
  } catch (error) {
    console.error("[player] 销毁 mpv 会话失败", error);
  }

  if (!window.isDestroyed()) {
    window.destroy();
  }
}

function buildPlayerRoute(infoHash, fileIndex) {
  return `/player/${infoHash}?file=${fileIndex}&popup=1`;
}

async function loadPlayerRoute(window, infoHash, fileIndex) {
  // 只保存进度，不要在这里 stop：pending 的 executeJavaScript
  // 会落到新页面上，把刚起播的视频立刻暂停
  await flushPlayerHistory(window);
  const route = buildPlayerRoute(infoHash, fileIndex);
  if (is.dev && process.env.ELECTRON_RENDERER_URL) {
    await window.loadURL(`${process.env.ELECTRON_RENDERER_URL}#${route}`);
    return;
  }
  await window.loadFile(join(__dirname, "../renderer/index.html"), {
    hash: route,
  });
}

function createPlayerWindow() {
  const window = new BrowserWindow({
    width: 1100,
    height: 720,
    minWidth: 800,
    minHeight: 500,
    show: false,
    autoHideMenuBar: true,
    title: "MagnetFlow 播放",
    icon,
    webPreferences: {
      preload: preloadPath,
      sandbox: false,
      contextIsolation: true,
    },
  });

  mpv?.attachWindow(window);

  window.on("ready-to-show", () => {
    window.show();
  });

  window.on("close", (event) => {
    if (window._mpvDetaching) {
      return;
    }
    event.preventDefault();
    void destroyPlayerWindow(window);
  });

  window.on("closed", () => {
    if (playerWindow === window) {
      playerWindow = null;
    }
  });

  return window;
}

export function initPlayerWindow(mpvService) {
  mpv = mpvService;
}

export async function openPlayerWindow(infoHash, fileIndex = 0) {
  const hash = String(infoHash || "").trim();
  if (!hash) {
    throw new Error("缺少 infoHash");
  }
  const file = Number(fileIndex) || 0;

  if (
    playerWindow &&
    !playerWindow.isDestroyed() &&
    !playerWindow._mpvDetaching
  ) {
    try {
      await withTimeout(loadPlayerRoute(playerWindow, hash, file), 5000);
      if (playerWindow && !playerWindow.isDestroyed()) {
        playerWindow.focus();
        return { ok: true };
      }
    } catch (error) {
      console.error("[player] 复用播放窗失败，将重建", error);
      try {
        playerWindow.destroy();
      } catch {
        // ignore
      }
      playerWindow = null;
    }
  }

  playerWindow = createPlayerWindow();
  await loadPlayerRoute(playerWindow, hash, file);
  return { ok: true };
}

export async function closePlayerWindow() {
  if (!playerWindow || playerWindow.isDestroyed()) {
    playerWindow = null;
    return;
  }
  await destroyPlayerWindow(playerWindow);
}

export function getPlayerWindow() {
  return playerWindow;
}
