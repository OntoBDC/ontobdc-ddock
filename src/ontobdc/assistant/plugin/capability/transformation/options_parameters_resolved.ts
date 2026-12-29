import { plain } from '@/ontobdc/assistant/adapter/entity-names';
import { scoredSuggestionsFrom } from '@/ontobdc/assistant/adapter/intent-parameters';
import { bestOptionsPortsOf } from '@/ontobdc/assistant/adapter/options-ports';
import type {
  AssistantOptionsDecision,
  AssistantOptionsScore,
  ScoredOptionsSuggestion,
} from '@/ontobdc/assistant/domain/model/options-turn';
import type { CapabilityContext, CapabilityMetadata } from '@/ontobdc/shared/domain/model/capability';

/** Fills the parameters of the scored phrases, mixes them with the scored catalog commands, and keeps the closest buttons. */
export class OptionsParametersResolvedCapability {
  static readonly METADATA: CapabilityMetadata = {
    id: 'org.ontobdc.assistant.plugin.capability.transformation.target.options_parameters_resolved',
    description: 'Resolve the parameters of the scored phrases, mix them with the scored catalog commands, and keep the closest suggestions.',
  };

  async isSatisfied(context: CapabilityContext): Promise<boolean> {
    if (!context.machine) throw new Error('The context of the capability carries no machine.');
    return context.etl.read(context.machine, context.requestId, context.state) !== undefined;
  }

  async execute(context: CapabilityContext): Promise<void> {
    if (!context.machine) throw new Error('The context of the capability carries no machine.');
    const scored = context.etl.read(context.machine, context.requestId, 'options_candidates_scored')?.result as AssistantOptionsScore | undefined;
    if (!scored) throw new Error('The best options of the assistant have no scored candidates.');
    if (!scored.matched) throw new Error('The best options of the assistant have nothing scored above the minimum.');

    const ports = bestOptionsPortsOf(context.requestId);
    const offered = ports.offered;
    if (typeof offered !== 'number' || !Number.isInteger(offered) || offered < 1) {
      throw new Error('The best options of the assistant have no number of suggestions to offer.');
    }

    const mixed: ScoredOptionsSuggestion[] = [
      ...scored.commands.map((match) => ({ label: match.description, commandLine: match.commandLine, score: match.score })),
      ...(await scoredSuggestionsFrom(scored.phrases, ports.context)),
    ].sort((left, right) => right.score - left.score);

    const suggestions: ScoredOptionsSuggestion[] = [];
    const labels = new Set<string>();
    const lines = new Set<string>();
    for (const suggestion of mixed) {
      if (typeof suggestion.score !== 'number' || !Number.isFinite(suggestion.score)) {
        throw new Error('A resolved option has no score.');
      }
      const label = plain(suggestion.label);
      if (labels.has(label) || lines.has(suggestion.commandLine)) continue;
      labels.add(label);
      lines.add(suggestion.commandLine);
      suggestions.push(suggestion);
      if (suggestions.length === offered) break;
    }

    const resolved: AssistantOptionsDecision = {
      suggestions: suggestions.map(({ label, commandLine }) => ({ label, commandLine })),
    };
    context.etl.write(context.machine, context.requestId, context.state, {
      phase: 'done',
      entity: { count: resolved.suggestions.length },
      result: resolved,
    });
  }
}
