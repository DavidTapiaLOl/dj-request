import { existsSync } from 'node:fs';
import path from 'node:path';
import { app, BrowserWindow, dialog, Menu, session } from 'electron';
import { AdminApiClient } from './api-client';
import { channels } from './channels';
import { resolveAppConfig, type AppConfig } from './config';
import { registerIpcHandlers } from './ipc';
import { isTrustedRendererUrl } from './validation';

const productionIndexPath = path.join(
  __dirname,
  '..',
  'dist',
  'desktop',
  'browser',
  'index.html',
);
const smokeTest = process.env['DJR_SMOKE_TEST'] === '1';

let mainWindow: BrowserWindow | null = null;
let appConfig: AppConfig | null = null;
let api: AdminApiClient | null = null;

void app.whenReady().then(bootstrap);

async function bootstrap(): Promise<void> {
  try {
    appConfig = resolveAppConfig(process.env, app.isPackaged);
  } catch (error) {
    showFatal(error instanceof Error ? error.message : 'Configuración no válida.');
    return;
  }

  if (!appConfig.devServerUrl && !existsSync(productionIndexPath)) {
    showFatal('No se encontró la interfaz compilada. Ejecuta npm run build antes de iniciar.');
    return;
  }

  const defaultSession = session.defaultSession;
  defaultSession.setPermissionRequestHandler((_webContents, _permission, callback) => {
    callback(false);
  });
  defaultSession.setPermissionCheckHandler(() => false);

  api = new AdminApiClient({
    baseUrl: appConfig.apiBaseUrl,
    onSessionExpired: (event) => {
      if (mainWindow !== null && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send(channels.sessionExpired, event);
      }
    },
  });

  registerIpcHandlers({
    api,
    config: appConfig,
    productionIndexPath,
    getMainWindow: () => mainWindow,
  });

  Menu.setApplicationMenu(null);
  await createWindow();
}

async function createWindow(): Promise<void> {
  if (appConfig === null) {
    return;
  }

  const trustedLocation = {
    devServerUrl: appConfig.devServerUrl,
    productionIndexPath,
  };

  const window = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 960,
    minHeight: 640,
    show: false,
    backgroundColor: '#0B0D12',
    title: 'DJ Requests — Administración',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      spellcheck: false,
      devTools: !app.isPackaged,
    },
  });

  mainWindow = window;
  window.on('closed', () => {
    if (mainWindow === window) {
      mainWindow = null;
    }
  });

  const contents = window.webContents;
  contents.setWindowOpenHandler(() => ({ action: 'deny' }));

  const preventUntrustedNavigation = (event: Electron.Event, url: string): void => {
    if (!isTrustedRendererUrl(url, trustedLocation)) {
      event.preventDefault();
    }
  };

  contents.on('will-navigate', preventUntrustedNavigation);
  contents.on('will-redirect', preventUntrustedNavigation);
  contents.on('will-attach-webview', (event) => event.preventDefault());

  if (smokeTest) {
    const timeout = setTimeout(() => {
      console.error('SMOKE_FAIL tiempo de espera agotado');
      app.exit(1);
    }, 20_000);

    contents.once('did-finish-load', () => {
      void runSmokeCheck(window).finally(() => clearTimeout(timeout));
    });
  }

  window.once('ready-to-show', () => window.show());

  if (appConfig.devServerUrl) {
    await window.loadURL(appConfig.devServerUrl);
  } else {
    await window.loadFile(productionIndexPath);
  }
}

async function runSmokeCheck(window: BrowserWindow): Promise<void> {
  try {
    const bridgeReady = await window.webContents.executeJavaScript(
      'typeof window.djAdmin === "object" && typeof window.djAdmin.login === "function"',
    );

    if (bridgeReady !== true) {
      throw new Error('El puente tipado no está disponible.');
    }

    const sessionResult = await window.webContents.executeJavaScript(
      'window.djAdmin.getSession()',
    );

    if (sessionResult?.ok !== true) {
      throw new Error(
        `El puente IPC rechazó una solicitud legítima: ${sessionResult?.error?.code ?? 'desconocido'}`,
      );
    }

    const rendererReady = await window.webContents.executeJavaScript(`
      new Promise((resolve) => {
        const deadline = Date.now() + 10000;
        const check = () => {
          const root = document.querySelector('.login-card, .app-header');
          const rootStyles = root ? getComputedStyle(root) : null;
          const background = rootStyles?.backgroundColor ?? '';
          const hasSurface =
            background !== '' &&
            background !== 'rgba(0, 0, 0, 0)' &&
            background !== 'transparent';

          if (root && hasSurface) {
            resolve(true);
            return;
          }

          if (Date.now() > deadline) {
            resolve(false);
            return;
          }

          setTimeout(check, 100);
        };

        check();
      })
    `);

    if (rendererReady !== true) {
      throw new Error('La interfaz Angular no terminó de cargar.');
    }

    console.log('SMOKE_OK interfaz Angular y preload cargados');
    app.exit(0);
  } catch (error) {
    console.error(
      'SMOKE_FAIL',
      error instanceof Error ? error.message : 'Error desconocido en la ventana.',
    );
    app.exit(1);
  }
}

function showFatal(message: string): void {
  if (smokeTest) {
    console.error('SMOKE_FAIL', message);
    app.exit(1);
    return;
  }

  dialog.showErrorBox('DJ Requests — Administración', message);
  app.quit();
}

app.on('before-quit', () => {
  api?.logout();
});

app.on('window-all-closed', () => {
  if (smokeTest || process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (mainWindow === null && appConfig !== null) {
    void createWindow();
  }
});
