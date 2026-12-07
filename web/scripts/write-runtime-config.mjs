import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const API_PATH = '/api';

function normalizeApiBase(raw) {
  const value = raw?.trim();
  if (!value) {
    return API_PATH;
  }

  const withoutTrailingSlash = value.replace(/\/+$/, '');
  if (!withoutTrailingSlash) {
    return API_PATH;
  }

  const withSingleApiPath = withoutTrailingSlash.replace(/(?:\/api)+$/i, API_PATH);
  return /\/api$/i.test(withSingleApiPath)
    ? withSingleApiPath
    : `${withSingleApiPath}${API_PATH}`;
}

const apiBaseUrl = normalizeApiBase(process.env.DJ_REQUESTS_API_BASE);
const outputDir = resolve('dist/dj-requests-web/browser');

mkdirSync(outputDir, { recursive: true });
writeFileSync(
  resolve(outputDir, 'runtime-config.js'),
  `window.__DJ_REQUESTS_CONFIG__ = ${JSON.stringify({ apiBaseUrl })};\n`,
  'utf8',
);

console.log(`runtime-config.js escrito con apiBaseUrl=${apiBaseUrl}`);
