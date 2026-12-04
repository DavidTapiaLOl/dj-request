const path = require('node:path');
const { app, BrowserWindow } = require('electron');
const { registerIpcHandlers } = require('../dist-electron/ipc');

const trustedFixture = path.join(__dirname, 'fixtures', 'trusted.html');
const untrustedFixture = path.join(__dirname, 'fixtures', 'untrusted.html');
const diagnostic = process.env.DJR_IPC_DIAGNOSTIC === '1';

const fakeApi = {
  loginCalls: [],
  getSession() {
    return { authenticated: false };
  },
  async login(input) {
    this.loginCalls.push(input);
    return { id: '00000000-0000-0000-0000-000000000001', name: 'Admin', email: input.email };
  },
  logout() {},
  async listDjs() {
    return { items: [], page: 1, pageSize: 20, totalCount: 0, hasMore: false };
  },
  async getDj() {
    throw new Error('not used');
  },
};

function createWindow() {
  return new BrowserWindow({
    show: false,
    webPreferences: {
      preload: path.join(__dirname, '..', 'dist-electron', 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true,
    },
  });
}

async function waitForBridge(window) {
  await window.webContents.executeJavaScript(`
    new Promise((resolve, reject) => {
      const deadline = Date.now() + 10000;
      const check = () => {
        if (window.djAdmin && typeof window.djAdmin.getSession === 'function') {
          resolve(true);
          return;
        }
        if (Date.now() > deadline) {
          reject(new Error('bridge timeout'));
          return;
        }
        setTimeout(check, 50);
      };
      check();
    })
  `);
}

async function run() {
  const trustedWindow = createWindow();
  registerIpcHandlers({
    api: fakeApi,
    config: { apiBaseUrl: 'http://localhost:5000', isDevelopment: true, devServerUrl: null },
    productionIndexPath: trustedFixture,
    getMainWindow: () => trustedWindow,
  });

  await trustedWindow.loadFile(trustedFixture);
  await waitForBridge(trustedWindow);

  const trustedSession = await trustedWindow.webContents.executeJavaScript('window.djAdmin.getSession()');
  const trustedLogin = await trustedWindow.webContents.executeJavaScript(
    "window.djAdmin.login({ email: 'ipc-check@example.invalid', password: 'not-a-real-password' })",
  );

  const untrustedWindow = createWindow();
  await untrustedWindow.loadFile(untrustedFixture);
  await waitForBridge(untrustedWindow);

  const untrustedSession = await untrustedWindow.webContents.executeJavaScript('window.djAdmin.getSession()');
  const untrustedLogin = await untrustedWindow.webContents.executeJavaScript(
    "window.djAdmin.login({ email: 'ipc-check@example.invalid', password: 'not-a-real-password' })",
  );

  const sameUrlOtherWindow = createWindow();
  await sameUrlOtherWindow.loadFile(trustedFixture);
  await waitForBridge(sameUrlOtherWindow);
  const otherWindowSession = await sameUrlOtherWindow.webContents.executeJavaScript('window.djAdmin.getSession()');

  const diagnostics = diagnostic
    ? await trustedWindow.webContents.executeJavaScript(`
        (() => {
          const frame = null;
          return { note: 'diagnostics from renderer not available for main frame internals' };
        })()
      `)
    : undefined;

  console.log(JSON.stringify({
    trustedSession,
    trustedLogin,
    untrustedSession,
    untrustedLogin,
    otherWindowSession,
    loginCalls: fakeApi.loginCalls.length,
    diagnostics,
  }, null, 2));

  const trustedOk = trustedSession.ok === true && trustedLogin.ok === true && fakeApi.loginCalls.length === 1;
  const untrustedRejected = untrustedSession.ok === false && untrustedSession.error?.code === 'forbidden'
    && untrustedLogin.ok === false && untrustedLogin.error?.code === 'forbidden';
  const otherWindowRejected = otherWindowSession.ok === false && otherWindowSession.error?.code === 'forbidden';

  if (trustedOk && untrustedRejected && otherWindowRejected) {
    console.log('IPC_SENDER_OK');
    app.exit(0);
    return;
  }

  console.error('IPC_SENDER_FAIL');
  app.exit(1);
}

app.whenReady().then(run).catch((error) => {
  console.error('IPC_SENDER_FAIL', error);
  app.exit(1);
});
