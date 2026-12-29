import type { AssistantIntentTurn } from '@/ontobdc/assistant/domain/model/intent-turn';
import { AssistantIntentResolutionRequestPort as Request } from '@/ontobdc/assistant/plugin/machine/assistant_intent_resolution/port';
import type { CapabilityContext, CapabilityMetadata } from '@/ontobdc/shared/domain/model/capability';

/** Accepts the prompt of the person and the language of the intent resolution. */
export class PromptReceivedCapability {
  static readonly METADATA: CapabilityMetadata = {
    id: 'org.ontobdc.assistant.plugin.capability.transformation.target.prompt_received',
    description: 'Accept the prompt of the person and the language of the intent resolution.',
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
    if (!language) throw new Error('The intent resolution has no language.');
    const turn: AssistantIntentTurn = { text, language };
    context.etl.write(context.machine, context.requestId, context.state, { phase: 'done', entity: { text }, result: turn });
  }
}
