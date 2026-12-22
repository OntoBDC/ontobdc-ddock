import { createActor, createMachine } from 'xstate';
import { Etl } from '@/ontobdc/shared/adapter/etl';
import type { NamedCall } from '@/ontobdc/shared/adapter/statechart-converter';
import type { CapabilityClass } from '@/ontobdc/shared/domain/model/capability';
import type { ToolTurnConversation, ToolTurnDependencies, ToolTurnOutcome } from '@/ontobdc/tool/domain/model/turn';
import type { ToolTurnHandlerPort, ToolTurnRequest } from './port';
import { ToolTurnState, type ToolTurnStateValue } from './state';
import { ToolTurnStatechart } from './statechart';

type CapabilityModule = Record<string, unknown>;

/** Discover the capabilities of the module without executing them yet. */
const capabilityImports = import.meta.glob<CapabilityModule>('../../capability/transformation/*.ts');

const PORT_NAME = 'ToolTurnStatePort';

/** `ToolTurnStatePort.MESSAGE_RECEIVED` into the state it names. */
const stateOf = (constant: string): ToolTurnStateValue => {
  const [port, name] = constant.split('.');
  const value = (ToolTurnState as Record<string, ToolTurnStateValue>)[name];
  if (port !== PORT_NAME || value === undefined) throw new Error(`Unknown state constant: ${constant}`);
  return value;
};

/** Where the machine keeps what its capabilities share, in the ETL. */
export const DEPENDENCIES_KEY = 'dependencies';
export const CONVERSATION_KEY = 'conversation';

/**
 * Drives the statechart of a turn: the message is read, the tools nearest to it are chosen (by their descriptions, and by the ontologies when
 * the descriptions do not give enough), the model is asked, and each tool it asks for is called and answered to it, until it answers the
 * person or the turn has made as many calls as it may.
 *
 * Each state has a capability, found by its id: the prefix plus the name of the state. The driver runs the capability of the state it is about
 * to enter before it lets the machine enter it; the final states have none. The statechart picks the next state, by guards that read what
 * the turn knows. What the capabilities are given that is not a text (the model, the executor of the calls) goes through the ETL, as
 * `dependencies`, and what the turn knows is `conversation`: one object that each state adds to.
 */
export class ToolTurnMachine implements ToolTurnHandlerPort {
  static readonly NAME = 'tool_turn';
  static readonly CAPABILITY_ID_PREFIX = 'org.ontobdc.tool.plugin.capability.transformation.target.';

  private active: ToolTurnStateValue = ToolTurnState.UNDEFINED;
  private requestId = '';
  private conversation: ToolTurnConversation | null = null;

  constructor(
    private readonly request: ToolTurnRequest,
    private readonly dependencies: ToolTurnDependencies,
    private readonly etl: Etl = new Etl(),
  ) {}

  canTransitTo(state: ToolTurnStateValue): boolean {
    const transitions = ToolTurnStatechart.config().states[this.active]?.on?.STEP ?? [];
    return transitions.some((transition) => transition.target === state);
  }

  performStateTransition(state: ToolTurnStateValue): void {
    this.active = state;
  }

  enoughToolsChosen(): boolean {
    const { minimumScore, confident } = this.dependencies.settings;
    return this.turn().scores.filter((ranked) => ranked.score >= minimumScore).length >= confident;
  }

  modelAskedForTools(): boolean {
    const asked = this.turn().asked;
    if (!asked) throw new Error('The model was not asked.');
    return asked.calls.length + asked.problems.length > 0;
  }

  callsLeft(): boolean {
    return this.turn().calls < this.dependencies.settings.maxCalls;
  }

  /** Walks the statechart to one of its final states and returns how the turn ended. */
  async execute(): Promise<ToolTurnOutcome> {
    this.requestId = crypto.randomUUID();
    const config = ToolTurnStatechart.config();
    this.conversation = {
      message: this.request.message, language: this.request.language, tools: [], scores: [], offered: [],
      messages: [], asked: null, records: [], calls: 0,
    };
    this.etl.write(ToolTurnMachine.NAME, this.requestId, DEPENDENCIES_KEY, { phase: 'done', entity: {}, result: this.dependencies });
    this.etl.write(ToolTurnMachine.NAME, this.requestId, CONVERSATION_KEY, { phase: 'done', entity: {}, result: this.conversation });

    const implement = (call: NamedCall): (() => boolean) | (() => void) => {
      if (call.type === 'handler.enough_tools_chosen') return () => this.enoughToolsChosen() !== call.negated;
      if (call.type === 'handler.model_asked_for_tools') return () => this.modelAskedForTools() !== call.negated;
      if (call.type === 'handler.calls_left') return () => this.callsLeft() !== call.negated;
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
        const next = (config.states[current]?.on?.STEP ?? []).find((transition) =>
          !transition.guard || implement(transition.guard)() === true,
        )?.target;
        if (next === undefined) throw new Error(`The statechart has no way out of ${current}.`);

        if (config.states[next]?.type !== 'final') await this.runCapability(next as ToolTurnStateValue);
        actor.send({ type: 'STEP' });
        if (String(actor.getSnapshot().value) === current) {
          throw new Error(`The statechart stayed in ${current} when it should have entered ${next}.`);
        }
      }

      const turn = this.turn();
      const text = turn.asked?.text ?? '';
      if (this.active === ToolTurnState.ANSWERED && text === '') throw new Error('The language model answered nothing.');
      return { state: this.active, text, records: turn.records };
    } finally {
      actor.stop();
      this.etl.clear(ToolTurnMachine.NAME, this.requestId);
    }
  }

  private turn(): ToolTurnConversation {
    if (!this.conversation) throw new Error('The turn has not started.');
    return this.conversation;
  }

  private async runCapability(state: ToolTurnStateValue): Promise<void> {
    const id = `${ToolTurnMachine.CAPABILITY_ID_PREFIX}${state}`;
    const capability = await this.capabilityFor(id);
    await new capability().execute({
      requestId: this.requestId,
      machine: ToolTurnMachine.NAME,
      state,
      etl: this.etl,
      parameters: { message: this.request.message, language: this.request.language },
    });
  }

  private async capabilityFor(id: string): Promise<CapabilityClass> {
    for (const load of Object.values(capabilityImports)) {
      for (const exported of Object.values(await load())) {
        const metadata = (exported as { METADATA?: { id?: unknown } } | undefined)?.METADATA;
        if (typeof exported === 'function' && metadata?.id === id) return exported as CapabilityClass;
      }
    }
    throw new Error(`Tool turn capability not found: ${id}`);
  }
}
