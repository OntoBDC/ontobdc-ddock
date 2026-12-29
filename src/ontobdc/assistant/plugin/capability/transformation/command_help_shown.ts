import { asksForHelp, helpCommandOf, resultHasHelp } from '@/ontobdc/assistant/adapter/command-message';
import type { AssistantCommandTurnAnswer } from '@/ontobdc/assistant/domain/model/command-turn';
import { requestCommand } from '@/ontobdc/shared/adapter/command-request';
import type { CapabilityContext, CapabilityMetadata } from '@/ontobdc/shared/domain/model/capability';
import type { CommandExecutionResult } from '@/ontobdc/shared/domain/model/command-execution';
import { CommandFailedError } from '@/ontobdc/shared/domain/exception/command-failed';

const SOURCE = 'assistant_command_turn';

/** The answer of a help run, whether that run worked or not: help itself is what is shown. */
async function helpOf(command: string): Promise<CommandExecutionResult> {
  try {
    return await requestCommand(command, SOURCE, { container: 'none' });
  } catch (error) {
    if (error instanceof CommandFailedError && error.result) return error.result;
    throw error instanceof Error ? error : new Error(String(error));
  }
}

/**
 * After a command fails, keeps the help to show: the failure itself when it already carries usage,
 * otherwise the help of the program (and of the subcommand, when there is one). A line that already
 * asked for help is not asked again.
 */
export class CommandHelpShownCapability {
  static readonly METADATA: CapabilityMetadata = {
    id: 'org.ontobdc.assistant.plugin.capability.transformation.target.command_help_shown',
    description: 'Keep the help of a command that did not work, asking for it when the failure did not already carry it.',
  };

  async isSatisfied(context: CapabilityContext): Promise<boolean> {
    if (!context.machine) throw new Error('The context of the capability carries no machine.');
    return context.etl.read(context.machine, context.requestId, context.state) !== undefined;
  }

  async execute(context: CapabilityContext): Promise<void> {
    if (!context.machine) throw new Error('The context of the capability carries no machine.');
    const executed = context.etl.read(context.machine, context.requestId, 'command_executed');
    const command = (executed?.entity as { command?: string } | undefined)?.command;
    const result = executed?.result as CommandExecutionResult | undefined;
    if (!command) throw new Error('The turn of the assistant has no executed command.');
    if (!result) throw new Error('The command finished without leaving a result.');
    if (result.success === true) throw new Error('The command worked, so its help is not what the turn shows.');

    const shown: AssistantCommandTurnAnswer = { command, result, failed: true };
    if (!resultHasHelp(result) && !asksForHelp(command)) {
      shown.help = await helpOf(helpCommandOf(command));
    }

    context.etl.write(context.machine, context.requestId, context.state, {
      phase: 'done',
      entity: { command },
      result: shown,
    });
  }
}
