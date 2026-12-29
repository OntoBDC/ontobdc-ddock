import { ProcessStateAdapter } from '@/ontobdc/shared/adapter/process-state';
import type { NewContainerProcessStatePort } from './port';

/** The states of the creation of a new container. Only states worth going on from. */
export class NewContainerProcessState extends ProcessStateAdapter implements NewContainerProcessStatePort {
  static readonly UNDEFINED = new NewContainerProcessState('__undefined__');
  static readonly STORAGE_ROOT_DEFINED = new NewContainerProcessState('__storage_root_defined__');
  static readonly WORKSPACE_CONTAINER_CREATED = new NewContainerProcessState('__workspace_container_created__');
  static readonly WORKSPACE_CONTAINER_HEALTHY = new NewContainerProcessState('__workspace_container_healthy__');

  static getState(state: string): NewContainerProcessState {
    return ProcessStateAdapter.named([
      NewContainerProcessState.UNDEFINED,
      NewContainerProcessState.STORAGE_ROOT_DEFINED,
      NewContainerProcessState.WORKSPACE_CONTAINER_CREATED,
      NewContainerProcessState.WORKSPACE_CONTAINER_HEALTHY,
    ], state);
  }
}
