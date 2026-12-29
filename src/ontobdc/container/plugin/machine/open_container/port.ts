import type { ProcessStatePort, StateEvaluatorPort, StateTransitionHandlerPort } from '@/ontobdc/shared/domain/model/worker';

/** Base contract of the states of open_container. */
export type OpenContainerProcessStatePort = ProcessStatePort;

/** Says which state a run of open_container is already in. */
export type OpenContainerStateEvaluatorPort = StateEvaluatorPort<OpenContainerProcessStatePort>;

export interface OpenContainerStateTransitionHandlerPort extends StateTransitionHandlerPort<OpenContainerProcessStatePort> {
  /** Walks the statechart to a final state. */
  execute(): Promise<OpenContainerProcessStatePort>;
}
