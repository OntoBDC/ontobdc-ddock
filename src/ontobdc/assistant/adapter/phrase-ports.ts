import { activeEntityId } from '@/ontobdc/shared/adapter/active-panel';
import { commentsOf } from '@/ontobdc/shared/adapter/comment-format';
import { splitCommandLine } from '@/ontobdc/shared/adapter/command-line';
import { commandKinds } from '@/ontobdc/shared/adapter/command-rewriter';
import { quoted, requestCommand } from '@/ontobdc/shared/adapter/command-request';
import { runCommandUtterancesQuery, waitForPythonReady } from '@/ontobdc/shared/adapter/command';
import { Config } from '@/ontobdc/shared/adapter/config';
import { ContainerRepository } from '@/ontobdc/shared/adapter/container-repository';
import { EntityRepository } from '@/ontobdc/shared/adapter/entity-repository';
import { commandNeedsContainer } from '@/ontobdc/shared/adapter/python-sync';
import { getLocale } from '@/ontobdc/shared/plugin/i18n';
import { withEntityNames } from '@/ontobdc/assistant/adapter/entity-names';
import { withKindNames } from '@/ontobdc/assistant/adapter/kind-names';
import type { IntentMatcher } from '@/ontobdc/assistant/adapter/intent-matcher';
import type {
  AssistantPhraseResolutionPorts,
  PhraseContextPort,
  PhraseEntityNamePort,
  PhraseKindNamePort,
  PhraseScorerPort,
  PhraseUtterancePort,
} from '@/ontobdc/assistant/plugin/machine/assistant_phrase_resolution/port';
import type { GreetingUtterance, InterpretationUtterance, PhraseChoice } from '@/ontobdc/assistant/domain/model/phrase-turn';

const SOURCE = 'assistant_phrase_resolution';
/** How much of the text of a comment says which comment it is. */
const COMMENT_EXCERPT = 40;

const catalogs = new Map<string, Promise<Awaited<ReturnType<PhraseUtterancePort['load']>>>>();
const matchers = new Map<string, Promise<IntentMatcher>>();

const productionUtterances: PhraseUtterancePort = {
  load(language) {
    const known = catalogs.get(language);
    if (known) return known;
    const request = (async () => {
      await waitForPythonReady();
      return runCommandUtterancesQuery(SOURCE, language);
    })();
    catalogs.set(language, request);
    request.catch(() => { if (catalogs.get(language) === request) catalogs.delete(language); });
    return request;
  },
};

const productionEntityNames: PhraseEntityNamePort = {
  expand: withEntityNames,
};

const productionKindNames: PhraseKindNamePort = {
  listed: commandKinds,
  expand: withKindNames,
};

const matcherKey = (language: string, utterances: InterpretationUtterance[], greetings: GreetingUtterance[]): string =>
  `${language}\n${utterances.map((item) => item.utterance).join('\n')}\n${greetings.map((item) => item.utterance).join('\n')}`;

const productionScorer: PhraseScorerPort = {
  async match(text, language, utterances, greetings, admits, made) {
    const { IntentMatcher: Matcher } = await import('@/ontobdc/assistant/adapter/intent-matcher');
    const key = matcherKey(language, utterances, greetings);
    let pending = matchers.get(key);
    if (!pending) {
      pending = Matcher.create(utterances, greetings);
      matchers.set(key, pending);
      pending.catch(() => { if (matchers.get(key) === pending) matchers.delete(key); });
    }
    return (await pending).match(text, admits, made);
  },
};

async function commentChoices(): Promise<PhraseChoice[]> {
  const entity = activeEntityId();
  if (entity === null) return [];
  const result = await requestCommand(`ontobdc comment --guid ${quoted(entity)} --list`, SOURCE);
  const comments = commentsOf(result.stdout);
  if (comments === null) throw new Error(`The comments of the entity ${entity} did not come as the list of comments.`);
  return comments.map((comment) => {
    const text = comment.text.length > COMMENT_EXCERPT ? `${comment.text.slice(0, COMMENT_EXCERPT)}…` : comment.text;
    return { value: comment.id, label: comment.author ? `${comment.author}: ${text}` : text };
  });
}

function entityTypeChoices(): PhraseChoice[] {
  const choices = new Map<string, PhraseChoice>();
  for (const group of EntityRepository.getInstance().all()) {
    for (const type of group.entityTypes) if (!choices.has(type)) choices.set(type, { value: type, label: group.title });
  }
  return [...choices.values()];
}

async function annotationTypeChoices(): Promise<PhraseChoice[]> {
  const result = await requestCommand('ontobdc annotate --list', SOURCE);
  const content = (result.stdout as { content?: { groups?: unknown } } | null)?.content;
  if (!Array.isArray(content?.groups)) throw new Error('The annotation listing has no groups of annotations.');
  const wanted = getLocale().toLowerCase();
  return (content.groups as Array<{ id: string; labels: Record<string, string> }>).map((group) => {
    const labels = Object.entries(group.labels);
    const named = labels.find(([code]) => code.toLowerCase() === wanted) ?? labels.find(([code]) => wanted.startsWith(`${code.toLowerCase()}-`));
    if (!named) throw new Error(`The annotation type ${group.id} has no name in ${getLocale()}.`);
    return { value: group.id, label: named[1] };
  });
}

const productionContext: PhraseContextPort = {
  activeEntityId,
  comments: commentChoices,
  entityTypes: entityTypeChoices,
  annotationTypes: annotationTypeChoices,
  containerOpen: () => Boolean(ContainerRepository.getInstance().get()?.folder),
  needsContainer: (commandLine) => commandNeedsContainer(splitCommandLine(commandLine)),
};

/** The ports of the running application: the usage ontology, the dictionaries, the model, and the open container. */
export function productionPhraseResolutionPorts(): AssistantPhraseResolutionPorts {
  return {
    utterances: productionUtterances,
    entityNames: productionEntityNames,
    kindNames: productionKindNames,
    scorer: productionScorer,
    context: productionContext,
    minimumScore: Config.number('assistant.phrase.minimumScore'),
    autoExecuteScore: Config.number('assistant.phrase.autoExecuteScore'),
  };
}

const bound = new Map<string, AssistantPhraseResolutionPorts>();
let fallback: AssistantPhraseResolutionPorts | undefined;

/** The ports a run uses when the handler was given none: the ones a test set, or the production ones. */
export function currentPhraseResolutionPorts(): AssistantPhraseResolutionPorts {
  return fallback ?? productionPhraseResolutionPorts();
}

/** The ports of this run: the ones the handler bound, or the ones a test set, or the production ones. */
export function phraseResolutionPortsOf(requestId: string): AssistantPhraseResolutionPorts {
  return bound.get(requestId) ?? currentPhraseResolutionPorts();
}

/** Keeps the ports of one run, so the capabilities of that run read them. */
export function bindPhraseResolutionPorts(requestId: string, ports: AssistantPhraseResolutionPorts): void {
  bound.set(requestId, ports);
}

/** Forgets the ports of one run. */
export function releasePhraseResolutionPorts(requestId: string): void {
  bound.delete(requestId);
}

/**
 * Lets a unit test set the ports every run uses when the handler was given none.
 * The running application never calls this.
 */
export function setPhraseResolutionPorts(ports: AssistantPhraseResolutionPorts | undefined): void {
  fallback = ports;
}
