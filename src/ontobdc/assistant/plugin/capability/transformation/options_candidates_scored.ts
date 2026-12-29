import { mentions } from '@/ontobdc/assistant/adapter/entity-names';
import { bestOptionsPortsOf } from '@/ontobdc/assistant/adapter/options-ports';
import type { CommandMatch } from '@/ontobdc/assistant/domain/model/intent-turn';
import type {
  AssistantOptionsCandidates,
  AssistantOptionsScore,
  AssistantOptionsTurn,
} from '@/ontobdc/assistant/domain/model/options-turn';
import type { PhraseMatch } from '@/ontobdc/assistant/domain/model/phrase-turn';
import type { CapabilityContext, CapabilityMetadata } from '@/ontobdc/shared/domain/model/capability';

/** Scores the prompt against the catalog descriptions and the prepared utterances. */
export class OptionsCandidatesScoredCapability {
  static readonly METADATA: CapabilityMetadata = {
    id: 'org.ontobdc.assistant.plugin.capability.transformation.target.options_candidates_scored',
    description: 'Score the prompt against the catalog descriptions and the utterances, and keep what reached the minimum.',
  };

  async isSatisfied(context: CapabilityContext): Promise<boolean> {
    if (!context.machine) throw new Error('The context of the capability carries no machine.');
    return context.etl.read(context.machine, context.requestId, context.state) !== undefined;
  }

  async execute(context: CapabilityContext): Promise<void> {
    if (!context.machine) throw new Error('The context of the capability carries no machine.');
    const received = context.etl.read(context.machine, context.requestId, 'options_received')?.result as AssistantOptionsTurn | undefined;
    const prepared = context.etl.read(context.machine, context.requestId, 'options_candidates_prepared')?.result as AssistantOptionsCandidates | undefined;
    if (!received?.text || !received.language) throw new Error('The best options of the assistant have no received prompt.');
    if (!prepared) throw new Error('The best options of the assistant have no prepared candidates.');

    const ports = bestOptionsPortsOf(context.requestId);
    const commandReading = await ports.commandScorer.rank(received.text, received.language, prepared.commands);
    const phraseReading = await ports.phraseScorer.match(
      received.text,
      received.language,
      prepared.utterances,
      prepared.greetings,
      (item) => item.requires === undefined || mentions(received.text, item.requires),
      prepared.made,
    );
    const minimum = ports.minimumScore;
    if (typeof minimum !== 'number' || !Number.isFinite(minimum)) throw new Error('The best options of the assistant have no minimum score.');

    const commands: CommandMatch[] = commandReading.filter((match) => match.score >= minimum);
    const phrases: PhraseMatch[] = phraseReading.interpretations.filter((match) => match.score >= minimum);
    const scored: AssistantOptionsScore = {
      matched: commands.length > 0 || phrases.length > 0,
      commands,
      phrases,
      commandReading,
      phraseReading,
    };

    context.etl.write(context.machine, context.requestId, context.state, {
      phase: 'done',
      entity: { matched: scored.matched },
      result: scored,
    });
  }
}
