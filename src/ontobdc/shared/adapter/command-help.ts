import type { Json } from '@/ontobdc/shared/domain/model/command-execution';

/** One command of a help: how it is typed, and what it does. */
export type HelpEntry = { usage: string; description: string };

/** The help of a program or of one of its modules: the command it is the help of, such as `ontobdc container`, and its commands. */
export type CommandHelp = { command: string; entries: HelpEntry[] };

/** The commands of this module are the flags of the program itself (`ontobdc --help`): it is not typed. */
const ROOT_MODULE = 'cli';

type Record_ = { [key: string]: Json };

const isRecord = (value: Json | undefined): value is Record_ =>
  value !== null && value !== undefined && typeof value === 'object' && !Array.isArray(value);

function textIn(record: Record_, key: string): string {
  const value = record[key];
  if (typeof value !== 'string' || !value.trim()) throw new Error(`A command of the help has no ${key}: ${JSON.stringify(record)}.`);
  return value;
}

/** An argument as the terminal writes it: `--create <value>`, `{--help|-h}`, `[--root <value>]`, `--entity [<value>]`. */
function argumentForm(argument: Json): string {
  if (!isRecord(argument) || !Array.isArray(argument.accepts) || argument.accepts.length === 0) {
    throw new Error(`An argument of the help has no flag: ${JSON.stringify(argument)}.`);
  }
  const flags = argument.accepts.join('|');
  let form = flags;
  if (argument.valued === true) form += argument.value_optional === true ? ' [<value>]' : ' <value>';
  if (argument.accepts.length > 1) form = `{${form}}`;
  return argument.optional === true ? `[${form}]` : form;
}

/** The program and the module as they are typed. */
const typedName = (entry: Record_): string => {
  const module = textIn(entry, 'module');
  return module === ROOT_MODULE ? textIn(entry, 'program') : `${textIn(entry, 'program')} ${module}`;
};

/** The help of a program: the modules it has, each with what it is, such as `ontobdc container`. */
function programHelp(usage: string, modules: Record_): CommandHelp {
  const [program] = usage.trim().split(/\s+/);
  return { command: program, entries: Object.keys(modules).map((module) => ({ usage: `${program} ${module}`, description: textIn(modules, module) })) };
}

/**
 * The help an answer of the CLI holds, which is what `--help` answers: how to use the command, and the catalog of its commands,
 * or, of a program, its modules by name.
 * Null when the answer is not a help.
 *
 * Raises:
 *   Error: a command of the catalog does not say what it is, or one of its arguments has no flag.
 */
export function helpOf(answer: Json): CommandHelp | null {
  if (!isRecord(answer) || !isRecord(answer.content)) return null;
  const { Usage: usage, Commands: commands } = answer.content;
  if (typeof usage !== 'string' || !usage.trim()) return null;
  if (isRecord(commands) && Object.keys(commands).length > 0) return programHelp(usage, commands);
  if (!Array.isArray(commands) || commands.length === 0) return null;
  const catalog = commands.map((entry) => {
    if (!isRecord(entry) || !Array.isArray(entry.arguments)) throw new Error(`A command of the help has no arguments: ${JSON.stringify(entry)}.`);
    return { name: typedName(entry), program: textIn(entry, 'program'), description: textIn(entry, 'description'), forms: entry.arguments.map(argumentForm) };
  });
  const [first] = catalog;
  return {
    command: catalog.every(({ name }) => name === first.name) ? first.name : first.program,
    entries: catalog.map(({ name, forms, description }) => ({ usage: [name, ...forms].join(' '), description })),
  };
}

/** What is wrong with a command the CLI refused for its arguments, in the words of the CLI; empty when it failed for another reason. */
export function problemsOf(answer: Json): string[] {
  if (!isRecord(answer) || !isRecord(answer.content) || !Array.isArray(answer.content.problems)) return [];
  return answer.content.problems.map(String);
}
