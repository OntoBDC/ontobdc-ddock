import type { CapabilityContext, CapabilityMetadata } from '@/ontobdc/shared/domain/model/capability';
import type { CommandExecutionResult } from '@/ontobdc/shared/domain/model/command-execution';

/** Records that the command worked, so the turn can leave its answer to be shown. */
export class CommandFinishedSuccessfullyCapability {
  static readonly METADATA: CapabilityMetadata = {
    id: 'org.ontobdc.assistant.plugin.capability.transformation.target.command_finished_successfully',
    description: 'Keep the answer of a command that worked.',
  };

  async isSatisfied(context: CapabilityContext): Promise<boolean> {
    if (!context.machine) throw new Error('The context of the capability carries no machine.');
    return context.etl.read(context.machine, context.requestId, context.state) !== undefined;
  }

  async execute(context: CapabilityContext): Promise<void> {
    if (!context.machine) throw new Error('The context of the capability carries no machine.');
    const executed = context.etl.read(context.machine, context.requestId, 'command_executed');
    const result = executed?.result as CommandExecutionResult | undefined;
    if (!result) throw new Error('The command finished without leaving a result.');
    if (result.success !== true) throw new Error('The command did not work.');
    context.etl.write(context.machine, context.requestId, context.state, {
      phase: 'done',
      entity: executed?.entity ?? {},
      result,
    });
  }
}
