import type { ProcessStatePort, StateEvaluatorPort, StateTransitionHandlerPort } from '@/ontobdc/shared/domain/model/worker';
import type { CommandExecutionResult } from '@/ontobdc/shared/domain/model/command-execution';

/** Base contract of the states of local_command_execution. */
export type LocalCommandExecutionProcessStatePort = ProcessStatePort;

/** Says which state a run of local_command_execution is already in. */
export type LocalCommandExecutionStateEvaluatorPort = StateEvaluatorPort<LocalCommandExecutionProcessStatePort>;

export interface LocalCommandExecutionStateTransitionHandlerPort extends StateTransitionHandlerPort<LocalCommandExecutionProcessStatePort> {
  /** Walks the statechart to a final state. */
  execute(): Promise<LocalCommandExecutionOutcome>;
}

/** What running a command is asked with. */
export type LocalCommandExecutionRequest = {
  requestId: string;
  /** The command as typed, such as `ontobdc container --refresh`. */
  command: string;
  /** `none` for a command that needs no container (it reads only what the ontologies hold): it runs in an empty directory when none is open. */
  container?: 'none';
};

/** How running a command ended: the state it reached and what the command answered. */
export type LocalCommandExecutionOutcome = { state: LocalCommandExecutionProcessStatePort; result: CommandExecutionResult };
