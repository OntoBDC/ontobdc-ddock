import type { ProcessStatePort, StateEvaluatorPort, StateTransitionHandlerPort } from '@/ontobdc/shared/domain/model/worker';

/** Base contract of the states of set_up_group_table. */
export type SetUpGroupTableProcessStatePort = ProcessStatePort;

/** Says which state a run of set_up_group_table is already in. */
export type SetUpGroupTableStateEvaluatorPort = StateEvaluatorPort<SetUpGroupTableProcessStatePort>;

export interface SetUpGroupTableStateTransitionHandlerPort extends StateTransitionHandlerPort<SetUpGroupTableProcessStatePort> {
  /** Walks the statechart to a final state. */
  execute(): Promise<SetUpGroupTableProcessStatePort>;
}

/** What setting up the table of a group is asked with. */
export type SetUpGroupTableRequest = {
  /** The group (the dataset's path in the container) and the DOM id of its table panel. */
  id: string;
  panelId: string;
};
