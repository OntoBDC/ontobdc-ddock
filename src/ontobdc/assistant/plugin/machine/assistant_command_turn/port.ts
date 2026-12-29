import type { AssistantCommandTurnResult } from '@/ontobdc/assistant/domain/model/command-turn';
import type { MachineContext, ProcessStatePort, StateEvaluatorPort, StateTransitionHandlerPort } from '@/ontobdc/shared/domain/model/worker';

/** Base contract of the states of a command turn of the assistant. */
export type AssistantCommandTurnProcessStatePort = ProcessStatePort;

/** Says which state a command turn is already in. */
export type AssistantCommandTurnStateEvaluatorPort = StateEvaluatorPort<AssistantCommandTurnProcessStatePort>;

export interface AssistantCommandTurnStateTransitionHandlerPort extends StateTransitionHandlerPort<AssistantCommandTurnProcessStatePort> {
  /** Walks the statechart to its final state and returns what the command turn knows. */
  execute(): Promise<AssistantCommandTurnResult>;
}

/** The keys of what a command turn of the assistant is asked with. */
export class AssistantCommandTurnRequestPort {
  static readonly MESSAGE_KEY = 'message';
  static readonly LANGUAGE_KEY = 'language';
}

/** What one command turn works on: its id in the ETL and what it was asked with. */
export type AssistantCommandTurnContext = MachineContext;
