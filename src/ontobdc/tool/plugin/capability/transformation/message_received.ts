import type { CapabilityContext, CapabilityMetadata } from '@/ontobdc/shared/domain/model/capability';
import { conversationOf, dependenciesOf } from '@/ontobdc/tool/adapter/turn-context';

/** What the model is told of its work, before anything else: short, because a small model follows a short instruction. */
export const SYSTEM_PROMPT = [
  'You help a person with their BIM project, with the tools you are given.',
  'Call a tool when it can answer, with the parameters it declares and nothing else.',
  'Answer only with what the tools returned: never invent data. If a tool answers with an error, use its hint.',
  'When you have the answer, say it in the language of the person, in a few words.',
].join(' ');

/** Accepts the message and reads the tools in the language of the person. */
export class MessageReceivedCapability {
  static readonly METADATA: CapabilityMetadata = {
    id: 'org.ontobdc.tool.plugin.capability.transformation.target.message_received',
    description: 'Accept the message of the person and read the tools of InfoBIM in their language.',
  };

  async execute(context: CapabilityContext): Promise<void> {
    const turn = conversationOf(context);
    if (!turn.message.trim()) throw new Error('A message with no text cannot be answered.');
    if (!turn.language.trim()) throw new Error('The turn has no language to read the tools in.');
    turn.tools = await dependenciesOf(context).loadCatalog(turn.language);
    turn.messages = [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: turn.message },
    ];
  }
}
