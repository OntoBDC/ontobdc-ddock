import type { ToolTurnStateValue } from './state';

/** What the statechart's guards and actions ask of the machine. */
export interface ToolTurnHandlerPort {
  /** Whether the statechart has a transition from the current state to this one. */
  canTransitTo(state: ToolTurnStateValue): boolean;
  /** Records that the machine entered the state. */
  performStateTransition(state: ToolTurnStateValue): void;
  /** Whether enough tools are close to the message to be sure of them, by their descriptions alone. */
  enoughToolsChosen(): boolean;
  /** Whether the model asked for a tool, or wrote a call that is not one. */
  modelAskedForTools(): boolean;
  /** Whether the turn may still make a call. */
  callsLeft(): boolean;
}

/** What a turn is asked with. */
export type ToolTurnRequest = {
  requestId: string;
  /** What the person wrote. */
  message: string;
  /** The language of the person, which the tools are told in. */
  language: string;
};
