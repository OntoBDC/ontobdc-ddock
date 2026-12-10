import { requestCommand } from '@/ontobdc/shared/adapter/command-request';
import { mentions, plain } from '@/ontobdc/shared/adapter/entity-names';
import type { InterpretationUtterance } from '@/ontobdc/shared/adapter/intent-matcher';

/** What an utterance of the usage ontology writes where the name of a kind of thing (a door, a fire door) goes. */
export const KIND_PLACEHOLDER = '{kind_name}';
/** The source of the value that is the kind an utterance names. */
const KIND_SOURCE = 'named_kind';

/** A kind of thing the ontologies bind to an IFC class, and the names it is asked for in each language, by the tag of the language. */
type KindFacade = { identifier: string; names: Record<string, string[]> };

let dictionary: Promise<KindFacade[]> | null = null;

/** The kinds of the dictionary (`ontobdc context --kind --inspect`), which needs no container: asked once, and again after a failure. */
function kindFacades(): Promise<KindFacade[]> {
  if (dictionary) return dictionary;
  const request = (async () => {
    const result = await requestCommand('ontobdc context --kind --inspect', 'kind-names', { container: 'none' });
    const content = (result.stdout as { content?: unknown } | null)?.content;
    if (!Array.isArray(content)) throw new Error('The dictionary of the kinds is not a list.');
    return content as KindFacade[];
  })();
  dictionary = request;
  request.catch(() => { if (dictionary === request) dictionary = null; });
  return request;
}

/** Whether the utterance asks for a kind: it has the place for its name. */
export function asksForKind(item: InterpretationUtterance): boolean {
  return item.utterance.includes(KIND_PLACEHOLDER);
}

/**
 * The utterances with the name of a kind in them, made for the kinds the message names, in the language: a name is the name of
 * the kind, or another it is known by (its plural among them). When a name the message carries is part of a longer one it
 * carries too ("portas" in "portas corta-fogo"), only the longer is taken, so that the fire doors are not asked for as doors.
 * Each carries the identifier of its kind in its command line, and asks the message to carry the name; `formed` writes the word the
 * application calls a container by into what the ontology writes between braces for it. A kind with no name in the
 * language cannot be asked for in it, and is not made; a message that names no kind makes none.
 */
export async function withKindNames(
  ways: InterpretationUtterance[],
  language: string,
  message: string,
  formed: (text: string) => string,
): Promise<InterpretationUtterance[]> {
  if (ways.length === 0) return [];
  const tag = language.toLowerCase();
  const named = (await kindFacades())
    .flatMap((facade) => (facade.names[tag] ?? []).map((name) => ({ identifier: facade.identifier, name })))
    .filter(({ name }) => mentions(message, name));
  const asked = named.filter(({ name }) => !named.some((other) => plain(other.name) !== plain(name) && mentions(other.name, name)));

  return ways.flatMap((item) => {
    const entry = Object.entries(item.parameters).find(([, source]) => source === KIND_SOURCE);
    if (!entry) throw new Error(`The interpretation ${item.interpretation} writes ${KIND_PLACEHOLDER} but asks for no value from ${KIND_SOURCE}.`);
    const [parameter] = entry;
    const { [parameter]: _kind, ...rest } = item.parameters;
    return asked.map(({ identifier, name }) => ({
      ...item,
      utterance: formed(item.utterance.replace(KIND_PLACEHOLDER, name.toLowerCase())),
      label: formed(item.label),
      commandLine: item.commandLine.replace(`{${parameter}}`, identifier),
      parameters: rest,
      requires: name,
    }));
  });
}
