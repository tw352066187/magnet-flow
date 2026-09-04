import { BrowserWindow } from "electron";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { is } from "@electron-toolkit/utils";
import icon from "../../resources/icon.png?asset";
import { getMainWindow } from "./ipc.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const preloadPath = fileURLToPath(
  new URL("../preload/index.mjs", import.meta.url),
);

let playerWindow = null;
let mpv = null;

function buildPlayerRoute(infoHash, fileIndex) {
  return `/player/${infoHash}?file=${fileIndex}&popup=1`;
}

async function loadPlayerRoute(window, infoHash, fileIndex) {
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
  const mainWindow = getMainWindow();
  const window = new BrowserWindow({
    width: 1100,
    height: 720,
    minWidth: 800,
    minHeight: 500,
    show: false,
    autoHideMenuBar: true,
    title: "MagnetFlow 播放",
    parent: mainWindow && !mainWindow.isDestroyed() ? mainWindow : undefined,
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
    window._mpvDetaching = true;
    playerWindow = null;
    void mpv?.detachWindow(window).finally(() => {
      if (!window.isDestroyed()) {
        window.destroy();
      }
    });
  });

  window.on("closed", () => {
    playerWindow = null;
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

  if (playerWindow && !playerWindow.isDestroyed()) {
    await loadPlayerRoute(playerWindow, hash, file);
    playerWindow.focus();
    return { ok: true };
  }

  playerWindow = createPlayerWindow();
  await loadPlayerRoute(playerWindow, hash, file);
  return { ok: true };
}

export async function closePlayerWindow() {
  if (!playerWindow || playerWindow.isDestroyed()) {
    return;
  }

  const window = playerWindow;
  if (window._mpvDetaching) {
    return;
  }
  window._mpvDetaching = true;
  playerWindow = null;

  try {
    await mpv?.detachWindow(window);
  } catch (error) {
    console.error("[player] 销毁 mpv 会话失败", error);
  }

  if (!window.isDestroyed()) {
    window.destroy();
  }
}

export function getPlayerWindow() {
  return playerWindow;
}
