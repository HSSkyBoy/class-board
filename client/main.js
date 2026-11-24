const { app, BrowserWindow, Tray, Menu, nativeImage, screen, ipcMain, dialog } = require('electron');
const fs = require('fs');
const path = require('path');
const wallpaper = require('./wallpaper');

app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
if (!app.requestSingleInstanceLock()) app.quit();

// config.json sits next to the exe when packaged, next to main.js in dev.
const CONFIG_DIR = app.isPackaged ? path.dirname(process.execPath) : __dirname;
const CONFIG_FILE = path.join(CONFIG_DIR, 'config.json');

function loadConfig() {
  try {
    const cfg = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
    if (!cfg.serverUrl || !cfg.key) throw new Error('serverUrl 和 key 不能为空');
    return { ...cfg, serverUrl: cfg.serverUrl.replace(/\/+$/, '') };
  } catch (err) {
    dialog.showErrorBox(
      '班级看板',
      `读取配置失败：${CONFIG_FILE}\n${err.message}\n\n请在老师端「设置 → 大屏连接」复制配置填入该文件。`,
    );
    app.exit(1);
    return null;
  }
}

let config;
let boardWin = null;
let shoutWin = null;
let tray = null;
let quitting = false;

const pageUrl = (mode) => `${config.serverUrl}/screen?mode=${mode}&key=${encodeURIComponent(config.key)}`;

const webPreferences = {
  preload: path.join(__dirname, 'preload.js'),
  backgroundThrottling: false,
};

// Retry until the server is reachable (e.g. PC boots before the network is up).
function keepLoading(win, url) {
  win.webContents.on('did-fail-load', (_e, code, _desc, _url, isMainFrame) => {
    if (isMainFrame && code !== -3) setTimeout(() => !win.isDestroyed() && win.loadURL(url), 5000);
  });
  win.loadURL(url);
}

function physicalRect(display) {
  const { x, y, width, height } = display.bounds;
  const s = display.scaleFactor;
  return { x: Math.round(x * s), y: Math.round(y * s), width: Math.round(width * s), height: Math.round(height * s) };
}

function placeBoard() {
  if (!boardWin) return;
  const display = screen.getPrimaryDisplay();
  if (!wallpaper.attach(boardWin, physicalRect(display))) {
    // Couldn't get behind the icons: cover the desktop and stay at the bottom instead.
    boardWin.setBounds(display.bounds);
    wallpaper.sendToBottom(boardWin);
  }
}

function createBoard() {
  boardWin = new BrowserWindow({
    show: false,
    frame: false,
    skipTaskbar: true,
    focusable: false,
    resizable: false,
    backgroundColor: '#e8f1ec',
    webPreferences,
  });
  boardWin.once('ready-to-show', () => {
    boardWin.showInactive();
    placeBoard();
  });
  // If Explorer restarts, our parent window disappears and takes us with it.
  boardWin.on('closed', () => {
    boardWin = null;
    if (!quitting) setTimeout(createBoard, 3000);
  });
  keepLoading(boardWin, pageUrl('board'));
}

function createShout() {
  shoutWin = new BrowserWindow({
    show: false,
    frame: false,
    skipTaskbar: true,
    resizable: false,
    movable: false,
    minimizable: false,
    alwaysOnTop: true,
    backgroundColor: '#0a1428',
    webPreferences,
  });
  shoutWin.setAlwaysOnTop(true, 'screen-saver');
  shoutWin.on('close', (e) => {
    if (!quitting) {
      e.preventDefault();
      shoutWin.hide();
    }
  });
  keepLoading(shoutWin, pageUrl('shout'));
}

ipcMain.on('shout-visible', (_e, visible) => {
  if (!shoutWin) return;
  if (visible) {
    shoutWin.setBounds(screen.getPrimaryDisplay().bounds);
    shoutWin.setAlwaysOnTop(true, 'screen-saver');
    shoutWin.showInactive();
    shoutWin.moveTop();
  } else {
    shoutWin.hide();
  }
});

function trayIcon() {
  // 16x16 green rounded square, drawn in code so no icon file is needed.
  const size = 16;
  const buf = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const corner = (x < 2 || x > 13) && (y < 2 || y > 13);
      const bar = y >= 5 && y <= 6 && x >= 4 && x <= 11; // a little "board" line
      const bar2 = y >= 9 && y <= 10 && x >= 4 && x <= 9;
      const i = (y * size + x) * 4;
      if (corner) continue;
      const white = bar || bar2;
      buf[i] = white ? 255 : 0x63; // B
      buf[i + 1] = white ? 255 : 0x9d; // G
      buf[i + 2] = white ? 255 : 0x1f; // R
      buf[i + 3] = 255;
    }
  }
  return nativeImage.createFromBitmap(buf, { width: size, height: size });
}

function loginItemArgs() {
  return app.isPackaged ? {} : { path: process.execPath, args: [app.getAppPath()] };
}

function buildTray() {
  tray = new Tray(trayIcon());
  tray.setToolTip('班级看板');
  const refresh = () =>
    tray.setContextMenu(
      Menu.buildFromTemplate([
        { label: `服务器：${config.serverUrl}`, enabled: false },
        { type: 'separator' },
        {
          label: '重新加载',
          click: () => {
            boardWin?.reload();
            shoutWin?.reload();
            placeBoard();
          },
        },
        {
          label: '开机自动启动',
          type: 'checkbox',
          checked: app.getLoginItemSettings(loginItemArgs()).openAtLogin,
          click: (item) => {
            app.setLoginItemSettings({ openAtLogin: item.checked, ...loginItemArgs() });
            refresh();
          },
        },
        { type: 'separator' },
        { label: '退出班级看板', click: () => app.quit() },
      ]),
    );
  refresh();
}

app.whenReady().then(() => {
  config = loadConfig();
  if (!config) return;
  createBoard();
  createShout();
  buildTray();
  screen.on('display-metrics-changed', placeBoard);
  screen.on('display-added', placeBoard);
  screen.on('display-removed', placeBoard);
  // Re-embed if Explorer restarted but our window survived.
  setInterval(() => {
    if (boardWin && !wallpaper.isAttached(boardWin)) placeBoard();
  }, 10_000);
});

app.on('before-quit', () => {
  quitting = true;
});
app.on('window-all-closed', () => {
  if (quitting) app.quit();
});
