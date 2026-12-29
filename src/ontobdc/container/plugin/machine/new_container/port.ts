import type { ProcessStatePort, StateEvaluatorPort, StateTransitionHandlerPort } from '@/ontobdc/shared/domain/model/worker';

/** Base contract of the states of new_container. */
export type NewContainerProcessStatePort = ProcessStatePort;

/** Says which state a run of new_container is already in. */
export type NewContainerStateEvaluatorPort = StateEvaluatorPort<NewContainerProcessStatePort>;

export interface NewContainerStateTransitionHandlerPort extends StateTransitionHandlerPort<NewContainerProcessStatePort> {
  /** Walks the statechart to a final state. */
  execute(): Promise<NewContainerProcessStatePort>;
}

/** What a new container is asked with. */
export type NewContainerRequest = {
  /** The single directory the container is created in. */
  name: string;
};
