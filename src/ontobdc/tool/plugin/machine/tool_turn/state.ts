/** The states of a turn with a language model that may call tools. */
export const ToolTurnState = {
  UNDEFINED: 'undefined',
  MESSAGE_RECEIVED: 'message_received',
  TOOLS_CHOSEN_BY_DESCRIPTION: 'tools_chosen_by_description',
  TOOLS_CHOSEN_BY_ONTOLOGY: 'tools_chosen_by_ontology',
  MODEL_ASKED: 'model_asked',
  TOOL_CALLED: 'tool_called',
  ANSWERED: 'answered',
  CALL_LIMIT_REACHED: 'call_limit_reached',
} as const;

export type ToolTurnStateValue = (typeof ToolTurnState)[keyof typeof ToolTurnState];
