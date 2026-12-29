import { plain } from '@/ontobdc/assistant/adapter/entity-names';
import { intentResolutionPortsOf } from '@/ontobdc/assistant/adapter/intent-ports';
import { decideResolvedSuggestions, type ScoredSuggestion } from '@/ontobdc/assistant/adapter/score-decision';
import type { AssistantIntentDecision, AssistantIntentScore } from '@/ontobdc/assistant/domain/model/intent-turn';
import type { CapabilityContext, CapabilityMetadata } from '@/ontobdc/shared/domain/model/capability';

const SUGGESTED = 3;

/** Turns the scored catalog commands into lines, and applies the cosine rules. */
export class CommandsResolvedCapability {
  static readonly METADATA: CapabilityMetadata = {
    id: 'org.ontobdc.assistant.plugin.capability.transformation.target.commands_resolved',
    description: 'Resolve the scored catalog commands and apply the cosine rules of auto-execute and of the suggestions.',
  };

  async isSatisfied(context: CapabilityContext): Promise<boolean> {
    if (!context.machine) throw new Error('The context of the capability carries no machine.');
    return context.etl.read(context.machine, context.requestId, context.state) !== undefined;
  }

  async execute(context: CapabilityContext): Promise<void> {
    if (!context.machine) throw new Error('The context of the capability carries no machine.');
    const scored = context.etl.read(context.machine, context.requestId, 'candidates_scored')?.result as AssistantIntentScore | undefined;
    if (!scored) throw new Error('The intent resolution of the assistant has no scored candidates.');
    if (!scored.matched) throw new Error('The intent resolution of the assistant has nothing scored above the minimum.');

    const ports = intentResolutionPortsOf(context.requestId);
    const suggestions: ScoredSuggestion[] = [];
    const labels = new Set<string>();
    const lines = new Set<string>();
    for (const match of scored.close) {
      const suggestion = { label: match.description, commandLine: match.commandLine, score: match.score };
      const label = plain(suggestion.label);
      if (labels.has(label) || lines.has(suggestion.commandLine)) continue;
      labels.add(label);
      lines.add(suggestion.commandLine);
      suggestions.push(suggestion);
    }

    const decided = decideResolvedSuggestions(suggestions, ports.autoExecuteScore, { greeting: false, limit: SUGGESTED });
    const resolved: AssistantIntentDecision = { execute: decided.execute, suggestions: decided.suggestions };
    context.etl.write(context.machine, context.requestId, context.state, {
      phase: 'done',
      entity: { execute: resolved.execute !== null, count: resolved.suggestions.length },
      result: resolved,
    });
  }
}
