import { parse, stringify } from 'yaml';
import source from '@/asset/config.yaml?raw';
import coreLogo from '@/asset/logo-system.png';

/** The name in the header of the shell: the plain part, the coloured one and its colour. */
export type Brand = {
  plain: string;
  colored: string;
  color: string;
};

/** The brand of the shell that owns this code, for the keys the config does not declare. */
const ontobdcBrand: Brand = { plain: 'Onto', colored: 'BDC', color: '#00c8e8' };

type ConfigDocument = Record<string, unknown>;

/** The config files of the addons; each one overrides only the keys it declares. */
const addonSources = import.meta.glob<string>('@/addon/*/ddock/asset/config.yaml', {
  query: '?raw',
  import: 'default',
  eager: true,
});

/** The logos of the addons, so the one named by `override.logo` can replace the core logo. */
const addonLogos = import.meta.glob<string>('@/addon/*/ddock/asset/logo-system.png', {
  query: '?url',
  import: 'default',
  eager: true,
});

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

let loaded: ConfigDocument | undefined;

/** The name of the addon that goes last, from the `override.logo` key of the core config. */
function activeAddon(document: ConfigDocument): string | undefined {
  const override = document['override'];
  const value = isDocument(override) ? override['logo'] : undefined;
  if (value === undefined) return undefined;
  if (typeof value !== 'string' || !value.trim()) throw new Error('The config has no addon name at "override.logo".');
  return value;
}

