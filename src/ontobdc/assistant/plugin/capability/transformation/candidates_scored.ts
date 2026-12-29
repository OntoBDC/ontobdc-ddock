import { intentResolutionPortsOf } from '@/ontobdc/assistant/adapter/intent-ports';
import type {
  AssistantIntentCandidates,
  AssistantIntentScore,
  AssistantIntentTurn,
} from '@/ontobdc/assistant/domain/model/intent-turn';
import type { CapabilityContext, CapabilityMetadata } from '@/ontobdc/shared/domain/model/capability';

/** Scores the prompt against the descriptions of the catalog commands. */
export class CandidatesScoredCapability {
  static readonly METADATA: CapabilityMetadata = {
    id: 'org.ontobdc.assistant.plugin.capability.transformation.target.candidates_scored',
    description: 'Score the prompt against the catalog descriptions, and keep what reached the minimum.',
  };

  async isSatisfied(context: CapabilityContext): Promise<boolean> {
    if (!context.machine) throw new Error('The context of the capability carries no machine.');
    return context.etl.read(context.machine, context.requestId, context.state) !== undefined;
  }

  async execute(context: CapabilityContext): Promise<void> {
    if (!context.machine) throw new Error('The context of the capability carries no machine.');
    const received = context.etl.read(context.machine, context.requestId, 'prompt_received')?.result as AssistantIntentTurn | undefined;
    const prepared = context.etl.read(context.machine, context.requestId, 'candidates_prepared')?.result as AssistantIntentCandidates | undefined;
    if (!received?.text || !received.language) throw new Error('The intent resolution of the assistant has no received prompt.');
    if (!prepared) throw new Error('The intent resolution of the assistant has no prepared candidates.');

    const ports = intentResolutionPortsOf(context.requestId);
    const reading = await ports.scorer.rank(received.text, received.language, prepared.commands);
    const minimum = ports.minimumScore;
    if (typeof minimum !== 'number' || !Number.isFinite(minimum)) throw new Error('The intent resolution has no minimum score.');

    const close = reading.filter((match) => match.score >= minimum);
    const scored: AssistantIntentScore = { matched: close.length > 0, reading, close };

    context.etl.write(context.machine, context.requestId, context.state, {
      phase: 'done',
      entity: { matched: scored.matched },
      result: scored,
    });
  }
}
