#!/usr/bin/env node
/**
 * Vendors the language model that places a message among the commands into public/models/, so the app never loads it
 * from Hugging Face: the files listed in scripts/model-manifest.json, each checked against its sha256.
 *
 * A file already there with the right hash is kept. One that cannot be downloaded, or whose hash is not the manifest's,
 * stops the build: the app is not left with a model it cannot load or a different one.
 *
 * A file the manifest says in more than one part (its `parts`) is written as `<path>.part0`, `<path>.part1`, …, of the same
 * size but the last, and not whole: the site of the application is a git repository, which refuses a file over 100 MB, and the
 * model is bigger. The application joins the parts (src/ontobdc/assistant/adapter/intent-matcher.ts). A part over 50 MB, which
 * GitHub warns of, is an error: the manifest has to say more parts.
 *
 * An application whose commands run at the server (`override.runtime` is `server`) reads no message in the browser, so it has no
 * model to vendor: the script says so and ends.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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

/** The largest part a file is written in: GitHub warns of a file over 50 MB, and refuses one over 100 MB. */
const PART_LIMIT = 50 * 1024 * 1024;

/** The paths a file of the manifest is written at: its own, or one for each of its parts. */
const writtenPaths = (path, parts) => (parts === 1 ? [path] : Array.from({ length: parts }, (_, index) => `${path}.part${index}`));

/** The content of the file as written, or null when a path of it is not there. */
function written(path, parts) {
  const paths = writtenPaths(path, parts).map((part) => join(OUT, part));
  if (!paths.every((part) => existsSync(part))) return null;
  return Buffer.concat(paths.map((part) => readFileSync(part)));
}

for (const { path, sha256: expected, parts } of manifest.files) {
  if (!Number.isInteger(parts) || parts < 1) throw new Error(`scripts/model-manifest.json: ${path} has ${JSON.stringify(parts)} at "parts", which is not a whole number from 1 up.`);
  const kept = written(path, parts);
  if (kept && sha256(kept) === expected) continue;
  console.log(`[model] downloading ${manifest.model}/${path}…`);
  const data = await fetchComplete(`https://huggingface.co/${manifest.model}/resolve/main/${path}`);
  if (sha256(data) !== expected) throw new Error(`${path}: sha256 ${sha256(data)} does not match the manifest`);
  const size = Math.ceil(data.length / parts);
  if (size > PART_LIMIT) throw new Error(`${path} has ${data.length} bytes: in ${parts} parts, each is over ${PART_LIMIT}. Raise its "parts" in scripts/model-manifest.json.`);
  const dest = join(OUT, path);
  mkdirSync(dirname(dest), { recursive: true });
  writtenPaths(path, parts).forEach((part, index) => writeFileSync(join(OUT, part), data.subarray(index * size, (index + 1) * size)));
  // The whole file an earlier vendoring wrote would go to the site with the parts, and be refused there.
  if (parts > 1 && existsSync(dest)) rmSync(dest);
}
console.log(`[model] ${manifest.files.length} files of ${manifest.model} in ${OUT}`);

