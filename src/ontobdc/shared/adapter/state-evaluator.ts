import { CapabilityExecutor, type CapabilityImports } from '@/ontobdc/shared/adapter/capability-executor';
import type { StatechartConfig } from '@/ontobdc/shared/adapter/statechart-converter';
import type { CapabilityContext } from '@/ontobdc/shared/domain/model/capability';
import type { MachineContext, ProcessStatePort, StateAdapter, StateEvaluatorPort } from '@/ontobdc/shared/domain/model/worker';

/** What a machine is made of: its name, its statechart, its states and its capabilities. */
export type MachineDefinition<State extends ProcessStatePort> = {
  name: string;
  capabilityIdPrefix: string;
  /** The name the statechart gives the states: `<Name>ProcessStatePort`. */
  stateContextName: string;
  statechart: StatechartConfig;
  states: StateAdapter<State>;
  capabilities: CapabilityImports;
  evaluator: new (definition: MachineDefinition<State>) => StateEvaluatorAdapter<State>;
};

/**
 * Says which state a run is already in. A state is proven by the record the run left of it in the ETL (a run fact), or by the
 * capability of the state, found by its id, saying that it already holds (`isSatisfied`: a fact of the disk or of the model).
 */
export abstract class StateEvaluatorAdapter<State extends ProcessStatePort> implements StateEvaluatorPort<State> {
  private readonly executor: CapabilityExecutor;

  constructor(protected readonly definition: MachineDefinition<State>) {
    this.executor = new CapabilityExecutor(definition.capabilities);
  }

  async proven(context: MachineContext): Promise<State[]> {
    const { statechart, states } = this.definition;
    let current = statechart.initial;
    const path = [states.getState(current)];
    for (;;) {
      let next: string | undefined;
      for (const { target } of statechart.states[current].on?.STEP ?? []) {
        if (await this.holds(states.getState(target), context)) {
          next = target;
          break;
        }
      }
      if (next === undefined) return path;
      path.push(states.getState(next));
      current = next;
    }
  }

  async evaluate(context: MachineContext): Promise<State> {
    const path = await this.proven(context);
    return path[path.length - 1];
  }

  /** Whether the state holds now. */
  async holds(state: State, context: MachineContext): Promise<boolean> {
    const { name, capabilityIdPrefix } = this.definition;
    if (context.etl.read(name, context.requestId, state.name)) return true;
    const Capability = await this.executor.find(`${capabilityIdPrefix}${state.name}`);
    const capability = new Capability() as { isSatisfied?: (context: CapabilityContext) => Promise<boolean> };
    if (!capability.isSatisfied) return false;
    return capability.isSatisfied({ ...context, state: state.name, machine: name });
  }
}
