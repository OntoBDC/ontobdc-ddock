#!/usr/bin/env node
/**
 * Vendors the language model that places a message among the commands into public/models/, so the app never loads it
 * from Hugging Face: the files listed in scripts/model-manifest.json, each checked against its sha256.
 *
 * A file already there with the right hash is kept. One that cannot be downloaded, or whose hash is not the manifest's,
 * stops the build: the app is not left with a model it cannot load or a different one.
 *
 * An application whose commands run at the server (`override.runtime` is `server`) reads no message in the browser, so it has no
 * model to vendor: the script says so and ends.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runtimeMode } from './runtime-mode.mjs';

if (runtimeMode() === 'server') {
  console.log('[model] override.runtime is server: the server reads the messages, so there is no model to vendor.');
  process.exit(0);
}

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const manifest = JSON.parse(readFileSync(join(ROOT, 'scripts', 'model-manifest.json'), 'utf8'));
const OUT = join(ROOT, 'public', 'models', manifest.model);

const sha256 = (data) => createHash('sha256').update(data).digest('hex');

async function fetchComplete(url) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      const response = await fetch(url);
      if (!response.ok) {
        const error = new Error(`HTTP ${response.status}`);
        // Asking again does not make a file that is not there appear; a limit of requests or a server that fails passes.
        error.permanent = response.status >= 400 && response.status < 500 && response.status !== 429;
        throw error;
      }
      return Buffer.from(await response.arrayBuffer());
    } catch (error) {
      if (error.permanent || attempt === 5) throw new Error(`Failed to download ${url}: ${error.message}`, { cause: error });
      const delay = 2 ** attempt * 1000;
      console.warn(`[model] download failed (${attempt}/5): ${url}; retrying in ${delay / 1000}s`);
      await new Promise((done) => setTimeout(done, delay));
    }
  }
}

for (const { path, sha256: expected } of manifest.files) {
  const dest = join(OUT, path);
  if (existsSync(dest) && sha256(readFileSync(dest)) === expected) continue;
  console.log(`[model] downloading ${manifest.model}/${path}…`);
  const data = await fetchComplete(`https://huggingface.co/${manifest.model}/resolve/main/${path}`);
  if (sha256(data) !== expected) throw new Error(`${path}: sha256 ${sha256(data)} does not match the manifest`);
  mkdirSync(dirname(dest), { recursive: true });
  writeFileSync(dest, data);
}
console.log(`[model] ${manifest.files.length} files of ${manifest.model} in ${OUT}`);

