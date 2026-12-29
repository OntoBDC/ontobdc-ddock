/** One way a person asks for an interpretation of a command, as the usage ontology has it. */
export type InterpretationUtterance = {
  interpretation: string;
  /** What the interpretation is called, in the language of the utterance. */
  label: string;
  commandId: string;
  commandLine: string;
  /** For each value the command line asks for between braces, where it comes from: the identifier of its source in the usage ontology. */
  parameters: Record<string, string>;
  utterance: string;
  /** A name the message has to carry for this utterance to be taken: the name of the entity an expanded utterance is made with. */
  requires?: string;
};

/** One way of greeting, and the interpretations the answer to the greeting offers, by their names. */
export type GreetingUtterance = { greeting: string; offers: string[]; utterance: string };

/** One interpretation the message may mean, the utterance of it that is closest to the message, and how close: 1 is the same meaning. */
export type PhraseMatch = InterpretationUtterance & { score: number };

/** What a message is: a greeting, or the interpretations it may mean, the closest first. */
export type PhraseReading = { greeting: (GreetingUtterance & { score: number }) | null; interpretations: PhraseMatch[] };

/** A command the message may mean, as a button: what it says, and the line that runs it, with a `{name}` for each value the person still has to say. */
export type PhraseSuggestion = { label: string; commandLine: string };

/** One resolved suggestion, with the cosine of the interpretation it came from. */
export type ScoredPhraseSuggestion = PhraseSuggestion & { score: number };

/** One value a person can choose for a parameter: what it is written as in the line, and what it is called to the person. */
export type PhraseChoice = { value: string; label: string };

/** The usage ontology of one language, before the names of entities and of kinds are written in. */
export type PhraseCatalog = {
  utterances: InterpretationUtterance[];
  greetings: GreetingUtterance[];
};

/** What a phrase resolution of the assistant knows once the unmatched prompt is received. */
export type AssistantPhraseTurn = {
  text: string;
  language: string;
};

/** The candidates prepared for one prompt: the catalog of the language, and the ways of asking made for this prompt. */
export type AssistantPhraseCandidates = {
  utterances: InterpretationUtterance[];
  greetings: GreetingUtterance[];
  interpretations: InterpretationUtterance[];
  made: InterpretationUtterance[];
};

/** What scoring left: whether anything reached the minimum, and the interpretations that did. */
export type AssistantPhraseScore = {
  matched: boolean;
  greeting: boolean;
  reading: PhraseReading;
  close: PhraseMatch[];
  offers: InterpretationUtterance[];
};

/** What parameter resolution left: a line to run, or the buttons to show. */
export type AssistantPhraseDecision = {
  greeting: boolean;
  execute: PhraseSuggestion | null;
  suggestions: PhraseSuggestion[];
};

/** What a phrase resolution left: the prompt, and either a command to run, the suggestions, or that nothing matched. */
export type AssistantPhraseResolutionResult = AssistantPhraseTurn & {
  matched: boolean;
  greeting: boolean;
  executed: boolean;
  suggestions: PhraseSuggestion[];
};
