import { plain } from '@/ontobdc/assistant/adapter/entity-names';
import { quoted } from '@/ontobdc/shared/adapter/command-request';
import type { PhraseContextPort } from '@/ontobdc/assistant/plugin/machine/assistant_phrase_resolution/port';
import type {
  InterpretationUtterance,
  PhraseChoice,
  PhraseMatch,
  PhraseSuggestion,
  ScoredPhraseSuggestion,
} from '@/ontobdc/assistant/domain/model/phrase-turn';

const SUGGESTED = 3;

/**
 * Where the value of a parameter comes from, by the identifier of its source in the usage ontology: what the person is not
 * asked for. `null` is a value the person says (the `typed` source); no choice is a value that cannot be had now, so the
 * suggestion that needs it is not made.
 */
async function choicesOf(source: string, context: PhraseContextPort): Promise<PhraseChoice[] | null> {
  switch (source) {
    case 'typed':
      return null;
    case 'active_entity': {
      const entity = context.activeEntityId();
      return entity === null ? [] : [{ value: entity, label: '' }];
    }
    case 'choice_of_comments':
      return context.comments();
    case 'choice_of_entity_types':
      return context.entityTypes();
    case 'choice_of_annotation_types':
      return context.annotationTypes();
    default:
      throw new Error(`The usage ontology has a source of values the dDock does not know: ${source}.`);
  }
}

/**
 * The buttons an interpretation makes. The values the application has (the entity that is open) go into the line; the ones to
 * choose among make one button for each choice; the ones the person says stay as `{name}`. When a value cannot be had (no
 * entity is open, no comment, no type), or the command needs a project and none is open, there is no button.
 */
export async function suggestionsOf(match: PhraseMatch | (InterpretationUtterance & { score?: number }), context: PhraseContextPort): Promise<PhraseSuggestion[]> {
  if (!context.containerOpen() && context.needsContainer(match.commandLine)) return [];
  let lines: PhraseSuggestion[] = [{ label: match.utterance, commandLine: match.commandLine }];
  for (const [name, source] of Object.entries(match.parameters)) {
    const choices = await choicesOf(source, context);
    if (choices === null) continue;
    lines = lines.flatMap((line) => choices.map((choice) => ({
      label: choice.label ? `${line.label}: ${choice.label}` : line.label,
      commandLine: line.commandLine.replace(`{${name}}`, quoted(choice.value)),
    })));
  }
  return lines;
}

/** Every unique suggestion from the interpretations, the closest first, each with the cosine of the interpretation it came from. */
export async function scoredSuggestionsFrom(
  matches: Array<PhraseMatch | (InterpretationUtterance & { score?: number })>,
  context: PhraseContextPort,
): Promise<ScoredPhraseSuggestion[]> {
  const suggestions: ScoredPhraseSuggestion[] = [];
  const labels = new Set<string>();
  const lines = new Set<string>();
  for (const match of matches) {
    const score = match.score;
    if (typeof score !== 'number' || !Number.isFinite(score)) {
      throw new Error('A resolved interpretation has no score.');
    }
    for (const suggestion of await suggestionsOf(match, context)) {
      const label = plain(suggestion.label);
      if (labels.has(label) || lines.has(suggestion.commandLine)) continue;
      labels.add(label);
      lines.add(suggestion.commandLine);
      suggestions.push({ ...suggestion, score });
    }
  }
  return suggestions;
}

/** Up to three unique suggestions from the interpretations, the closest first. */
export async function suggestionsFrom(matches: Array<PhraseMatch | (InterpretationUtterance & { score?: number })>, context: PhraseContextPort): Promise<PhraseSuggestion[]> {
  return (await scoredSuggestionsFrom(matches, context)).slice(0, SUGGESTED).map(({ label, commandLine }) => ({ label, commandLine }));
}
