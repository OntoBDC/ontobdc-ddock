import { ProcessStateAdapter } from '@/ontobdc/shared/adapter/process-state';
import type { RemoteContainerConnectionProcessStatePort } from './port';

/** The states of the connection to a container of the server. Only states worth going on from. */
export class RemoteContainerConnectionProcessState extends ProcessStateAdapter implements RemoteContainerConnectionProcessStatePort {
  static readonly UNDEFINED = new RemoteContainerConnectionProcessState('__undefined__');
  static readonly REMOTE_CONTAINER_INSPECTED = new RemoteContainerConnectionProcessState('__remote_container_inspected__');

  static getState(state: string): RemoteContainerConnectionProcessState {
    return ProcessStateAdapter.named([
      RemoteContainerConnectionProcessState.UNDEFINED,
      RemoteContainerConnectionProcessState.REMOTE_CONTAINER_INSPECTED,
    ], state);
  }
}
