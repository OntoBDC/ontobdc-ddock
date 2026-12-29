/** A value the person has to say, as a command line writes it between braces. */
const VALUE_TO_SAY = /\{[A-Za-z_]+\}/;

/** One resolved suggestion and the cosine that produced it. */
export type ScoredSuggestion = { label: string; commandLine: string; score: number };

/** What the cosine rules leave: a line to run, or the buttons to show. */
export type ScoreDecision = {
  execute: { label: string; commandLine: string } | null;
  suggestions: Array<{ label: string; commandLine: string }>;
};

/** Whether the command line still asks the person for a value. */
export function hasUnresolvedParam(commandLine: string): boolean {
  return VALUE_TO_SAY.test(commandLine);
}

const shownOf = (item: ScoredSuggestion): { label: string; commandLine: string } => ({
  label: item.label,
  commandLine: item.commandLine,
});

/**
 * The cosine rules both resolution machines share. A greeting always shows its offers.
 * Exactly one distinct resolved match at or above `autoExecuteScore` runs when its line is complete,
 * and is shown as a button when a `{param}` is still open. More than one such match shows only those.
 * When none reaches `autoExecuteScore`, up to `limit` of the remaining matches are shown.
 */
export function decideResolvedSuggestions(
  suggestions: ScoredSuggestion[],
  autoExecuteScore: number,
  options: { greeting: boolean; limit: number },
): ScoreDecision {
  if (typeof autoExecuteScore !== 'number' || !Number.isFinite(autoExecuteScore)) {
    throw new Error('The resolution has no auto-execute score.');
  }
  if (suggestions.length === 0) return { execute: null, suggestions: [] };

  if (!options.greeting) {
    const high = suggestions.filter((item) => item.score >= autoExecuteScore);
    if (high.length === 1) {
      if (!hasUnresolvedParam(high[0].commandLine)) return { execute: shownOf(high[0]), suggestions: [] };
      return { execute: null, suggestions: [shownOf(high[0])] };
    }
    if (high.length > 1) return { execute: null, suggestions: high.map(shownOf) };
  }

  return { execute: null, suggestions: suggestions.slice(0, options.limit).map(shownOf) };
}
