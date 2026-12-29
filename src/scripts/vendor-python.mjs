#!/usr/bin/env node
/**
 * Vendors the in-browser Python runtime into public/python/ so the app never
 * loads Python from a CDN:
 *
 *   public/python/pyodide/   Pyodide core + the Pyodide-built packages listed in
 *                            python/manifest.json (and their dependencies)
 *   public/python/wheels/    the manifest's wheels: pure-Python pins from PyPI,
 *                            `urlWheels` (downloaded, sha256-checked) and
 *                            `localWheels` (copied from this repository)
 *   public/python/wheels.json  the wheel file names, installed in this order
 *
 * The Pyodide distribution comes from its GitHub release tarball, checked against
 * the manifest's `pyodideSha256` and unpacked into ~/.cache/ontobdc-ddock/pyodide,
 * out of this folder so that replacing it (`ontobdc ddock --update`) does not
 * download Pyodide again. A runtime already vendored for the manifest's Pyodide
 * (its version, hash and packages) is not vendored again, with or without
 * `--force`, so a build in a container finds what the build of the host left.
 * Re-running is a no-op while the manifest is unchanged, unless `--force` is given.
 *
 * An application whose commands run at the server (`override.runtime` is `server`) has no Python in the browser: there is nothing
 * to vendor, and the script says so and ends.
 */
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync, copyFileSync, readdirSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';
import { buildLocalWheels } from './local-wheels.mjs';
import { runtimeMode } from './runtime-mode.mjs';

if (runtimeMode() === 'server') {
  console.log('[python] override.runtime is server: the browser has no Python, so there is no runtime to vendor.');
  process.exit(0);
}

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const MANIFEST_PATH = join(ROOT, 'python', 'manifest.json');
// Where the versions of the Python packages are pinned: the file the environment names, else the `system.obdc` next to `src`.
const SYSTEM_PATH = process.env.SYSTEM_OBDC_PATH ?? join(ROOT, '..', 'system.obdc');
const OUT = join(ROOT, 'public', 'python');
const CACHE = join(ROOT, '.cache');
// Pyodide is ~350 MB to download and ~430 MB unpacked, so it is not kept in `src`: `ontobdc ddock --update` replaces the whole of `src`,
// `.cache` with it, and a cache there would be downloaded again at every update. This one belongs to the person, and is shared by
// every checkout of the machine.
const PYODIDE_CACHE = join(homedir(), '.cache', 'ontobdc-ddock', 'pyodide');
const STAMP = join(OUT, '.stamp');
const RUNTIME_STAMP = join(OUT, 'pyodide.stamp');
const FORCE = process.argv.includes('--force');
// The loader's files; which of the asm wrappers exists depends on the Pyodide version.
const CORE_FILES = ['pyodide.mjs', 'pyodide.asm.js', 'pyodide.asm.mjs', 'pyodide.asm.wasm', 'python_stdlib.zip', 'pyodide-lock.json'];

const sha256 = (data) => createHash('sha256').update(data).digest('hex');
const normalize = (name) => name.toLowerCase().replace(/[-_.]+/g, '-');

/**
 * The versions `system.obdc` pins for the Python packages, by name. The pins are optional: a checkout with no
 * `system.obdc` next to `src` (this repository on its own) has none, and the manifest stands as it is. A file the
 * environment names (`SYSTEM_OBDC_PATH`) has to be there: naming one that is not is a mistake, not an absence.
 */
function readPinnedPythonVersions() {
  if (!existsSync(SYSTEM_PATH)) {
    if (process.env.SYSTEM_OBDC_PATH) throw new Error(`system.obdc was not found for Python dependency pinning: ${SYSTEM_PATH}`);
    return new Map();
  }
  const system = YAML.parse(readFileSync(SYSTEM_PATH, 'utf8'));
  const deps = system?.python?.dep;
  if (!Array.isArray(deps)) return new Map();
  return new Map(
    deps
      .filter((entry) => typeof entry?.name === 'string' && typeof entry?.version === 'string')
      .map((entry) => [normalize(entry.name), entry.version]),
  );
}

function syncManifestWithSystem(manifest, pinned) {
  const unresolved = new Set(pinned.keys());
  const wheels = (manifest.wheels ?? []).map((spec) => {
    const [name] = String(spec).split('==', 1);
    const key = normalize(name);
    if (!pinned.has(key)) return spec;
    unresolved.delete(key);
    return `${name}==${pinned.get(key)}`;
  });
  const localWheels = (manifest.localWheels ?? []).map((entry) => {
    const key = normalize((entry.name ?? basename(entry.file ?? '').split('-')[0] ?? '').trim());
    if (!pinned.has(key)) return entry;
    unresolved.delete(key);
    return { ...entry, pypi: `${key}==${pinned.get(key)}` };
  });
  if (unresolved.size) {
    throw new Error(
      `python/manifest.json does not mirror the Python dependencies pinned in system.obdc: ${[...unresolved].sort().join(', ')}`,
    );
  }
  return { ...manifest, wheels, localWheels };
}

