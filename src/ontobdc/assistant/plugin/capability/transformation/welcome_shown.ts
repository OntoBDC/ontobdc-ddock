import type { AssistantMobileWelcomeFound } from '@/ontobdc/assistant/domain/model/mobile-welcome';
import { eventBus } from '@/ontobdc/shared/adapter/event-bus';
import type { CapabilityContext, CapabilityMetadata } from '@/ontobdc/shared/domain/model/capability';

const SOURCE = 'assistant_mobile_welcome';

/** Publishes the assistant reply of the mobile welcome, with the options the ontology offers as buttons. */
export class WelcomeShownCapability {
  static readonly METADATA: CapabilityMetadata = {
    id: 'org.ontobdc.assistant.plugin.capability.transformation.target.welcome_shown',
    description: 'Publish the assistant reply of the mobile welcome, with the options the ontology offers as buttons.',
  };

  async isSatisfied(context: CapabilityContext): Promise<boolean> {
    if (!context.machine) throw new Error('The context of the capability carries no machine.');
    return context.etl.read(context.machine, context.requestId, context.state) !== undefined;
  }

  async execute(context: CapabilityContext): Promise<void> {
    if (!context.machine) throw new Error('The context of the capability carries no machine.');
    const found = context.etl.read(context.machine, context.requestId, 'welcome_found')?.result as AssistantMobileWelcomeFound | undefined;
    if (!found) throw new Error('The mobile welcome of the assistant has no messages to show.');
    if (found.messages.length === 0) throw new Error('The mobile welcome of the assistant has no message to show.');
    for (const message of found.messages) {
      eventBus.publish('presentation.assistant.reply.requested', SOURCE, { text: message.text, options: message.options });
    }
    context.etl.write(context.machine, context.requestId, context.state, {
      phase: 'done',
      entity: { count: found.messages.length },
      result: found,
    });
  }
}
