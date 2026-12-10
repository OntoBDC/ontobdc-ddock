import type { RemoteContainerOpeningStateValue } from './state';

/** What the statechart's guards and actions ask of the machine. */
export interface RemoteContainerOpeningHandlerPort {
  /** Whether the machine may go from its current state to this one. */
  canTransitTo(state: RemoteContainerOpeningStateValue): boolean;
  /** Records that the machine entered the state. */
  performStateTransition(state: RemoteContainerOpeningStateValue): void;
}

/** What an opening is asked with. */
export type RemoteContainerOpeningRequest = {
  /** The URI of the container, as the server lists it. */
  container: string;
};
