import { ProcessStateAdapter } from '@/ontobdc/shared/adapter/process-state';
import type { ExplorerFileOpenProcessStatePort } from './port';

/** The states of opening a file selected in the explorer. Only states worth going on from. */
export class ExplorerFileOpenProcessState extends ProcessStateAdapter implements ExplorerFileOpenProcessStatePort {
  static readonly UNDEFINED = new ExplorerFileOpenProcessState('__undefined__');
  static readonly FILE_METADATA_EXTRACTED = new ExplorerFileOpenProcessState('__file_metadata_extracted__');
  static readonly FILE_OPENING_STRATEGY_FOUND = new ExplorerFileOpenProcessState('__file_opening_strategy_found__');

  static getState(state: string): ExplorerFileOpenProcessState {
    return ProcessStateAdapter.named([
      ExplorerFileOpenProcessState.UNDEFINED,
      ExplorerFileOpenProcessState.FILE_METADATA_EXTRACTED,
      ExplorerFileOpenProcessState.FILE_OPENING_STRATEGY_FOUND,
    ], state);
  }
}
