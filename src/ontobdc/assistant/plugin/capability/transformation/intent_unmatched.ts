import type { AssistantIntentTurn } from '@/ontobdc/assistant/domain/model/intent-turn';
import { eventBus } from '@/ontobdc/shared/adapter/event-bus';
import type { CapabilityContext, CapabilityMetadata } from '@/ontobdc/shared/domain/model/capability';

const SOURCE = 'assistant_intent_resolution';

/** Publishes that the prompt matched no catalog command. */
export class IntentUnmatchedCapability {
  static readonly METADATA: CapabilityMetadata = {
    id: 'org.ontobdc.assistant.plugin.capability.transformation.target.intent_unmatched',
    description: 'Publish that the prompt matched no catalog command.',
  };

  async isSatisfied(context: CapabilityContext): Promise<boolean> {
    if (!context.machine) throw new Error('The context of the capability carries no machine.');
    return context.etl.read(context.machine, context.requestId, context.state) !== undefined;
  }

  async execute(context: CapabilityContext): Promise<void> {
    if (!context.machine) throw new Error('The context of the capability carries no machine.');
    const received = context.etl.read(context.machine, context.requestId, 'prompt_received')?.result as AssistantIntentTurn | undefined;
    if (!received?.text || !received.language) throw new Error('The intent resolution of the assistant has no received prompt.');
    eventBus.publish('presentation.assistant.intent.unmatched', SOURCE, { text: received.text, language: received.language });
    context.etl.write(context.machine, context.requestId, context.state, {
      phase: 'done',
      entity: { text: received.text },
      result: received,
    });
  }
}
