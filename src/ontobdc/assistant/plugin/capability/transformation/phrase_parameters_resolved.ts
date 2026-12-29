import { scoredSuggestionsFrom } from '@/ontobdc/assistant/adapter/intent-parameters';
import { phraseResolutionPortsOf } from '@/ontobdc/assistant/adapter/phrase-ports';
import { decideResolvedSuggestions } from '@/ontobdc/assistant/adapter/score-decision';
import type { AssistantPhraseDecision, AssistantPhraseScore, PhraseMatch } from '@/ontobdc/assistant/domain/model/phrase-turn';
import type { CapabilityContext, CapabilityMetadata } from '@/ontobdc/shared/domain/model/capability';

const SUGGESTED = 3;

/** Fills the parameters of the scored interpretations from the context of the application, and applies the cosine rules. */
export class PhraseParametersResolvedCapability {
  static readonly METADATA: CapabilityMetadata = {
    id: 'org.ontobdc.assistant.plugin.capability.transformation.target.phrase_parameters_resolved',
    description: 'Resolve the parameters of the scored interpretations and apply the cosine rules of auto-execute and of the suggestions.',
  };

  async isSatisfied(context: CapabilityContext): Promise<boolean> {
    if (!context.machine) throw new Error('The context of the capability carries no machine.');
    return context.etl.read(context.machine, context.requestId, context.state) !== undefined;
  }

  async execute(context: CapabilityContext): Promise<void> {
    if (!context.machine) throw new Error('The context of the capability carries no machine.');
    const scored = context.etl.read(context.machine, context.requestId, 'phrase_candidates_scored')?.result as AssistantPhraseScore | undefined;
    if (!scored) throw new Error('The phrase resolution of the assistant has no scored candidates.');
    if (!scored.matched) throw new Error('The phrase resolution of the assistant has nothing scored above the minimum.');

    const ports = phraseResolutionPortsOf(context.requestId);
    const matches: PhraseMatch[] = scored.greeting
      ? scored.offers.map((item) => ({ ...item, utterance: item.label, score: 1 }))
      : scored.close;
    const resolvedSuggestions = await scoredSuggestionsFrom(matches, ports.context);
    const decided = decideResolvedSuggestions(resolvedSuggestions, ports.autoExecuteScore, {
      greeting: scored.greeting,
      limit: SUGGESTED,
    });
    const resolved: AssistantPhraseDecision = {
      greeting: scored.greeting,
      execute: decided.execute,
      suggestions: decided.suggestions,
    };
    context.etl.write(context.machine, context.requestId, context.state, {
      phase: 'done',
      entity: { execute: resolved.execute !== null, count: resolved.suggestions.length },
      result: resolved,
    });
  }
}
