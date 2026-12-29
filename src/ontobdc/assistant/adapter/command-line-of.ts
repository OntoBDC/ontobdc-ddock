import type { CatalogEntry } from '@/ontobdc/shared/adapter/command-catalog';

/** The key of the commands that are the program's own flags, not a module's. */
const ROOT_MODULE = 'cli';

/** A flag as the name of a `{placeholder}`: leading dashes gone, a hyphen as `_`, so `{clear}` is a value still to say. */
function placeholderOf(flag: string): string {
  const name = flag.replace(/^-+/, '').replace(/-/g, '_').trim();
  return /^[A-Za-z_]+$/.test(name) ? name : '';
}

/**
 * The line that names a catalog command: the program, the module when it has one, and each required flag.
 * A required value the person still has to say stays as `{name}`. When the catalog does not name that value, the flag does.
 */
export function commandLineOf(entry: CatalogEntry): string {
  if (!entry.program?.trim()) throw new Error('A catalog command has no program.');
  if (!entry.module?.trim()) throw new Error(`The catalog command ${entry.id} has no module.`);
  if (!entry.id?.trim()) throw new Error('A catalog command has no id.');
  const words = [entry.program];
  if (entry.module !== ROOT_MODULE) words.push(entry.module);
  for (const argument of entry.arguments) {
    if (argument.optional) continue;
    const flag = argument.accepts[0];
    if (!flag?.trim()) throw new Error(`The catalog command ${entry.id} has a required argument with no flag.`);
    words.push(flag);
    if (argument.valued) {
      const name = argument.parameter?.trim() || placeholderOf(flag);
      if (!name) throw new Error(`The catalog command ${entry.id} asks for a value and does not name it.`);
      words.push(`{${name}}`);
    }
  }
  return words.join(' ');
}
