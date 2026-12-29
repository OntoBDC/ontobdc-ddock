import type { CapabilityContext } from '@/ontobdc/shared/domain/model/capability';

/** A state of a sequential machine. */
export interface ProcessStatePort {
  /** The value of the state, as `__name__`. */
  readonly value: string;
  /** The name of the state in the statechart and in the ids of the capabilities. */
  readonly name: string;
  bindPresentationMetadata(label: Record<string, string>, description: Record<string, string>): void;
  label(language: string): string;
  description(language: string): string;
}

/** The states of a machine, found by the name the statechart gives them. */
export interface StateAdapter<State extends ProcessStatePort> {
  getState(state: string): State;
}

/** What one run of a machine works on: its id in the ETL and what it was asked with. */
export type MachineContext = Pick<CapabilityContext, 'requestId' | 'etl' | 'parameters'>;

/** Says which state a run is already in, from what proves it. */
export interface StateEvaluatorPort<State extends ProcessStatePort> {
  /** The states that are proven, from the initial one on, in the order the statechart leads through them. */
  proven(context: MachineContext): Promise<State[]>;
  /** The highest state the run is already in. */
  evaluate(context: MachineContext): Promise<State>;
}

/** What the worker asks of the handler of a machine, as the statechart declares it. */
export interface StateTransitionHandlerPort<State extends ProcessStatePort> {
  canTransitTo(toState: State): boolean | Promise<boolean>;
  performStateTransition(toState: State): Promise<void>;
  validateStateTransition(fromState: State, toState: State): Promise<boolean>;
  bindActiveState(state: State): void;
}
