import { activeEntityId } from '@/ontobdc/shared/adapter/active-panel';
import { commentsOf } from '@/ontobdc/shared/adapter/comment-format';
import { splitCommandLine } from '@/ontobdc/shared/adapter/command-line';
import { commandKinds } from '@/ontobdc/shared/adapter/command-rewriter';
import { ContainerRepository } from '@/ontobdc/shared/adapter/container-repository';
import { containerKindForms } from '@/ontobdc/shared/adapter/container-kind';
import { commandNeedsContainer } from '@/ontobdc/shared/adapter/python-sync';
import { quoted, requestCommand } from '@/ontobdc/shared/adapter/command-request';
import { runCommandUtterancesQuery, waitForPythonReady } from '@/ontobdc/shared/adapter/command';
import { EntityRepository } from '@/ontobdc/shared/adapter/entity-repository';
import { mentions, withEntityNames } from '@/ontobdc/shared/adapter/entity-names';
import { asksForKind, withKindNames } from '@/ontobdc/shared/adapter/kind-names';
import { IntentMatcher, type IntentMatch, type InterpretationUtterance } from '@/ontobdc/shared/adapter/intent-matcher';
import { Config } from '@/ontobdc/shared/adapter/config';
import { Runtime } from '@/ontobdc/shared/adapter/runtime';
import { getLocale } from '@/ontobdc/shared/plugin/i18n';

const SOURCE = 'intent-suggestions';
const SUGGESTED = 3;
/** How much of the text of a comment says which comment it is. */
const COMMENT_EXCERPT = 40;

/** A command the message may mean, as a button: what it says, and the line that runs it, with a `{name}` for each value the person still has to say. */
export type Suggestion = { label: string; commandLine: string };

/** One value a person can choose for a parameter: what it is written as in the line, and what it is called to the person. */
type Choice = { value: string; label: string };

/** The matcher of each language of the screen: its utterances are read from the ontology and embedded once. */
const matchers = new Map<string, Promise<IntentMatcher>>();
/** The interpretations of each language, to offer one by its name. */
const matches = new Map<string, InterpretationUtterance[]>();
/** The ways of asking for the elements of a kind, in each language, still with the place for the name: they are made for each message, with the kinds it names. */
const kindWays = new Map<string, InterpretationUtterance[]>();

/**
 * What a container is called is not the same in every application: the ontology writes {kind}, {the_kind}, {of_the_kind}… and the
 * application puts in the form the brand gives it, with the article.
 */
function containerWordWritten(language: string): (text: string) => string {
  const forms = containerKindForms(language);
  return (text) => text.replace(/\{(\w+)\}/g, (_match, name: string) => {
    const form = forms[name];
    if (form === undefined) throw new Error(`The usage ontology writes {${name}}, which is not a form of the word for a container: ${text}`);
    return form;
  });
}

function matcherFor(language: string): Promise<IntentMatcher> {
  const known = matchers.get(language);
  if (known) return known;
  const request = (async () => {
    await waitForPythonReady();
    const { utterances, greetings } = await runCommandUtterancesQuery(SOURCE, language);
    const named = containerWordWritten(language);
    // The kinds are listed by the program of an addon, not by `ontobdc`: where no addon lists them there is no way of asking for one.
    kindWays.set(language, commandKinds() ? utterances.filter(asksForKind) : []);
    const expanded = await withEntityNames(utterances.filter((item) => !asksForKind(item)), language);
    const interpretations = expanded.map((item) => ({ ...item, utterance: item.requires === undefined ? named(item.utterance) : item.utterance, label: named(item.label) }));
    matches.set(language, interpretations);
    return IntentMatcher.create(interpretations, greetings.map((item) => ({ ...item, utterance: named(item.utterance) })));
  })();
  matchers.set(language, request);
  // A failure is not kept: the next message asks again.
  request.catch(() => { if (matchers.get(language) === request) matchers.delete(language); });
  return request;
}

