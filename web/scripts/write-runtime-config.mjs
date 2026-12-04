import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const raw = process.env.DJ_REQUESTS_API_BASE?.trim() || '/api';
const apiBaseUrl = raw.replace(/\/+$/, '') || '/api';
const outputDir = resolve('dist/dj-requests-web/browser');

mkdirSync(outputDir, { recursive: true });
writeFileSync(
  resolve(outputDir, 'runtime-config.js'),
  `window.__DJ_REQUESTS_CONFIG__ = ${JSON.stringify({ apiBaseUrl })};\n`,
  'utf8',
);

console.log(`runtime-config.js escrito con apiBaseUrl=${apiBaseUrl}`);
