import { commandPrograms } from '@/ontobdc/shared/adapter/command-rewriter';
import { splitCommandLine } from '@/ontobdc/shared/adapter/command-line';

/** What the requests for a command that a message of the person made say they come from: the assistant shows their answers. */
export const MESSAGE_COMMAND_SOURCE = 'assistant_message_command';

/**
 * Whether the text of a message is a command: its first word is a program the runtime runs. A text that cannot be split into
 * words (an open quote, as in "don't") is no command, and neither is any other.
 */
export function isCommandLine(text: string): boolean {
  let words: string[];
  try {
    words = splitCommandLine(text);
  } catch {
    return false;
  }
  return words.length > 0 && commandPrograms().includes(words[0]);
}

/**
 * Whether a command line creates an entity, the program being one the runtime runs (`ontobdc`, or the ones the addons run,
 * `infobim`): `… --entity <type> … --create …`, or the creation of an annotation, `… annotate … --title …` with no `--guid`
 * (the one that names an annotation is its update).
 */
export function createsEntity(text: string): boolean {
  let words: string[];
  try {
    words = splitCommandLine(text);
  } catch {
    return false;
  }
  if (!commandPrograms().includes(words[0] ?? '')) return false;
  const type = words[words.indexOf('--entity') + 1];
  const entity = words.includes('--entity') && words.includes('--create') && type !== undefined && !type.startsWith('--');
  const annotation = words[1] === 'annotate' && words.includes('--title') && !words.includes('--guid');
  return entity || annotation;
}
