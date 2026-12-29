import { mobileWelcomePortsOf } from '@/ontobdc/assistant/adapter/mobile-welcome-ports';
import type { AssistantMobileWelcomeFound, AssistantMobileWelcomeTurn } from '@/ontobdc/assistant/domain/model/mobile-welcome';
import type { FeatureMessage, FeatureMessageOption } from '@/ontobdc/shared/domain/model/python-command';
import type { CapabilityContext, CapabilityMetadata } from '@/ontobdc/shared/domain/model/capability';

const LOGIN = 'presentation.user.login.requested';
const CONNECT = 'presentation.container.remote.picker.requested';

const optionOf = (messages: FeatureMessage[], event: string): FeatureMessageOption | undefined =>
  messages.flatMap((message) => message.options).find((option) => option.event === event);

/** Looks up the welcome of the mobile layout in the feature ontology, with the Login and Connect remotely buttons. */
export class WelcomeFoundCapability {
  static readonly METADATA: CapabilityMetadata = {
    id: 'org.ontobdc.assistant.plugin.capability.transformation.target.welcome_found',
    description: 'Look up the welcome of the mobile layout in the feature ontology, with the Login and Connect remotely buttons.',
  };

  async isSatisfied(context: CapabilityContext): Promise<boolean> {
    if (!context.machine) throw new Error('The context of the capability carries no machine.');
    return context.etl.read(context.machine, context.requestId, context.state) !== undefined;
  }

  async execute(context: CapabilityContext): Promise<void> {
    if (!context.machine) throw new Error('The context of the capability carries no machine.');
    const received = context.etl.read(context.machine, context.requestId, 'welcome_received')?.result as AssistantMobileWelcomeTurn | undefined;
    if (!received?.language) throw new Error('The mobile welcome of the assistant has no received language.');
    const ports = mobileWelcomePortsOf(context.requestId);
    if (!ports.layout.mobile()) throw new Error('The mobile welcome of the assistant runs only on the mobile layout.');
    const language = received.language;
    const messages = await ports.ontology.load(language, { applicationWelcome: ports.locale.applicationWelcome(language) });
    if (messages === null || messages.length === 0) {
      throw new Error('The feature ontology has no welcome for the mobile layout.');
    }
    for (const message of messages) {
      if (!message.text.trim()) throw new Error('The welcome of the mobile layout has no text.');
    }
    if (!optionOf(messages, LOGIN)) throw new Error('The welcome of the mobile layout has no Login button.');
    if (!optionOf(messages, CONNECT)) throw new Error('The welcome of the mobile layout has no Connect remotely button.');
    const found: AssistantMobileWelcomeFound = { messages };
    context.etl.write(context.machine, context.requestId, context.state, {
      phase: 'done',
      entity: { language, count: messages.length },
      result: found,
    });
  }
}
