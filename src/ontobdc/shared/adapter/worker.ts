import { createActor, createMachine } from 'xstate';
import type { NamedCall, StatechartConfig } from '@/ontobdc/shared/adapter/statechart-converter';
import type { ProcessStatePort, StateAdapter, StateTransitionHandlerPort } from '@/ontobdc/shared/domain/model/worker';

/**
 * Drives the statechart of a sequential machine, one transition per tick, as the statechart declares it: the guard asks the
 * handler whether it may move, the action asks it to move, and the contract asks whether the move took hold. A transition
 * has the three of them; a statechart that lacks one, or a check that says no, is an error. A state with more than one
 * transition takes the first whose guard lets it.
 */
export class StateWorkerAdapter<State extends ProcessStatePort> {
  constructor(
    private readonly options: {
      stateAdapter: StateAdapter<State>;
      /** The name the statechart gives the states: `<Name>ProcessStatePort`. */
      stateContextName: string;
      handler: StateTransitionHandlerPort<State>;
      statechart: StatechartConfig;
    },
  ) {}

  async work(): Promise<void> {
    const { handler, statechart } = this.options;
    const actor = createActor(createMachine({
      id: statechart.id,
      initial: statechart.initial,
      states: Object.fromEntries(Object.entries(statechart.states).map(([name, node]) => [name, {
        ...(node.type ? { type: node.type } : {}),
        meta: node.meta,
        ...(node.on ? { on: Object.fromEntries(node.on.STEP.map((transition) => [transition.target, { target: transition.target }])) } : {}),
      }])),
    }));
    actor.start();
    try {
      while (actor.getSnapshot().status !== 'done') {
        const current = String(actor.getSnapshot().value);
        const { target, actions, contract } = await this.transitionFrom(current);
        const state = this.stateOf(target);
        for (const action of actions) {
          this.expect(action, 'handler.perform_state_transition');
          await handler.performStateTransition(this.argument(action, 'to_state'));
        }
        actor.send({ type: target });
        for (const check of contract) {
          this.expect(check, 'handler.validate_state_transition');
          if ((await handler.validateStateTransition(this.argument(check, 'from_state'), this.argument(check, 'to_state'))) === check.negated) {
            throw new Error(`The contract of the move from ${current} to ${target} does not hold.`);
          }
        }
        handler.bindActiveState(state);
      }
    } finally {
      actor.stop();
    }
  }

  /** The first transition of the state whose guard lets the machine move. */
  private async transitionFrom(current: string): Promise<{ target: string; actions: NamedCall[]; contract: NamedCall[] }> {
    const transitions = this.options.statechart.states[current].on?.STEP ?? [];
    for (const { target, guard, actions, contract } of transitions) {
      if (!guard || !actions || !contract) throw new Error(`The transition from ${current} to ${target} lacks its guard, its action or its contract.`);
      this.expect(guard, 'handler.can_transit_to');
      if ((await this.options.handler.canTransitTo(this.argument(guard, 'to_state'))) !== guard.negated) return { target, actions, contract };
    }
    throw new Error(`No guard lets the machine leave ${current}.`);
  }

  /** The state a name of the statechart stands for, with its label and description. */
  private stateOf(name: string): State {
    const state = this.options.stateAdapter.getState(name);
    const meta = this.options.statechart.states[name].meta;
    state.bindPresentationMetadata(meta.label, meta.description);
    return state;
  }

  private argument(call: NamedCall, name: string): State {
    const value = call.params[name];
    if (!value) throw new Error(`The call ${call.type} carries no ${name}.`);
    const [context, state] = value.split('.');
    if (context !== this.options.stateContextName) throw new Error(`Unknown state constant: ${value}`);
    return this.options.stateAdapter.getState(state);
  }

  private expect(call: NamedCall, type: string): void {
    if (call.type !== type) throw new Error(`The statechart calls ${call.type} where ${type} goes.`);
  }
}
