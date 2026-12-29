import type { ProcessStatePort, StateEvaluatorPort, StateTransitionHandlerPort } from '@/ontobdc/shared/domain/model/worker';

/** Base contract of the states of remote_container_connection. */
export type RemoteContainerConnectionProcessStatePort = ProcessStatePort;

/** Says which state a run of remote_container_connection is already in. */
export type RemoteContainerConnectionStateEvaluatorPort = StateEvaluatorPort<RemoteContainerConnectionProcessStatePort>;

export interface RemoteContainerConnectionStateTransitionHandlerPort extends StateTransitionHandlerPort<RemoteContainerConnectionProcessStatePort> {
  /** Walks the statechart to a final state. */
  execute(): Promise<RemoteContainerConnectionProcessStatePort>;
}

/** What a connection is asked with. */
export type RemoteContainerConnectionRequest = {
  /** The URI of the container, as the server lists it. */
  container: string;
};
