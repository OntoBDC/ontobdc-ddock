import type { ProcessStatePort, StateEvaluatorPort, StateTransitionHandlerPort } from '@/ontobdc/shared/domain/model/worker';

/** Base contract of the states of remote_container_opening. */
export type RemoteContainerOpeningProcessStatePort = ProcessStatePort;

/** Says which state a run of remote_container_opening is already in. */
export type RemoteContainerOpeningStateEvaluatorPort = StateEvaluatorPort<RemoteContainerOpeningProcessStatePort>;

export interface RemoteContainerOpeningStateTransitionHandlerPort extends StateTransitionHandlerPort<RemoteContainerOpeningProcessStatePort> {
  /** Walks the statechart to a final state. */
  execute(): Promise<RemoteContainerOpeningProcessStatePort>;
}

/** What an opening is asked with. */
export type RemoteContainerOpeningRequest = {
  /** The URI of the container, as the server lists it. */
  container: string;
};
