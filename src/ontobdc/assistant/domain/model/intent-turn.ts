/** One command of the CLI catalog, as a candidate the prompt is scored against. */
export type CommandCandidate = {
  id: string;
  description: string;
  commandLine: string;
};

/** One catalog command and how close its description is to the prompt: 1 is the same meaning. */
export type CommandMatch = CommandCandidate & { score: number };

/** A command the prompt may mean, as a button: what it says, and the line that runs it. */
export type IntentSuggestion = { label: string; commandLine: string };

/** What an intent resolution of the assistant knows once the prompt is received. */
export type AssistantIntentTurn = {
  text: string;
  language: string;
};

/** The catalog commands prepared for one prompt. */
export type AssistantIntentCandidates = {
  commands: CommandCandidate[];
};

/** What scoring left: whether any command reached the minimum, and the ones that did. */
export type AssistantIntentScore = {
  matched: boolean;
  reading: CommandMatch[];
  close: CommandMatch[];
};

/** What resolving the scored commands left: a line to run, or the buttons to show. */
export type AssistantIntentDecision = {
  execute: IntentSuggestion | null;
  suggestions: IntentSuggestion[];
};

/** What an intent resolution left: the prompt, and either a command to run, the suggestions, or that nothing matched. */
export type AssistantIntentResolutionResult = AssistantIntentTurn & {
  matched: boolean;
  executed: boolean;
  suggestions: IntentSuggestion[];
};
