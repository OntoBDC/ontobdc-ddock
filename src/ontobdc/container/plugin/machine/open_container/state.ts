import { ProcessStateAdapter } from '@/ontobdc/shared/adapter/process-state';
import type { OpenContainerProcessStatePort } from './port';

/** The states of the opening of a container of the workspace. Only states worth going on from. */
export class OpenContainerProcessState extends ProcessStateAdapter implements OpenContainerProcessStatePort {
  static readonly UNDEFINED = new OpenContainerProcessState('__undefined__');
  static readonly STORAGE_CONTAINER_DEFINED = new OpenContainerProcessState('__storage_container_defined__');
  static readonly STORAGE_ROOT_DEFINED_FROM_CONTAINER = new OpenContainerProcessState('__storage_root_defined_from_container__');
  static readonly WORKSPACE_CONTAINER_CREATED = new OpenContainerProcessState('__workspace_container_created__');
  static readonly WORKSPACE_CONTAINER_HEALTHY = new OpenContainerProcessState('__workspace_container_healthy__');

  static getState(state: string): OpenContainerProcessState {
    return ProcessStateAdapter.named([
      OpenContainerProcessState.UNDEFINED,
      OpenContainerProcessState.STORAGE_CONTAINER_DEFINED,
      OpenContainerProcessState.STORAGE_ROOT_DEFINED_FROM_CONTAINER,
      OpenContainerProcessState.WORKSPACE_CONTAINER_CREATED,
      OpenContainerProcessState.WORKSPACE_CONTAINER_HEALTHY,
    ], state);
  }
}
