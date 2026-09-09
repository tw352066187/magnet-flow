import { Menu, Tray, nativeImage } from "electron";
import { getMainWindow } from "./ipc.js";

let tray = null;

export function showMainWindow() {
  const win = getMainWindow();
  if (!win || win.isDestroyed()) {
    return false;
  }
  if (process.platform === "win32") {
    win.setSkipTaskbar(false);
  }
  if (win.isMinimized()) {
    win.restore();
  }
  win.show();
  win.focus();
  return true;
}

export function hideMainWindow() {
  const win = getMainWindow();
  if (!win || win.isDestroyed()) {
    return;
  }
  win.hide();
  if (process.platform === "win32") {
    win.setSkipTaskbar(true);
  }
}

export function createTray(iconPath, { onQuit } = {}) {
  if (tray) {
    return tray;
  }

  const image = nativeImage.createFromPath(String(iconPath || ""));
  const trayIcon = image.isEmpty()
    ? iconPath
    : image.resize({ width: 16, height: 16 });
  tray = new Tray(trayIcon);
  tray.setToolTip("MagnetFlow");
  tray.setContextMenu(
    Menu.buildFromTemplate([
      {
        label: "显示主窗口",
        click: () => {
          showMainWindow();
        },
      },
      { type: "separator" },
      {
        label: "退出应用",
        click: () => {
          onQuit?.();
        },
      },
    ]),
  );
  tray.on("click", () => {
    showMainWindow();
  });
  return tray;
}

export function destroyTray() {
  tray?.destroy();
  tray = null;
}
