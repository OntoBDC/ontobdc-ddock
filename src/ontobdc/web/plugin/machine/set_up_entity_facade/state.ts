import { ProcessStateAdapter } from '@/ontobdc/shared/adapter/process-state';
import type { SetUpEntityFacadeProcessStatePort } from './port';

/** The states of setting up the entity facade. Only states worth going on from. */
export class SetUpEntityFacadeProcessState extends ProcessStateAdapter implements SetUpEntityFacadeProcessStatePort {
  static readonly UNDEFINED = new SetUpEntityFacadeProcessState('__undefined__');
  static readonly ENTITY_PANEL_MOUNTED = new SetUpEntityFacadeProcessState('__entity_panel_mounted__');
  static readonly ENTITY_FACADE_FOUND = new SetUpEntityFacadeProcessState('__entity_facade_found__');
  static readonly ENTITY_LABELS_RESOLVED = new SetUpEntityFacadeProcessState('__entity_labels_resolved__');
  static readonly ENTITY_HEADER_RESOLVED = new SetUpEntityFacadeProcessState('__entity_header_resolved__');
  static readonly ENTITY_FIELDS_ORDERED = new SetUpEntityFacadeProcessState('__entity_fields_ordered__');
  static readonly ENTITY_EDITABILITY_RESOLVED = new SetUpEntityFacadeProcessState('__entity_editability_resolved__');
  static readonly ENTITY_RESOURCE_FIELDS_RESOLVED = new SetUpEntityFacadeProcessState('__entity_resource_fields_resolved__');
  static readonly ENTITY_MASKS_RESOLVED = new SetUpEntityFacadeProcessState('__entity_masks_resolved__');
  static readonly ENTITY_VISUALIZATIONS_RESOLVED = new SetUpEntityFacadeProcessState('__entity_visualizations_resolved__');
  static readonly ENTITY_DELETABILITY_RESOLVED = new SetUpEntityFacadeProcessState('__entity_deletability_resolved__');
  static readonly ENTITY_COMMENTS_RESOLVED = new SetUpEntityFacadeProcessState('__entity_comments_resolved__');
  static readonly ENTITY_SUBCLASSES_RESOLVED = new SetUpEntityFacadeProcessState('__entity_subclasses_resolved__');

  static getState(state: string): SetUpEntityFacadeProcessState {
    return ProcessStateAdapter.named([
      SetUpEntityFacadeProcessState.UNDEFINED,
      SetUpEntityFacadeProcessState.ENTITY_PANEL_MOUNTED,
      SetUpEntityFacadeProcessState.ENTITY_FACADE_FOUND,
      SetUpEntityFacadeProcessState.ENTITY_LABELS_RESOLVED,
      SetUpEntityFacadeProcessState.ENTITY_HEADER_RESOLVED,
      SetUpEntityFacadeProcessState.ENTITY_FIELDS_ORDERED,
      SetUpEntityFacadeProcessState.ENTITY_EDITABILITY_RESOLVED,
      SetUpEntityFacadeProcessState.ENTITY_RESOURCE_FIELDS_RESOLVED,
      SetUpEntityFacadeProcessState.ENTITY_MASKS_RESOLVED,
      SetUpEntityFacadeProcessState.ENTITY_VISUALIZATIONS_RESOLVED,
      SetUpEntityFacadeProcessState.ENTITY_DELETABILITY_RESOLVED,
      SetUpEntityFacadeProcessState.ENTITY_COMMENTS_RESOLVED,
      SetUpEntityFacadeProcessState.ENTITY_SUBCLASSES_RESOLVED,
    ], state);
  }
}
