import type { CapabilityContext, CapabilityMetadata } from '@/ontobdc/shared/domain/model/capability';
import { parseModelText } from '@/ontobdc/tool/adapter/tool-call-parser';
import { conversationOf, dependenciesOf } from '@/ontobdc/tool/adapter/turn-context';
import type { ModelTool } from '@/ontobdc/tool/domain/model/tool';

/** Tells the model the conversation and the tools nearest to the message, and reads what it wrote. */
export class ModelAskedCapability {
  static readonly METADATA: CapabilityMetadata = {
    id: 'org.ontobdc.tool.plugin.capability.transformation.target.model_asked',
    description: 'Ask the language model, with the tools chosen, and read the calls it wrote.',
  };

  async execute(context: CapabilityContext): Promise<void> {
    const turn = conversationOf(context);
    const tools: ModelTool[] = turn.offered.map((tool) => ({
      type: 'function',
      function: { name: tool.name, description: tool.description, parameters: tool.parameters },
    }));
    const raw = await dependenciesOf(context).model.generate(turn.messages, tools);
    turn.messages.push({ role: 'assistant', content: raw });
    turn.asked = parseModelText(raw);
  }
}
