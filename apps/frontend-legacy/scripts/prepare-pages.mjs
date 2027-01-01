import { copyFileSync, existsSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const appRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const distDir = resolve(appRoot, 'dist');
const indexPath = resolve(distDir, 'index.html');

if (!existsSync(indexPath)) {
  console.error('[pages] dist/index.html is missing; run vite build first.');
  process.exit(1);
}

// GitHub Pages has no SPA rewrite toggle. Serving the app shell as 404.html lets
// BrowserRouter take over deep links such as /<repo>/query or /<repo>/oier/123.
copyFileSync(indexPath, resolve(distDir, '404.html'));

// Avoid Jekyll processing; harmless if Pages is already serving the artifact directly.
writeFileSync(resolve(distDir, '.nojekyll'), '');

console.log('[pages] wrote dist/404.html and dist/.nojekyll');
