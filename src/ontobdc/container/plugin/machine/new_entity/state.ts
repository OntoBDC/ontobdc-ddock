import { ProcessStateAdapter } from '@/ontobdc/shared/adapter/process-state';
import type { NewEntityProcessStatePort } from './port';

/** The states of the start of a new entity of any type. Only states worth going on from. */
export class NewEntityProcessState extends ProcessStateAdapter implements NewEntityProcessStatePort {
  static readonly UNDEFINED = new NewEntityProcessState('__undefined__');
  static readonly ENTITY_TYPE_RESOLVED = new NewEntityProcessState('__entity_type_resolved__');
  static readonly ENTITY_DATASET_READY = new NewEntityProcessState('__entity_dataset_ready__');
  static readonly ENTITY_NEW_FACADE_FOUND = new NewEntityProcessState('__entity_new_facade_found__');
  static readonly ENTITY_NEW_TAB_OPENED = new NewEntityProcessState('__entity_new_tab_opened__');

  static getState(state: string): NewEntityProcessState {
    return ProcessStateAdapter.named([
      NewEntityProcessState.UNDEFINED,
      NewEntityProcessState.ENTITY_TYPE_RESOLVED,
      NewEntityProcessState.ENTITY_DATASET_READY,
      NewEntityProcessState.ENTITY_NEW_FACADE_FOUND,
      NewEntityProcessState.ENTITY_NEW_TAB_OPENED,
    ], state);
  }
}
