import type { CommandCandidate, CommandMatch } from '@/ontobdc/assistant/domain/model/intent-turn';
import type {
  GreetingUtterance,
  InterpretationUtterance,
  PhraseMatch,
  PhraseReading,
} from '@/ontobdc/assistant/domain/model/phrase-turn';

/** A command or a phrase the prompt may mean, as a button: what it says, and the line that runs it. */
export type OptionsSuggestion = { label: string; commandLine: string };

/** One resolved suggestion, with the cosine of the candidate it came from. */
export type ScoredOptionsSuggestion = OptionsSuggestion & { score: number };

/** What a best-options turn of the assistant knows once the unmatched prompt is received. */
export type AssistantOptionsTurn = {
  text: string;
  language: string;
};

/** The candidates prepared for one prompt: the CLI catalog, and the usage ontology of the language. */
export type AssistantOptionsCandidates = {
  commands: CommandCandidate[];
  utterances: InterpretationUtterance[];
  greetings: GreetingUtterance[];
  interpretations: InterpretationUtterance[];
  made: InterpretationUtterance[];
};

/** What scoring left: whether anything reached the minimum, and the commands and phrases that did. */
export type AssistantOptionsScore = {
  matched: boolean;
  commands: CommandMatch[];
  phrases: PhraseMatch[];
  commandReading: CommandMatch[];
  phraseReading: PhraseReading;
};

/** What parameter resolution left: the buttons to show, best first. */
export type AssistantOptionsDecision = {
  suggestions: OptionsSuggestion[];
};

/** What a best-options turn left: the prompt, and either the suggestions or that nothing was close enough. */
export type AssistantBestOptionsResult = AssistantOptionsTurn & {
  matched: boolean;
  suggestions: OptionsSuggestion[];
};
