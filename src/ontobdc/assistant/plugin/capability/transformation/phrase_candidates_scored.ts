import { mentions } from '@/ontobdc/assistant/adapter/entity-names';
import { phraseResolutionPortsOf } from '@/ontobdc/assistant/adapter/phrase-ports';
import type {
  AssistantPhraseCandidates,
  AssistantPhraseScore,
  AssistantPhraseTurn,
  InterpretationUtterance,
  PhraseMatch,
} from '@/ontobdc/assistant/domain/model/phrase-turn';
import type { CapabilityContext, CapabilityMetadata } from '@/ontobdc/shared/domain/model/capability';

/** Scores the prompt against the prepared utterances and greetings. */
export class PhraseCandidatesScoredCapability {
  static readonly METADATA: CapabilityMetadata = {
    id: 'org.ontobdc.assistant.plugin.capability.transformation.target.phrase_candidates_scored',
    description: 'Score the prompt against the utterances and the greetings, and keep what reached the minimum.',
  };

  async isSatisfied(context: CapabilityContext): Promise<boolean> {
    if (!context.machine) throw new Error('The context of the capability carries no machine.');
    return context.etl.read(context.machine, context.requestId, context.state) !== undefined;
  }

  async execute(context: CapabilityContext): Promise<void> {
    if (!context.machine) throw new Error('The context of the capability carries no machine.');
    const received = context.etl.read(context.machine, context.requestId, 'phrase_received')?.result as AssistantPhraseTurn | undefined;
    const prepared = context.etl.read(context.machine, context.requestId, 'phrase_candidates_prepared')?.result as AssistantPhraseCandidates | undefined;
    if (!received?.text || !received.language) throw new Error('The phrase resolution of the assistant has no received prompt.');
    if (!prepared) throw new Error('The phrase resolution of the assistant has no prepared candidates.');

    const ports = phraseResolutionPortsOf(context.requestId);
    const reading = await ports.scorer.match(
      received.text,
      received.language,
      prepared.utterances,
      prepared.greetings,
      (item) => item.requires === undefined || mentions(received.text, item.requires),
      prepared.made,
    );
    const minimum = ports.minimumScore;
    if (typeof minimum !== 'number' || !Number.isFinite(minimum)) throw new Error('The phrase resolution has no minimum score.');

    let scored: AssistantPhraseScore;
    if (reading.greeting) {
      if (reading.greeting.score < minimum) {
        scored = { matched: false, greeting: false, reading, close: [], offers: [] };
      } else {
        const offers: InterpretationUtterance[] = [];
        for (const name of reading.greeting.offers) {
          const offered = prepared.interpretations.find((item) => item.interpretation === name);
          if (!offered) throw new Error(`The greeting offers the interpretation ${name}, which the usage ontology does not have.`);
          offers.push(offered);
        }
        scored = { matched: true, greeting: true, reading, close: [], offers };
      }
    } else {
      const close: PhraseMatch[] = reading.interpretations.filter((match) => match.score >= minimum);
      scored = { matched: close.length > 0, greeting: false, reading, close, offers: [] };
    }

    context.etl.write(context.machine, context.requestId, context.state, {
      phase: 'done',
      entity: { matched: scored.matched },
      result: scored,
    });
  }
}
