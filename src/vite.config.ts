import { readFileSync } from 'node:fs';
import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';
import { overrideHtmlPlugin } from './scripts/override-html';

// The build the service worker caches the files of: a new one drops what the old one kept.
const BUILD_ID = Date.now().toString(36);

// The version of the ddock, which the about menu shows: the one of its package.json, read when the application is built.
const DDOCK_VERSION = (JSON.parse(readFileSync(fileURLToPath(new URL('./package.json', import.meta.url)), 'utf-8')) as { version?: unknown }).version;
if (typeof DDOCK_VERSION !== 'string' || !DDOCK_VERSION.trim()) throw new Error('The package.json of the ddock has no version.');

const ROOT = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig({
  plugins: [overrideHtmlPlugin(ROOT)],
  define: { __BUILD_ID__: JSON.stringify(BUILD_ID), __DDOCK_VERSION__: JSON.stringify(DDOCK_VERSION) },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('.', import.meta.url)),
    },
  },
});
