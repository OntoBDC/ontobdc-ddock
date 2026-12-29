import { commandPrograms } from '@/ontobdc/shared/adapter/command-rewriter';
import { splitCommandLine } from '@/ontobdc/shared/adapter/command-line';
import type { CommandExecutionResult, Json } from '@/ontobdc/shared/domain/model/command-execution';

/**
 * Whether the text of a message is a command: `splitCommandLine` succeeds, there is at least one word,
 * and the first word is a program the runtime runs. An unclosed quote, as in `"don't"`, is no command.
 */
export function isCommandMessage(text: string): boolean {
  let words: string[];
  try {
    words = splitCommandLine(text);
  } catch {
    return false;
  }
  return words.length > 0 && commandPrograms().includes(words[0]);
}

/** Whether the line already asks for help, so a failed run of it is not asked for help again. */
export function asksForHelp(text: string): boolean {
  let words: string[];
  try {
    words = splitCommandLine(text);
  } catch {
    return false;
  }
  return words.includes('--help') || words.includes('-h');
}

/**
 * The help line of a command: `<program> <subcommand> --help` when the second word is a subcommand,
 * otherwise `<program> --help`.
 */
export function helpCommandOf(text: string): string {
  const words = splitCommandLine(text);
  if (words.length === 0) throw new Error('The command has no program.');
  const program = words[0];
  const subcommand = words[1] !== undefined && !words[1].startsWith('-') ? words[1] : undefined;
  return subcommand ? `${program} ${subcommand} --help` : `${program} --help`;
}

const textOf = (value: Json): string => {
  if (value === null) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return JSON.stringify(value);
};

/** Everything the command wrote, as one text, so a usage line can be found in stdout or stderr. */
export function resultText(result: CommandExecutionResult): string {
  return [textOf(result.stdout), textOf(result.stderr)].filter((part) => part !== '').join('\n');
}

/** Whether the answer of a command already carries its usage or help. */
export function resultHasHelp(result: CommandExecutionResult | null): boolean {
  if (!result) return false;
  return /usage:/i.test(resultText(result));
}