const manifestText = readFileSync(MANIFEST_PATH, 'utf8');
const pinnedPythonVersions = readPinnedPythonVersions();
const manifest = syncManifestWithSystem(JSON.parse(manifestText), pinnedPythonVersions);
// The wheels of this project's own packages are built from their source when it is found.
const built = buildLocalWheels(manifest, { force: FORCE });
/** The parts of an addon the Python runtime reads: a folder it has when the marker is there, and the files of it that are read. */
const ADDON_PARTS = [
  // Its Python code, where OntoBDC finds its capabilities and machines.
  { folder: 'ontobdc', marker: '__init__.py', extension: '.py' },
  // The ways of asking for its commands, which the assistant reads with the ones of the usage ontology.
  { folder: 'ontology/usage', marker: 'interpretation.ttl', extension: '.ttl' },
];

/**
 * What the Python runtime reads of the addons of the workspace: for each addon folder (`addon/<name>`) that has any of
 * `ADDON_PARTS`, its files, by the path inside the addon. The browser writes them in the runtime at the same paths.
 */
function readAddonSources() {
  const addons = new Map();
  const base = join(ROOT, 'addon');
  if (!existsSync(base)) return addons;
  for (const name of readdirSync(base).sort()) {
    const files = [];
    const walk = (directory, prefix, extension) => {
      for (const entry of readdirSync(directory).sort()) {
        if (entry === '__pycache__') continue;
        const path = join(directory, entry);
        if (statSync(path).isDirectory()) walk(path, `${prefix}${entry}/`, extension);
        else if (entry.endsWith(extension)) files.push({ file: `${prefix}${entry}`, path });
      }
    };
    for (const { folder, marker, extension } of ADDON_PARTS) {
      const directory = join(base, name, folder);
      if (existsSync(join(directory, marker))) walk(directory, `${folder}/`, extension);
    }
    if (files.length > 0) addons.set(name, files);
  }
  return addons;
}
const addonSources = readAddonSources();
const addonsHash = [...addonSources].map(([name, files]) => [name, files.map(({ file, path }) => [file, sha256(readFileSync(path))])]);

// The committed local wheels are pinned by sha256 in the manifest; the built ones, by the hash of their source.
const stamp = sha256(JSON.stringify(manifest) + JSON.stringify([...built].map(([name, { hash }]) => [name, hash])) + JSON.stringify(addonsHash));

/**
 * The stamp only says what was vendored, not that it is still there: a cleaned
 * public directory leaves it behind, so trusting it alone answers URLs of
 * missing wheels with the index page and the browser fails on a bad zip.
 */
function vendored() {
  try {
    const wheels = JSON.parse(readFileSync(join(OUT, 'wheels.json'), 'utf8'));
    const runtime = readdirSync(join(OUT, 'pyodide'));
    return existsSync(join(OUT, 'cache.json'))
      && runtime.some((file) => file.endsWith('.wasm'))
      && wheels.every((file) => existsSync(join(OUT, 'wheels', file)));
  } catch {
    return false;
  }
}

if (!FORCE && existsSync(STAMP) && readFileSync(STAMP, 'utf8') === stamp && vendored()) {
  console.log('[python] runtime already vendored');
  process.exit(0);
}

