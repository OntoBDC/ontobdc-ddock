import { requestCommand } from '@/ontobdc/shared/adapter/command-request';
import type { InterpretationUtterance } from '@/ontobdc/assistant/domain/model/phrase-turn';

/** What an utterance of the usage ontology writes where the name of an entity goes. */
const PLACEHOLDER = '{entity_name}';
/**
 * The sources of a value that is the type of entity an utterance names, and whether the type has to be one whose entities can be
 * created (to create one) or may be any (to list them).
 */
const NAMED_SOURCES: Record<string, { creatable: boolean }> = {
  named_entity_type: { creatable: false },
  named_creatable_entity_type: { creatable: true },
};

type NamedFacade = { identifier: string; labels: Record<string, string>; aliases: Record<string, string[]>; creatable: boolean };

/** A text as it is compared: without accents, in lower case, a hyphen as a space, one space between words. */
export function plain(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[\s\-‐-―]+/g, ' ').trim();
}

/** Whether the message carries the name as words of its own, not as a piece of a longer one. */
export function mentions(message: string, name: string): boolean {
  const escaped = plain(name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^\\p{L}\\p{N}])${escaped}($|[^\\p{L}\\p{N}])`, 'u').test(plain(message));
}

/** The facades of the dictionary of the entities (`ontobdc context --entity --inspect`), which needs no container. */
async function dictionaryFacades(): Promise<NamedFacade[]> {
  const result = await requestCommand('ontobdc context --entity --inspect', 'entity-names', { container: 'none' });
  const content = (result.stdout as { content?: unknown } | null)?.content;
  if (!Array.isArray(content)) throw new Error('The dictionary of the entities is not a list.');
  const facades = content
    .map((entry) => (entry as { facade?: NamedFacade | null }).facade)
    .filter((facade): facade is NamedFacade => facade !== null && facade !== undefined);
  for (const facade of facades) {
    if (typeof facade.aliases !== 'object' || facade.aliases === null) throw new Error(`The facade ${facade.identifier} says no aliases: the dictionary is older than the dDock.`);
  }
  return facades;
}

/**
 * The utterances with the name of an entity in them, made once for each name of each entity, in the language: its name, and each
 * alias the dictionary gives (its plural among them); only the entities that can be created, when the value is the type of one to
 * create. A type two facades declare (one for each version of a schema) is made once, with the names of both. Each carries the type of its entity in its command line, and asks the message
 * to carry the name. The others are left as they are. A facade with no name in the language is an error: the dictionary never answers
 * with another language.
 */
export async function withEntityNames(utterances: InterpretationUtterance[], language: string): Promise<InterpretationUtterance[]> {
  if (!utterances.some((item) => item.utterance.includes(PLACEHOLDER))) return utterances;
  const tag = language.toLowerCase();
  const facades = await dictionaryFacades();
  const namesOf = (creatable: boolean): Array<{ type: string; names: string[] }> => {
    const byType = new Map<string, Set<string>>();
    for (const facade of facades.filter((candidate) => !creatable || candidate.creatable === true)) {
      const name = facade.labels[tag];
      if (!name) throw new Error(`The facade ${facade.identifier} has no name in ${language}.`);
      const names = byType.get(facade.identifier) ?? new Set<string>();
      [name, ...(facade.aliases[tag] ?? [])].forEach((each) => names.add(each));
      byType.set(facade.identifier, names);
    }
    return [...byType].map(([type, names]) => ({ type, names: [...names] }));
  };

  return utterances.flatMap((item) => {
    if (!item.utterance.includes(PLACEHOLDER)) return [item];
    const named = Object.entries(item.parameters).find(([, source]) => source in NAMED_SOURCES);
    if (!named) throw new Error(`The interpretation ${item.interpretation} writes ${PLACEHOLDER} but asks for no value from ${Object.keys(NAMED_SOURCES).join(' or ')}.`);
    const [parameter, source] = named;
    const { [parameter]: _named, ...rest } = item.parameters;
    return namesOf(NAMED_SOURCES[source].creatable).flatMap(({ type, names: of }) => of.map((name) => ({
      ...item,
      utterance: item.utterance.replace(PLACEHOLDER, name.toLowerCase()),
      commandLine: item.commandLine.replace(`{${parameter}}`, type),
      parameters: rest,
      requires: name,
    })));
  });
}
