import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';

const CONFIG_PATH = join(resolve(dirname(fileURLToPath(import.meta.url)), '..'), 'asset', 'config.yaml');
const MODES = ['browser', 'server'];

/**
 * Where the commands of the application run, as the core `asset/config.yaml` says at `override.runtime`: the file and the key the
 * application reads (`Runtime.mode()`). A config that does not say it, or says another word, is an error.
 */
export function runtimeMode() {
  const mode = YAML.parse(readFileSync(CONFIG_PATH, 'utf8'))?.override?.runtime;
  if (!MODES.includes(mode)) throw new Error(`${CONFIG_PATH} has ${JSON.stringify(mode)} at "override.runtime", which is not one of: ${MODES.join(', ')}.`);
  return mode;
}
