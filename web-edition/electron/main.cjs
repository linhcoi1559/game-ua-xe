const { app, BrowserWindow, ipcMain, Menu, shell } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const isDev = Boolean(process.env.VITE_DEV_SERVER_URL);

function getDataPaths() {
  const userDir = path.join(app.getPath('appData'), 'VongPho-HaNoi');
  const ghostsDir = path.join(userDir, 'ghosts');
  const modsDir = path.join(userDir, 'mods');
  fs.mkdirSync(userDir, { recursive: true });
  fs.mkdirSync(ghostsDir, { recursive: true });
  fs.mkdirSync(modsDir, { recursive: true });
  return {
    userDir,
    saveFile: path.join(userDir, 'save.json'),
    ghostsDir,
    modsDir,
  };
}

function registerIpc() {
  const paths = getDataPaths();

  // Seed helpful README inside mods/ so PC players know where to drop custom .glb files
  const modReadme = path.join(paths.modsDir, 'HUONG-DAN-MOD.txt');
  if (!fs.existsSync(modReadme)) {
    fs.writeFileSync(
      modReadme,
      [
        'THƯ MỤC MOD VÒNG PHỐ — HÀ NỘI',
        '==============================',
        'Đặt các file mô hình 3D (.glb / .gltf) vào thư mục này.',
        'Trong game, mở Menu (ESC) -> Model 3D (.glb) để nạp trực tiếp từ ổ đĩa.',
      ].join('\r\n'),
      'utf8',
    );
  }

  ipcMain.handle('vp:paths', () => paths);

  ipcMain.handle('vp:read-save', () => {
    try {
      if (!fs.existsSync(paths.saveFile)) return null;
      return JSON.parse(fs.readFileSync(paths.saveFile, 'utf8'));
    } catch {
      return null;
    }
  });

  ipcMain.handle('vp:write-save', (_event, data) => {
    try {
      fs.writeFileSync(paths.saveFile, JSON.stringify(data, null, 2), 'utf8');
      return true;
    } catch {
      return false;
    }
  });

  ipcMain.handle('vp:read-ghost', (_event, routeKey) => {
    try {
      const safe = String(routeKey || 'ho-guom').replace(/[^a-z0-9_-]/gi, '');
      const file = path.join(paths.ghostsDir, `${safe}.json`);
      if (!fs.existsSync(file)) return null;
      return JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch {
      return null;
    }
  });

  ipcMain.handle('vp:write-ghost', (_event, routeKey, data) => {
    try {
      const safe = String(routeKey || 'ho-guom').replace(/[^a-z0-9_-]/gi, '');
      const file = path.join(paths.ghostsDir, `${safe}.json`);
      fs.writeFileSync(file, JSON.stringify(data), 'utf8');
      return true;
    } catch {
      return false;
    }
  });

  ipcMain.handle('vp:list-mods', () => {
    try {
      return fs.readdirSync(paths.modsDir)
        .filter((f) => /\.(glb|gltf)$/i.test(f))
        .map((f) => ({ name: f, path: path.join(paths.modsDir, f) }));
    } catch {
      return [];
    }
  });

  ipcMain.handle('vp:open-data-dir', () => {
    shell.openPath(paths.userDir);
    return paths.userDir;
  });
}

function createWindow() {
  const iconPath = path.join(__dirname, '..', 'public', 'icon-512.png');
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 960,
    minHeight: 600,
    title: 'Vòng Phố — Hà Nội',
    backgroundColor: '#121512',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });

  Menu.setApplicationMenu(null);

  // Allow F11 fullscreen toggle like standard PC racing games
  win.webContents.on('before-input-event', (event, input) => {
    if (input.type === 'keyDown' && input.key === 'F11') {
      win.setFullScreen(!win.isFullScreen());
      event.preventDefault();
    }
  });

  if (isDev) {
    win.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }
}

app.whenReady().then(() => {
  registerIpc();
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
