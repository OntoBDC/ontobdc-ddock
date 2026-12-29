import { isCommandMessage } from '@/ontobdc/assistant/adapter/command-message';
import type { AssistantCommandTurn } from '@/ontobdc/assistant/domain/model/command-turn';
import { splitCommandLine } from '@/ontobdc/shared/adapter/command-line';
import type { CapabilityContext, CapabilityMetadata } from '@/ontobdc/shared/domain/model/capability';

/** Records that the received message is a command of a program the runtime runs. */
export class CommandIdentifiedCapability {
  static readonly METADATA: CapabilityMetadata = {
    id: 'org.ontobdc.assistant.plugin.capability.transformation.target.command_identified',
    description: 'Identify the received message as a command of a program the runtime runs.',
  };

  async isSatisfied(context: CapabilityContext): Promise<boolean> {
    if (!context.machine) throw new Error('The context of the capability carries no machine.');
    return context.etl.read(context.machine, context.requestId, context.state) !== undefined;
  }

  async execute(context: CapabilityContext): Promise<void> {
    if (!context.machine) throw new Error('The context of the capability carries no machine.');
    const received = context.etl.read(context.machine, context.requestId, 'message_received');
    const turn = received?.result as AssistantCommandTurn | undefined;
    if (!turn?.message) throw new Error('The command turn of the assistant has no received message.');
    if (!isCommandMessage(turn.message)) throw new Error('The received message is not a command.');
    const argv = splitCommandLine(turn.message);
    context.etl.write(context.machine, context.requestId, context.state, {
      phase: 'done',
      entity: { command: turn.message },
      result: { argv },
    });
  }
}
