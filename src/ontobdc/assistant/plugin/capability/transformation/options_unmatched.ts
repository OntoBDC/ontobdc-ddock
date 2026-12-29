import type { AssistantOptionsTurn } from '@/ontobdc/assistant/domain/model/options-turn';
import { eventBus } from '@/ontobdc/shared/adapter/event-bus';
import type { CapabilityContext, CapabilityMetadata } from '@/ontobdc/shared/domain/model/capability';

const SOURCE = 'assistant_best_options';

/** Publishes that the prompt reached no catalog command and no usage-ontology phrase close enough to offer. */
export class OptionsUnmatchedCapability {
  static readonly METADATA: CapabilityMetadata = {
    id: 'org.ontobdc.assistant.plugin.capability.transformation.target.options_unmatched',
    description: 'Publish that the prompt reached no catalog command and no usage-ontology phrase close enough to offer.',
  };

  async isSatisfied(context: CapabilityContext): Promise<boolean> {
    if (!context.machine) throw new Error('The context of the capability carries no machine.');
    return context.etl.read(context.machine, context.requestId, context.state) !== undefined;
  }

  async execute(context: CapabilityContext): Promise<void> {
    if (!context.machine) throw new Error('The context of the capability carries no machine.');
    const received = context.etl.read(context.machine, context.requestId, 'options_received')?.result as AssistantOptionsTurn | undefined;
    if (!received?.text || !received.language) throw new Error('The best options of the assistant have no received prompt.');
    eventBus.publish('presentation.assistant.options.unmatched', SOURCE, { text: received.text, language: received.language });
    context.etl.write(context.machine, context.requestId, context.state, {
      phase: 'done',
      entity: { text: received.text },
      result: received,
    });
  }
}
