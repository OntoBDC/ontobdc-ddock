import type { CapabilityContext } from '@/ontobdc/shared/domain/model/capability';
import type { ToolTurnConversation, ToolTurnDependencies } from '@/ontobdc/tool/domain/model/turn';

/** Where the machine of a turn keeps what its capabilities share. */
const MACHINE = 'tool_turn';
const DEPENDENCIES_KEY = 'dependencies';
const CONVERSATION_KEY = 'conversation';

function recorded<T>(context: CapabilityContext, key: string): T {
  const record = context.etl.read(MACHINE, context.requestId, key);
  if (!record) throw new Error(`The turn has no ${key}.`);
  return record.result as T;
}

/** What the turn was given when it was made. */
export const dependenciesOf = (context: CapabilityContext): ToolTurnDependencies => recorded<ToolTurnDependencies>(context, DEPENDENCIES_KEY);

/** What the turn knows so far: the capability adds to it. */
export const conversationOf = (context: CapabilityContext): ToolTurnConversation => recorded<ToolTurnConversation>(context, CONVERSATION_KEY);
