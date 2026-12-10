import { createActor, createMachine } from 'xstate';
import { TransformationCapabilityExecutor } from '@/ontobdc/shared/adapter/capability-executor';
import { Etl } from '@/ontobdc/shared/adapter/etl';
import type { NamedCall } from '@/ontobdc/shared/adapter/statechart-converter';
import type { RemoteContainerOpeningHandlerPort, RemoteContainerOpeningRequest } from './port';
import { RemoteContainerOpeningState, type RemoteContainerOpeningStateValue } from './state';
import { RemoteContainerOpeningStatechart } from './statechart';

/** Discover the capabilities of the module without executing them yet. */
const capabilityImports = import.meta.glob<Record<string, unknown>>('../../capability/transformation/*.ts');

const PORT_NAME = 'RemoteContainerOpeningStatePort';

/** `RemoteContainerOpeningStatePort.TEMPORARY_FOLDER_AVAILABLE` into the state it names. */
const stateOf = (constant: string): RemoteContainerOpeningStateValue => {
  const [port, name] = constant.split('.');
  const value = (RemoteContainerOpeningState as Record<string, RemoteContainerOpeningStateValue>)[name];
  if (port !== PORT_NAME || value === undefined) throw new Error(`Unknown state constant: ${constant}`);
  return value;
};

/**
 * Drives the statechart of the opening of a container of the server.
 *
 * The statechart decides which state comes next, and its guard asks whether
 * the state is the one that follows the current one. The capability of a state
 * is not listed anywhere: its id is the prefix plus the name of the state, and
 * the driver runs it before it lets the machine enter that state. A capability that
 * fails throws, and so does the machine: a state is only reached when it makes
 * sense to go on. A capability that throws
 * `ContainerCreationCancelledError` tells the caller the person gave up.
 */
export class RemoteContainerOpeningMachine implements RemoteContainerOpeningHandlerPort {
  static readonly NAME = 'remote_container_opening';
  static readonly CAPABILITY_ID_PREFIX = 'org.ontobdc.container.plugin.capability.transformation.target.';
  static readonly FINAL_STATE = RemoteContainerOpeningState.REMOTE_CONTAINER_OPENED;

  private active: RemoteContainerOpeningStateValue = RemoteContainerOpeningState.UNDEFINED;
  private readonly capabilities = new TransformationCapabilityExecutor(capabilityImports);

  constructor(
    private readonly request: RemoteContainerOpeningRequest,
    private readonly etl: Etl = new Etl(),
  ) {}

  canTransitTo(state: RemoteContainerOpeningStateValue): boolean {
    const sequence = RemoteContainerOpeningStatechart.sequence();
    return sequence[sequence.indexOf(this.active) + 1] === state;
  }

  performStateTransition(state: RemoteContainerOpeningStateValue): void {
    this.active = state;
  }

  /** Walks the statechart to its final state and returns it. */
  async execute(): Promise<RemoteContainerOpeningStateValue> {
    const requestId = crypto.randomUUID();
    const config = RemoteContainerOpeningStatechart.config();
    const sequence = RemoteContainerOpeningStatechart.sequence();

    const implement = (call: NamedCall): (() => boolean) | (() => void) => {
      const state = stateOf(call.params.to_state);
      if (call.type === 'handler.can_transit_to') return () => this.canTransitTo(state) !== call.negated;
      if (call.type === 'handler.perform_state_transition') return () => this.performStateTransition(state);
      throw new Error(`Unknown statechart call: ${call.type}`);
    };

    const machine = createMachine({
      id: config.id,
      initial: config.initial,
      states: Object.fromEntries(Object.entries(config.states).map(([name, node]) => [name, {
        ...(node.type ? { type: node.type } : {}),
        meta: node.meta,
        ...(node.on ? { on: { STEP: node.on.STEP.map((transition) => ({
          target: transition.target,
          ...(transition.guard ? { guard: implement(transition.guard) as () => boolean } : {}),
          ...(transition.actions ? { actions: transition.actions.map((action) => implement(action) as () => void) } : {}),
        })) } } : {}),
      }])),
    });

    const actor = createActor(machine);
    actor.start();
    try {
      while (actor.getSnapshot().status !== 'done') {
        const current = String(actor.getSnapshot().value);
        const next = sequence[sequence.indexOf(current) + 1];
        if (next === undefined) throw new Error(`The statechart has no state after ${current}.`);

        await this.runCapability(requestId, next as RemoteContainerOpeningStateValue);
        actor.send({ type: 'STEP' });
        if (String(actor.getSnapshot().value) === current) {
          throw new Error(`The statechart stayed in ${current} after the capability of ${next} ran.`);
        }
      }
    } finally {
      actor.stop();
      this.etl.clear(RemoteContainerOpeningMachine.NAME, requestId);
    }

    return this.active;
  }

  /** Runs the capability of the state, unless it says the state already holds. */
  private async runCapability(requestId: string, state: RemoteContainerOpeningStateValue): Promise<void> {
    await this.capabilities.execute(`${RemoteContainerOpeningMachine.CAPABILITY_ID_PREFIX}${state}`, {
      requestId,
      state,
      machine: RemoteContainerOpeningMachine.NAME,
      etl: this.etl,
      parameters: { container: this.request.container },
    });
  }
}
