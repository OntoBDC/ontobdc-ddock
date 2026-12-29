import type { AssistantPhraseTurn } from '@/ontobdc/assistant/domain/model/phrase-turn';
import { eventBus } from '@/ontobdc/shared/adapter/event-bus';
import type { CapabilityContext, CapabilityMetadata } from '@/ontobdc/shared/domain/model/capability';

const SOURCE = 'assistant_phrase_resolution';

/** Publishes that the prompt matched no greeting and no phrase of the usage ontology. */
export class PhraseUnmatchedCapability {
  static readonly METADATA: CapabilityMetadata = {
    id: 'org.ontobdc.assistant.plugin.capability.transformation.target.phrase_unmatched',
    description: 'Publish that the prompt matched no greeting and no phrase of the usage ontology.',
  };

  async isSatisfied(context: CapabilityContext): Promise<boolean> {
    if (!context.machine) throw new Error('The context of the capability carries no machine.');
    return context.etl.read(context.machine, context.requestId, context.state) !== undefined;
  }

  async execute(context: CapabilityContext): Promise<void> {
    if (!context.machine) throw new Error('The context of the capability carries no machine.');
    const received = context.etl.read(context.machine, context.requestId, 'phrase_received')?.result as AssistantPhraseTurn | undefined;
    if (!received?.text || !received.language) throw new Error('The phrase resolution of the assistant has no received prompt.');
    eventBus.publish('presentation.assistant.phrase.unmatched', SOURCE, { text: received.text, language: received.language });
    context.etl.write(context.machine, context.requestId, context.state, {
      phase: 'done',
      entity: { text: received.text },
      result: received,
    });
  }
}
