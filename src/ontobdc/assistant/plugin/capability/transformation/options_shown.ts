import type { AssistantOptionsDecision, AssistantOptionsTurn } from '@/ontobdc/assistant/domain/model/options-turn';
import { eventBus } from '@/ontobdc/shared/adapter/event-bus';
import type { CapabilityContext, CapabilityMetadata } from '@/ontobdc/shared/domain/model/capability';
import { translate } from '@/ontobdc/shared/plugin/i18n';

const SOURCE = 'assistant_best_options';

/** Publishes the assistant reply with the suggestion buttons of the closest options. */
export class OptionsShownCapability {
  static readonly METADATA: CapabilityMetadata = {
    id: 'org.ontobdc.assistant.plugin.capability.transformation.target.options_shown',
    description: 'Publish the assistant reply with the suggestion buttons of the closest catalog commands and phrases.',
  };

  async isSatisfied(context: CapabilityContext): Promise<boolean> {
    if (!context.machine) throw new Error('The context of the capability carries no machine.');
    return context.etl.read(context.machine, context.requestId, context.state) !== undefined;
  }

  async execute(context: CapabilityContext): Promise<void> {
    if (!context.machine) throw new Error('The context of the capability carries no machine.');
    const received = context.etl.read(context.machine, context.requestId, 'options_received')?.result as AssistantOptionsTurn | undefined;
    const resolved = context.etl.read(context.machine, context.requestId, 'options_parameters_resolved')?.result as AssistantOptionsDecision | undefined;
    if (!received) throw new Error('The best options of the assistant have no received prompt.');
    if (!resolved) throw new Error('The best options of the assistant have no resolved parameters.');
    if (resolved.suggestions.length === 0) throw new Error('The best options of the assistant have no suggestion to show.');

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
