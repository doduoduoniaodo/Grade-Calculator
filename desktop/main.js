// Desktop (Windows / macOS) shell for Grade Calculator.
// It loads the same index.html, styles.css and app.js as the browser version.
const { app, BrowserWindow, Menu, shell, nativeTheme } = require('electron');
const path = require('node:path');

const isMac = process.platform === 'darwin';
let mainWindow = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 820,
    minWidth: 380,
    minHeight: 520,
    show: false,
    title: 'Grade Calculator',
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#1e1e1e' : '#ffffff',
    autoHideMenuBar: true,
    // On macOS the title bar folds into the page, as in Finder or Notes: the close, minimize and
    // zoom buttons sit at the top of the sidebar, level with the toolbar buttons (centered 26 px down).
    ...(isMac ? { titleBarStyle: 'hidden', trafficLightPosition: { x: 20, y: 18 } } : {}),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  });

  // The query tells the page to leave room for the window buttons and make its toolbar drag the window.
  // It doesn't change the page's origin, so saved grades stay where they are.
  mainWindow.loadFile(path.join(__dirname, '..', 'index.html'), isMac ? { query: { titlebar: 'hidden' } } : {});
  mainWindow.once('ready-to-show', () => mainWindow.show());
  mainWindow.on('closed', () => { mainWindow = null; });

  // The window buttons hide in full screen, so the page can take their space back.
  if (isMac) {
    const setFullScreen = (on) => {
      mainWindow.webContents
        .executeJavaScript(`document.documentElement.classList.toggle('is-full-screen', ${on})`)
        .catch(() => {});
    };
    mainWindow.on('enter-full-screen', () => setFullScreen(true));
    mainWindow.on('leave-full-screen', () => setFullScreen(false));
  }

  // The app is one local page: open any web link in the default browser and never navigate away.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  mainWindow.webContents.on('will-navigate', (event) => event.preventDefault());
}

function buildMenu() {
  // The Edit menu is what makes copy/paste/undo shortcuts work on macOS.
  const template = [
    ...(isMac ? [{ role: 'appMenu' }] : []),
    { role: 'fileMenu' },
    { role: 'editMenu' },
    {
      label: 'View',
      submenu: [
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
      ],
    },
    { role: 'windowMenu' },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

// One window only, so two copies of the app never overwrite each other's saved grades.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  });

  app.whenReady().then(() => {
    buildMenu();
    createWindow();
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on('window-all-closed', () => {
    if (!isMac) app.quit();
  });
}
