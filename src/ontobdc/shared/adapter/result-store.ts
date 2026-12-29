import { helpOf } from '@/ontobdc/shared/adapter/command-help';
import { splitCommandLine } from '@/ontobdc/shared/adapter/command-line';
import type { Json } from '@/ontobdc/shared/domain/model/command-execution';

/** The kinds of answer of `context --entity <term> --describe`: the facade of the entity, the definition of its IFC class, or what the ontologies call the term. */
const DESCRIBED_KINDS = ['facade', 'definition', 'search'];
/** An answer with more values than this is read in a tab of the main frame, not in the conversation. */
const LARGE_ANSWER_VALUES = 12;

/** An answer to read in a tab: the command line that asked it, the answer, and the term it describes when it describes one. */
export type TabResult = { commandLine: string; answer: Record<string, unknown>; term: string | null };

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** How many values, text, numbers and booleans, the answer holds at any depth. */
function valuesIn(value: unknown): number {
  if (Array.isArray(value)) return value.reduce((total: number, item) => total + valuesIn(item), 0);
  if (isRecord(value)) return Object.values(value).reduce((total: number, item) => total + valuesIn(item), 0);
  return value === null || value === undefined ? 0 : 1;
}

/** Whether the command inspects the container; with `--entity` it inspects an entity of it. */
function inspectsContainer(commandLine: string): boolean {
  const words = splitCommandLine(commandLine);
  return words[1] === 'container' && words.includes('--inspect') && !words.includes('--entity');
}

/**
 * The answer as a result to read in a tab, when it is one: the description of a term, the inspection of the container and a help always are,
 * whatever their size, and any other answer is when it is large, which is when its content holds more than twelve values.
 */
export function resultOf(commandLine: string, answer: Json): TabResult | null {
  if (!isRecord(answer) || !isRecord(answer.content)) return null;
  if (typeof answer.content.kind === 'string' && DESCRIBED_KINDS.includes(answer.content.kind)) {
    const named = /--entity\s+(?:"([^"]+)"|'([^']+)'|(\S+))/.exec(commandLine);
    const term = typeof answer.content.term === 'string' ? answer.content.term : named?.[1] ?? named?.[2] ?? named?.[3];
    if (!term) throw new Error(`The answer of «${commandLine}» is a description, and neither it nor the command says of which term.`);
    return { commandLine, answer, term };
  }
  return inspectsContainer(commandLine) || helpOf(answer) !== null || valuesIn(answer.content) > LARGE_ANSWER_VALUES ? { commandLine, answer, term: null } : null;
}

const kept = new Map<string, TabResult>();

/** Keeps the result for the tab that shows it, which is told by the id of its panel. */
export function keepResult(id: string, result: TabResult): void {
  kept.set(id, result);
}

/** The result of the tab; raises when the tab has none. */
export function resultOfTab(id: string): TabResult {
  const result = kept.get(id);
  if (!result) throw new Error(`The tab ${id} has no result to show.`);
  return result;
}

/** Forgets the result of a tab that was closed. */
export function forgetResult(id: string): void {
  kept.delete(id);
}
