import type { ProcessStatePort, StateEvaluatorPort, StateTransitionHandlerPort } from '@/ontobdc/shared/domain/model/worker';

/** Base contract of the states of user_login. */
export type UserLoginProcessStatePort = ProcessStatePort;

/** Says which state a run of user_login is already in. */
export type UserLoginStateEvaluatorPort = StateEvaluatorPort<UserLoginProcessStatePort>;

export interface UserLoginStateTransitionHandlerPort extends StateTransitionHandlerPort<UserLoginProcessStatePort> {
  /** Walks the statechart to a final state. */
  execute(): Promise<UserLoginProcessStatePort>;
}
