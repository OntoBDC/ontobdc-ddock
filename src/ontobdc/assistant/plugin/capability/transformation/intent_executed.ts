import type { AssistantIntentDecision, AssistantIntentTurn } from '@/ontobdc/assistant/domain/model/intent-turn';
import { eventBus } from '@/ontobdc/shared/adapter/event-bus';
import type { CapabilityContext, CapabilityMetadata } from '@/ontobdc/shared/domain/model/capability';

const SOURCE = 'assistant_intent_resolution';

/** Runs the one catalog command the prompt means, as if the person had written its line. */
export class IntentExecutedCapability {
  static readonly METADATA: CapabilityMetadata = {
    id: 'org.ontobdc.assistant.plugin.capability.transformation.target.intent_executed',
    description: 'Publish the complete command line of the one catalog command that reached the auto-execute score.',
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
    if (!resolved?.execute) throw new Error('The intent resolution of the assistant has no command to run.');
    eventBus.publish('presentation.assistant.message.sent', SOURCE, { text: resolved.execute.commandLine });
    context.etl.write(context.machine, context.requestId, context.state, {
      phase: 'done',
      entity: { text: resolved.execute.commandLine },
      result: resolved,
    });
  }
}