/** The comments of the entity whose tab is open, each as a choice; none when no entity tab is open. */
async function commentChoices(): Promise<Choice[]> {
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

/** The types of entity of the container that is open, each as a choice, the title of their group saying what they are. */
function entityTypeChoices(): Choice[] {
  const choices = new Map<string, Choice>();
  for (const group of EntityRepository.getInstance().all()) {
    for (const type of group.entityTypes) if (!choices.has(type)) choices.set(type, { value: type, label: group.title });
  }
  return [...choices.values()];
}

/** The types of annotation of the container that is open, as the container lists them: each as a choice, named in the language of the screen. */
async function annotationTypeChoices(): Promise<Choice[]> {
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

/**
 * Where the value of a parameter comes from, by the identifier of its source in the usage ontology: what the person is not
 * asked for. `null` is a value the person says (the `typed` source); no choice is a value that cannot be had now, so the
 * suggestion that needs it is not made.
 */
async function choicesOf(source: string): Promise<Choice[] | null> {
  switch (source) {
    case 'typed':
      return null;
    case 'active_entity': {
      const entity = activeEntityId();
      return entity === null ? [] : [{ value: entity, label: '' }];
    }
    case 'choice_of_comments':
      return commentChoices();
    case 'choice_of_entity_types':
      return entityTypeChoices();
    case 'choice_of_annotation_types':
      return annotationTypeChoices();
    default:
      throw new Error(`The usage ontology has a source of values the dDock does not know: ${source}.`);
  }
}

/**
 * The buttons an interpretation makes. The values the application has (the entity that is open) go into the line; the ones to
 * choose among make one button for each choice; the ones the person says stay as `{name}`. When a value cannot be had (no
 * entity is open, no comment, no type), or the command needs a project and none is open, there is no button.
 */
async function suggestionsOf(match: IntentMatch): Promise<Suggestion[]> {
  // A command that needs a project is not offered when none is open: it would only be refused.
  if (!ContainerRepository.getInstance().get()?.folder && commandNeedsContainer(splitCommandLine(match.commandLine))) return [];
  let lines: Suggestion[] = [{ label: match.utterance, commandLine: match.commandLine }];
  for (const [name, source] of Object.entries(match.parameters)) {
    const choices = await choicesOf(source);
    if (choices === null) continue;
    lines = lines.flatMap((line) => choices.map((choice) => ({
      label: choice.label ? `${line.label} — ${choice.label}` : line.label,
      commandLine: line.commandLine.replace(`{${name}}`, quoted(choice.value)),
    })));
  }
  return lines;
}

/**
 * What the assistant says to a message: a greeting, answered with the interpretations it offers; or the commands the message may mean.
 * `understood` is false when no way of greeting nor of asking for a command comes as close to it as `assistant.intent.minimumScore`
 * of the config: it is not taken for any of them, and has no suggestions.
 */
export type Answer = { understood: boolean; greeting: boolean; suggestions: Suggestion[] };

/**
 * What the message means, in the language of the screen, with what the application knows already filled in: for a greeting, what
 * the greeting offers; otherwise the commands, the closest first. Where the commands run at the server the browser has no model to
 * read a message with, so it understands none: the message is left to the server, which does.
 */
export async function suggestCommands(text: string): Promise<Answer> {
  if (Runtime.isServer()) return { understood: false, greeting: false, suggestions: [] };
  const language = getLocale();
  const matcher = await matcherFor(language);
  const ways = kindWays.get(language);
  if (!ways) throw new Error(`The ways of asking for the elements of a kind are not known in ${language}.`);
  const kinds = await withKindNames(ways, language, text, containerWordWritten(language));
  const reading = await matcher.match(text, (item) => item.requires === undefined || mentions(text, item.requires), kinds);
  const minimum = Config.number('assistant.intent.minimumScore');
  const suggestions: Suggestion[] = [];

  if (reading.greeting) {
    if (reading.greeting.score < minimum) return { understood: false, greeting: false, suggestions };
    for (const name of reading.greeting.offers) {
      const offered = (matches.get(language) ?? []).find((item) => item.interpretation === name);
      if (!offered) throw new Error(`The greeting offers the interpretation ${name}, which the usage ontology does not have.`);
      suggestions.push(...(await suggestionsOf({ ...offered, utterance: offered.label, score: 1 })));
    }
    return { understood: true, greeting: true, suggestions };
  }

  const close = reading.interpretations.filter((match) => match.score >= minimum);
  for (const match of close) {
    suggestions.push(...(await suggestionsOf(match)).slice(0, SUGGESTED - suggestions.length));
    if (suggestions.length >= SUGGESTED) break;
  }
  return { understood: close.length > 0, greeting: false, suggestions };
}
