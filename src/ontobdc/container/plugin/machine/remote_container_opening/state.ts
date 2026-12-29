import { ProcessStateAdapter } from '@/ontobdc/shared/adapter/process-state';
import type { RemoteContainerOpeningProcessStatePort } from './port';

/** The states of the opening of a container of the server. Only states worth going on from. */
export class RemoteContainerOpeningProcessState extends ProcessStateAdapter implements RemoteContainerOpeningProcessStatePort {
  static readonly UNDEFINED = new RemoteContainerOpeningProcessState('__undefined__');
  static readonly TEMPORARY_FOLDER_AVAILABLE = new RemoteContainerOpeningProcessState('__temporary_folder_available__');
  static readonly REMOTE_CONTAINER_ORIGIN_DEFINED = new RemoteContainerOpeningProcessState('__remote_container_origin_defined__');
  static readonly REMOTE_CONTAINER_OPENED = new RemoteContainerOpeningProcessState('__remote_container_opened__');

  static getState(state: string): RemoteContainerOpeningProcessState {
    return ProcessStateAdapter.named([
      RemoteContainerOpeningProcessState.UNDEFINED,
      RemoteContainerOpeningProcessState.TEMPORARY_FOLDER_AVAILABLE,
      RemoteContainerOpeningProcessState.REMOTE_CONTAINER_ORIGIN_DEFINED,
      RemoteContainerOpeningProcessState.REMOTE_CONTAINER_OPENED,
    ], state);
  }
}
