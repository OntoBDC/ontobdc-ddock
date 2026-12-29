import type { AssistantOptionsTurn } from '@/ontobdc/assistant/domain/model/options-turn';
import { AssistantBestOptionsRequestPort as Request } from '@/ontobdc/assistant/plugin/machine/assistant_best_options/port';
import type { CapabilityContext, CapabilityMetadata } from '@/ontobdc/shared/domain/model/capability';

/** Accepts the unmatched prompt of the person and the language of the best-options turn. */
export class OptionsReceivedCapability {
  static readonly METADATA: CapabilityMetadata = {
    id: 'org.ontobdc.assistant.plugin.capability.transformation.target.options_received',
    description: 'Accept the unmatched prompt of the person and the language of the best-options turn.',
  };

  async isSatisfied(context: CapabilityContext): Promise<boolean> {
    if (!context.machine) throw new Error('The context of the capability carries no machine.');
    return context.etl.read(context.machine, context.requestId, context.state) !== undefined;
  }

  async execute(context: CapabilityContext): Promise<void> {
    if (!context.machine) throw new Error('The context of the capability carries no machine.');
    const text = context.parameters[Request.TEXT_KEY]?.trim();
    const language = context.parameters[Request.LANGUAGE_KEY]?.trim();
    if (!text) throw new Error('A prompt with no text cannot be received.');
    if (!language) throw new Error('The best options of the assistant have no language.');
    const turn: AssistantOptionsTurn = { text, language };
    context.etl.write(context.machine, context.requestId, context.state, { phase: 'done', entity: { text }, result: turn });
  }
}
