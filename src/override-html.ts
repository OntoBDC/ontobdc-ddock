import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parse } from 'yaml';
import type { Plugin, ResolvedConfig } from 'vite';

type ConfigDocument = Record<string, unknown>;

const isDocument = (value: unknown): value is ConfigDocument =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const documentOf = (text: string): ConfigDocument => {
  const value: unknown = parse(text);
  return isDocument(value) ? value : {};
};

/** The keys of the override over the base, key by key; a key the override does not declare stays as it was. */
function overridden(base: ConfigDocument, override: ConfigDocument): ConfigDocument {
  const result: ConfigDocument = { ...base };
  for (const [key, value] of Object.entries(override)) {
    result[key] = isDocument(value) && isDocument(base[key]) ? overridden(base[key], value) : value;
  }
  return result;
}

/** The name of the addon that goes last, from the `override.logo` key of the core config. */
function activeAddon(document: ConfigDocument): string | undefined {
  const override = document['override'];
  const value = isDocument(override) ? override['logo'] : undefined;
  if (value === undefined) return undefined;
  if (typeof value !== 'string' || !value.trim()) throw new Error('The config has no addon name at "override.logo".');
  return value;
}

/** Ascending file-path order, with the named addon moved to the end so it overrides every other source. */
function mergeOrder(paths: string[], active: string | undefined): string[] {
  const sorted = [...paths].sort();
  if (active === undefined) return sorted;
  const named = `/addon/${active}/ddock/asset/config.yaml`;
  const last = sorted.filter((path) => path.includes(named));
  if (last.length === 0) throw new Error(`The config asks for the addon "${active}", which has no ddock/asset/config.yaml.`);
  return [...sorted.filter((path) => !path.includes(named)), ...last];
}

function addonConfigPaths(root: string): string[] {
  const addonRoot = join(root, 'addon');
  if (!existsSync(addonRoot)) return [];
  return readdirSync(addonRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => join(addonRoot, entry.name, 'ddock', 'asset', 'config.yaml'))
    .filter((path) => existsSync(path));
}

function valueAt(document: ConfigDocument, path: string): unknown {
  let value: unknown = document;
  for (const key of path.split('.')) {
    value = isDocument(value) ? value[key] : undefined;
  }
  return value;
}

function textAt(document: ConfigDocument, path: string): string {
  const value = valueAt(document, path);
  if (typeof value !== 'string' || !value.trim()) throw new Error(`The config has no text at "${path}".`);
  return value;
}

/** The core `asset/config.yaml`, with every addon's on top, in ascending file-path order and the named addon last. */
export function composedConfig(root: string): { document: ConfigDocument; logoAddon: string | undefined } {
  const core = documentOf(readFileSync(join(root, 'asset', 'config.yaml'), 'utf-8'));
  const logoAddon = activeAddon(core);
  let document = core;
  for (const path of mergeOrder(addonConfigPaths(root), logoAddon)) {
    document = overridden(document, documentOf(readFileSync(path, 'utf-8')));
  }
  return { document, logoAddon };
}

/** The href of that logo, as a path Vite hashes into `/assets/`, the same way it hashes the core logo. */
export function overrideLogoHref(root: string): string | undefined {
  const { logoAddon } = composedConfig(root);
  if (logoAddon === undefined) return undefined;
  const logo = join(root, 'addon', logoAddon, 'ddock', 'asset', 'logo-system.png');
  return existsSync(logo) ? `/addon/${logoAddon}/ddock/asset/logo-system.png` : undefined;
}

/** The title the runtime writes: `override.title`, then the English `override.subtitle` of the page. */
export function overridePageTitle(root: string): string {
  const { document } = composedConfig(root);
  return `${textAt(document, 'override.title')} · ${textAt(document, 'override.subtitle.en')}`;
}

const escapeHtml = (value: string): string =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function linkRel(tag: string): string | undefined {
  const match = tag.match(/\brel\s*=\s*["']([^"']+)["']/i);
  return match?.[1]?.toLowerCase();
}

function setHref(tag: string, href: string): string {
  if (/\bhref\s*=\s*["'][^"']*["']/i.test(tag)) return tag.replace(/\bhref\s*=\s*["'][^"']*["']/i, `href="${href}"`);
  return tag.replace(/<link\b/i, `<link href="${href}"`);
}

function findLink(html: string, rel: string): { tag: string; index: number } | undefined {
  const tags = html.matchAll(/<link\b[^>]*>/gi);
  for (const match of tags) {
    if (linkRel(match[0]) === rel) return { tag: match[0], index: match.index ?? 0 };
  }
  return undefined;
}

/**
 * The HTML of the page with the tab icons and the title the config asks for. With no addon logo the icon link stays as
 * `index.html` has it. With one, `rel="icon"` and `rel="apple-touch-icon"` point at that logo, so a phone reads it from
 * the first HTML instead of waiting for the runtime swap.
 */
