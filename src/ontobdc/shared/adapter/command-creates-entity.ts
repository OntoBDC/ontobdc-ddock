import { commandPrograms } from '@/ontobdc/shared/adapter/command-rewriter';
import { splitCommandLine } from '@/ontobdc/shared/adapter/command-line';

/**
 * Whether a command line creates an entity, the program being one the runtime runs (`ontobdc`, or one an addon runs):
 * `… --entity <type> … --create …`, or the creation of an annotation, `… annotate … --title …` with no `--guid`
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
