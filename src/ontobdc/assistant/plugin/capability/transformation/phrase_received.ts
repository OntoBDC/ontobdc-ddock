import type { AssistantPhraseTurn } from '@/ontobdc/assistant/domain/model/phrase-turn';
import { AssistantPhraseResolutionRequestPort as Request } from '@/ontobdc/assistant/plugin/machine/assistant_phrase_resolution/port';
import type { CapabilityContext, CapabilityMetadata } from '@/ontobdc/shared/domain/model/capability';

/** Accepts the unmatched prompt of the person and the language of the phrase resolution. */
export class PhraseReceivedCapability {
  static readonly METADATA: CapabilityMetadata = {
    id: 'org.ontobdc.assistant.plugin.capability.transformation.target.phrase_received',
    description: 'Accept the unmatched prompt of the person and the language of the phrase resolution.',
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
    if (!language) throw new Error('The phrase resolution has no language.');
    const turn: AssistantPhraseTurn = { text, language };
    context.etl.write(context.machine, context.requestId, context.state, { phase: 'done', entity: { text }, result: turn });
  }
}
