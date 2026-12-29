import { ProcessStateAdapter } from '@/ontobdc/shared/adapter/process-state';
import type { SetUpGroupTableProcessStatePort } from './port';

/** The states of setting up the table of a group of the database. Only states worth going on from. */
export class SetUpGroupTableProcessState extends ProcessStateAdapter implements SetUpGroupTableProcessStatePort {
  static readonly UNDEFINED = new SetUpGroupTableProcessState('__undefined__');
  static readonly TABLE_PANEL_MOUNTED = new SetUpGroupTableProcessState('__table_panel_mounted__');
  static readonly TABLE_FACADE_FOUND = new SetUpGroupTableProcessState('__table_facade_found__');
  static readonly TABLE_COLUMNS_ORDERED = new SetUpGroupTableProcessState('__table_columns_ordered__');
  static readonly TABLE_LABELS_RESOLVED = new SetUpGroupTableProcessState('__table_labels_resolved__');
  static readonly TABLE_RESOURCE_FIELDS_RESOLVED = new SetUpGroupTableProcessState('__table_resource_fields_resolved__');
  static readonly TABLE_MASKS_RESOLVED = new SetUpGroupTableProcessState('__table_masks_resolved__');
  static readonly TABLE_SUBCLASSES_RESOLVED = new SetUpGroupTableProcessState('__table_subclasses_resolved__');
  static readonly TABLE_LISTING_RESOLVED = new SetUpGroupTableProcessState('__table_listing_resolved__');

  static getState(state: string): SetUpGroupTableProcessState {
    return ProcessStateAdapter.named([
      SetUpGroupTableProcessState.UNDEFINED,
      SetUpGroupTableProcessState.TABLE_PANEL_MOUNTED,
      SetUpGroupTableProcessState.TABLE_FACADE_FOUND,
      SetUpGroupTableProcessState.TABLE_COLUMNS_ORDERED,
      SetUpGroupTableProcessState.TABLE_LABELS_RESOLVED,
      SetUpGroupTableProcessState.TABLE_RESOURCE_FIELDS_RESOLVED,
      SetUpGroupTableProcessState.TABLE_MASKS_RESOLVED,
      SetUpGroupTableProcessState.TABLE_SUBCLASSES_RESOLVED,
      SetUpGroupTableProcessState.TABLE_LISTING_RESOLVED,
    ], state);
  }
}
