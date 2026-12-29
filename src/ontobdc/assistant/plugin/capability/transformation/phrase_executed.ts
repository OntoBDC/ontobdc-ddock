import type { AssistantPhraseDecision, AssistantPhraseTurn } from '@/ontobdc/assistant/domain/model/phrase-turn';
import { eventBus } from '@/ontobdc/shared/adapter/event-bus';
import type { CapabilityContext, CapabilityMetadata } from '@/ontobdc/shared/domain/model/capability';

const SOURCE = 'assistant_phrase_resolution';

/** Runs the one phrase the prompt means, as if the person had written its line. */
export class PhraseExecutedCapability {
  static readonly METADATA: CapabilityMetadata = {
    id: 'org.ontobdc.assistant.plugin.capability.transformation.target.phrase_executed',
    description: 'Publish the complete command line of the one resolved phrase that reached the auto-execute score.',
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
    if (!resolved?.execute) throw new Error('The phrase resolution of the assistant has no command to run.');
    eventBus.publish('presentation.assistant.message.sent', SOURCE, { text: resolved.execute.commandLine });
    context.etl.write(context.machine, context.requestId, context.state, {
      phase: 'done',
      entity: { text: resolved.execute.commandLine },
      result: resolved,
    });
  }
}
