/** A parameter of a tool as the catalog tells it: flat, a string or a boolean, with a short description. */
export type ToolParameterSchema = { type: 'string' | 'boolean'; description: string };

/**
 * A command of InfoBIM as a tool, as `infobim.toolbox` exports it. `phrasings` and `interpretations` are for whoever picks the tools
 * nearest to what the person wrote: the model is never told of them.
 */
export type ToolFunction = {
  name: string;
  description: string;
  /** Other ways to say what the tool does, in the language of the catalog. */
  phrasings: string[];
  /** Whether running it changes the project: the interface may ask before it does. */
  mutates: boolean;
  /** The names, in the usage ontology of brasidatacenter, of the ways of asking for it that the ontology has. */
  interpretations: string[];
  parameters: { type: 'object'; properties: Record<string, ToolParameterSchema>; required: string[] };
};

/** What a model is told of a tool: the shape of the function calling of chat templates. */
export type ModelTool = {
  type: 'function';
  function: { name: string; description: string; parameters: ToolFunction['parameters'] };
};

export type ChatMessage = { role: 'system' | 'user' | 'assistant' | 'tool'; content: string };

/** What a tool answers, always the same: `ok`, what it gives, what went wrong, and what to do next. */
export type ToolAnswer = { ok: boolean; data: unknown; error: string | null; hint: string | null };

/** A call a model asked for, as it was written: the arguments are JSON text. */
export type ParsedToolCall = { name: string; arguments: string };

/** A call that was made, or refused, and what came of it. */
export type ToolCallRecord = {
  name: string;
  arguments: string;
  /** Whether it changes the project; null when the call was refused before it was known. */
  mutates: boolean | null;
  answer: ToolAnswer;
};

/** A call of a tool that the person is asked to allow before it runs. */
export type ToolConfirmation = { name: string; arguments: Record<string, unknown>; argv: string[] };

/** What the person says to a call that changes the project. */
export type Confirm = (call: ToolConfirmation) => Promise<boolean>;
