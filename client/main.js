const { app, BrowserWindow, Tray, Menu, nativeImage, screen, ipcMain, dialog } = require('electron');
const fs = require('fs');
const path = require('path');
const desktop = require('./desktop');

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
let adjusting = false; // board is a normal framed window the user can move/resize

const pageUrl = (mode, extra = '') => `${config.serverUrl}/screen?mode=${mode}&key=${encodeURIComponent(config.key)}${extra}`;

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

// ---------- card position (DIP, content area) and collapsed state ----------

const prefsFile = () => path.join(app.getPath('userData'), 'board.json');
let prefs = null; // { bounds, collapsed }

function loadPrefs() {
  try {
    prefs = JSON.parse(fs.readFileSync(prefsFile(), 'utf8'));
  } catch {
    prefs = {};
  }
  prefs.bounds = validBounds(prefs.bounds) ? prefs.bounds : defaultBounds();
  prefs.collapsed = !!prefs.collapsed;
}

function savePrefs() {
  fs.mkdirSync(path.dirname(prefsFile()), { recursive: true });
  fs.writeFileSync(prefsFile(), JSON.stringify(prefs));
}

function defaultBounds() {
  const wa = screen.getPrimaryDisplay().workArea;
  const width = Math.round(wa.width * 0.6);
  const height = Math.round(wa.height * 0.62);
  // Right side, where desktop icons usually aren't.
  return { x: wa.x + wa.width - width - Math.round(wa.width * 0.03), y: wa.y + Math.round(wa.height * 0.1), width, height };
}

function validBounds(b) {
  if (!b || !(b.width >= 300 && b.height >= 200)) return false;
  const cx = b.x + b.width / 2;
  const cy = b.y + b.height / 2;
  return screen
    .getAllDisplays()
    .some(({ bounds: d }) => cx >= d.x && cx < d.x + d.width && cy >= d.y && cy < d.y + d.height);
}

// Collapsed, the card shrinks to a bar anchored at its top-right corner.
const MINI_WIDTH = 560;
const MINI_HEIGHT = 92;

function currentBounds() {
  const b = prefs.bounds;
  if (!prefs.collapsed || adjusting) return b;
  const width = Math.min(MINI_WIDTH, b.width);
  return { x: b.x + b.width - width, y: b.y, width, height: MINI_HEIGHT };
}

// ---------- board card ----------

function placeBoard() {
  if (!boardWin || adjusting) return;
  boardWin.setContentBounds(currentBounds());
  desktop.pin(boardWin);
}

ipcMain.handle('board-collapsed-get', () => prefs.collapsed && !adjusting);
ipcMain.on('board-collapsed-set', (_e, collapsed) => {
  if (adjusting) return;
  prefs.collapsed = collapsed;
  savePrefs();
  placeBoard();
});

function createBoard() {
  const adjust = adjusting;
  const win = new BrowserWindow({
    show: false,
    frame: adjust,
    // Normal card: transparent window so the card can have rounded corners and a shadow.
    transparent: !adjust,
    hasShadow: false,
    title: '班级看板 · 调整位置和大小',
    skipTaskbar: !adjust,
    focusable: adjust, // clickable either way, but never steals focus from the PPT
    resizable: adjust,
    minimizable: false,
    maximizable: false,
    backgroundColor: adjust ? '#f3faf6' : '#00000000',
    webPreferences,
  });
  boardWin = win;
  win.setContentBounds(currentBounds());
  win.on('page-title-updated', (e) => e.preventDefault());

  win.once('ready-to-show', () => {
    if (adjust) {
      win.show();
      win.focus();
    } else {
      win.showInactive();
      placeBoard();
    }
  });

  if (adjust) {
    win.on('close', () => {
      prefs.bounds = win.getContentBounds();
      savePrefs();
    });
  }

  win.on('closed', () => {
    if (win !== boardWin) return; // replaced on purpose
    boardWin = null;
    if (quitting) return;
    if (adjust) {
      // Closing the adjust window = done; go back onto the desktop.
      adjusting = false;
      refreshTray();
      createBoard();
    } else {
      // Explorer restarted and took our parent window (and us) with it.
      setTimeout(createBoard, 3000);
    }
  });

  keepLoading(win, pageUrl('board', adjust ? '&adjust=1' : ''));
}

function toggleAdjust() {
  if (adjusting) {
    boardWin?.close(); // saves bounds and re-embeds via the 'closed' handler
    return;
  }
  adjusting = true;
  refreshTray();
  const old = boardWin;
  boardWin = null;
  old?.destroy();
  createBoard();
}

// ---------- shout overlay ----------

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

// ---------- tray ----------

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

function refreshTray() {
  if (!tray) return;
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: `服务器：${config.serverUrl}`, enabled: false },
      { type: 'separator' },
      { label: adjusting ? '✔ 完成调整' : '调整位置和大小', click: toggleAdjust },
      {
        label: '恢复默认位置',
        enabled: !adjusting,
        click: () => {
          prefs.bounds = defaultBounds();
          savePrefs();
          placeBoard();
        },
      },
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
          refreshTray();
        },
      },
      { type: 'separator' },
      { label: '退出班级看板', click: () => app.quit() },
    ]),
  );
}

app.whenReady().then(() => {
  config = loadConfig();
  if (!config) return;
  loadPrefs();
  createBoard();
  createShout();
  tray = new Tray(trayIcon());
  tray.setToolTip('班级看板');
  tray.on('double-click', toggleAdjust);
  refreshTray();
  screen.on('display-metrics-changed', placeBoard);
  screen.on('display-added', placeBoard);
  screen.on('display-removed', placeBoard);
  // Re-pin if Explorer restarted but our window survived.
  setInterval(() => {
    if (boardWin && !adjusting && !desktop.isPinned(boardWin)) placeBoard();
  }, 10_000);
});

app.on('before-quit', () => {
  quitting = true;
});
app.on('window-all-closed', () => {
  if (quitting) app.quit();
});
