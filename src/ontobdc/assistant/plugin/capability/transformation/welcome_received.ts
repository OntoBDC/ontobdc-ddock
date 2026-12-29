import type { AssistantMobileWelcomeTurn } from '@/ontobdc/assistant/domain/model/mobile-welcome';
import { AssistantMobileWelcomeRequestPort as Request } from '@/ontobdc/assistant/plugin/machine/assistant_mobile_welcome/port';
import type { CapabilityContext, CapabilityMetadata } from '@/ontobdc/shared/domain/model/capability';

/** Accepts the language of the mobile welcome, once the layout is mounted. */
export class WelcomeReceivedCapability {
  static readonly METADATA: CapabilityMetadata = {
    id: 'org.ontobdc.assistant.plugin.capability.transformation.target.welcome_received',
    description: 'Accept the language of the mobile welcome, once the layout is mounted.',
  };

  async isSatisfied(context: CapabilityContext): Promise<boolean> {
    if (!context.machine) throw new Error('The context of the capability carries no machine.');
    return context.etl.read(context.machine, context.requestId, context.state) !== undefined;
  }

  async execute(context: CapabilityContext): Promise<void> {
    if (!context.machine) throw new Error('The context of the capability carries no machine.');
    const language = context.parameters[Request.LANGUAGE_KEY]?.trim();
    if (!language) throw new Error('The mobile welcome of the assistant has no language.');
    const turn: AssistantMobileWelcomeTurn = { language };
    context.etl.write(context.machine, context.requestId, context.state, { phase: 'done', entity: { language }, result: turn });
  }
}