export function transformOverrideHtml(html: string, options: { logoHref?: string; title?: string }): string {
  let result = html;
  if (options.logoHref !== undefined) {
    const icon = findLink(result, 'icon');
    if (icon === undefined) throw new Error('index.html has no <link rel="icon">.');
    result = result.slice(0, icon.index) + setHref(icon.tag, options.logoHref) + result.slice(icon.index + icon.tag.length);
    const apple = findLink(result, 'apple-touch-icon');
    if (apple === undefined) {
      const updatedIcon = findLink(result, 'icon');
      if (updatedIcon === undefined) throw new Error('index.html has no <link rel="icon">.');
      const insertAt = updatedIcon.index + updatedIcon.tag.length;
      result = `${result.slice(0, insertAt)}\n    <link rel="apple-touch-icon" href="${options.logoHref}" />${result.slice(insertAt)}`;
    } else {
      result = result.slice(0, apple.index) + setHref(apple.tag, options.logoHref) + result.slice(apple.index + apple.tag.length);
    }
  }
  if (options.title !== undefined) {
    if (!/<title>[\s\S]*?<\/title>/i.test(result)) throw new Error('index.html has no <title>.');
    result = result.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(options.title)}</title>`);
  }
  return result;
}

function manifestHrefs(html: string): string[] {
  const hrefs: string[] = [];
  for (const match of html.matchAll(/<link\b[^>]*>/gi)) {
    if (linkRel(match[0]) !== 'manifest') continue;
    const href = match[0].match(/\bhref\s*=\s*["']([^"']+)["']/i)?.[1];
    if (href) hrefs.push(href);
  }
  return hrefs;
}

function rewriteManifestIcons(source: string, logoHref: string): string {
  const manifest: unknown = JSON.parse(source);
  if (!isDocument(manifest)) throw new Error('The web manifest is not an object.');
  const icons = manifest['icons'];
  if (icons === undefined) {
    manifest['icons'] = [{ src: logoHref, type: 'image/png' }];
  } else if (!Array.isArray(icons)) {
    throw new Error('The web manifest has "icons" as something other than a list.');
  } else {
    manifest['icons'] = icons.map((icon) => {
      if (!isDocument(icon)) throw new Error('The web manifest has an icon that is not an object.');
      return { ...icon, src: logoHref };
    });
  }
  return `${JSON.stringify(manifest, null, 2)}\n`;
}

function publicFile(root: string, href: string): string | undefined {
  const path = href.replace(/^\//, '');
  const candidates = [join(root, 'public', path), join(root, path)];
  return candidates.find((candidate) => existsSync(candidate));
}

/** Writes the addon logo, the apple touch icon and the title into `index.html` when the config names them. */
export function overrideHtmlPlugin(root: string): Plugin {
  let resolved: ResolvedConfig | undefined;
  return {
    name: 'override-html',
    configResolved(config) {
      resolved = config;
    },
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        const logoHref = overrideLogoHref(root);
        // The title of the page is always the one the runtime writes from the config, so a phone reads it from the first HTML.
        return transformOverrideHtml(html, { logoHref, title: overridePageTitle(root) });
      },
    },
    closeBundle() {
      if (overrideLogoHref(root) === undefined) return;
      if (resolved === undefined) throw new Error('The override HTML plugin has no resolved Vite config.');
      const outDir = resolve(resolved.root, resolved.build.outDir);
      const indexPath = join(outDir, 'index.html');
      if (!existsSync(indexPath)) throw new Error(`The build wrote no ${indexPath}.`);
      const built = readFileSync(indexPath, 'utf-8');
      const icon = findLink(built, 'icon');
      const logoHref = icon?.tag.match(/\bhref\s*=\s*["']([^"']+)["']/i)?.[1];
      if (logoHref === undefined) throw new Error('The built index.html has no <link rel="icon">.');
      const sourceHtml = readFileSync(join(root, 'index.html'), 'utf-8');
      const hrefs = new Set([
        ...manifestHrefs(sourceHtml),
        'manifest.webmanifest',
        'manifest.json',
        'site.webmanifest',
      ]);
      for (const href of hrefs) {
        const fileName = href.replace(/^\//, '');
        const distFile = join(outDir, fileName);
        if (existsSync(distFile)) {
          writeFileSync(distFile, rewriteManifestIcons(readFileSync(distFile, 'utf-8'), logoHref));
          continue;
        }
        const sourceFile = publicFile(root, href);
        if (sourceFile === undefined) continue;
        writeFileSync(distFile, rewriteManifestIcons(readFileSync(sourceFile, 'utf-8'), logoHref));
      }
    },
  };
}