async function fetchComplete(url, decode) {
  for (let attempt = 1; attempt <= 5; attempt++) {
    try {
      const response = await fetch(url, {
        redirect: 'follow',
        headers: { Connection: 'close' },
        signal: AbortSignal.timeout(300_000),
      });
      if (!response.ok) {
        await response.body?.cancel();
        const error = new Error(`GET ${url} → ${response.status}`);
        error.permanent = response.status >= 400 && response.status < 500 && ![408, 429].includes(response.status);
        throw error;
      }
      return await decode(response);
    } catch (error) {
      if (error.permanent || attempt === 5) throw new Error(`Failed to download ${url}: ${error.message}`, { cause: error });
      const delay = 1000 * 2 ** (attempt - 1);
      console.warn(`[python] download failed (${attempt}/5): ${url}; retrying in ${delay / 1000}s`);
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
}

/**
 * Downloads `url` into `dest` unless `dest` is already there (and, given `expected`, has that sha256). What is downloaded is
 * checked against `expected` before it is written. `announcement` is said when there is something to download.
 */
async function download(url, dest, expected, announcement) {
  if (existsSync(dest) && (!expected || sha256(readFileSync(dest)) === expected)) return;
  if (announcement) console.log(announcement);
  const data = await fetchComplete(url, async (response) => Buffer.from(await response.arrayBuffer()));
  const actual = sha256(data);
  if (expected && actual !== expected) throw new Error(`${basename(dest)}: sha256 ${actual} does not match the manifest, which has ${expected}`);
  writeFileSync(dest, data);
}

/**
 * Unpacks a `.tar.bz2` into `destination`. When `tar` fails, the error says what `tar` said: left to inherit the output of the
 * build, its message is not part of the error that is thrown, which would say only that it exited.
 */
function extract(archive, destination) {
  const result = spawnSync('tar', ['-xjf', archive, '-C', destination], { encoding: 'utf8' });
  if (result.error) throw new Error(`tar could not run to extract ${archive}: ${result.error.message}`, { cause: result.error });
  if (result.status !== 0) {
    const ended = result.signal ? `killed by ${result.signal}` : `exit ${result.status}`;
    throw new Error(`tar could not extract ${archive} into ${destination} (${ended}): ${result.stderr.trim()}`);
  }
  if (result.stderr) process.stderr.write(result.stderr);
}

/**
 * Whether `public/python/pyodide` already has the runtime that `stamp` stands for: its stamp is there, and so is every file it lists.
 * A build in a container, which sees the `src` that the host built, is then spared the tarball.
 */
function runtimeVendored(stamp) {
  try {
    const recorded = JSON.parse(readFileSync(RUNTIME_STAMP, 'utf8'));
    return recorded.stamp === stamp && recorded.files.every((file) => existsSync(join(OUT, 'pyodide', file)));
  } catch {
    return false;
  }
}

async function vendorPyodide() {
  const version = manifest.pyodide;
  const expected = manifest.pyodideSha256;
  if (!expected) throw new Error(`python/manifest.json has no "pyodideSha256": the sha256 of pyodide-${version}.tar.bz2, which the download is checked against`);
  const runtimeStamp = sha256(JSON.stringify([version, expected, manifest.pyodidePackages]));
  if (runtimeVendored(runtimeStamp)) {
    console.log(`[python] Pyodide ${version} already vendored`);
    return;
  }
  rmSync(RUNTIME_STAMP, { force: true });

  // A folder that was extracted whole says so, with the hash of the tarball it came from: one that only has the lock file
  // may be what an extraction that failed half way left. The tarball is no longer needed then, and is not kept.
  const staging = join(PYODIDE_CACHE, `pyodide-${version}`);
  const extracted = join(staging, '.extracted');
  if (!existsSync(extracted) || readFileSync(extracted, 'utf8') !== expected) {
    mkdirSync(PYODIDE_CACHE, { recursive: true });
    const tarball = join(PYODIDE_CACHE, `pyodide-${version}.tar.bz2`);
    await download(
      `https://github.com/pyodide/pyodide/releases/download/${version}/pyodide-${version}.tar.bz2`,
      tarball,
      expected,
      `[python] downloading Pyodide ${version} (~350 MB) into ${PYODIDE_CACHE}, once for every build of this machine…`,
    );
    rmSync(staging, { recursive: true, force: true });
    mkdirSync(staging, { recursive: true });
    console.log('[python] extracting Pyodide…');
    extract(tarball, staging);
    writeFileSync(extracted, expected);
    rmSync(tarball);
  }
  const dist = join(staging, 'pyodide');

  // Every requested package plus its transitive dependencies, as the lock file names them.
  const lock = JSON.parse(readFileSync(join(dist, 'pyodide-lock.json'), 'utf8')).packages;
  const byName = new Map(Object.entries(lock).map(([name, info]) => [normalize(name), info]));
  const wanted = new Set();
  const visit = (name) => {
    const key = normalize(name);
    if (wanted.has(key)) return;
    const info = byName.get(key);
    if (!info) throw new Error(`Pyodide ${version} has no package "${name}"`);
    wanted.add(key);
    (info.depends ?? []).forEach(visit);
  };
  manifest.pyodidePackages.forEach(visit);

  const target = join(OUT, 'pyodide');
  mkdirSync(target, { recursive: true });
  const files = [...CORE_FILES.filter((file) => existsSync(join(dist, file))), ...[...wanted].map((key) => byName.get(key).file_name)];
  for (const file of files) copyFileSync(join(dist, file), join(target, file));
  writeFileSync(RUNTIME_STAMP, JSON.stringify({ stamp: runtimeStamp, files }));
  console.log(`[python] Pyodide core + ${wanted.size} packages`);
}

/** Downloads the pure-Python wheel of `name==version` from PyPI, checks its hash, and puts it in `target`; returns its file name. */
async function vendorFromPypi(spec, target) {
  const [name, version] = spec.split('==');
  const metadata = join(CACHE, `pypi-${normalize(name)}-${version}.json`);
  const release = existsSync(metadata)
    ? JSON.parse(readFileSync(metadata, 'utf8'))
    : await fetchComplete(`https://pypi.org/pypi/${name}/${version}/json`, (response) => response.json());
  writeFileSync(metadata, JSON.stringify(release));
  const wheel = release.urls.find((u) => u.packagetype === 'bdist_wheel' && u.filename.endsWith('-none-any.whl'));
  if (!wheel) throw new Error(`PyPI has no pure-Python wheel for ${spec}`);
  const cached = join(CACHE, wheel.filename);
  await download(wheel.url, cached, wheel.digests.sha256);
  copyFileSync(cached, join(target, wheel.filename));
  return wheel.filename;
}

/** The wheels built from the source on disk: they keep the version of the source, so the browser must not keep them. */
const mutableWheels = [];

async function vendorWheels() {
  const target = join(OUT, 'wheels');
  mkdirSync(target, { recursive: true });
  const files = [];
  for (const spec of manifest.wheels) files.push(await vendorFromPypi(spec, target));
  for (const { url, sha256: expected } of manifest.urlWheels ?? []) {
    const file = basename(new URL(url).pathname);
    const cached = join(CACHE, file);
    await download(url, cached, expected);
    copyFileSync(cached, join(target, file));
    const actual = sha256(readFileSync(join(target, file)));
    if (actual !== expected) throw new Error(`${file}: sha256 ${actual} does not match the manifest`);
    files.push(file);
  }
  // Each package of this project comes from the first of: its source on disk (built above),
  // the release pinned in `pypi` (`name==version`, when it is published), the wheel committed here.
  for (const { file: source, sha256: expected, pypi } of manifest.localWheels ?? []) {
    const name = basename(source).split('-')[0];
    if (built.has(name)) {
      // Built from the source on disk, so it has no pinned hash.
      const wheel = built.get(name).path;
      copyFileSync(wheel, join(target, basename(wheel)));
      files.push(basename(wheel));
      mutableWheels.push(basename(wheel));
      continue;
    }
    if (pypi) {
      files.push(await vendorFromPypi(pypi, target));
      continue;
    }
    const file = basename(source);
    copyFileSync(join(ROOT, source), join(target, file));
    if (sha256(readFileSync(join(target, file))) !== expected) throw new Error(`${file}: sha256 does not match the manifest`);
    files.push(file);
  }
  writeFileSync(join(OUT, 'wheels.json'), JSON.stringify(files, null, 2));
  console.log(`[python] ${files.length} wheels`);
}

/** Copies what the Python runtime reads of the addons into `public/python/addons`, and lists their files in `addons.json`, by addon. */
function vendorAddons() {
  const target = join(OUT, 'addons');
  rmSync(target, { recursive: true, force: true });
  const listed = {};
  for (const [name, files] of addonSources) {
    for (const { file, path } of files) {
      mkdirSync(dirname(join(target, name, file)), { recursive: true });
      copyFileSync(path, join(target, name, file));
    }
    listed[name] = files.map(({ file }) => file);
  }
  writeFileSync(join(OUT, 'addons.json'), JSON.stringify(listed, null, 2));
  console.log(`[python] ${addonSources.size} addons with Python code or ways of asking`);
}

// Keep the public directory and its watched files in place. Removing the tree
// while Vite runs can leave its public-file index stale (JSON URLs then serve
// index.html). Only invalidate the completion stamp while refreshing assets.
rmSync(STAMP, { force: true });
mkdirSync(OUT, { recursive: true });
mkdirSync(CACHE, { recursive: true });
if (process.argv.includes('--wheels-only')) {
  // Refreshes only the wheels (not Pyodide, which is large); leaves the stamp cleared so the next full run completes.
  await vendorWheels();
  process.exit(0);
}
await vendorPyodide();
await vendorWheels();
vendorAddons();
writeFileSync(join(OUT, 'packages.json'), JSON.stringify(manifest.pyodidePackages, null, 2));
// What the service worker of the browser needs to know to keep the runtime: its version, and the files it must not keep.
writeFileSync(join(OUT, 'cache.json'), JSON.stringify({ pyodide: manifest.pyodide, mutable: mutableWheels }, null, 2));
writeFileSync(STAMP, stamp);
console.log(`[python] vendored into ${OUT} (${readdirSync(join(OUT, 'pyodide')).length} runtime files)`);
