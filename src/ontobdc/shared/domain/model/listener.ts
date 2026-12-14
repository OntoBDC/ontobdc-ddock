/** One thing a listener reads: the events that carry it and the payload field it binds. */
export type ListenerArgument = {
  /** Names of the events this argument is heard on. */
  listen: string[];
  valued: boolean;
  parameter?: string;
  description: string;
  type: 'str';
};

/** What a listener class declares about itself, as a static METADATA. */
export type ListenerMetadata = {
  id: string;
  logical_component: string;
  description: string;
  arguments: ListenerArgument[];
  /**
   * The tier of a fallback, a whole number from 1: it runs only when no listener of a lower tier accepts the event, the ones
   * without a tier being tier 0, and, when it says what it accepts, only when it accepts the event itself. So the tier 1 is asked
   * before the tier 2, and the tier 2 answers what the tier 1 left.
   * Every listener of a lower tier, of the events it listens to, has to say what it accepts, with a static `accepts(event)`.
   */
  fallback?: number;
};
