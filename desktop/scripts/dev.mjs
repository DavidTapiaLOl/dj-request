import { spawn } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';

const devServerUrl = 'http://localhost:4200';
const isWindows = process.platform === 'win32';
const npmCommand = isWindows ? 'npm.cmd' : 'npm';
const electronCommand = path.resolve(
  'node_modules',
  '.bin',
  isWindows ? 'electron.cmd' : 'electron',
);

let electron;
let shuttingDown = false;

function stop(exitCode) {
  if (shuttingDown) {
    return;
  }

  shuttingDown = true;
  electron?.kill();
  angular.kill();
  setTimeout(() => process.exit(exitCode), 150).unref();
}

const angular = spawn(
  npmCommand,
  ['run', 'ng', '--', 'serve', '--host', 'localhost', '--port', '4200'],
  {
    stdio: 'inherit',
    env: process.env,
    shell: isWindows,
  },
);

angular.on('error', (error) => {
  console.error('No se pudo iniciar Angular:', error.message);
  stop(1);
});

angular.on('exit', (code) => {
  if (!shuttingDown) {
    console.error(`Angular terminó con código ${code ?? 1}.`);
    stop(code ?? 1);
  }
});

process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));

const ready = await waitForServer();

if (!ready) {
  stop(1);
} else {
  electron = spawn(electronCommand, ['.'], {
    stdio: 'inherit',
    env: {
      ...process.env,
      DJ_REQUESTS_DEV_SERVER_URL: devServerUrl,
    },
    shell: isWindows,
  });

  electron.on('error', (error) => {
    console.error('No se pudo iniciar Electron:', error.message);
    stop(1);
  });

  electron.on('exit', (code) => {
    if (!shuttingDown) {
      stop(code ?? 0);
    }
  });
}

async function waitForServer() {
  const deadline = Date.now() + 60_000;

  while (Date.now() < deadline) {
    try {
      const response = await fetch(devServerUrl);
      if (response.ok) {
        return true;
      }
    } catch {
      // El servidor de desarrollo todavía no está disponible.
    }

    await new Promise((resolve) => setTimeout(resolve, 500));
  }

  console.error('Angular no respondió en http://localhost:4200.');
  return false;
}
