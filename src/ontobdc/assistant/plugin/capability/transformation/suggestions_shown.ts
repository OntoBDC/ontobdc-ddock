import type { AssistantIntentDecision, AssistantIntentTurn } from '@/ontobdc/assistant/domain/model/intent-turn';
import { eventBus } from '@/ontobdc/shared/adapter/event-bus';
import type { CapabilityContext, CapabilityMetadata } from '@/ontobdc/shared/domain/model/capability';
import { translate } from '@/ontobdc/shared/plugin/i18n';

const SOURCE = 'assistant_intent_resolution';

/** Publishes the assistant reply with the suggestion buttons. */
export class SuggestionsShownCapability {
  static readonly METADATA: CapabilityMetadata = {
    id: 'org.ontobdc.assistant.plugin.capability.transformation.target.suggestions_shown',
    description: 'Publish the assistant reply with the suggestion buttons of a matched prompt.',
  };

  async isSatisfied(context: CapabilityContext): Promise<boolean> {
    if (!context.machine) throw new Error('The context of the capability carries no machine.');
    return context.etl.read(context.machine, context.requestId, context.state) !== undefined;
  }

  async execute(context: CapabilityContext): Promise<void> {
    if (!context.machine) throw new Error('The context of the capability carries no machine.');
    const received = context.etl.read(context.machine, context.requestId, 'prompt_received')?.result as AssistantIntentTurn | undefined;
    const resolved = context.etl.read(context.machine, context.requestId, 'commands_resolved')?.result as AssistantIntentDecision | undefined;
    if (!received) throw new Error('The intent resolution of the assistant has no received prompt.');
    if (!resolved) throw new Error('The intent resolution of the assistant has no resolved commands.');
    if (resolved.suggestions.length === 0) throw new Error('The intent resolution of the assistant has no suggestion to show.');

    eventBus.publish('presentation.assistant.reply.requested', SOURCE, {
      text: translate('assistant.intent.suggested'),
      suggestions: resolved.suggestions,
    });
    context.etl.write(context.machine, context.requestId, context.state, {
      phase: 'done',
      entity: { text: received.text },
      result: resolved,
    });
  }
}
