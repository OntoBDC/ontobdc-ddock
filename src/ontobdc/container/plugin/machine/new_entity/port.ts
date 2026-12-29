import type { ProcessStatePort, StateEvaluatorPort, StateTransitionHandlerPort } from '@/ontobdc/shared/domain/model/worker';

/** Base contract of the states of new_entity. */
export type NewEntityProcessStatePort = ProcessStatePort;

/** Says which state a run of new_entity is already in. */
export type NewEntityStateEvaluatorPort = StateEvaluatorPort<NewEntityProcessStatePort>;

export interface NewEntityStateTransitionHandlerPort extends StateTransitionHandlerPort<NewEntityProcessStatePort> {
  /** Walks the statechart to a final state. */
  execute(): Promise<NewEntityProcessStatePort>;
}

/**
 * What a new entity is asked with: the type of the entity, or the group (the dataset's path in the
 * container) that holds entities of it, and the fields the form starts with, by name.
 */
export type NewEntityRequest = {
  entityType?: string;
  group?: string;
  values?: Record<string, string>;
  /** The entity is made to be chosen in a field of another one: the editor that waits for it, and the tab to go back to. */
  reference?: { owner: string; field: string; panelId: string };
};
