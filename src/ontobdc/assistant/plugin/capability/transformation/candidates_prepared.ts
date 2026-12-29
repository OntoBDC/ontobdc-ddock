import { intentResolutionPortsOf } from '@/ontobdc/assistant/adapter/intent-ports';
import type { AssistantIntentCandidates, AssistantIntentTurn } from '@/ontobdc/assistant/domain/model/intent-turn';
import type { CapabilityContext, CapabilityMetadata } from '@/ontobdc/shared/domain/model/capability';

/** Loads the CLI command catalog the prompt is scored against. */
export class CandidatesPreparedCapability {
  static readonly METADATA: CapabilityMetadata = {
    id: 'org.ontobdc.assistant.plugin.capability.transformation.target.candidates_prepared',
    description: 'Load the commands of the CLI catalog, each with the description the prompt is scored against.',
  };

  async isSatisfied(context: CapabilityContext): Promise<boolean> {
    if (!context.machine) throw new Error('The context of the capability carries no machine.');
    return context.etl.read(context.machine, context.requestId, context.state) !== undefined;
  }

  async execute(context: CapabilityContext): Promise<void> {
    if (!context.machine) throw new Error('The context of the capability carries no machine.');
    const received = context.etl.read(context.machine, context.requestId, 'prompt_received');
    const turn = received?.result as AssistantIntentTurn | undefined;
    if (!turn?.text || !turn.language) throw new Error('The intent resolution of the assistant has no received prompt.');

    const ports = intentResolutionPortsOf(context.requestId);
    const commands = await ports.catalog.load();
    if (commands.length === 0) throw new Error('The catalog of commands is empty: there is nothing to rank the prompt against.');
    for (const command of commands) {
      if (!command.id?.trim()) throw new Error('A catalog command has no id.');
      if (!command.description?.trim()) throw new Error(`The catalog command ${command.id} has no description.`);
      if (!command.commandLine?.trim()) throw new Error(`The catalog command ${command.id} has no command line.`);
    }

    const prepared: AssistantIntentCandidates = { commands };
    context.etl.write(context.machine, context.requestId, context.state, {
      phase: 'done',
      entity: { count: commands.length },
      result: prepared,
    });
  }
}
