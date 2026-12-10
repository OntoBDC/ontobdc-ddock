import { Config } from '@/ontobdc/shared/adapter/config';

/** Where the commands of the application run. */
export type RuntimeMode = 'browser' | 'server';

const MODES: readonly string[] = ['browser', 'server'];

/**
 * Where the commands of the application run, as its system declares it at `override.runtime` of the config:
 *
 * - `browser`: in the Python of the browser (Pyodide), and in the projects of a server when the person logs in.
 * - `server`: the browser has no Python, so every command, and what the Python answers of itself (the messages of the
 *   ontology, the versions of the packages), is asked of the server of the system, in a project of it.
 *
 * A system has to say it: a config that does not, or that says another word, is an error.
 */
export class Runtime {
  static mode(): RuntimeMode {
    const mode = Config.text('override.runtime');
    if (!MODES.includes(mode)) throw new Error(`The config has "${mode}" at "override.runtime", which is not one of: ${MODES.join(', ')}.`);
    return mode as RuntimeMode;
  }

  static isServer(): boolean {
    return Runtime.mode() === 'server';
  }
}
