import type { Json } from '@/ontobdc/shared/domain/model/command-execution';

/** What the answer of `context --entity <term> --describe` is: the facade of the entity, the definition of its IFC class, or what the ontologies call the term. */
const DESCRIBED_KINDS = ['facade', 'definition', 'search'];

export type Description = { commandLine: string; answer: Record<string, unknown>; term: string };

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** The description an answer is, when it is one: its content says that its kind is one of the three a description has. */
export function descriptionOf(commandLine: string, answer: Json): Description | null {
  if (!isRecord(answer) || !isRecord(answer.content) || typeof answer.content.kind !== 'string' || !DESCRIBED_KINDS.includes(answer.content.kind)) return null;
  const named = /--entity\s+(?:"([^"]+)"|'([^']+)'|(\S+))/.exec(commandLine);
  const term = typeof answer.content.term === 'string' ? answer.content.term : named?.[1] ?? named?.[2] ?? named?.[3];
  if (!term) throw new Error(`The answer of «${commandLine}» is a description, and neither it nor the command says of which term.`);
  return { commandLine, answer, term };
}

const kept = new Map<string, Description>();

/** Keeps the description for the tab that shows it, which is told by the id of its panel. */
export function keepDescription(id: string, description: Description): void {
  kept.set(id, description);
}

/** The description of the tab; raises when the tab has none. */
export function descriptionOfTab(id: string): Description {
  const description = kept.get(id);
  if (!description) throw new Error(`The tab ${id} has no description to show.`);
  return description;
}

/** Forgets the description of a tab that was closed. */
export function forgetDescription(id: string): void {
  kept.delete(id);
}
