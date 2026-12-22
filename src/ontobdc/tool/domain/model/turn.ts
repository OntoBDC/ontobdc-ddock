import type { Embed, RankedTool } from '@/ontobdc/tool/adapter/tool-ranker';
import type { ParsedModelText } from '@/ontobdc/tool/adapter/tool-call-parser';
import type { ToolExecutor } from '@/ontobdc/tool/adapter/tool-executor';
import type { ToolModel } from '@/ontobdc/tool/adapter/tool-model';
import type { ChatMessage, Confirm, ToolCallRecord, ToolFunction } from '@/ontobdc/tool/domain/model/tool';

/** The numbers a turn is run by. */
export type ToolTurnSettings = {
  /** How close (the cosine) the description of a tool has to be to a message for the tool to count as one the message may mean. */
  minimumScore: number;
  /** How many such tools make the descriptions enough: with fewer, the ontologies are consulted too. */
  confident: number;
  /** How many tools the model is told of. */
  offered: number;
  /** How many calls a turn may make, the ones that were refused and the ones written badly included. */
  maxCalls: number;
};

/** What the machine of a turn works with, which is not a text: what it is given when it is made. */
export type ToolTurnDependencies = {
  model: ToolModel;
  embed: Embed;
  executor: ToolExecutor;
  settings: ToolTurnSettings;
  /** The tools in a language. */
  loadCatalog: (language: string) => Promise<ToolFunction[]>;
  /** The ways of asking for each interpretation of the usage ontology, in a language. */
  loadUtterances: (language: string) => Promise<{ interpretation: string; utterance: string }[]>;
  /** Asks the person before a call that changes the project; with none, every call runs. */
  confirm?: Confirm;
};

/** What a turn knows as it goes: each state adds to it, and the states that come back (the model and the tools) read what the last one left. */
export type ToolTurnConversation = {
  message: string;
  language: string;
  tools: ToolFunction[];
  scores: RankedTool[];
  /** The tools the model is told of. */
  offered: ToolFunction[];
  messages: ChatMessage[];
  /** What the model wrote the last time it was asked. */
  asked: ParsedModelText | null;
  records: ToolCallRecord[];
  /** The calls made, refused or written badly: what the limit counts. */
  calls: number;
};

/** How a turn ended. */
export type ToolTurnOutcome = {
  /** `answered`, or `call_limit_reached`. */
  state: string;
  /** What the model said to the person. */
  text: string;
  records: ToolCallRecord[];
};
