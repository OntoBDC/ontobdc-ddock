import type { CapabilityContext, CapabilityMetadata } from '@/ontobdc/shared/domain/model/capability';
import type { AssistantCommandTurn } from '@/ontobdc/assistant/domain/model/command-turn';
import { AssistantCommandTurnRequestPort as Request } from '@/ontobdc/assistant/plugin/machine/assistant_command_turn/port';

/** Accepts the message of the person and the language of the command turn. */
export class MessageReceivedCapability {
  static readonly METADATA: CapabilityMetadata = {
    id: 'org.ontobdc.assistant.plugin.capability.transformation.target.message_received',
    description: 'Accept the message of the person and the language of the command turn.',
  };

  /** Whether this turn already received its message. */
  async isSatisfied(context: CapabilityContext): Promise<boolean> {
    if (!context.machine) throw new Error('The context of the capability carries no machine.');
    return context.etl.read(context.machine, context.requestId, context.state) !== undefined;
  }

  async execute(context: CapabilityContext): Promise<void> {
    if (!context.machine) throw new Error('The context of the capability carries no machine.');
    const message = context.parameters[Request.MESSAGE_KEY]?.trim();
    const language = context.parameters[Request.LANGUAGE_KEY]?.trim();
    if (!message) throw new Error('A message with no text cannot be received.');
    if (!language) throw new Error('The turn has no language.');
    const turn: AssistantCommandTurn = { message, language };
    context.etl.write(context.machine, context.requestId, context.state, { phase: 'done', entity: { message }, result: turn });
  }
}
