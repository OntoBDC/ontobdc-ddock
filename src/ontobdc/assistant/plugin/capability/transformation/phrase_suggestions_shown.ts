import type { AssistantPhraseDecision, AssistantPhraseTurn } from '@/ontobdc/assistant/domain/model/phrase-turn';
import { eventBus } from '@/ontobdc/shared/adapter/event-bus';
import type { CapabilityContext, CapabilityMetadata } from '@/ontobdc/shared/domain/model/capability';
import { translate } from '@/ontobdc/shared/plugin/i18n';

const SOURCE = 'assistant_phrase_resolution';

/** Publishes the assistant reply with the suggestion buttons of a matched phrase. */
export class PhraseSuggestionsShownCapability {
  static readonly METADATA: CapabilityMetadata = {
    id: 'org.ontobdc.assistant.plugin.capability.transformation.target.phrase_suggestions_shown',
    description: 'Publish the assistant reply with the suggestion buttons of a matched phrase.',
  };

  async isSatisfied(context: CapabilityContext): Promise<boolean> {
    if (!context.machine) throw new Error('The context of the capability carries no machine.');
    return context.etl.read(context.machine, context.requestId, context.state) !== undefined;
  }

  async execute(context: CapabilityContext): Promise<void> {
    if (!context.machine) throw new Error('The context of the capability carries no machine.');
    const received = context.etl.read(context.machine, context.requestId, 'phrase_received')?.result as AssistantPhraseTurn | undefined;
    const resolved = context.etl.read(context.machine, context.requestId, 'phrase_parameters_resolved')?.result as AssistantPhraseDecision | undefined;
    if (!received) throw new Error('The phrase resolution of the assistant has no received prompt.');
    if (!resolved) throw new Error('The phrase resolution of the assistant has no resolved parameters.');
    if (resolved.suggestions.length === 0) throw new Error('The phrase resolution of the assistant has no suggestion to show.');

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
