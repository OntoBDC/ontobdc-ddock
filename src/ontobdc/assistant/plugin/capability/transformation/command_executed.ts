import { requestCommand } from '@/ontobdc/shared/adapter/command-request';
import type { CapabilityContext, CapabilityMetadata } from '@/ontobdc/shared/domain/model/capability';
import type { CommandExecutionResult } from '@/ontobdc/shared/domain/model/command-execution';
import { CommandFailedError } from '@/ontobdc/shared/domain/exception/command-failed';

const SOURCE = 'assistant_command_turn';

/** Runs the identified command through the command request of the application and records the answer. */
export class CommandExecutedCapability {
  static readonly METADATA: CapabilityMetadata = {
    id: 'org.ontobdc.assistant.plugin.capability.transformation.target.command_executed',
    description: 'Run the identified command and record what it answered, whether it worked or not.',
  };

  async isSatisfied(context: CapabilityContext): Promise<boolean> {
    if (!context.machine) throw new Error('The context of the capability carries no machine.');
    return context.etl.read(context.machine, context.requestId, context.state) !== undefined;
  }

  async execute(context: CapabilityContext): Promise<void> {
    if (!context.machine) throw new Error('The context of the capability carries no machine.');
    const identified = context.etl.read(context.machine, context.requestId, 'command_identified');
    const command = (identified?.entity as { command?: string } | undefined)?.command;
    if (!command) throw new Error('The turn of the assistant has no identified command.');

    let result: CommandExecutionResult;
    try {
      result = await requestCommand(command, SOURCE);
    } catch (error) {
      if (error instanceof CommandFailedError) {
        result = error.result ?? {
          requestId: context.requestId,
          success: false,
          code: null,
          stdin: command,
          stdout: null,
          stderr: error.message,
        };
      } else {
        result = {
          requestId: context.requestId,
          success: false,
          code: null,
          stdin: command,
          stdout: null,
          stderr: error instanceof Error ? error.message : String(error),
        };
      }
    }

    context.etl.write(context.machine, context.requestId, context.state, {
      phase: 'done',
      entity: { command },
      result,
    });
  }
}
