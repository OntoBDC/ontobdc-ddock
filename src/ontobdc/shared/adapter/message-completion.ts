import { splitCommandLine } from '@/ontobdc/shared/adapter/command-line';
import { isCommandLine } from '@/ontobdc/shared/adapter/message-command';
import type { CatalogEntry } from '@/ontobdc/shared/adapter/command-catalog';

/** The key of the commands that are the program's own flags, not a module's. */
const ROOT_MODULE = 'cli';
/** What a person types to ask for the options. */
export const COMPLETION_TRIGGER = '/';

/** One option of the completion: how it is shown, and the words it writes into the message. */
export type Completion = { label: string; detail: string; insert: string };

/**
 * The text before the trigger when the person asked for the options with it, or null when the slash is just a character of the
 * message. It asks for them as the first thing of the message, or after the words of a command.
 */
export function completionPrefix(text: string): string | null {
  if (!text.endsWith(COMPLETION_TRIGGER)) return null;
  const before = text.slice(0, -COMPLETION_TRIGGER.length);
  if (before.trim() === '') return '';
  return /\s$/.test(before) && isCommandLine(before) ? before.trimEnd() : null;
}

/**
 * The options after what was written: with nothing written, the modules of the program and its own flags; after a module
 * (or the program's flags), the flags of the commands that accept all the flags already written, without those.
 *
 * Raises when the catalog is empty, or a module has no entry command to describe it.
 */
export function completionsAfter(prefix: string, catalog: CatalogEntry[]): Completion[] {
  if (catalog.length === 0) throw new Error('The catalog of commands is empty.');
  const program = catalog[0].program;
  const words = splitCommandLine(prefix);
  if (words.length === 0) return modulesOf(catalog, program);
  if (words[0] !== program) throw new Error(`"${words[0]}" is not the program of the catalog, ${program}.`);

  const rest = words.slice(1);
  const modules = new Set(catalog.map((entry) => entry.module));
  const module = rest.length > 0 && rest[0] !== ROOT_MODULE && modules.has(rest[0]) ? rest[0] : ROOT_MODULE;
  const written = module === ROOT_MODULE ? rest : rest.slice(1);
  const commands = catalog.filter((entry) => entry.module === module);
  const accepted = (entry: CatalogEntry): Set<string> => new Set(entry.arguments.flatMap((argument) => argument.accepts));
  const compatible = commands.filter((entry) => written.filter((word) => word.startsWith('-')).every((flag) => accepted(entry).has(flag)));

  const seen = new Set<string>();
  const completions: Completion[] = [];
  for (const entry of compatible) {
    for (const argument of entry.arguments) {
      const key = argument.accepts[0];
      if (seen.has(key) || argument.accepts.some((flag) => written.includes(flag))) continue;
      seen.add(key);
      completions.push({
        label: argument.accepts.join(' | ') + (argument.valued ? ` <${argument.parameter ?? 'value'}>` : ''),
        detail: argument.description,
        insert: key,
      });
    }
  }
  return completions;
}

/** The message after choosing an option: what was written, then the words of the option, ready for the next. */
export function applyCompletion(prefix: string, completion: Completion): string {
  return `${prefix === '' ? '' : `${prefix} `}${completion.insert} `;
}

function modulesOf(catalog: CatalogEntry[], program: string): Completion[] {
  const completions: Completion[] = [];
  const modules = [...new Set(catalog.map((entry) => entry.module))].filter((module) => module !== ROOT_MODULE);
  for (const module of modules) {
    const entry = catalog.find((candidate) => candidate.module === module && [ 'base', module, `${module}_base` ].includes(candidate.id));
    if (!entry) throw new Error(`The module "${module}" has no entry command, with id base, ${module} or ${module}_base.`);
    completions.push({ label: module, detail: entry.description, insert: `${program} ${module}` });
  }
  for (const entry of catalog.filter((candidate) => candidate.module === ROOT_MODULE)) {
    for (const argument of entry.arguments) {
      completions.push({ label: argument.accepts.join(' | '), detail: argument.description, insert: `${program} ${argument.accepts[0]}` });
    }
  }
  return completions;
}
