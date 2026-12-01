'use strict';

const { app, BrowserWindow, shell, session } = require('electron');
const path = require('path');

const LIVE_OTA_URL = 'https://fakhr123-root.github.io/gps-tracking-dashboard/';
const LOCAL_FALLBACK_HTML = path.join(__dirname, 'public', 'index.html');

function createMainWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 900,
    minHeight: 620,
    title: 'GeoRadar - مستخرج خرائط جوجل',
    backgroundColor: '#0b1116',
    autoHideMenuBar: true,
    icon: path.join(__dirname, 'public', 'icons', 'icon-512.png'),
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      webSecurity: false
    }
  });

  let fellBackToLocal = false;
  let remoteLoaded = false;

  function loadLocalFallback() {
    if (fellBackToLocal || win.isDestroyed()) return;
    fellBackToLocal = true;
    win.loadFile(LOCAL_FALLBACK_HTML).catch(() => {});
  }

  // Fallback seamlessly to bundled public/index.html if offline or remote URL fails to load
  win.webContents.on('did-fail-load', (_event, errorCode, _errorDescription, validatedURL, isMainFrame) => {
    if (!isMainFrame) return;
    if (errorCode === -3) return; // Ignore intentional ERR_ABORTED
    if (String(validatedURL || '').startsWith('http')) {
      loadLocalFallback();
    }
  });

  win.webContents.on('did-finish-load', () => {
    const curUrl = win.webContents.getURL() || '';
    if (curUrl.startsWith('http')) {
      remoteLoaded = true;
    }
  });

  // Safety timeout (>4s): if remote host stalls (e.g. slow/offline network), switch seamlessly to local bundle
  const fallbackTimer = setTimeout(() => {
    if (!remoteLoaded && !fellBackToLocal) {
      loadLocalFallback();
    }
  }, 4000);

  win.on('closed', () => clearTimeout(fallbackTimer));

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) {
      shell.openExternal(url);
      return { action: 'deny' };
    }
    return { action: 'allow' };
  });

  // Load live GitHub Pages URL with fresh cache-busting query so desktop always receives latest OTA updates
  session.defaultSession.clearCache().catch(() => {}).finally(() => {
    if (!win.isDestroyed() && !fellBackToLocal) {
      const freshUrl = LIVE_OTA_URL + '?v=' + Date.now();
      win.loadURL(freshUrl, { extraHeaders: 'pragma: no-cache\nCache-Control: no-cache\n' }).catch(() => {
        loadLocalFallback();
      });
    }
  });
}

app.whenReady().then(() => {
  // Automatically trust and grant geolocation permissions inside the Windows Desktop app
  try {
    session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
      if (permission === 'geolocation') return callback(true);
      return callback(false);
    });
    session.defaultSession.setPermissionCheckHandler((_webContents, permission) => {
      if (permission === 'geolocation') return true;
      return false;
    });
  } catch (_) {}

  createMainWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
