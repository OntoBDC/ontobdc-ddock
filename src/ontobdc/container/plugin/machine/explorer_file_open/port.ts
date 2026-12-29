import type { ProcessStatePort, StateEvaluatorPort, StateTransitionHandlerPort } from '@/ontobdc/shared/domain/model/worker';

/** Base contract of the states of explorer_file_open. */
export type ExplorerFileOpenProcessStatePort = ProcessStatePort;

/** Says which state a run of explorer_file_open is already in. */
export type ExplorerFileOpenStateEvaluatorPort = StateEvaluatorPort<ExplorerFileOpenProcessStatePort>;

export interface ExplorerFileOpenStateTransitionHandlerPort extends StateTransitionHandlerPort<ExplorerFileOpenProcessStatePort> {
  /** Walks the statechart to a final state. */
  execute(): Promise<ExplorerFileOpenProcessStatePort>;
}

/** What opening a file is asked with. */
export type ExplorerFileOpenRequest = {
  /** The path of the file selected in the explorer. */
  item: string;
  /** The original is opened, not the alternative that is opened in its place. */
  original?: boolean;
};