/** The names of the addons whose command rewriters run, from the `override.command` key of the core config: a list, or a single name. */
function commandAddons(document: ConfigDocument): string[] {
  const override = document['override'];
  const value = isDocument(override) ? override['command'] : undefined;
  if (value === undefined) return [];
  const names = Array.isArray(value) ? value : [value];
  if (names.some((name) => typeof name !== 'string' || !name.trim())) throw new Error('The config has no addon name at "override.command".');
  return names as string[];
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

/** The core config, and the addon it names to be merged last; both come from the core file, never from an addon. */
const core = documentOf(source);
const activeAddonName = activeAddon(core);
const commandAddonNames = commandAddons(core);

/** The core `asset/config.yaml`, with every addon's on top, in ascending file-path order and the named addon last. */
function config(): ConfigDocument {
  if (loaded === undefined) {
    let value = core;
    for (const path of mergeOrder(Object.keys(addonSources), activeAddonName)) {
      value = overridden(value, documentOf(addonSources[path]));
    }
    loaded = value;
  }
  return loaded;
}

function valueAt(path: string): unknown {
  let value: unknown = config();
  for (const key of path.split('.')) {
    value = isDocument(value) ? value[key] : undefined;
  }
  return value;
}

function brandAt(path: string, fallback: string): string {
  const value = valueAt(path);
  if (value === undefined) return fallback;
  if (typeof value !== 'string' || !value.trim()) throw new Error(`The config has no text at "${path}".`);
  return value;
}

/** The values of `asset/config.yaml` with the addons' on top — the one named by `override.logo` last — asked by their dotted path: `server.url`. */
export class Config {
  /** The text at the path; it has to be there and not be blank. */
  static text(path: string): string {
    const value = valueAt(path);
    if (typeof value !== 'string' || !value.trim()) throw new Error(`The config has no text at "${path}".`);
    return value;
  }

  /**
   * The application the ddock runs as: its name, and its version (`version`, which `ontobdc ddock --update` copies from the `system.obdc` of the
   * application). The name is `name`, which `ontobdc ddock --update` copies from the `system.obdc` of the application when it has one, and
   * `override.title`, the title of the page, when the config has no `name`. The ddock alone, with no application on it, declares no version, and then it is none.
   */
  static application(): { name: string; version: string } | null {
    const version = valueAt('version');
    if (version === undefined) return null;
    if (typeof version !== 'string' || !version.trim()) throw new Error('The config has no text at "version".');
    const name = valueAt('name');
    if (name === undefined) return { name: Config.text('override.title'), version };
    if (typeof name !== 'string' || !name.trim()) throw new Error('The config has no text at "name".');
    return { name, version };
  }

  /** The text of the path in the language: the path holds a text for each language (`override.subtitle`), and the one of the language has to be there and not be blank. */
  static localized(path: string, language: string): string {
    const texts = valueAt(path);
    if (!isDocument(texts)) throw new Error(`The config has no texts at "${path}".`);
    const text = texts[language];
    if (typeof text !== 'string' || !text.trim()) throw new Error(`The config has no text at "${path}.${language}".`);
    return text;
  }

  /** The number at the path; it has to be there and be a number. */
  static number(path: string): number {
    const value = valueAt(path);
    if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error(`The config has no number at "${path}".`);
    return value;
  }

  /** The list of texts at the path; it has to be there, not be empty, and hold no blank text. */
  static strings(path: string): string[] {
    const value = valueAt(path);
    if (!Array.isArray(value) || value.length === 0 || value.some((item) => typeof item !== 'string' || !item.trim())) {
      throw new Error(`The config has no list of texts at "${path}".`);
    }
    return value as string[];
  }

  /**
   * The text the config gives to a placeholder of a message, in the language: `lang.<name>.<language>`; it has to be
   * there and not be blank.
   */
  static lang(name: string, language: string): string {
    const texts = valueAt(`lang.${name}`);
    if (!isDocument(texts)) throw new Error(`The config has no texts at "lang.${name}".`);
    const text = texts[language];
    if (typeof text !== 'string' || !text.trim()) throw new Error(`The config has no text at "lang.${name}.${language}".`);
    return text;
  }

  /**
   * The word the application calls a thing by, with the articles it is used with, in the language: `lang.<name>.<language>`, a record
   * with a text for each of the forms the messages write (`the_kind`, `of_the_kind`, `a_kind`…). The brand gives them, because the
   * article follows the gender of the word and the application does not know it. A form has to be there; only `o`, the
   * vowel of the gender, may be blank, as it is in English.
   */
  static noun(name: string, language: string, forms: readonly string[], blankAllowed: readonly string[]): Record<string, string> {
    const record = valueAt(`lang.${name}.${language}`);
    if (!isDocument(record)) throw new Error(`The config has no forms at "lang.${name}.${language}".`);
    const result: Record<string, string> = {};
    for (const form of forms) {
      const text = record[form];
      if (typeof text !== 'string' || (!text.trim() && !blankAllowed.includes(form))) {
        throw new Error(`The config has no text at "lang.${name}.${language}.${form}".`);
      }
      result[form] = text;
    }
    return result;
  }

  /** The URL at the path; it has to be there and to be an absolute http or https address. */
  static url(path: string): string {
    const value = valueAt(path);
    if (typeof value !== 'string' || !value.trim()) throw new Error(`The config has no URL at "${path}".`);
    let url: URL;
    try {
      url = new URL(value);
    } catch {
      throw new Error(`The config has an invalid URL at "${path}".`);
    }
    if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new Error(`The config URL at "${path}" is not http or https.`);
    return value;
  }

  /** The brand of `metadata.brand`; it falls back to the OntoBDC one, key by key. */
  static brand(): Brand {
    return {
      plain: brandAt('metadata.brand.plain', ontobdcBrand.plain),
      colored: brandAt('metadata.brand.colored', ontobdcBrand.colored),
      color: brandAt('metadata.brand.color', ontobdcBrand.color),
    };
  }

  /**
   * What the config declares for the containers, as the body of the `--config` the commands that refresh or check a container are
   * given: the config reduced to the `constraint` mapping and the `machine_packages` list, in YAML. A config that declares none gives
   * them empty, which is what the container is brought to as well: it holds what the config declares, no more.
   */
  static containerBody(): string {
    const constraint = valueAt('constraint');
    if (constraint !== undefined && !isDocument(constraint)) throw new Error('The config has "constraint" as something other than a mapping.');
    const packages = valueAt('machine_packages');
    if (packages !== undefined && (!Array.isArray(packages) || !packages.every((name) => typeof name === 'string' && name.trim()))) {
      throw new Error('The config has "machine_packages" as something other than a list of package names.');
    }
    return stringify({ constraint: constraint ?? {}, machine_packages: packages ?? [] });
  }

  /** The addons, in order, whose `plugin/command` rewriters change the commands before they run. */
  static commandAddons(): string[] {
    return [...commandAddonNames];
  }

  /** The URL of `asset/logo-system.png`: the addon's own, when the addon named by `override.logo` has one; the core one otherwise. */
  static logo(): string {
    if (activeAddonName === undefined) return coreLogo;
    const named = `/addon/${activeAddonName}/ddock/asset/logo-system.png`;
    const path = Object.keys(addonLogos).find((key) => key.includes(named));
    return path === undefined ? coreLogo : addonLogos[path];
  }
}
