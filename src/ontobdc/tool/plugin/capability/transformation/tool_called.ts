import type { CapabilityContext, CapabilityMetadata } from '@/ontobdc/shared/domain/model/capability';
import { conversationOf, dependenciesOf } from '@/ontobdc/tool/adapter/turn-context';
import type { ToolAnswer } from '@/ontobdc/tool/domain/model/tool';

const told = (answer: ToolAnswer): string => JSON.stringify(answer);

/**
 * Makes the calls the model wrote, one after the other, up to the limit of the turn, and tells the model what came of each. A call that was
 * written badly is told to it as the answer of a tool that failed, so it can write it again; it counts as a call, so a model that keeps
 * writing them is stopped. The calls the limit leaves no room for are not made.
 */
export class ToolCalledCapability {
  static readonly METADATA: CapabilityMetadata = {
    id: 'org.ontobdc.tool.plugin.capability.transformation.target.tool_called',
    description: 'Make the calls the model asked for, within the limit of the turn, and tell the model what came of them.',
  };

  async execute(context: CapabilityContext): Promise<void> {
    const turn = conversationOf(context);
    const { executor, confirm, settings } = dependenciesOf(context);
    const asked = turn.asked;
    if (!asked) throw new Error('The model was not asked.');

    for (const problem of asked.problems) {
      if (turn.calls >= settings.maxCalls) return;
      turn.calls += 1;
      turn.messages.push({ role: 'tool', content: told({ ok: false, data: null, error: problem, hint: null }) });
    }
    for (const call of asked.calls) {
      if (turn.calls >= settings.maxCalls) return;
      turn.calls += 1;
      const record = await executor.call(call, turn.offered, confirm);
      turn.records.push(record);
      turn.messages.push({ role: 'tool', content: told(record.answer) });
    }
  }
}
