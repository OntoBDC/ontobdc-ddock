
import type { AppEventMap, AppEventType } from '@/ontobdc/shared/domain/model/event';

export type AppEvent<T = unknown> = {
  type: string;
  source: string;
  payload?: T;
  timestamp: number;
};

/** The event a handler of `type` receives; `'*'` receives every event, untyped. */
export type EventOf<K extends AppEventType | '*'> = K extends AppEventType
  ? AppEvent<AppEventMap[K]> & { type: K }
  : AppEvent;

type EventHandler<K extends AppEventType | '*'> = (event: EventOf<K>) => void;

/** Events without a payload take none; the others require theirs. */
type PayloadArgs<K extends AppEventType> = AppEventMap[K] extends undefined ? [] : [payload: AppEventMap[K]];

class EventBus {
  private readonly handlers = new Map<string, Set<(event: AppEvent) => void>>();
  /** The order each type of event last occurred in: what a view that appears late asks to know what already happened. */
  private readonly occurrences = new Map<string, number>();
  private sequence = 0;

  subscribe<K extends AppEventType | '*'>(type: K, handler: EventHandler<K>): () => void {
    const handlers = this.handlers.get(type) ?? new Set<(event: AppEvent) => void>();
    const wrapped = handler as (event: AppEvent) => void;
    handlers.add(wrapped);
    this.handlers.set(type, handlers);

    return () => {
      handlers.delete(wrapped);
      if (handlers.size === 0) this.handlers.delete(type);
    };
  }

  publish<K extends AppEventType>(type: K, source: string, ...[payload]: PayloadArgs<K>): EventOf<K> {
    const event = {
      type,
      source,
      payload,
      timestamp: Date.now(),
    } as EventOf<K>;

    this.sequence += 1;
    this.occurrences.set(type, this.sequence);
    this.handlers.get(type)?.forEach((handler) => handler(event));
    this.handlers.get('*')?.forEach((handler) => handler(event));
    return event;
  }

  /** The place of the last event of the type in the order the events occurred in; none when it never occurred. */
  lastOccurrence(type: string): number | undefined {
    return this.occurrences.get(type);
  }

  /** Whether anything listens to the type itself (not to every event). */
  hasSubscribers(type: string): boolean {
    return (this.handlers.get(type)?.size ?? 0) > 0;
  }

  /** Hears a type of event given by its name, which the code does not know: an ontology says it. Returns how to stop. */
  watch(type: string, handler: () => void): () => void {
    const handlers = this.handlers.get(type) ?? new Set<(event: AppEvent) => void>();
    const wrapped = (): void => handler();
    handlers.add(wrapped);
    this.handlers.set(type, handlers);

    return () => {
      handlers.delete(wrapped);
      if (handlers.size === 0) this.handlers.delete(type);
    };
  }

  /**
   * Publishes an event given by its name, which the code does not know, with no payload.
   *
   * Raises:
   *   Error: nothing listens to it, so asking for it would do nothing.
   */
  publishNamed(type: string, source: string): void {
    if (!this.hasSubscribers(type)) throw new Error(`Nothing listens to the event "${type}".`);
    this.publish(type as AppEventType, source, ...([] as unknown as PayloadArgs<AppEventType>));
  }
}

export const eventBus = new EventBus();
