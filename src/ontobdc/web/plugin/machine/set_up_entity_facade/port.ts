import type { ProcessStatePort, StateEvaluatorPort, StateTransitionHandlerPort } from '@/ontobdc/shared/domain/model/worker';

/** Base contract of the states of set_up_entity_facade. */
export type SetUpEntityFacadeProcessStatePort = ProcessStatePort;

/** Says which state a run of set_up_entity_facade is already in. */
export type SetUpEntityFacadeStateEvaluatorPort = StateEvaluatorPort<SetUpEntityFacadeProcessStatePort>;

export interface SetUpEntityFacadeStateTransitionHandlerPort extends StateTransitionHandlerPort<SetUpEntityFacadeProcessStatePort> {
  /** Walks the statechart to a final state. */
  execute(): Promise<SetUpEntityFacadeProcessStatePort>;
}

/** What setting up the entity facade is asked with. */
export type SetUpEntityFacadeRequest = {
  /** Global entity id and DOM panel id. */
  id: string;
  panelId: string;
};
