import { CapabilityExecutor } from '@/ontobdc/shared/adapter/capability-executor';
import { Etl } from '@/ontobdc/shared/adapter/etl';
import type { MachineDefinition, StateEvaluatorAdapter } from '@/ontobdc/shared/adapter/state-evaluator';
import { StateWorkerAdapter } from '@/ontobdc/shared/adapter/worker';
import type { MachineContext, ProcessStatePort, StateTransitionHandlerPort } from '@/ontobdc/shared/domain/model/worker';

/**
 * Drives the transitions of a machine: each one runs the capability of the state it goes to, unless that state already holds,
 * and then checks that it holds. Capabilities are resolved by id, computed from the name of the target state, and never by
 * importing a capability class. One handler is one run.
 */
export abstract class StateTransitionHandlerAdapter<State extends ProcessStatePort> implements StateTransitionHandlerPort<State> {
  protected readonly context: MachineContext;
  protected readonly evaluator: StateEvaluatorAdapter<State>;
  private readonly capabilities: CapabilityExecutor;
  private activeState: State;
  private used = false;

  protected constructor(
    protected readonly definition: MachineDefinition<State>,
    parameters: MachineContext['parameters'],
    requestId: string = crypto.randomUUID(),
    etl: MachineContext['etl'] = new Etl(),
  ) {
    this.context = { requestId, etl, parameters };
    this.evaluator = new definition.evaluator(definition);
    this.capabilities = new CapabilityExecutor(definition.capabilities);
    this.activeState = definition.states.getState(definition.statechart.initial);
  }

  get currentState(): State {
    return this.activeState;
  }

  canTransitTo(toState: State): boolean | Promise<boolean> {
    return this.currentState !== toState;
  }

  async performStateTransition(toState: State): Promise<void> {
    const { name, capabilityIdPrefix } = this.definition;
    const { requestId, etl, parameters } = this.context;
    if (!(await this.reached(toState))) {
      await this.capabilities.execute(`${capabilityIdPrefix}${toState.name}`, { requestId, state: toState.name, machine: name, etl, parameters });
    }
    // The run keeps that it went through the state, when the capability had nothing of its own to keep.
    if (!etl.read(name, requestId, toState.name)) etl.write(name, requestId, toState.name, { phase: 'done', entity: {}, result: null });
  }

  async validateStateTransition(fromState: State, toState: State): Promise<boolean> {
    return fromState !== toState && this.reached(toState);
  }

  bindActiveState(state: State): void {
    this.activeState = state;
  }

  /**
   * Walks the statechart to a final state and answers what `assemble` reads of the run. `collect` reads what the caller needs
   * even from a run that failed. Both run before the ETL of the run is cleared.
   */
  protected async run<Result>(assemble: () => Result, collect?: () => void): Promise<Result> {
    const { name, states, statechart, stateContextName } = this.definition;
    if (this.used) throw new Error(`This ${name} handler already ran.`);
    this.used = true;
    const worker = new StateWorkerAdapter<State>({ stateAdapter: states, stateContextName, handler: this, statechart });
    try {
      await worker.work();
      return assemble();
    } finally {
      try {
        collect?.();
      } finally {
        this.context.etl.clear(name, this.context.requestId);
      }
    }
  }

  private async reached(state: State): Promise<boolean> {
    return (await this.evaluator.proven(this.context)).includes(state);
  }
}
