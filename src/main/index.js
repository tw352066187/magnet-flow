import { app, shell, BrowserWindow, ipcMain } from 'electron'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'
import { loadSettings, saveSettings, loadTasks } from './store.js'
import { initEngine, restoreTasks, destroyEngine } from './torrent/engine.js'
import { registerIpc, setMainWindow, setSettings, getSettings, createBroadcast } from './ipc.js'

const __dirname = dirname(fileURLToPath(import.meta.url))

app.disableHardwareAcceleration()
app.commandLine.appendSwitch('disable-gpu')
app.commandLine.appendSwitch('disable-gpu-sandbox')
app.commandLine.appendSwitch('disable-software-rasterizer')
app.commandLine.appendSwitch('in-process-gpu')
app.commandLine.appendSwitch('no-sandbox')

let isQuitting = false

function createWindow() {
  const mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 960,
    minHeight: 640,
    show: false,
    autoHideMenuBar: true,
    title: 'MagnetFlow',
    ...(process.platform === 'linux' ? { icon } : {}),
    webPreferences: {
      preload: fileURLToPath(new URL('../preload/index.mjs', import.meta.url)),
      sandbox: false,
      contextIsolation: true,
    },
  })

  setMainWindow(mainWindow)

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  if (is.dev && process.env.ELECTRON_RENDERER_URL) {
    mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

app.whenReady().then(async () => {
  electronApp.setAppUserModelId('com.magnetflow.app')

  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  const settings = loadSettings()
  saveSettings(settings)
  setSettings(settings)

  await initEngine({
    downloadPath: settings.downloadPath,
    uploadLimit: settings.uploadLimit,
    onBroadcast: createBroadcast(),
  })

  registerIpc(ipcMain)
  createWindow()

  restoreTasks(loadTasks(), settings.downloadPath).catch((error) => {
    console.error('恢复历史任务失败', error)
  })

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow()
    }
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

app.on('before-quit', async (event) => {
  if (isQuitting) {
    return
  }
  event.preventDefault()
  isQuitting = true
  try {
    await destroyEngine({ deleteFiles: Boolean(getSettings()?.deleteOnExit) })
  } catch (error) {
    console.error('退出时销毁引擎失败', error)
  }
  app.exit(0)
})
